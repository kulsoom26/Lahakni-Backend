import { PrismaClient } from "@prisma/client";
import createError from "http-errors";
import { getDistanceInKm } from "../utils/distanceDifference.js";
import { getDistanceInMiles } from "../utils/distanceDifference.js";
const prisma = new PrismaClient();

const farePerKm ={
    Ride : 200,
    Comfort:400,
    Moto:100
}

const rideServices = {
    async suggestedFare(data) {
        const { latitudeFrom, longitudeFrom, latitudeTo, longitudeTo } = data;
        console.log("🚀 ~ suggestedFare ~ data:", data);
    
        if (
            latitudeFrom === undefined ||
            longitudeFrom === undefined ||
            latitudeTo === undefined ||
            longitudeTo === undefined
        ) {
            throw createError(400, "Missing required location fields: latitudeFrom, longitudeFrom, latitudeTo, longitudeTo");
        }
    
        const latFrom = parseFloat(latitudeFrom);
        const lonFrom = parseFloat(longitudeFrom);
        const latTo = parseFloat(latitudeTo);
        const lonTo = parseFloat(longitudeTo);
    
        const distanceKm = getDistanceInKm(latFrom, lonFrom, latTo, lonTo);
        const distanceMiles = getDistanceInMiles ? getDistanceInMiles(latFrom, lonFrom, latTo, lonTo) : null;
    
        const fares = {};
        for (const type of Object.keys(farePerKm)) {
            fares[type] = Math.round(distanceKm * farePerKm[type]); // base on KM
        }
    
        return {
            distanceKm: Number(distanceKm.toFixed(2)),
            distanceMiles: distanceMiles !== null ? Number(distanceMiles.toFixed(2)) : undefined,
            fares
        };
    },
    async getAllRides({ page = 1, limit = 10, search = "" } = {}) {
        const skip = (page - 1) * limit;
         const baseFilter = { customerId: { not: null } };
    const searchFilter = search
        ? {
              AND: [
                  baseFilter,
                  {
                      OR: [
                          { customer: { username: { contains: search, mode: "insensitive" } } },
                          { customer: { email: { contains: search, mode: "insensitive" } } }
                      ]
                  }
              ]
          }
        : baseFilter;
        let rides = [];
        let total = 0;
        try {
            [rides, total] = await Promise.all([
                prisma.ride.findMany({
                    where: { ...searchFilter,customerId: { not: null } },
                    skip,
                    take: limit,
                    orderBy: { createdAt: "desc" },
                    include: {
                        customer: {
                            select: {
                                id: true,
                                username: true,
                                email: true,
                                profileImage: true,
                                phoneNumber: true,
                                isVerified: true,
                                createdAt: true
                            }
                        },
                        rider: {
                            select: {
                                id: true,
                                username: true,
                                email: true,
                                profileImage: true,
                                phoneNumber: true,
                                isVerified: true,
                                createdAt: true
                            }
                        }
                    }
                }),
                prisma.ride.count({ where: { ...searchFilter } })
            ]);
        } catch (err) {
            // If Prisma throws due to null updatedAt, fallback to raw query and fix in JS
            const rawRides = await prisma.ride.findMany({
                where: { ...searchFilter },
                skip,
                take: limit,
                orderBy: { createdAt: "desc" },
                include: {
                    customer: {
                        select: {
                            id: true,
                            username: true,
                            email: true,
                            profileImage: true,
                            phoneNumber: true,
                            isVerified: true,
                            createdAt: true
                        }
                    },
                    rider: {
                        select: {
                            id: true,
                            username: true,
                            email: true,
                            profileImage: true,
                            phoneNumber: true,
                            isVerified: true,
                            createdAt: true
                        }
                    }
                }
            });
            rides = rawRides.map(ride => ({
                ...ride,
                updatedAt: ride.updatedAt || ride.createdAt || new Date()
            }));
            total = await prisma.ride.count({ where: { ...searchFilter } });
        }
        const meta = {
            total,
            page,
            limit,
            totalPages: Math.ceil(total / limit)
        };
        return { rides, meta };
    },
    async getRideById(id) {
        const ride = await prisma.ride.findUnique({
            where: { id },
            include: {
                customer: {
                    select: {
                        id: true,
                        username: true,
                        email: true,
                        profileImage: true,
                        phoneNumber: true,
                        isVerified: true,
                        createdAt: true
                    }
                },
                rider: {
                    select: {
                        id: true,
                        username: true,
                        email: true,
                        profileImage: true,
                        phoneNumber: true,
                        isVerified: true,
                        createdAt: true
                    }
                }
            }
        });
        if (!ride) throw createError(404, "Ride not found");
        return ride;
    },
    async getRideStats({ type }) {
        const now = new Date();
        if (type === 'yearly') {
            const year = now.getFullYear();
            const startOfYear = new Date(year, 0, 1);
            const endOfYear = new Date(year + 1, 0, 1);
            const allYearRides = await prisma.ride.findMany({
                where: {
                    createdAt: {
                        gte: startOfYear,
                        lt: endOfYear
                    }
                },
                select: {
                    status: true,
                    createdAt: true
                }
            });
            const monthNames = [
                'January', 'February', 'March', 'April', 'May', 'June',
                'July', 'August', 'September', 'October', 'November', 'December'
            ];
            const yearly = Array.from({ length: 12 }, (_, i) => ({
                month: monthNames[i],
                completed: 0,
                cancelled: 0
            }));
            for (const ride of allYearRides) {
                const m = ride.createdAt.getMonth();
                if (ride.status === 'completed') yearly[m].completed++;
                if (ride.status === 'canceled') yearly[m].cancelled++;
            }
            return { yearly };
        } else if (type === 'monthly') {
            const year = now.getFullYear();
            const month = now.getMonth() + 1;
            const startOfMonth = new Date(year, month - 1, 1);
            const endOfMonth = new Date(year, month, 1);
            const allMonthRides = await prisma.ride.findMany({
                where: {
                    createdAt: {
                        gte: startOfMonth,
                        lt: endOfMonth
                    }
                },
                select: {
                    status: true,
                    createdAt: true
                }
            });
            const daysInMonth = new Date(year, month, 0).getDate();
            const monthly = Array.from({ length: daysInMonth }, (_, i) => ({
                day: i + 1,
                completed: 0,
                cancelled: 0
            }));
            for (const ride of allMonthRides) {
                const d = ride.createdAt.getDate() - 1;
                if (ride.status === 'completed') monthly[d].completed++;
                if (ride.status === 'canceled') monthly[d].cancelled++;
            }
            return { monthly };
        } else {
            throw createError(400, "Invalid type. Must be 'monthly' or 'yearly'.");
        }
    }
}

export default rideServices;