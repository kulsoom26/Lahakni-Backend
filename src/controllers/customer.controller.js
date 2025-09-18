import authServices from "../services/auth.services.js";
import customerServices from "../services/customer.services.js";
import { updateDriverLocation } from "../services/driverLocation.service.js";
import placesServices from "../services/places.services.js";
import rideServices from "../services/ride.services.js";
import { dataResponse } from "../utils/response.js";
import supportServices from "../services/support.services.js";
import reviewsServices from "../services/reviews.services.js";
import cancelRideServices from "../services/cancelRide.services.js";
import notificationServices from "../services/notification.services.js";

const customerController = {
    async signUpCustomer(req,res,next){
        let {phoneNumber}= req.body
        let resbody = await authServices.customerRegister(phoneNumber)
        return res.status(200).send(dataResponse("OTP send successfully", resbody));
    },
    async verifyOTP(req,res,next){
        const {otp,userId} = req.body
        let resbody = await authServices.verifyOtp(userId,otp)
        return res.status(200).send(dataResponse("User Verified successfully", resbody));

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
    async resendOtp (req,res,next){
        let {userId}= req.body
        let resbody = await authServices.resendOtp(userId)
        return res.status(200).send(dataResponse("OTP send successfully", resbody));

    },
    async customerUserName (req,res,next){
        let {userId,userName,notificationToken}= req.body
        // let notificationId = await notificationServices.addNotificationToken(userId,notificationToken)
        let resbody = await customerServices.customerName(userName,userId)
        return res.status(200).send(dataResponse("Username updated successfully", resbody));

    },
    async createPlace(req, res, next) {
        const { latitude, longitude, title, location } = req.body;
        const userId = req.user
        const place = await placesServices.createPlace(userId, { latitude, longitude, title, location });
        return res.status(200).send(dataResponse("Place created successfully", place));
    },
    async getAllPlaces(req, res, next) {
        const userId = req.user
        const places = await placesServices.getAllPlaces(userId);
        return res.status(200).send(dataResponse("Places fetched successfully", places));
    },
    async getPlaceById(req, res, next) {
        const { placeId } = req.params;

        const userId = req.user
        const place = await placesServices.getPlaceById(userId, placeId);
        return res.status(200).send(dataResponse("Place fetched successfully", place));
    },
    async getDCustomerDetail(req,res,next){
        const {id} = req.params
        const resBody = await customerServices.getCompleteCustomerDetailById(id)
        return res.status(200).send(dataResponse("Document details update successfully", resBody));

    },
    async updatePlace(req, res, next) {
        const { placeId } = req.params;
        const {   latitude, longitude, title, location } = req.body;
        const userId = req.user
        const place = await placesServices.updatePlace(userId, placeId, { latitude, longitude, title, location });
        return res.status(200).send(dataResponse("Place updated successfully", place));
    },
    async deletePlace(req, res, next) {
        const { placeId } = req.params;

        const userId = req.user
        const result = await placesServices.deletePlace(userId, placeId);
        return res.status(200).send(dataResponse("Place deleted successfully", result));
    },
    async getUserDetail(req,res,next){
        const userId = req.user

        const resBody = await authServices.getMyProfile(userId)
        return res.status(200).send(dataResponse("Profile retrive successfully", resBody));

    },
    async updateProfile(req, res, next) {
        const userId = req.user
        const data = req.body;
        const updatedUser = await authServices.updateProfile(userId, data);
        return res.status(200).send(dataResponse("Profile updated successfully", updatedUser));
    },
    async getSuggestedFare (req, res, next) {
        const data = req.body;
        const suggestedFare = await rideServices.suggestedFare(data);
        return res.status(200).send(dataResponse("suggestedFare fetch successfully", suggestedFare));
    },
    async getAllCustomers(req, res, next) {
        const { page = 1, limit = 10, search = "" } = req.query;
        const result = await customerServices.getAllCustomers({
            page: Number(page),
            limit: Number(limit),
            search: search || ""
        });
        return res.status(200).send(dataResponse("Customers fetched successfully", result));
    },
    async suspendCustomer(req, res, next) {
        const {id}= req.params
        const {  isSuspend } = req.body;
        console.log("🚀 ~ suspendCustomer ~ req.body:", req.body)
        const result = await customerServices.suspendCustomer(id, isSuspend);
        return res.status(200).send(dataResponse(result.message, result));
    },
    async createSupport(req, res, next) {
        const userId = req.user
        const { name, email, message } = req.body;
        const support = await supportServices.createSupport({ userId, name, email, message });
        return res.status(201).send(dataResponse("Support entry created successfully", support));
    },
    async getSupportById(req, res, next) {
        const { id } = req.params;
        const support = await supportServices.getSupportById(id);
        return res.status(200).send(dataResponse("Support entry fetched successfully", support));
    },
    async getAllSupports(req, res, next) {
        const { page = 1, limit = 10, search = "" } = req.query;
        const result = await supportServices.getAllSupports({
            page: Number(page),
            limit: Number(limit),
            search: search || ""
        });
        return res.status(200).send(dataResponse("Support entries fetched successfully", result));
    },
    async updateSupport(req, res, next) {
        const { id } = req.params;
        const data = req.body;
        const support = await supportServices.updateSupport(id, data);
        return res.status(200).send(dataResponse("Support entry updated successfully", support));
    },
    async deleteSupport(req, res, next) {
        const { id } = req.params;
        const result = await supportServices.deleteSupport(id);
        return res.status(200).send(dataResponse(result.message, result));
    },
    async createReview(req, res, next) {
        const data = req.body;
        const userId = req.user;
        const review = await reviewsServices.createReview(userId,data);
        return res.status(201).send(dataResponse("Review created successfully", review));
    },
    async getReviewById(req, res, next) {
        const { id } = req.params;
        const review = await reviewsServices.getReviewById(id);
        return res.status(200).send(dataResponse("Review fetched successfully", review));
    },
    async getAllReviews(req, res, next) {
        const { page = 1, limit = 10, search = "" } = req.query;
        const result = await reviewsServices.getAllReviews({
            page: Number(page),
            limit: Number(limit),
            search: search || ""
        });
        return res.status(200).send(dataResponse("Reviews fetched successfully", result));
    },
    async updateReview(req, res, next) {
        const { id } = req.params;
        const data = req.body;
        const review = await reviewsServices.updateReview(id, data);
        return res.status(200).send(dataResponse("Review updated successfully", review));
    },
    async deleteReview(req, res, next) {
        const { id } = req.params;
        const result = await reviewsServices.deleteReview(id);
        return res.status(200).send(dataResponse(result.message, result));
    },
    async createCancelRide(req, res, next) {
        const userId = req.user
        const data = req.body;
        const cancelRide = await cancelRideServices.createCancelRide(userId,data);
        return res.status(201).send(dataResponse(" ride issue created successfully", cancelRide));
    },
    async getCancelRideById(req, res, next) {
        const { id } = req.params;
        const cancelRide = await cancelRideServices.getCancelRideById(id);
        return res.status(200).send(dataResponse(" ride issue fetched successfully", cancelRide));
    },
    async getAllCancelRides(req, res, next) {
        const { page = 1, limit = 10, search = "" } = req.query;
        const result = await cancelRideServices.getAllCancelRides({
            page: Number(page),
            limit: Number(limit),
            search: search || ""
        });
        return res.status(200).send(dataResponse(" ride issue fetched successfully", result));
    },
    async updateCancelRide(req, res, next) {
        const { id } = req.params;
        const data = req.body;
        const cancelRide = await cancelRideServices.updateCancelRide(id, data);
        return res.status(200).send(dataResponse(" ride issue updated successfully", cancelRide));
    },
    async deleteCancelRide(req, res, next) {
        const { id } = req.params;
        const result = await cancelRideServices.deleteCancelRide(id);
        return res.status(200).send(dataResponse(result.message, result));
    },
    async loginCustomer(req, res, next) {
        const { phoneNumber } = req.body;
        const resBody = await authServices.customerLogin(phoneNumber);
        return res.status(200).send(dataResponse("OTP sent for login", resBody));
    },
    async verifyLoginOtp(req, res, next) {
        const { userId, otp } = req.body;
        console.log("🚀 ~ verifyLoginOtp ~ req.body:", req.body)
        const resBody = await authServices.verifyLoginOtp(userId, otp);
        return res.status(200).send(dataResponse("Login successful", resBody));
    },
    async loginWithFirebase(req, res, next) {
        const { token } = req.body;
        const resBody = await authServices.loginWithFirebase(token);
        return res.status(200).send(dataResponse("Login successful", resBody));
    },
    async getMyPreviousRides(req, res, next) {
        const userId = req.user;
        const { page = 1, limit = 10, search = "" } = req.query;
        const result = await customerServices.getMyPreviousRides(userId, {
            page: Number(page),
            limit: Number(limit),
            search: search || ""
        });
        return res.status(200).send(dataResponse("Previous rides fetched successfully", result));
    },
}

export default customerController;