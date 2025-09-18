
// import { getUserNotifications } from "../repositories/notification.repository.js";
import createHttpError from "http-errors";
import { PrismaClient } from "@prisma/client";
import { messenger } from "../configs/firebase.config.js";

const prisma = new PrismaClient();
function getMessageBody(notificationId, image, title, body, data) {
    return {
        data: data,
        notification: {
            image,
            title,
            body
        },
        token: notificationId
    };
}

let notificationServices = {
 async sendFirebaseNotificationByUserId(userId, title, body, data, image) {
    const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { notificationIds: true }
    });

    console.log("User", user);
    if (!user || !user.notificationIds?.length) {
        return {
            successfulNotificationsSent: 0,
            failedNotificationsSent: 0,
            totalNotifcations: 0
        };
    }

    let notificationPromises = [];
    let notificationIdsWithErrors = [];

    for (let token of user.notificationIds) {
        if (!token) continue;

        let message = getMessageBody(token, image, title, body, data);
        console.log(message);

        notificationPromises.push(
            messenger.send(message)
                .then(result => {
                    console.log("success messages", result);
                })
                .catch(error => {
                    console.log("error messages", error);
                    notificationIdsWithErrors.push(token);
                })
        );
    }

    await Promise.allSettled(notificationPromises);

    await prisma.user.update({
        where: { id: userId },
        data: {
            notificationIds: {
                set: user.notificationIds.filter(
                    nId => !notificationIdsWithErrors.includes(nId)
                )
            }
        }
    });

    let status = {
        successfulNotificationsSent: notificationPromises.length - notificationIdsWithErrors.length,
        failedNotificationsSent: notificationIdsWithErrors.length,
        totalNotifcations: notificationPromises.length
    };
    
    console.log(status);
    return status;
},
async sendNotification({ title, body, imageUrl, data, recipient }) {
    console.log("Sending notification to recipient:", recipient);
    try {
        const notification = await prisma.notification.create({
            data: {
                title,
                body,
                imageUrl,
                userId: recipient
            }
        });

        await this.sendFirebaseNotificationByUserId(recipient, title, body, data, imageUrl);

        return notification.id;
    } catch (err) {
        console.error("Error sending notification:", err);
        throw err;
    }
},

 
    async  addNotificationToken(userId, notificationId) {
    console.log("🚀 ~ addNotificationToken ~ notificationId:", notificationId)
    console.log("🚀 ~ addNotificationToken ~ userId:", userId)
    if (!notificationId) {
        throw createHttpError.BadRequest("Notification Id is required");
    }

    const user = await prisma.user.findUnique({
        where: { id: userId },
    });

    if (!user) {
        throw createHttpError.NotFound("User not found");
    }

    const checkUser = await prisma.user.findFirst({
        where: {
            notificationIds: { has: notificationId },
        },
    });

    if (checkUser && checkUser.id !== user.id) {
        await prisma.user.update({
            where: { id: checkUser.id },
            data: {
                notificationIds: {
                    set: checkUser.notificationIds.filter((nId) => nId !== notificationId),
                },
            },
        });
    } else if (checkUser && checkUser.id === user.id) {
        throw createHttpError.Conflict("Notification Id is already attached to current user");
    }

    await prisma.user.update({
        where: { id: user.id },
        data: {
            notificationIds: { push: notificationId },
        },
    });

    return { message: "Notification token added successfully" };
},

async getUserNotifications(userId) {
    try {
        const notifications = await prisma.notification.findMany({
            where: { userId },
            orderBy: { createdAt: 'desc' }
        });
        return notifications;
    } catch (err) {
        console.error("Error fetching notifications:", err);
        throw err;
    }
},async markAllRead(userId) {
    try {
        const updated = await prisma.notification.updateMany({
            where: {
                userId,
                isRead: false
            },
            data: {
                isRead: true
            }
        });
        return updated.count; 
    } catch (err) {
        console.error("Error marking notifications as read:", err);
        throw err;
    }
}
    // async getUserNotificationIds(userId) {
    //     let user = await User.findById(userId);
    //     console.log("🚀 ~ getUserNotificationIds ~ user:", user)
    //     if (!user) throw createHttpError.NotFound("User not found");
    //     return user.notificationIds;
    // }
}

export default notificationServices;