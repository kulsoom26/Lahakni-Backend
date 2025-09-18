import { PrismaClient } from "@prisma/client";
import createError from "http-errors";

const prisma = new PrismaClient();

const placesServices = {
    async createPlace(userId, { latitude, longitude, title, location }) {
        console.log("🚀 ~ createPlace ~ userId:", userId)
        if (!latitude || !longitude || !title ||! location) {
            throw createError(400, "All fields are required");
        }
        const place = await prisma.savedPlaces.create({
            data: {
                userId,
                latitude,
                longitude,
                title,
                location
            }
        });
        return place;
    },

    async getAllPlaces(userId) {
        return await prisma.savedPlaces.findMany({
            where: { userId }
        });
    },

    async getPlaceById(userId, placeId) {
        const place = await prisma.savedPlaces.findUnique({
            where: { id: placeId },
        });
        if (!place || place.userId !== userId) {
            throw createError(404, "Place not found");
        }
        return place;
    },

    async updatePlace(userId, placeId, { latitude, longitude, title, location }) {
        const place = await prisma.savedPlaces.findUnique({
            where: { id: placeId },
        });
        if (!place || place.userId !== userId) {
            throw createError(404, "Place not found");
        }
        const updated = await prisma.savedPlaces.update({
            where: { id: placeId },
            data: { latitude, longitude, title, location }
        });
        return updated;
    },

    async deletePlace(userId, placeId) {
        const place = await prisma.savedPlaces.findUnique({
            where: { id: placeId },
        });
        if (!place || place.userId !== userId) {
            throw createError(404, "Place not found");
        }
        await prisma.savedPlaces.delete({
            where: { id: placeId }
        });
        return { message: "Place deleted successfully" };
    }
};

export default placesServices;
