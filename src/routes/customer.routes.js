import express from "express";
import { errorHandler } from "../handlers/error.handler.js";
import customerController from "../controllers/customer.controller.js";
import driverController from "../controllers/driver.controller.js";
import { authGuard } from "../middleware/auth.middleware.js";

const customerRouter = express.Router()

customerRouter.post("/signup",errorHandler(customerController.signUpCustomer))
customerRouter.post("/verify-otp",errorHandler(customerController.verifyOTP))
customerRouter.post("/resend-otp",errorHandler(customerController.resendOtp))
customerRouter.post("/username",errorHandler(customerController.customerUserName))
customerRouter.post("/login", errorHandler(customerController.loginCustomer));
customerRouter.post("/verify-login-otp", errorHandler(customerController.verifyLoginOtp));
customerRouter.post("/firebase-onboarding", errorHandler(customerController.loginWithFirebase));
customerRouter.get("/me",authGuard("CUSTOMER"),errorHandler(customerController.getUserDetail))

// Saved Places 
customerRouter.post("/places",authGuard("CUSTOMER"), errorHandler(customerController.createPlace));
customerRouter.get("/places",authGuard("CUSTOMER"), errorHandler(customerController.getAllPlaces));
customerRouter.get("/places/:placeId",authGuard("CUSTOMER"), errorHandler(customerController.getPlaceById));
customerRouter.put("/places/:placeId",authGuard("CUSTOMER"), errorHandler(customerController.updatePlace));
customerRouter.delete("/places/:placeId",authGuard("CUSTOMER"), errorHandler(customerController.deletePlace));

customerRouter.post("/reviews", authGuard("CUSTOMER"), errorHandler(customerController.createReview));
customerRouter.get("/reviews", authGuard("CUSTOMER"), errorHandler(customerController.getAllReviews));
customerRouter.get("/reviews/:id", authGuard("CUSTOMER"), errorHandler(customerController.getReviewById));
customerRouter.put("/reviews/:id", authGuard("CUSTOMER"), errorHandler(customerController.updateReview));
customerRouter.delete("/reviews/:id", authGuard("CUSTOMER"), errorHandler(customerController.deleteReview));

customerRouter.post("/support",authGuard("CUSTOMER"), errorHandler(customerController.createSupport));
customerRouter.post("/ride-issue", authGuard("CUSTOMER"), errorHandler(customerController.createCancelRide));
customerRouter.get("/my-previous-rides", authGuard("CUSTOMER"), errorHandler(customerController.getMyPreviousRides));


customerRouter.put("/me", authGuard("CUSTOMER"), errorHandler(customerController.updateProfile));
customerRouter.post("/location", authGuard('CUSTOMER'), errorHandler(customerController.updateLocation));
customerRouter.post("/suggested-location", authGuard('CUSTOMER'), errorHandler(customerController.getSuggestedFare));

export default customerRouter;