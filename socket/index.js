import { connectToMongo } from '../src/utils/mongo.js';
import { PrismaClient } from '@prisma/client';
import dotenv from 'dotenv';
import NodeGeocoder from 'node-geocoder';

import { createRideInMongo } from '../src/services/driverLocation.service.js';
import notificationServices from '../src/services/notification.services.js';
import { ObjectId } from 'mongodb';

const geocoder = NodeGeocoder({
  provider: 'openstreetmap'
});
const prisma = new PrismaClient();
const pendingRides = new Map();
const activeRides = new Map();
const driverLocations = new Map(); 

const RIDE_OFFER_TIMEOUT = 5 * 60 * 1000; 
const DRIVER_ARRIVAL_ESTIMATE = 10 * 60 * 1000; 
const AVERAGE_SPEED_KMH = 40;

dotenv.config();

function calculateDistance(lat1, lon1, lat2, lon2) {
  const R = 6371; 
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = 
    Math.sin(dLat/2) * Math.sin(dLat/2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * 
    Math.sin(dLon/2) * Math.sin(dLon/2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  return R * c;
}

function calculateETA(distanceKm, speedKmh = AVERAGE_SPEED_KMH) {
  const timeHours = distanceKm / speedKmh;
  return Math.round(timeHours * 60 * 60 * 1000);
}

function getRideOfferRemainingTime(createdAt) {
  const elapsed = Date.now() - new Date(createdAt).getTime();
  const remaining = RIDE_OFFER_TIMEOUT - elapsed;
  return Math.max(0, remaining);
}

async function getDriverInfo(driverId) {
  try {
    const driver = await prisma.user.findUnique({
      where: { id: driverId },
      include: {
        driverDetails: true,
        interiorImages: true,
        exteriorImages: true,
        insurenceDetail: true
      }
    });
    
    if (!driver) return null;
    
    const driverDetail = driver.driverDetails[0]; 
    const [completedRides, totalRides, canceledRides, acceptedRides] = await Promise.all([
      prisma.ride.count({
        where: {
          riderId: driverId,
          status: 'completed'
        }
      }),
      prisma.ride.count({
        where: {
          riderId: driverId
        }
      }),
      prisma.ride.count({
        where: {
          riderId: driverId,
          status: 'canceled'
        }
      }),
      prisma.ride.count({
        where: {
          riderId: driverId,
          status: 'accepted'
        }
      })
    ]);
    
    // Calculate success rate and acceptance rate
    const successRate = totalRides > 0 ? Math.round((completedRides / totalRides) * 100) : 0;
    const acceptanceRate = totalRides > 0 ? Math.round((acceptedRides / totalRides) * 100) : 0;
    
    return {
      id: driver.id,
      username: driver.username,
      email: driver.email,
      profileImage: driver.profileImage,
      phoneNumber: driver.phoneNumber,
      isVerified: driver.isVerified,
      createdAt: driver.createdAt,
      role: driver.role,
      vehicleDetails: driverDetail ? {
        vehicleNumber: driverDetail.vehicleNumber,
        vehicleModel: driverDetail.vehicleModel,
        vehicleType: driverDetail.vehicleType,
        licenseNumber: driverDetail.licenseNumber,
        licenseExpiry: driverDetail.licenseExpiry,
        isApproved: driverDetail.isApproved,
        address: driverDetail.address
      } : null,
      vehicleImages: {
        interior: driver.interiorImages.map(img => img.imageUrl),
        exterior: driver.exteriorImages.map(img => img.imageUrl)
      },
      insurance: driver.insurenceDetail[0] || null,
      statistics: {
        completedRides,
        totalRides,
        canceledRides,
        successRate,
        activeRides: 0 
      }
    };
  } catch (error) {
    console.error('Error fetching driver info:', error);
    return null;
  }
}

// Helper function to get complete customer info
async function getCustomerInfo(customerId) {
  try {
    const customer = await prisma.user.findUnique({
      where: { id: customerId },
      
    });
    
    if (!customer) return null;
    
    return {
      id: customer.id,
      username: customer.username,
      email: customer.email,
      profileImage: customer.profileImage,
      phoneNumber: customer.phoneNumber,
      isVerified: customer.isVerified,
      createdAt: customer.createdAt,
      role: customer.role,
    };
  } catch (error) {
    console.error('Error fetching customer info:', error);
    return null;
  }
}

// Helper function to get driver location with additional info
async function getDriverLocationInfo(driverId) {
  try {
    const db = await connectToMongo();
    const collection = db.collection('UserLocation');
    
    let driverLocation;
    try {
      const objectId = new ObjectId(driverId);
      driverLocation = await collection.findOne({ userId: objectId });
    } catch (error) {
      console.error("Error converting driverId to ObjectId:", error.message);
      driverLocation = await collection.findOne({ userId: driverId });
    }
    
    return driverLocation;
  } catch (error) {
    console.error('Error fetching driver location:', error);
    return null;
  }
}

export function initSocket(io) {
  io.use((socket, next) => {
    const secret = socket.handshake.headers.secret;
    if (secret !== process.env.SOCKET_SERVER_SECRET) {
      socket.emit('error', { message: 'Invalid secret' });
      return next(new Error('Invalid secret'));
    }

    socket.user = socket.handshake.query.userId || 'test-user-id';
    next();
  });

  io.on('connection', (socket) => {
    if (socket.user) {
      const userId = socket.user;
      socket.join(userId);
      console.log(`User ${userId} connected and joined room`);
    }

 
socket.on('ride:request', async (data) => {
  const { customerId, rideType, pickup, dropoff, recommendedFare, offeredFare, to, from } = data;
  console.log("🚀 ~ socket.on ~ data:", data);

  if (!pickup || !pickup.longitude || !pickup.latitude) {
    console.log("🚀 ~ socket.on ~ pickup:", pickup);
    socket.emit('ride:error', { message: 'Invalid pickup location' });
    return;
  }

  const db = await connectToMongo();
  const userLocationCollection = db.collection('UserLocation');

  const pickupPoint = {
    type: 'Point',
    coordinates: [parseFloat(pickup.longitude), parseFloat(pickup.latitude)],
  };

  const nearbyDriversLocations = await userLocationCollection
    .find({
      location: {
        $nearSphere: {
          $geometry: pickupPoint,
          $maxDistance: 100000,
        },
      },
    })
    .toArray();
  console.log("🚀 ~ socket.on ~ nearbyDriversLocations:", nearbyDriversLocations);

  const driverIds = nearbyDriversLocations.map(driver => driver.userId.toString());
  console.log("🚀 ~ initSocket ~ driverIds:", driverIds)

  const driversWithDetails = await prisma.user.findMany({
    where: {
      id: { in: driverIds },
      role: 'DRIVER',
      driverDetails: {
        some: {
          vehicleType: rideType, 
          isApproved: true, 
        },
      },
    },
    include: {
      driverDetails: true,
    },
  });
  console.log("🚀 ~ initSocket ~ driversWithDetails:", driversWithDetails)

  const nearbyDrivers = nearbyDriversLocations.filter(location =>
    driversWithDetails.some(driver => driver.id === location.userId.toString())
  );
  console.log("🚀 ~ initSocket ~ nearbyDrivers:", nearbyDrivers)

  if (nearbyDrivers.length === 0) {
    socket.emit('ride:error', { message: 'No drivers available with the requested vehicle type' });
    return;
  }

  const rideRequest = {
    customerId,
    pickup,
    dropoff,
    to,
    from,
    rideType,
    recommendedFare: parseFloat(recommendedFare),
    offeredFare: parseFloat(offeredFare),
    status: 'requested',
    createdAt: new Date(),
  };
  console.log("🚀 ~ initSocket ~ rideRequest:", rideRequest)

  pendingRides.set(customerId, rideRequest);
  console.log(pendingRides);

  setTimeout(async () => {
    const ride = pendingRides.get(customerId);
    if (ride && ride.status === 'requested') {
      pendingRides.delete(customerId);

      io.to(customerId).emit('ride:expired', {
        customerId,
        message: 'Ride request has expired due to no driver acceptance.',
      });

      for (const driver of nearbyDrivers) {
        io.to(driver.userId.toString()).emit('ride:expired', {
          customerId,
          message: 'Ride request has expired.',
        });
      }

      await notificationServices.sendNotification({
        title: 'Ride Request Expired',
        body: 'No drivers accepted your ride request within the time limit.',
        imageUrl: null,
        data: { type: 'RIDE_EXPIRED', customerId },
        recipient: customerId,
      });
    }
  }, RIDE_OFFER_TIMEOUT);

  const customer = await prisma.user.findUnique({
    where: { id: customerId },
    select: { username: true, email: true, profileImage: true },
  });

  for (const driver of nearbyDrivers) {
    const driverDistance = calculateDistance(
      driver.location.coordinates[1],
      driver.location.coordinates[0],
      parseFloat(pickup.latitude),
      parseFloat(pickup.longitude)
    );

    const driverArrivalETA = calculateETA(driverDistance);

    io.to(driver.userId.toString()).emit('ride:offer', {
      ...rideRequest,
      driverId: driver.userId.toString(),
      customer: customer
        ? {
            username: customer.username,
            email: customer.email,
            profileImage: customer.profileImage,
          }
        : null,
      timing: {
        offerExpiresIn: RIDE_OFFER_TIMEOUT,
        estimatedArrivalTime: driverArrivalETA,
        distanceToPickup: Math.round(driverDistance * 100) / 100,
      },
    });

    await notificationServices.sendNotification({
      title: 'New Ride Request',
      body: `A customer is requesting a ${rideType} ride. ${Math.round(driverArrivalETA / 60000)} min away.`,
      imageUrl: customer?.profileImage || null,
      data: { type: 'NEW_RIDE', customerId },
      recipient: driver.userId,
    });
  }
});
socket.on('ride:accept', async ({ driverId, customerId }) => {
  const ride = pendingRides.get(customerId);
  if (!ride) {
    socket.emit('ride:error', { message: 'Ride not found or already taken' });
    return;
  }

  if (!ride.acceptedDrivers) {
    ride.acceptedDrivers = [];
  }
  if (ride.acceptedDrivers.includes(driverId)) return;

  ride.acceptedDrivers.push(driverId);
  pendingRides.set(customerId, ride);

  const driver = await prisma.user.findUnique({
    where: { id: driverId },
    select: {
      id: true,
      username: true,
      email: true,
      profileImage: true,
      phoneNumber: true,
      isVerified: true,
      createdAt: true,
    },
  });

  const db = await connectToMongo();
  console.log("🚀 ~ MongoDB Database:", db.databaseName);
  const collection = db.collection('UserLocation');

  let driverLocation;
  try {
    const objectId = new ObjectId(driverId);
    console.log("🚀 ~ Querying UserLocation with driverId:", driverId, "as ObjectId:", objectId);
    driverLocation = await collection.findOne({ userId: objectId });
  } catch (error) {
    console.error("❌ Error converting driverId to ObjectId:", error.message);
    driverLocation = null;
  }
  console.log("🚀 ~ Driver location result:", driverLocation);

  let driverArrivalETA = DRIVER_ARRIVAL_ESTIMATE;
  let distanceToPickup = null;

  if (
    driverLocation &&
    driverLocation.location &&
    driverLocation.location.coordinates &&
    ride.pickup &&
    ride.pickup.latitude &&
    ride.pickup.longitude
  ) {
    const driverLat = driverLocation.location.coordinates[1];
    const driverLng = driverLocation.location.coordinates[0];
    const pickupLat = parseFloat(ride.pickup.latitude);
    const pickupLng = parseFloat(ride.pickup.longitude);

    console.log("🚀 ~ Driver coords:", { lat: driverLat, lng: driverLng });
    console.log("🚀 ~ Pickup coords:", { lat: pickupLat, lng: pickupLng });

    if (!isNaN(driverLat) && !isNaN(driverLng) && !isNaN(pickupLat) && !isNaN(pickupLng)) {
      distanceToPickup = calculateDistance(driverLat, driverLng, pickupLat, pickupLng);
      driverArrivalETA = calculateETA(distanceToPickup);
      console.log("🚀 ~ Calculated distance:", distanceToPickup, "km");
      console.log("🚀 ~ Calculated ETA:", Math.round(driverArrivalETA / 60000), "minutes");
    } else {
      console.log("❌ Invalid coordinates found");
    }
  } else {
    console.log("❌ Missing driver location or pickup data");
    if (!driverLocation) console.log("❌ Driver location not found in database for userId:", driverId);
    if (!ride.pickup) console.log("❌ Pickup location missing from ride");
  }

  io.to(customerId).emit('ride:new-offer', {
    driverId,
    rideType: ride.rideType,
    offeredFare: ride.offeredFare,
    driver: {
      id: driver.id,
      username: driver.username,
      email: driver.email,
      profileImage: driver.profileImage,
      phoneNumber: driver.phoneNumber,
      isVerified: driver.isVerified,
      joinAt: driver.createdAt,
    },
    timing: {
      estimatedArrivalTime: driverArrivalETA,
      distanceToPickup: distanceToPickup ? Math.round(distanceToPickup * 100) / 100 : null,
      offerRemainingTime: getRideOfferRemainingTime(ride.createdAt),
    },
  });

  await notificationServices.sendNotification({
    title: "Driver Accepted Ride",
    body: `${driver.username} has accepted your ride request. ${Math.round(driverArrivalETA / 60000)} min away.`,
    imageUrl: driver.profileImage || null,
    data: { type: "RIDE_ACCEPTED", driverId },
    recipient: customerId,
  });
});

    socket.on('ride:confirm-driver', async ({ customerId, driverId }) => {
      const ride = pendingRides.get(customerId);
      if (!ride) return socket.emit('ride:error', { message: 'Ride not found' });

      const rideId = await createRideInMongo(ride, driverId);

      let tripETA = null;
      let driverToPickupETA = null;
      let driverToDestinationETA = null;
      
      if (ride.pickup && ride.dropoff) {
        const tripDistance = calculateDistance(
          parseFloat(ride.pickup.latitude),
          parseFloat(ride.pickup.longitude),
          parseFloat(ride.dropoff.latitude),
          parseFloat(ride.dropoff.longitude)
        );
        tripETA = calculateETA(tripDistance);
        
        // Calculate driver's time to pickup and total time to destination
        const driverLocationData = await getDriverLocationInfo(driverId);
        if (driverLocationData && driverLocationData.location && ride.pickup) {
          const driverLat = driverLocationData.location.coordinates[1];
          const driverLng = driverLocationData.location.coordinates[0];
          
          const driverToPickupDistance = calculateDistance(
            driverLat,
            driverLng,
            parseFloat(ride.pickup.latitude),
            parseFloat(ride.pickup.longitude)
          );
          driverToPickupETA = calculateETA(driverToPickupDistance);
          
          // Total time for driver to reach destination (pickup + trip)
          driverToDestinationETA = driverToPickupETA + tripETA;
        }
      }

      const [customer, driver] = await Promise.all([
        getCustomerInfo(customerId),
        getDriverInfo(driverId)
      ]);

      activeRides.set(rideId.toString(), {
        rideId: rideId.toString(),
        customerId,
        driverId,
        status: 'accepted',
        pickup: ride.pickup,
        dropoff: ride.dropoff,
        confirmedAt: new Date(),
        estimatedTripDuration: tripETA,
        driverToPickupETA,
        driverToDestinationETA
      });

      io.to(driverId).emit('ride:confirmed', {
        rideId: rideId.toString(),
        customerId,
        customer: customer,
        driver: driver,
        ride: {
          pickup: ride.pickup,
          dropoff: ride.dropoff,
          to: ride.to,
          from: ride.from,
          rideType: ride.rideType,
          recommendedFare: ride.recommendedFare,
          offeredFare: ride.offeredFare,
          createdAt: ride.createdAt
        },
        timing: {
          estimatedTripDuration: tripETA,
          driverToPickup: driverToPickupETA,
          driverToDestination: driverToDestinationETA
        }
      });
      
      io.to(customerId).emit('ride:confirmed-customer', {
        rideId: rideId.toString(),
        driverId,
        driver: driver,
        customer: customer,
        ride: {
          pickup: ride.pickup,
          dropoff: ride.dropoff,
          to: ride.to,
          from: ride.from,
          rideType: ride.rideType,
          recommendedFare: ride.recommendedFare,
          offeredFare: ride.offeredFare,
          createdAt: ride.createdAt
        },
        timing: {
          estimatedTripDuration: tripETA,
          driverToPickup: driverToPickupETA,
          driverToDestination: driverToDestinationETA
        }
      });
      await notificationServices.sendNotification({
        title: "Ride Confirmed",
        body: "The customer has confirmed you for their ride.",
        imageUrl: null,
        data: { type: "RIDE_CONFIRMED", rideId },
        recipient: driverId
      });

      const rejectedDrivers = (ride.acceptedDrivers || []).filter(id => id !== driverId);
      for (const rejectId of rejectedDrivers) {
        io.to(rejectId).emit('ride:rejected', { customerId });
        await notificationServices.sendNotification({
          title: "Ride Offer Declined",
          body: "The customer has chosen another driver.",
          imageUrl: null,
          data: { type: "RIDE_REJECTED", customerId },
          recipient: rejectId
        });
      }

      pendingRides.delete(customerId);
    });

    socket.on('ride:fare-increase', ({ customerId, newFare }) => {
      const ride = pendingRides.get(customerId);
      if (!ride) return socket.emit('ride:error', { message: 'Ride not found.' });

      ride.offeredFare = newFare;
      pendingRides.set(customerId, ride);

      io.emit('ride:updated-fare', {
        customerId,
        newFare,
        rideType: ride.rideType,
        pickup: ride.pickup,
        dropoff: ride.dropoff,
        timing: {
          offerRemainingTime: getRideOfferRemainingTime(ride.createdAt)
        }
      });
    });
    socket.on('ride:counter-offer', async ({ driverId, customerId, counterFare, message }) => {
      try {
        const ride = pendingRides.get(customerId);
        if (!ride) {
          return socket.emit('ride:error', { 
            message: 'Ride not found.',
            code: 'RIDE_NOT_FOUND'
          });
        }

        const [driver, customer] = await Promise.all([
          getDriverInfo(driverId),
          getCustomerInfo(customerId)
        ]);

        const driverLocationData = await getDriverLocationInfo(driverId);
        
        let driverArrivalETA = DRIVER_ARRIVAL_ESTIMATE;
        let distanceToPickup = null;
        let driverCurrentLocation = null;
        
        if (driverLocationData && driverLocationData.location && ride.pickup) {
          const driverLat = driverLocationData.location.coordinates[1];
          const driverLng = driverLocationData.location.coordinates[0];
          
          driverCurrentLocation = {
            latitude: driverLat,
            longitude: driverLng,
            address: driverLocationData.address || '',
            lastUpdated: driverLocationData.updatedAt
          };
          
          distanceToPickup = calculateDistance(
            driverLat, 
            driverLng,
            parseFloat(ride.pickup.latitude),
            parseFloat(ride.pickup.longitude)
          );
          driverArrivalETA = calculateETA(distanceToPickup);
        }

        const counterOfferData = {
          rideRequestId: ride.id,
          customerId,
          driverId,
          rideType: ride.rideType,
          pickup: ride.pickup,
          dropoff: ride.dropoff,
          to: ride.to,
          from: ride.from,
          originalFare: parseFloat(ride.offeredFare),
          counterFare: parseFloat(counterFare),
          fareDifference: parseFloat(counterFare) -parseFloat(ride.offeredFare) ,
          message: message || '',
          customer: customer,
          driver: driver,
          location: {
            driverCurrent: driverCurrentLocation,
            pickup: ride.pickup,
            dropoff: ride.dropoff,
            distanceToPickup: distanceToPickup ? Math.round(distanceToPickup * 100) / 100 : null
          },
          timing: {
            counterOfferedAt: new Date(),
            offerRemainingTime: getRideOfferRemainingTime(ride.createdAt),
            offerRemainingMinutes: Math.round(getRideOfferRemainingTime(ride.createdAt) / 60000),
            estimatedArrivalTime: driverArrivalETA,
            estimatedArrivalMinutes: Math.round(driverArrivalETA / 60000)
          }
        };

        io.to(customerId).emit('ride:counter-offer', counterOfferData);

        // Confirm to driver
        socket.emit('ride:counter-offer-sent', {
          ...counterOfferData,
          message: 'Counter offer sent to customer'
        });

        await notificationServices.sendNotification({
          title: "Driver Counter Offer",
          body: `${driver.username} has proposed a fare of ${counterFare}`,
          imageUrl: driver.profileImage || null,
          data: { 
            type: "RIDE_COUNTER", 
            driverId, 
            counterFare: parseFloat(counterFare),
            rideRequestId: ride.id
          },
          recipient: customerId
        });

      } catch (error) {
        console.error('Error processing counter offer:', error);
        socket.emit('ride:error', { 
          message: 'Failed to send counter offer',
          code: 'COUNTER_OFFER_ERROR',
          error: error.message
        });
      }
    });

    socket.on('ride:start', async ({ rideId, driverId }) => {
      try {
        const ride = activeRides.get(rideId);
        if (!ride || ride.driverId !== driverId) {
          return socket.emit('ride:error', { 
            message: 'Ride not found or unauthorized',
            code: 'RIDE_NOT_FOUND_OR_UNAUTHORIZED'
          });
        }

        await prisma.ride.update({
          where: { id: rideId },
          data: { 
            status: 'accepted',
            startedAt: new Date()
          }
        });

        ride.status = 'started';
        ride.startedAt = new Date();
        activeRides.set(rideId, ride);

        const [driver, customer] = await Promise.all([
          getDriverInfo(ride.driverId),
          getCustomerInfo(ride.customerId)
        ]);

        let remainingTripTime = ride.estimatedTripDuration;
        if (ride.confirmedAt) {
          const elapsedSinceConfirm = Date.now() - new Date(ride.confirmedAt).getTime();
          remainingTripTime = Math.max(0, (ride.estimatedTripDuration || DRIVER_ARRIVAL_ESTIMATE) - elapsedSinceConfirm);
        }

        const rideStartData = {
          rideId,
          customerId: ride.customerId,
          driverId: ride.driverId,
          status: 'started',
          rideType: ride.rideType,
          pickup: ride.pickup,
          dropoff: ride.dropoff,
          to: ride.to,
          from: ride.from,
          finalFare: parseFloat(ride.offeredFare),
          customer: customer,
          driver: driver,
          location: {
            pickup: ride.pickup,
            dropoff: ride.dropoff,
            tripDistance: ride.location?.tripDistance
          },
          timing: {
            confirmedAt: ride.confirmedAt,
            startedAt: ride.startedAt,
            estimatedTripTime: remainingTripTime,
            estimatedTripMinutes: remainingTripTime ? Math.round(remainingTripTime / 60000) : null,
            timeSinceConfirmed: ride.confirmedAt ? Date.now() - new Date(ride.confirmedAt).getTime() : null
          },
          participants: {
            customer: customer,
            driver: driver
          }
        };

        // Emit to customer
        io.to(ride.customerId).emit('ride:started', rideStartData);

        // Emit to driver
        socket.emit('ride:start-success', rideStartData);

        await notificationServices.sendNotification({
          title: "Ride Started",
          body: "Your driver has started the trip.",
          imageUrl: driver?.profileImage || null,
          data: { 
            type: "RIDE_STARTED", 
            rideId,
            driverName: driver?.username,
            estimatedTime: remainingTripTime ? Math.round(remainingTripTime / 60000) : null
          },
          recipient: ride.customerId
        });

      } catch (error) {
        console.error('Error starting ride:', error);
        socket.emit('ride:error', { 
          message: 'Failed to start ride',
          code: 'START_RIDE_ERROR',
          error: error.message
        });
      }
    });

    socket.on('driver:location-update', async ({ driverId, rideId, location }) => {
      try {
        const { latitude, longitude, heading, speed, accuracy, timestamp } = location;
        
        if (!latitude || !longitude) {
          return socket.emit('ride:error', { 
            message: 'Invalid location data',
            code: 'INVALID_LOCATION'
          });
        }

        const ride = activeRides.get(rideId);
        if (!ride || ride.driverId !== driverId) {
          return socket.emit('ride:error', { 
            message: 'Ride not found or unauthorized',
            code: 'RIDE_NOT_FOUND_OR_UNAUTHORIZED'
          });
        }

        const currentLocation = {
          latitude: parseFloat(latitude),
          longitude: parseFloat(longitude),
          heading: heading || 0,
          speed: speed || 0,
          accuracy: accuracy || null,
          timestamp: timestamp ? new Date(timestamp) : new Date()
        };

        // Store driver location in memory
        driverLocations.set(driverId, {
          rideId,
          ...currentLocation
        });

        // Update database
        const db = await connectToMongo();
        const collection = db.collection('UserLocation');
        
        await collection.updateOne(
          { userId: driverId },
          {
            $set: {
              location: {
                type: 'Point',
                coordinates: [currentLocation.longitude, currentLocation.latitude]
              },
              heading: currentLocation.heading,
              speed: currentLocation.speed,
              accuracy: currentLocation.accuracy,
              updatedAt: currentLocation.timestamp
            }
          },
          { upsert: true }
        );

        const [driver, customer] = await Promise.all([
          getDriverInfo(driverId),
          getCustomerInfo(ride.customerId)
        ]);

        let timingInfo = {};
        
        if (ride.status === 'started' && ride.dropoff) {
          // Calculate time to destination
          const distanceToDestination = calculateDistance(
            currentLocation.latitude,
            currentLocation.longitude,
            parseFloat(ride.dropoff.latitude),
            parseFloat(ride.dropoff.longitude)
          );
          const effectiveSpeed = Math.max(currentLocation.speed || AVERAGE_SPEED_KMH, 20);
          const timeToDestination = calculateETA(distanceToDestination, effectiveSpeed);
          
          timingInfo = {
            estimatedTimeToDestination: timeToDestination,
            estimatedMinutesToDestination: Math.round(timeToDestination / 60000),
            distanceToDestination: Math.round(distanceToDestination * 100) / 100,
            timeSinceStarted: ride.startedAt ? Date.now() - new Date(ride.startedAt).getTime() : null
          };
        } else if (ride.status === 'confirmed' && ride.pickup) {
          // Calculate time to pickup
          const distanceToPickup = calculateDistance(
            currentLocation.latitude,
            currentLocation.longitude,
            parseFloat(ride.pickup.latitude),
            parseFloat(ride.pickup.longitude)
          );
          const effectiveSpeed = Math.max(currentLocation.speed || AVERAGE_SPEED_KMH, 20);
          const timeToPickup = calculateETA(distanceToPickup, effectiveSpeed);
          
          timingInfo = {
            estimatedTimeToPickup: timeToPickup,
            estimatedMinutesToPickup: Math.round(timeToPickup / 60000),
            distanceToPickup: Math.round(distanceToPickup * 100) / 100,
            timeSinceConfirmed: ride.confirmedAt ? Date.now() - new Date(ride.confirmedAt).getTime() : null
          };
        }

        const locationUpdateData = {
          rideId,
          customerId: ride.customerId,
          driverId,
          status: ride.status,
          driver: driver,
          customer: customer,
          location: {
            current: currentLocation,
            pickup: ride.pickup,
            dropoff: ride.dropoff
          },
          timing: timingInfo,
          metadata: {
            locationAccuracy: currentLocation.accuracy,
            isMoving: (currentLocation.speed || 0) > 2,
            lastUpdated: currentLocation.timestamp
          }
        };

        // Emit to customer
        io.to(ride.customerId).emit('driver:location', locationUpdateData);

        // Confirm to driver
        socket.emit('driver:location-updated', {
          rideId,
          status: 'location_updated',
          timing: timingInfo,
          accuracy: currentLocation.accuracy
        });

      } catch (error) {
        console.error('Error updating driver location:', error);
        socket.emit('ride:error', { 
          message: 'Failed to update location',
          code: 'LOCATION_UPDATE_ERROR',
          error: error.message
        });
      }
    });

    socket.on('ride:complete', async ({ rideId, driverId, finalFare, distanceKm, duration }) => {
      try {
        const ride = activeRides.get(rideId);
        if (!ride || ride.driverId !== driverId) {
          return socket.emit('ride:error', { 
            message: 'Ride not found or unauthorized',
            code: 'RIDE_NOT_FOUND_OR_UNAUTHORIZED'
          });
        }

        const completedAt = new Date();
        const updatedRide = await prisma.ride.update({
          where: { id: rideId },
          data: { 
            status: 'completed',
            completedAt: completedAt,
            distanceKm: distanceKm ? parseFloat(distanceKm) : null,
           offeredFare: parseFloat(finalFare || ride.offeredFare)

          }
        });

        const [driver, customer] = await Promise.all([
          getDriverInfo(driverId),
          getCustomerInfo(ride.customerId)
        ]);

        const totalTripDuration = ride.startedAt ? completedAt.getTime() - new Date(ride.startedAt).getTime() : null;
        const totalRideDuration = ride.confirmedAt ? completedAt.getTime() - new Date(ride.confirmedAt).getTime() : null;

        const rideCompletionData = {
          rideId,
          customerId: ride.customerId,
          driverId,
          status: 'completed',
          rideType: ride.rideType,
          pickup: ride.pickup,
          dropoff: ride.dropoff,
          to: ride.to,
          from: ride.from,
          originalFare: ride.offeredFare,
          finalFare: parseFloat(finalFare || ride.offeredFare),
          distanceKm: distanceKm ? parseFloat(distanceKm) : ride.location?.tripDistance,
          customer: customer,
          driver: driver,
          location: {
            pickup: ride.pickup,
            dropoff: ride.dropoff,
            totalDistance: distanceKm ? parseFloat(distanceKm) : ride.location?.tripDistance
          },
          timing: {
            confirmedAt: ride.confirmedAt,
            startedAt: ride.startedAt,
            completedAt: completedAt,
            totalTripDuration: totalTripDuration,
            totalTripMinutes: totalTripDuration ? Math.round(totalTripDuration / 60000) : null,
            totalRideDuration: totalRideDuration,
            totalRideMinutes: totalRideDuration ? Math.round(totalRideDuration / 60000) : null,
            waitingTime: ride.startedAt && ride.confirmedAt ? 
              new Date(ride.startedAt).getTime() - new Date(ride.confirmedAt).getTime() : null
          },
          participants: {
            customer: customer,
            driver: driver
          },
          summary: {
            rideType: ride.rideType,
            distance: distanceKm ? `${parseFloat(distanceKm).toFixed(2)} km` : 'N/A',
            duration: totalTripDuration ? `${Math.round(totalTripDuration / 60000)} min` : 'N/A',
            fare: `${parseFloat(finalFare || ride.offeredFare)}`,
            rating: null // To be updated after rating
          }
        };

        // Clean up
        activeRides.delete(rideId);
        driverLocations.delete(driverId);

        // Emit to both parties
        io.to(ride.customerId).emit('ride:completed', rideCompletionData);
        io.to(driverId).emit('ride:completed', rideCompletionData);

        await notificationServices.sendNotification({
          title: "Ride Completed",
          body: "Your ride has been completed successfully!",
          imageUrl: driver?.profileImage || null,
          data: { 
            type: "RIDE_COMPLETED", 
            rideId,
            finalFare: finalFare || ride.offeredFare,
            driverName: driver?.username,
            duration: totalTripDuration ? Math.round(totalTripDuration / 60000) : null
          },
          recipient: ride.customerId
        });

      } catch (error) {
        console.error('Error completing ride:', error);
        socket.emit('ride:error', { 
          message: 'Failed to complete ride',
          code: 'RIDE_COMPLETION_ERROR',
          error: error.message
        });
      }
    });

    socket.on('ride:cancel', async ({ rideId, userId, reason, cancelType }) => {
      try {
        const ride = activeRides.get(rideId);
        if (!ride) {
          return socket.emit('ride:error', { 
            message: 'Ride not found',
            code: 'RIDE_NOT_FOUND'
          });
        }

        if (userId !== ride.customerId && userId !== ride.driverId) {
          return socket.emit('ride:error', { 
            message: 'Unauthorized to cancel this ride',
            code: 'UNAUTHORIZED_CANCEL'
          });
        }

        const canceledAt = new Date();
        await prisma.ride.update({
          where: { id: rideId },
          data: { 
            status: 'canceled',
            canceledAt: canceledAt
          }
        });

        await prisma.rideIssues.create({
          data: {
            customerId: ride.customerId,
            driverid: ride.driverId,
            reason: reason || 'Ride canceled',
            message: `Ride was canceled by ${userId === ride.customerId ? 'customer' : 'driver'}`
          }
        });

        const [driver, customer] = await Promise.all([
          getDriverInfo(ride.driverId),
          getCustomerInfo(ride.customerId)
        ]);

        const canceledBy = userId === ride.customerId ? 'customer' : 'driver';
        const rideDuration = ride.confirmedAt ? canceledAt.getTime() - new Date(ride.confirmedAt).getTime() : 0;
        const tripDuration = ride.startedAt ? canceledAt.getTime() - new Date(ride.startedAt).getTime() : 0;

        const rideCancellationData = {
          rideId,
          customerId: ride.customerId,
          driverId: ride.driverId,
          status: 'canceled',
          canceledBy,
          canceledByUser: userId === ride.customerId ? customer : driver,
          reason: reason || 'No reason provided',
          cancelType: cancelType || 'standard',
          rideType: ride.rideType,
          pickup: ride.pickup,
          dropoff: ride.dropoff,
          to: ride.to,
          from: ride.from,
          offeredFare: ride.offeredFare,
          customer: customer,
          driver: driver,
          location: {
            pickup: ride.pickup,
            dropoff: ride.dropoff
          },
          timing: {
            confirmedAt: ride.confirmedAt,
            startedAt: ride.startedAt,
            canceledAt: canceledAt,
            rideDurationBeforeCancel: rideDuration,
            rideDurationMinutes: Math.round(rideDuration / 60000),
            tripDurationBeforeCancel: tripDuration,
            tripDurationMinutes: Math.round(tripDuration / 60000),
            wasStarted: !!ride.startedAt
          },
          participants: {
            customer: customer,
            driver: driver,
            canceledBy: userId === ride.customerId ? customer : driver
          }
        };

        activeRides.delete(rideId);
        driverLocations.delete(ride.driverId);
        
        io.to(ride.customerId).emit('ride:canceled', rideCancellationData);
        io.to(ride.driverId).emit('ride:canceled', rideCancellationData);

        const otherParty = userId === ride.customerId ? ride.driverId : ride.customerId;
        const otherPartyInfo = userId === ride.customerId ? driver : customer;
        
        await notificationServices.sendNotification({
          title: "Ride Canceled",
          body: `The ${canceledBy} has canceled the ride. Reason: ${reason || 'No reason provided'}`,
          imageUrl: otherPartyInfo?.profileImage || null,
          data: { 
            type: "RIDE_CANCELED", 
            rideId,
            canceledBy,
            reason: reason,
            canceledByName: userId === ride.customerId ? customer?.username : driver?.username
          },
          recipient: otherParty
        });

      } catch (error) {
        console.error('Error canceling ride:', error);
        socket.emit('ride:error', { 
          message: 'Failed to cancel ride',
          code: 'RIDE_CANCEL_ERROR',
          error: error.message
        });
      }
    });

    socket.on('ride:request-location', async ({ rideId, customerId }) => {
      try {
        const ride = activeRides.get(rideId);
        if (!ride || ride.customerId !== customerId) {
          return socket.emit('ride:error', { 
            message: 'Ride not found or unauthorized',
            code: 'RIDE_NOT_FOUND_OR_UNAUTHORIZED'
          });
        }

        const [driver, customer] = await Promise.all([
          getDriverInfo(ride.driverId),
          getCustomerInfo(customerId)
        ]);

        const driverLocation = driverLocations.get(ride.driverId);
        if (driverLocation) {
          let timingInfo = {};
          
          if (ride.status === 'started' && ride.dropoff) {
            const distanceToDestination = calculateDistance(
              driverLocation.latitude,
              driverLocation.longitude,
              parseFloat(ride.dropoff.latitude),
              parseFloat(ride.dropoff.longitude)
            );
            timingInfo = {
              estimatedTimeToDestination: calculateETA(distanceToDestination),
              estimatedMinutesToDestination: Math.round(calculateETA(distanceToDestination) / 60000),
              distanceToDestination: Math.round(distanceToDestination * 100) / 100
            };
          } else if (ride.status === 'confirmed' && ride.pickup) {
            const distanceToPickup = calculateDistance(
              driverLocation.latitude,
              driverLocation.longitude,
              parseFloat(ride.pickup.latitude),
              parseFloat(ride.pickup.longitude)
            );
            timingInfo = {
              estimatedTimeToPickup: calculateETA(distanceToPickup),
              estimatedMinutesToPickup: Math.round(calculateETA(distanceToPickup) / 60000),
              distanceToPickup: Math.round(distanceToPickup * 100) / 100
            };
          }
          
          socket.emit('driver:location', {
            rideId,
            customerId,
            driverId: ride.driverId,
            status: ride.status,
            driver: driver,
            customer: customer,
            location: {
              current: {
                latitude: driverLocation.latitude,
                longitude: driverLocation.longitude,
                heading: driverLocation.heading,
                speed: driverLocation.speed
              },
              pickup: ride.pickup,
              dropoff: ride.dropoff
            },
            timing: timingInfo,
            timestamp: driverLocation.timestamp,
            metadata: {
              requestedAt: new Date(),
              lastLocationUpdate: driverLocation.timestamp
            }
          });
        } else {
          socket.emit('ride:error', { 
            message: 'Driver location not available',
            code: 'DRIVER_LOCATION_UNAVAILABLE',
            rideId,
            driverId: ride.driverId
          });
        }

      } catch (error) {
        console.error('Error requesting location:', error);
        socket.emit('ride:error', { 
          message: 'Failed to get driver location',
          code: 'LOCATION_REQUEST_ERROR',
          error: error.message
        });
      }
    });

    socket.on('driver:arrived-pickup', async ({ rideId, driverId, arrivalLocation }) => {
      try {
        const ride = activeRides.get(rideId);
        if (!ride || ride.driverId !== driverId) {
          return socket.emit('ride:error', { 
            message: 'Ride not found or unauthorized',
            code: 'RIDE_NOT_FOUND_OR_UNAUTHORIZED'
          });
        }

        const [driver, customer] = await Promise.all([
          getDriverInfo(driverId),
          getCustomerInfo(ride.customerId)
        ]);

        const arrivedAt = new Date();
        ride.arrivedAt = arrivedAt;
        ride.arrivalLocation = arrivalLocation;
        activeRides.set(rideId, ride);

        const arrivalData = {
          rideId,
          customerId: ride.customerId,
          driverId,
          status: 'driver_arrived',
          driver: driver,
          customer: customer,
          location: {
            pickup: ride.pickup,
            driverArrival: arrivalLocation || null,
            dropoff: ride.dropoff
          },
          timing: {
            arrivedAt: arrivedAt,
            confirmedAt: ride.confirmedAt,
            timeToArrive: ride.confirmedAt ? arrivedAt.getTime() - new Date(ride.confirmedAt).getTime() : null,
            timeToArriveMinutes: ride.confirmedAt ? Math.round((arrivedAt.getTime() - new Date(ride.confirmedAt).getTime()) / 60000) : null,
            readyToStart: true
          },
          participants: {
            customer: customer,
            driver: driver
          },
          message: 'Your driver has arrived at the pickup location!'
        };

        // Emit to customer
        io.to(ride.customerId).emit('driver:arrived', arrivalData);

        // Confirm to driver
        socket.emit('driver:arrival-confirmed', {
          rideId,
          status: 'arrival_confirmed',
          arrivedAt: arrivedAt,
          customerName: customer?.username
        });

        await notificationServices.sendNotification({
          title: "Driver Arrived",
          body: `${driver.username} has arrived at the pickup location.`,
          imageUrl: driver?.profileImage || null,
          data: { 
            type: "DRIVER_ARRIVED", 
            rideId,
            driverId,
            driverName: driver?.username,
            arrivedAt: arrivedAt.toISOString()
          },
          recipient: ride.customerId
        });

      } catch (error) {
        console.error('Error notifying driver arrival:', error);
        socket.emit('ride:error', { 
          message: 'Failed to notify arrival',
          code: 'ARRIVAL_NOTIFICATION_ERROR',
          error: error.message
        });
      }
    });

    socket.on('ride:get-active', async ({ userId }) => {
      try {
        for (const [rideId, ride] of activeRides.entries()) {
          if (ride.customerId === userId || ride.driverId === userId) {
            const [driver, customer] = await Promise.all([
              getDriverInfo(ride.driverId),
              getCustomerInfo(ride.customerId)
            ]);

            let timingInfo = {};
            
            if (ride.status === 'confirmed') {
              if (ride.confirmedAt) {
                timingInfo.timeSinceConfirmed = Date.now() - new Date(ride.confirmedAt).getTime();
                timingInfo.timeSinceConfirmedMinutes = Math.round(timingInfo.timeSinceConfirmed / 60000);
              }
              
              const driverLocation = driverLocations.get(ride.driverId);
              if (driverLocation && ride.pickup) {
                const distanceToPickup = calculateDistance(
                  driverLocation.latitude,
                  driverLocation.longitude,
                  parseFloat(ride.pickup.latitude),
                  parseFloat(ride.pickup.longitude)
                );
                timingInfo.estimatedTimeToPickup = calculateETA(distanceToPickup);
                timingInfo.estimatedMinutesToPickup = Math.round(calculateETA(distanceToPickup) / 60000);
                timingInfo.distanceToPickup = Math.round(distanceToPickup * 100) / 100;
              }
            } else if (ride.status === 'started') {
              if (ride.startedAt) {
                timingInfo.timeSinceStarted = Date.now() - new Date(ride.startedAt).getTime();
                timingInfo.timeSinceStartedMinutes = Math.round(timingInfo.timeSinceStarted / 60000);
              }
              
              const driverLocation = driverLocations.get(ride.driverId);
              if (driverLocation && ride.dropoff) {
                const distanceToDestination = calculateDistance(
                  driverLocation.latitude,
                  driverLocation.longitude,
                  parseFloat(ride.dropoff.latitude),
                  parseFloat(ride.dropoff.longitude)
                );
                timingInfo.estimatedTimeToDestination = calculateETA(distanceToDestination);
                timingInfo.estimatedMinutesToDestination = Math.round(calculateETA(distanceToDestination) / 60000);
                timingInfo.distanceToDestination = Math.round(distanceToDestination * 100) / 100;
              }
            }

            const activeRideData = {
              rideId,
              customerId: ride.customerId,
              driverId: ride.driverId,
              status: ride.status,
              rideType: ride.rideType,
              pickup: ride.pickup,
              dropoff: ride.dropoff,
              to: ride.to,
              from: ride.from,
              offeredFare: ride.offeredFare,
              finalFare: ride.finalFare || ride.offeredFare,
              customer: customer,
              driver: driver,
              location: {
                pickup: ride.pickup,
                dropoff: ride.dropoff,
                driverCurrent: driverLocations.get(ride.driverId) ? {
                  latitude: driverLocations.get(ride.driverId).latitude,
                  longitude: driverLocations.get(ride.driverId).longitude,
                  heading: driverLocations.get(ride.driverId).heading,
                  speed: driverLocations.get(ride.driverId).speed,
                  timestamp: driverLocations.get(ride.driverId).timestamp
                } : null
              },
              timing: timingInfo,
              participants: {
                customer: customer,
                driver: driver
              },
              metadata: {
                userRole: userId === ride.customerId ? 'customer' : 'driver',
              }
            };
            
            socket.emit('ride:active', activeRideData);
            return;
          }
        }
        
        socket.emit('ride:no-active', { 
          message: 'No active ride found',
          userId,
          searchedAt: new Date()
        });

      } catch (error) {
        console.error('Error getting active ride:', error);
        socket.emit('ride:error', { 
          message: 'Failed to get active ride',
          code: 'GET_ACTIVE_RIDE_ERROR',
          error: error.message
        });
      }
    });

    socket.on('ride:accept-counter-offer', async ({ customerId, driverId, rideRequestId, acceptedFare }) => {
      try {
        const ride = pendingRides.get(customerId);
        if (!ride || ride.id !== rideRequestId) {
          return socket.emit('ride:error', { 
            message: 'Ride not found',
            code: 'RIDE_NOT_FOUND'
          });
        }

        // Update the ride fare
        ride.offeredFare = parseFloat(acceptedFare);
        ride.counterOfferAccepted = true;
        ride.counterOfferAcceptedAt = new Date();
        pendingRides.set(customerId, ride);

        const [driver, customer] = await Promise.all([
          getDriverInfo(driverId),
          getCustomerInfo(customerId)
        ]);

        const counterOfferAcceptanceData = {
          rideRequestId,
          customerId,
          driverId,
          status: 'counter_offer_accepted',
          acceptedFare: parseFloat(acceptedFare),
          customer: customer,
          driver: driver,
          acceptedAt: new Date(),
          message: 'Counter offer accepted successfully'
        };

        // Notify driver
        io.to(driverId).emit('ride:counter-offer-accepted', counterOfferAcceptanceData);

        // Confirm to customer
        socket.emit('ride:counter-offer-acceptance-confirmed', counterOfferAcceptanceData);

        await notificationServices.sendNotification({
          title: "Counter Offer Accepted",
          body: `${customer.username} accepted your fare of ${acceptedFare}`,
          imageUrl: customer?.profileImage || null,
          data: { 
            type: "COUNTER_OFFER_ACCEPTED", 
            customerId,
            rideRequestId,
            acceptedFare: parseFloat(acceptedFare)
          },
          recipient: driverId
        });

      } catch (error) {
        console.error('Error accepting counter offer:', error);
        socket.emit('ride:error', { 
          message: 'Failed to accept counter offer',
          code: 'COUNTER_OFFER_ACCEPT_ERROR',
          error: error.message
        });
      }
    });

    socket.on('disconnect', () => {
      console.log('Disconnected:', socket.id);
      if (socket.user) {
        driverLocations.delete(socket.user);
        
        const pendingRide = pendingRides.get(socket.user);
        if (pendingRide) {
          console.log(`Cleaning up pending ride for disconnected user: ${socket.user}`);
        }
        
        console.log(`User ${socket.user} disconnected and cleaned up`);
      }
    });
  });
}