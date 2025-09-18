import { PrismaClient } from "@prisma/client";
import createError from "http-errors";
const prisma = new PrismaClient();

const supportServices = {
    async createSupport({ userId, name, email, message }) {
        if (!name || typeof name !== "string" || name.trim() === "") {
            throw createError(400, "Name is required and must be a non-empty string");
        }
        if (!email || typeof email !== "string" || email.trim() === "") {
            throw createError(400, "Email is required and must be a non-empty string");
        }
        if (!message || typeof message !== "string" || message.trim() === "") {
            throw createError(400, "Message is required and must be a non-empty string");
        }
        const support = await prisma.support.create({
            data: { userId, name, email, message }
        });
        return support;
    },
    async getSupportById(id) {
        const support = await prisma.support.findUnique({
            where: { id },
            include: {
                user: {
                    select: { profileImage: true }
                }
            }
        });
        if (!support) throw createError(404, "Support entry not found");
        return {
            ...support,
            profileImage: support.user?.profileImage || null
        };
    },
    async getAllSupports({ page = 1, limit = 10, search = "" } = {}) {
        const skip = (page - 1) * limit;
        const searchFilter = search
            ? {
                OR: [
                    { name: { contains: search, mode: "insensitive" } },
                    { email: { contains: search, mode: "insensitive" } },
                    { message: { contains: search, mode: "insensitive" } }
                ]
            }
            : {};
        const [supports, total] = await Promise.all([
            prisma.support.findMany({
                where: { ...searchFilter },
                skip,
                take: limit,
                orderBy: { createdAt: "desc" },
                include: {
                    user: {
                        select: { profileImage: true }
                    }
                }
            }),
            prisma.support.count({ where: { ...searchFilter } })
        ]);
        const supportsWithProfile = supports.map(s => ({
            ...s,
            profileImage: s.user?.profileImage || null
        }));
        const meta = {
            total,
            page,
            limit,
            totalPages: Math.ceil(total / limit)
        };
        return { supports: supportsWithProfile, meta };
    },
    async updateSupport(id, data) {
        const support = await prisma.support.update({
            where: { id },
            data
        });
        return support;
    },
    async deleteSupport(id) {
        await prisma.support.delete({ where: { id } });
        return { message: "Support entry deleted successfully" };
    }
};

export default supportServices; 