import express from "express";
import { errorHandler } from "../handlers/error.handler.js";
import driverController from "../controllers/driver.controller.js";
import { authGuard } from "../middleware/auth.middleware.js";
import authServices from "../services/auth.services.js";

const driverRouter = express.Router()

driverRouter.post("/signup", errorHandler(driverController.signUpDriver));
driverRouter.post("/login", errorHandler(driverController.loginDriver));

//Password Reset Routes 


driverRouter.post("/forgot-password", errorHandler(driverController.initiatePasswordReset));
driverRouter.post("/verify-reset-code", errorHandler(driverController.verifyResetCode));
driverRouter.post("/resend-reset-code", errorHandler(driverController.resendResetCode));
driverRouter.post("/reset-password", errorHandler(driverController.resetPassword));
driverRouter.put("/me", authGuard("DRIVER"), errorHandler(driverController.updateProfile));
driverRouter.get("/me", authGuard("DRIVER"), errorHandler(driverController.getUserDetail));


//Driver Document Route

driverRouter.post("/document", authGuard('DRIVER'), errorHandler(driverController.createDocument));
driverRouter.put("/document", authGuard('DRIVER'), errorHandler(driverController.updateDocument));
driverRouter.get("/vehicle", authGuard('DRIVER'), errorHandler(driverController.getMyVehicleDetail));
driverRouter.post(
    "/review",
    authGuard("DRIVER"),
    errorHandler(driverController.driverReview)
);


driverRouter.post("/location", authGuard('DRIVER'), errorHandler(driverController.updateLocation));
driverRouter.get("/my-previous-rides", authGuard('DRIVER'), errorHandler(driverController.getMyPreviousRides));
driverRouter.get("/my-reviews", authGuard('DRIVER'), errorHandler(driverController.getMyReviews));

export default driverRouter;