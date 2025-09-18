import express from "express";
import { errorHandler } from "../handlers/error.handler.js";
import adminController from "../controllers/admin.controller.js";
import driverController from "../controllers/driver.controller.js";
import { authGuard } from "../middleware/auth.middleware.js";
import customerController from "../controllers/customer.controller.js";

const adminRouter = express.Router()

adminRouter.post("/login", errorHandler(adminController.adminLogin));
adminRouter.post("/forgot-password", errorHandler(driverController.initiatePasswordReset));
adminRouter.post("/verify-reset-code", errorHandler(driverController.verifyResetCode));
adminRouter.post("/resend-reset-code", errorHandler(driverController.resendResetCode));
adminRouter.post("/reset-password", errorHandler(driverController.resetPassword));

adminRouter.put("/me", authGuard("ADMIN"), errorHandler(driverController.updateProfile));
adminRouter.get("/me", authGuard("ADMIN"), errorHandler(driverController.getUserDetail));

adminRouter.get("/stats", authGuard("ADMIN"), errorHandler(adminController.getAdminStats));

adminRouter.get("/unapproved-drivers", authGuard("ADMIN"), errorHandler(adminController.getUnapprovedDrivers));
adminRouter.put("/driver-approval", authGuard("ADMIN"), errorHandler(adminController.setDriverApproval));
adminRouter.put("/driver-rejection", authGuard("ADMIN"), errorHandler(adminController.setDriverRejection));
adminRouter.get("/driver/:id", authGuard("ADMIN"), errorHandler(driverController.getDriverDetail));
adminRouter.get("/drivers", authGuard("ADMIN"), errorHandler(driverController.getDriver));
adminRouter.put("/driver/suspend/:id", authGuard("ADMIN"), errorHandler(driverController.suspendDriver));

adminRouter.get("/ride-stats", authGuard("ADMIN"), errorHandler(adminController.getRideStats));
adminRouter.get("/rides", authGuard("ADMIN"), errorHandler(adminController.getAllRides));
adminRouter.get("/ride/:id", authGuard("ADMIN"), errorHandler(adminController.getRideById));

adminRouter.get("/support",  authGuard("ADMIN"),errorHandler(customerController.getAllSupports));
adminRouter.get("/support/:id", authGuard("ADMIN"), errorHandler(customerController.getSupportById));
adminRouter.put("/support/:id", authGuard("ADMIN"), errorHandler(customerController.updateSupport));
adminRouter.delete("/support/:id", authGuard("ADMIN"), errorHandler(customerController.deleteSupport));

adminRouter.get("/customer/:id", authGuard("ADMIN"), errorHandler(customerController.getDCustomerDetail));
adminRouter.get("/customer", authGuard("ADMIN"), errorHandler(customerController.getAllCustomers));
adminRouter.put("/customer/suspend/:id", authGuard("ADMIN"), errorHandler(customerController.suspendCustomer));

adminRouter.get("/rides-issues", authGuard("ADMIN"), errorHandler(customerController.getAllCancelRides));
adminRouter.get("/ride-issue/:id", authGuard("ADMIN"), errorHandler(customerController.getCancelRideById));
adminRouter.delete("/ride-issue/:id", authGuard("ADMIN"), errorHandler(customerController.deleteCancelRide));

export default adminRouter;
