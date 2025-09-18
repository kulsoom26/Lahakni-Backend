import notificationServices from "../services/notification.services.js";
import { dataResponse, messageResponse } from "../utils/response.js";

const notificationController = {
    async getUserNotifications(req, res, next) {
            let userId = req.user;
            let notifications = await notificationServices.getUserNotifications(userId);
            return res.status(200).send(
                dataResponse("Notifications fetched successfully", { notifications })
            );

    },

    async addNotificationToken(req, res, next) {
            let userId = req.user;
            let { notificationId } = req.body;
            await notificationServices.addNotificationToken(userId, notificationId);
            return res.status(200).send(
                messageResponse("Notification token added successfully")
            );
    },




    async sendNotification(req, res, next) {
        try {
            let { userId, title, body, data } = req.body;
            await notificationServices.sendNotification(userId, title, body, data);
            return res.status(200).send(
                messageResponse("Notification sent successfully")
            );
        } catch (err) {
            next(err);
        }
    },

    async markAllRead(req, res, next) {
        try {
            let userId = req.user;
            await notificationServices.markAllRead(userId);
            return res.status(200).send(
                messageResponse("All notifications marked as read")
            );
        } catch (err) {
            next(err);
        }
    }
};

export default notificationController;
