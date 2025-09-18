import { PrismaClient } from "@prisma/client";
import createError from "http-errors";
const prisma = new PrismaClient();

const reviewsServices = {
    async createReview(userId,data) {
        const requiredFields = ["rideId", "rating", "message"];
        for (const field of requiredFields) {
            if (!data[field] || (typeof data[field] === 'string' && data[field].trim() === '')) {
                throw createError(400, `${field} is required`);
            }
        }
        const review = await prisma.reviews.create({ 
            data:{
                message:data.message,
                rating:data.rating,
                rideId:data.rideId,
                customerId:userId,
                experience:data.experience ? data.experience : []
            }
         });
        return review;
    },
    async getReviewById(id) {
        const review = await prisma.reviews.findUnique({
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
                ride: true
            }
        });
        if (!review) throw createError(404, "Review not found");
        return review;
    },
    async getAllReviews({ page = 1, limit = 10, search = "" } = {}) {
        const skip = (page - 1) * limit;
        const searchFilter = search
            ? {
                OR: [
                    { customer: { username: { contains: search, mode: "insensitive" } } },
                    { message: { contains: search, mode: "insensitive" } }
                ]
            }
            : {};
        const [reviews, total] = await Promise.all([
            prisma.reviews.findMany({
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
                    ride: true
                }
            }),
            prisma.reviews.count({ where: { ...searchFilter } })
        ]);
        const meta = {
            total,
            page,
            limit,
            totalPages: Math.ceil(total / limit)
        };
        return { reviews, meta };
    },
    async updateReview(id, data) {
        const review = await prisma.reviews.update({
            where: { id },
            data
        });
        return review;
    },
    async deleteReview(id) {
        await prisma.reviews.delete({ where: { id } });
        return { message: "Review deleted successfully" };
    }
};

export default reviewsServices;
