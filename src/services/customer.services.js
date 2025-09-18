import { PrismaClient } from "@prisma/client";
import createError from "http-errors";
const prisma = new PrismaClient();
import jwt from "jsonwebtoken";
import bcrypt from "bcrypt";
import notificationServices from "./notification.services.js";
const customerServices = {
    async getUserPayload(user) {
        delete user.email
        delete   user.password
        let payload = {
            user: user.id,
            role: user.role
        }

        let resBody = {
            user
        }

        let authToken = jwt.sign(payload, process.env.JWT_AUTHENTICATION_SECRET);
        resBody.authToken = authToken;

        return resBody;
    },

    async customerName(name,userID) {
        const user = await prisma.user.findUnique({
          where: {
            id: userID,
            role:"CUSTOMER"
          }
        });
        if (!user) {
          throw createError.NotFound( "User not found");
        }
        const newUser = await prisma.user.update({
            where:{
            id: userID

            },
          data: {
            username:name
          }
        });

        
        const paylod = await this.getUserPayload(newUser);
        return paylod;
      },
      async getCompleteCustomerDetailById(userId) {
        const user = await prisma.user.findUnique({
            where: { id: userId },
            include: {
               savedPlaces:true
            }
        });
        if (!user || user.role !== "CUSTOMER") {
            throw createError(404, "CUSTOMER not found with this id");
        }
        const rides = await prisma.ride.findMany({
            where: { customerId: userId },
           
        });
        const totalRides = rides.length;
        const canceledRides = rides.filter(r => r.status === 'canceled').length;
        const completedRides = rides.filter(r => r.status === 'completed').length;
        return {
            ...user,
            rides,
            totalRides,
            canceledRides,
            completedRides
        };
    },
    async getAllCustomers({ page = 1, limit = 10, search = "" } = {}) {
        search = typeof search === 'string' ? search : "";
        const skip = (page - 1) * limit;
        const searchFilter = search
            ? {
                OR: [
                    { username: { contains: search, mode: "insensitive" } },
                    { email: { contains: search, mode: "insensitive" } }
                ]
            }
            : {};
        const [customers, total] = await Promise.all([
            prisma.user.findMany({
                where: {
                    role: "CUSTOMER",
                    ...searchFilter
                },
                select: {
                    id: true,
                    role: true,
                    username: true,
                    email: true,
                    isVerified:true,
                    phoneNumber:true,
                    profileImage:true,
                    
                    createdAt: true
                },
                skip,
                take: limit
            }),
            prisma.user.count({
                where: {
                    role: "CUSTOMER",
                    ...searchFilter
                }
            })
        ]);
        const meta = {
            total,
            page,
            limit,
            totalPages: Math.ceil(total / limit)
        };
        const customerIds = customers.map(c => c.id);
        const rides = await prisma.ride.findMany({
            where: {
                customerId: { in: customerIds }
            },
            select: {
                customerId: true,
                status: true
            }
        });
        const rideStats = {};
        for (const id of customerIds) {
            rideStats[id] = { totalRides: 0, canceledRides: 0, completedRides: 0 };
        }
        for (const ride of rides) {
            rideStats[ride.customerId].totalRides++;
            if (ride.status === 'canceled') rideStats[ride.customerId].canceledRides++;
            if (ride.status === 'completed') rideStats[ride.customerId].completedRides++;
        }
        const customersWithStats = customers.map(c => ({
            ...c,
            totalRides: rideStats[c.id]?.totalRides || 0,
            canceledRides: rideStats[c.id]?.canceledRides || 0,
            completedRides: rideStats[c.id]?.completedRides || 0
        }));
        return { customers: customersWithStats, meta };
    },
    async suspendCustomer(userId, isSuspend) {
        const user = await prisma.user.findUnique({
            where: { id: userId, role: "CUSTOMER" }
        });
        if (!user) {
            throw createError(404, "CUSTOMER not found with this id");
        }
        const updatedUser = await prisma.user.update({
            where: { id: userId },
            data: { isSuspend }
        });
            await notificationServices.sendNotification({
        title: "Account Status Update",
        body: `Your account has been ${isSuspend ? "suspended" : "unsuspended"}`,
        imageUrl: null,
        data: { type: "CUSTOMER_STATUS" },
        recipient: userId
    });
        return {
            message: `Customer has been ${isSuspend ? "suspended" : "unsuspended"}`,
            user: updatedUser
        };
    },
    async getMyPreviousRides(userId, { page = 1, limit = 10, search = "" } = {}) {
        const skip = (page - 1) * limit;
        const searchFilter = search
            ? {
                OR: [
                    { from: { contains: search, mode: "insensitive" } },
                    { to: { contains: search, mode: "insensitive" } }
                ]
            }
            : {};
        const [rides, total] = await Promise.all([
            prisma.ride.findMany({
                where: {
                    customerId: userId,
                    ...searchFilter
                },
                orderBy: { createdAt: "desc" },
                skip,
                take: limit,
                select: {
                    id: true,
                    status: true,
                    createdAt: true,
                    completedAt: true,
                    canceledAt: true,
                    offeredFare: true,
                    from: true,
                    to: true,
                    rider: {
                        select: {
                            id: true,
                            username: true,
                            email: true,
                            profileImage: true
                        }
                    }
                }
            }),
            prisma.ride.count({
                where: {
                    customerId: userId,
                    ...searchFilter
                }
            })
        ]);
        const meta = {
            total,
            page,
            limit,
            totalPages: Math.ceil(total / limit)
        };
        return { rides, meta };
    },
  
}

export default customerServices;


