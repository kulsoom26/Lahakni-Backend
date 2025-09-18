import authServices from "../services/auth.services.js";
import driverServices from "../services/driver.services.js";
import { updateDriverLocation } from "../services/driverLocation.service.js";
import { dataResponse } from "../utils/response.js";
import createError from "http-errors";

function requireFields(obj, fields) {
    for (const field of fields) {
        if (!obj[field]) {
            throw createError(400, `${field} is missing`);
        }
    }
}

const driverController = {
    async signUpDriver(req, res, next) {
        const { name, email, password, notificationToken} = req.body;
        requireFields(req.body, ["name", "email", "password"]);

        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(email)) {
            throw createError(400, "Invalid email format");
        }

        if (password.length < 6) {
            throw createError(400, "Password must be at least 6 characters long");
        }

        const resbody = await driverServices.signup(name, email, password);
        console.log("🚀 ~ signUpDriver ~ resbody:", resbody)
        return res.status(200).send(dataResponse("Driver registered successfully", resbody));
    },

    async loginDriver(req, res, next) {
        const { email, password } = req.body;
        requireFields(req.body, ["email", "password"]);

        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(email)) {
            throw createError(400, "Invalid email format");
        }

        const resbody = await driverServices.login(email, password);
        return res.status(200).send(dataResponse("Login successful", resbody));
    },

    async initiatePasswordReset(req, res, next) {
        const { email } = req.body;
        requireFields(req.body, ["email"]);

        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(email)) {
            throw createError(400, "Invalid email format");
        }

        const resbody = await driverServices.initiatePasswordReset(email);
        return res.status(200).send(dataResponse("Reset code sent successfully", resbody));
    },

    async verifyResetCode(req, res, next) {
        const { email, code } = req.body;
        requireFields(req.body, ["email", "code"]);

        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(email)) {
            throw createError(400, "Invalid email format");
        }

        const resbody = await driverServices.verifyResetCode(email, code);
        return res.status(200).send(dataResponse("Reset code verified successfully", resbody));
    },

    async resendResetCode(req, res, next) {
        const { email } = req.body;
        requireFields(req.body, ["email"]);

        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(email)) {
            throw createError(400, "Invalid email format");
        }

        const resbody = await driverServices.resendResetCode(email);
        return res.status(200).send(dataResponse("Reset code resent successfully", resbody));
    },

    async resetPassword(req, res, next) {
        const { email, newPassword } = req.body;
  

        const resbody = await driverServices.resetPassword(email, newPassword);
        return res.status(200).send(dataResponse("Password reset successfully", resbody));
    },
    async driverReview(req, res, next) {
    try {
        const { rideId, rating } = req.body;
        console.log("🚀 ~ driverReview ~ rating:", rating)
        console.log("🚀 ~ driverReview ~ rideId:", rideId)
        const userId = req.user; 
        console.log("🚀 ~ driverReview ~ userId:", userId)

        const review = await driverServices.driverReview(userId, rideId, rating);

        return res.status(200).send(dataResponse("Review submitted successfully", review));
    } catch (error) {
        next(error);
    }
},

    async createDocument(req,res,next){
        const reqbody = req.body
        const userId = req.user
        const resBody = await driverServices.documentDetail(reqbody,userId)
        return res.status(200).send(dataResponse("Document details saved successfully", resBody));

    },
    async updateDocument(req,res,next){
        const reqbody = req.body
        const userId = req.user
        const resBody = await driverServices.updateDocumentDetail(reqbody,userId)
        return res.status(200).send(dataResponse("Document details update successfully", resBody));

    },
    async getDriverDetail(req,res,next){
        const {id} = req.params
        const resBody = await driverServices.getCompleteDriverDetailById(id)
        return res.status(200).send(dataResponse("Document details update successfully", resBody));

    },
    async getDriver(req,res,next){
        const { page = 1, limit = 10, search = "" } = req.query;
        const result = await driverServices.getApprovedDrivers({
            page: Number(page),
            limit: Number(limit),
            search: search || ""
        });
        return res.status(200).send(dataResponse("Drivers successfully", result));

    },
    async suspendDriver(req, res, next) {
        const {id}= req.params
        const {  isSuspend } = req.body;
        const result = await driverServices.suspendDriver(id, isSuspend);
        return res.status(200).send(dataResponse(result.message, result));
    },
    async updateLocation(req,res,next){
        const {latitude,longitude,} = req.body
        console.log("🚀 ~ updateLocation ~ req.body:", req.body)
        const userId = req.user
        if (!latitude || !longitude) {
            return res.status(400).json({ message: "Missing data latitude or longitude" });
        }
        const resBody = await updateDriverLocation(userId, latitude, longitude);
        return res.status(200).send(dataResponse("Location saved successfully", resBody));

    },
    async getMyVehicleDetail(req,res,next){
        const userId = req.user
        const resBody = await driverServices.getDocumentDetail(userId)
        return res.status(200).send(dataResponse("Document details retrive successfully", resBody));

    },
    async getUserDetail(req,res,next){
        const userId = req.user
        const resBody = await authServices.getMyProfile(userId)
        return res.status(200).send(dataResponse("Profile retrive successfully", resBody));

    },
    async updateProfile(req, res, next) {
        const userId = req.user;
        const data = req.body;
        const updatedUser = await authServices.updateProfile(userId, data);
        return res.status(200).send(dataResponse("Profile updated successfully", updatedUser));
    },
    async getMyPreviousRides(req, res, next) {
        const userId = req.user;
        const { page = 1, limit = 10, search = "" } = req.query;
        const result = await driverServices.getMyPreviousRides(userId, {
            page: Number(page),
            limit: Number(limit),
            search: search || ""
        });
        return res.status(200).send(dataResponse("Previous rides fetched successfully", result));
    },
    async getMyReviews(req, res, next) {
        const userId = req.user;
        const { page = 1, limit = 10, search = "" } = req.query;
        const result = await driverServices.getMyReviews(userId, {
            page: Number(page),
            limit: Number(limit),
            search: search || ""
        });
        return res.status(200).send(dataResponse("Reviews fetched successfully", result));
    }
}

export default driverController;
