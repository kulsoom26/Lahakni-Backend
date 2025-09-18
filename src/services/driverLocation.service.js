import { ObjectId } from "mongodb";
import { connectToMongo } from "../utils/mongo.js";

export async function updateDriverLocation(userId, latitude, longitude) {
  const db = await connectToMongo();
  const collection = db.collection("UserLocation");

  return await collection.updateOne(
    { userId: new ObjectId(userId) },
    {
      $set: {
        location: {
          type: "Point",
          coordinates: [parseFloat(longitude), parseFloat(latitude)]
        },
        updatedAt: new Date()
      }
    },
    { upsert: true }
  );
}
export async function createRideInMongo(ride, driverId) {
  const db = await connectToMongo();
  const collection = db.collection("Ride"); 

  const result = await collection.insertOne({
    status: "accepted",
    rideType: ride.rideType,
    from: ride.from,
    to: ride.to,
    customerId: ride.customerId,
    riderId: driverId,
    pickupLocation: {
      type: "Point",
      coordinates: [
        parseFloat(ride.pickup.longitude),
        parseFloat(ride.pickup.latitude)
      ],
    },
    dropoffLocation: {
      type: "Point",
      coordinates: [
        parseFloat(ride.dropoff.longitude),
        parseFloat(ride.dropoff.latitude)
      ],
    },
    recommendedFare: ride.recommendedFare,
    offeredFare: ride.offeredFare,
    acceptedAt: new Date(),
    createdAt: new Date()
  });

  return result.insertedId;
}