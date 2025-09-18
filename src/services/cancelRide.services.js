import { PrismaClient } from "@prisma/client";
import createError from "http-errors";
const prisma = new PrismaClient();

const cancelRideServices = {
    async createCancelRide(userId, data) {
        if (!userId) {
            throw createError(400, "User ID is required");
        }
        if (!data) {
            throw createError(400, "Data is required");
        }
        const { driverid, reason, message } = data;
        if (!driverid) {
            throw createError(400, "Driver ID is required");
        }
        if (!reason || typeof reason !== "string" || reason.trim() === "") {
            throw createError(400, "Reason is required and must be a non-empty string");
        }
        const createData = {
            customerId: userId,
            driverid,
            reason,
            message: message || null
        };

        const cancelRide = await prisma.rideIssues.create({ data: createData });
        return cancelRide;
    },
    async getCancelRideById(id) {
        const cancelRide = await prisma.rideIssues.findUnique({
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
                driver: {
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
        if (!cancelRide) throw createError(404, "Cancel ride entry not found");
        return cancelRide;
    },
    async getAllCancelRides({ page = 1, limit = 10, search = "" } = {}) {
        const skip = (page - 1) * limit;
        // Example search: by customer username or reason
        const searchFilter = search
            ? {
                OR: [
                    { customer: { username: { contains: search, mode: "insensitive" } } },
                    { reason: { contains: search, mode: "insensitive" } }
                ]
            }
            : {};
        const [cancelRides, total] = await Promise.all([
            prisma.rideIssues.findMany({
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
                    driver: {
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
            prisma.rideIssues.count({ where: { ...searchFilter } })
        ]);
        const meta = {
            total,
            page,
            limit,
            totalPages: Math.ceil(total / limit)
        };
        return { cancelRides, meta };
    },
    async updateCancelRide(id, data) {
        const cancelRide = await prisma.rideIssues.update({
            where: { id },
            data
        });
        return cancelRide;
    },
    async deleteCancelRide(id) {
        await prisma.rideIssues.delete({ where: { id } });
        return { message: "Cancel ride entry deleted successfully" };
    }
};

export default cancelRideServices; 