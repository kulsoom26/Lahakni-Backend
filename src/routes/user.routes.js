import express from "express";
import { errorHandler } from "../handlers/error.handler.js";
import { authGuard } from "../middleware/auth.middleware.js";
import notificationController from "../controllers/nofification.controller.js";

const userRouter = express.Router();

userRouter.get(
  "/notification",
  authGuard("all"),
  errorHandler(notificationController.getUserNotifications)
);

userRouter.post(
  "/notification/mark-all-read",
  authGuard("all"),
  errorHandler(notificationController.markAllRead)
);
userRouter.post('/notification/token', authGuard("all"), errorHandler(notificationController.addNotificationToken));
userRouter.post(
  "/notification/send",
  authGuard("all"), 
  errorHandler(notificationController.sendNotification)
);

export default userRouter;
