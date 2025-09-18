import { PrismaClient } from "@prisma/client";
import createError from "http-errors";
import jwt from "jsonwebtoken";
import bcrypt from "bcrypt";
import { sendMessage } from "../utils/sendMessage.js";
import { createTransporter } from "../utils/mailer.js";
import { getForgotPasswordTemplate } from "../email-template/authentication.templates.js";
import createHttpError from "http-errors";
import notificationServices from "./notification.services.js";

const prisma = new PrismaClient();

function requireFields(obj, fields) {
    for (const field of fields) {
        if (
            obj[field] === undefined ||
            obj[field] === null ||
            (typeof obj[field] === 'string' && obj[field].trim() === '')
        ) {
            throw createError(400, `${field} is missing`);
        }
    }
}
const driverServices = {

    async getUserPayload(user) {
        const { id, role, username, isVerified } = user;
        const payload = {
            user: id,
            role: role
        };

        const authToken = jwt.sign(payload, process.env.JWT_AUTHENTICATION_SECRET);

        return {
            user: {
                id,
                role,
                username,
                isVerified
            },
            authToken
        };
    },

async signup(name, email, password, notificationToken) {
    const isUserExist = await prisma.user.findFirst({
        where: { email },
    });

    if (isUserExist) {
        throw createHttpError.BadRequest("User with this email already exists");
    }

    // if (notificationToken) {
    //     const checkUser = await prisma.user.findFirst({
    //         where: {
    //             notificationIds: { has: notificationToken },
    //         },
    //     });

    //     if (checkUser) {
    //         await prisma.user.update({
    //             where: { id: checkUser.id },
    //             data: {
    //                 notificationIds: {
    //                     set: checkUser.notificationIds.filter(
    //                         (nId) => nId !== notificationToken
    //                     ),
    //                 },
    //             },
    //         });
    //     }
    // }

    const salt = await bcrypt.genSalt(10);
    const encryptedPassword = await bcrypt.hash(password, salt);

    const user = await prisma.user.create({
        data: {
            email,
            password: encryptedPassword,
            username: name,
            role: "DRIVER",
            notificationIds: notificationToken ? [notificationToken] : [],
        },
    });

    const resBody = await this.getUserPayload(user);
    return resBody;
},
    async login(email, password) {
        const user = await prisma.user.findFirst({
            where: {
                email,
                role: "DRIVER"
            }
        });

        if (!user) {
            throw createError(401, "Invalid email or password");
        }

        const validPassword = await bcrypt.compare(password, user.password);
        if (!validPassword) {
            throw createError(401, "Invalid email or password");
        }

        const resBody = await this.getUserPayload(user);
        return resBody;
    },

    async initiatePasswordReset(email) {
        const user = await prisma.user.findFirst({
            where: {
                email,
            }
        });

        if (!user) {
            throw createError(404, "No user account found with this email");
        }

        const resetCode = Math.floor(1000 + Math.random() * 9000).toString();

        await prisma.verifiedCredential.create({
            data: {

                otp: resetCode,
                userId: user.id,
            }
        });


        const transporter = createTransporter();
        const mailOptions = {
            from: process.env.SMTP_USERNAME,
            to: user.email,
            subject: `Reset your password for ${process.env.APP_NAME}`,
            html: getForgotPasswordTemplate(user.username || "User", resetCode)
        };
        await transporter.sendMail(mailOptions);

        return {
            message: "Reset code sent successfully",
            userId: user.id
        };
    },

    async verifyResetCode(email, code) {
        const user = await prisma.user.findFirst({
            where: {
                email,
            }
        });

        if (!user) {
            throw createError(404, "No user account found with this email");
        }

        const resetAttempt = await prisma.verifiedCredential.findFirst({
            where: {
                userId: user.id,
                otp: code,
                verified: false
            },
            orderBy: {
                createdAt: 'desc'
            }
        });

        if (!resetAttempt) {
            throw createError(400, "Invalid or expired reset code");
        }

        await prisma.verifiedCredential.update({
            where: { id: resetAttempt.id },
            data: { verified: true }
        });

        return {
            message: "Reset code verified successfully",
            userId: user.id
        };
    },

    async resendResetCode(email) {
        return this.initiatePasswordReset(email);
    },

    async resetPassword(email, newPassword) {


        const user = await prisma.user.findFirst({
            where: {
                email,
            }
        });

        const salt = await bcrypt.genSalt(10);
        const encryptedPassword = await bcrypt.hash(newPassword, salt);

        await prisma.user.update({
            where: { id: user.id },
            data: { password: encryptedPassword }
        });

        await prisma.verifiedCredential.updateMany({
            where: {
                userId: user.id,
            },
            data: { verified: true }
        });

        return {
            message: "Password reset successfully"
        };
    },
    async documentDetail(body, userId) {
        const requiredFields = [
            "licenceNumber", "licenceExpiry", "licenceFrontImage", "licenceBackImage", "driverSelfie", "carPlateNumber", "issuedState", "carModel", "vehicleType", "firstName", "lastName", "country", "zip", "insuranceCompany", "policyNumber", "policyStart", "policyEnd", "isLiabilityForInjuries", "isFullInsuranceCoverage", "isCoverageDamangePay", "latitude", "longitude", "location", "interioImages", "exteriorImages"
        ];
        requireFields(body, requiredFields);
        const allowedVehicleTypes = ["Ride", "Comfort", "Moto"];
        if (!allowedVehicleTypes.includes(body.vehicleType)) {
            throw new Error("Invalid vehicleType. Allowed values are: Ride, Comfort, Moto");
        }

        const driver = await prisma.user.findUnique({
            where: {
                id: userId,
                role: "DRIVER"
            }
        })
        if (!driver) {
            throw new Error("Driver not found");
        }


        const existingDriverDetail = await prisma.driverDetail.findFirst({
            where: { userId }
        });
        if (existingDriverDetail) {
            throw new Error("Driver detail already exists");
        }
        const driverDetail = await prisma.driverDetail.create({
            data: {
                userId: userId,
                licenseNumber: body.licenceNumber,
                licenseExpiry: body.licenceExpiry,
                drivingLicenseFrontImage: body.licenceFrontImage,
                drivingLicenseBackImage: body.licenceBackImage,
                selfieImage: body.driverSelfie,
                vehicleNumber: body.carPlateNumber,
                vehicleIssueState: body.issuedState,
                vehicleType: body.vehicleType,
                vehicleModel: body.carModel,
                latitude: body.latitude,
                longitude: body.longitude,
                address: body.location
            }
        });

        const insurance = await prisma.insurenceDetail.create({
            data: {
                userId: userId,
                firstName: body.firstName,
                lastName: body.lastName,
                country: body.country,
                zipCode: body.zip,
                insuranceCompany: body.insuranceCompany,
                insurancePolicyNumber: body.policyNumber,
                policyStartDate: body.policyStart,
                policyEndDate: body.policyEnd,
                isLiabilityCovered: body.isLiabilityForInjuries,
                isInsurenceFullCovered: body.isFullInsuranceCoverage,
                isPayDamageVehicleCovered: body.isCoverageDamangePay
            }
        });

        let interiorImages = [];
        if (Array.isArray(body.interioImages)) {
            interiorImages = await Promise.all(body.interioImages.map(imageUrl =>
                prisma.interiorImages.create({
                    data: {
                        userId: userId,
                        imageUrl
                    }
                })
            ));
        }

        let exteriorImages = [];
        if (Array.isArray(body.exteriorImages)) {
            exteriorImages = await Promise.all(body.exteriorImages.map(imageUrl =>
                prisma.exteriorImages.create({
                    data: {
                        userId: userId,
                        imageUrl
                    }
                })
            ));
        }

        return {
            driverDetail,
            insuranceDetail: insurance,
        };
    },
    async getDocumentDetail(userId) {
        const driverDetail = await prisma.user.findUnique({
            where: { id: userId },
            include: {
                insurenceDetail: true,
                exteriorImages: true,
                interiorImages: true,
                driverDetails: true,
            }
        });

        if (!driverDetail || driverDetail.role !== "DRIVER") {
            throw createError(404, "Driver not found with this id");
        }

        const driverInfo = {
            username: driverDetail.username,
            email: driverDetail.email,
            isVerified: driverDetail.isVerified,
            isSuspended: driverDetail.isSuspend,
            id: driverDetail.id,
            profileImage: driverDetail.profileImage
        };

        const driverDetails = driverDetail.driverDetails?.[0] || {};
        const insurance = driverDetail.insurenceDetail?.[0] || {};

        const vehicleDetail = {
            licenceNumber: driverDetails.licenseNumber,
isApproved:driverDetails.isApproved,
isRejected:driverDetails.
isRejected,
            
            licenceExpiry: driverDetails.licenseExpiry,
            licenceFrontImage: driverDetails.drivingLicenseFrontImage,
            licenceBackImage: driverDetails.drivingLicenseBackImage,
            driverSelfie: driverDetails.selfieImage,
            carPlateNumber: driverDetails.vehicleNumber,
            issuedState: driverDetails.vehicleIssueState,
            carModel: driverDetails.vehicleModel,
            vehicleType: driverDetails.vehicleType,
            firstName: insurance.firstName,
            lastName: insurance.lastName,
            country: insurance.country,
            zip: insurance.zipCode,
            insuranceCompany: insurance.insuranceCompany,
            policyNumber: insurance.insurancePolicyNumber,
            policyStart: insurance.policyStartDate,
            policyEnd: insurance.policyEndDate,
            isLiabilityForInjuries: insurance.isLiabilityCovered,
            isFullInsuranceCoverage: insurance.isInsurenceFullCovered,
            isCoverageDamangePay: insurance.isPayDamageVehicleCovered,
            latitude: driverDetails.latitude,
            longitude: driverDetails.longitude,
            location: driverDetails.address,
            interioImages: driverDetail.interiorImages.map(img => img.imageUrl),
            exteriorImages: driverDetail.exteriorImages.map(img => img.imageUrl),
        };

        return {
            driverInfo,
            vehicleDetail
        };
    },
    async getUnapprovedDrivers({ page = 1, limit = 10, search = "" } = {}) {
        console.log("🚀 ~ getUnapprovedDrivers ~ search:", search)
        search = typeof search === 'string' ? search : "";
        const skip = (page - 1) * limit;
        const searchFilter = search
            ? {
                OR: [
                    { username: { contains: search, mode: "insensitive" } },
                    { email: { contains: search, mode: "insensitive" } }
                ]
            }
            : {};
        const [drivers, total] = await Promise.all([
            prisma.user.findMany({
                where: {
                    role: "DRIVER",
                    driverDetails: {
                        some: { isApproved: false }
                    },
                    ...searchFilter
                },
                select: {
                    id: true,
                    role: true,
                    username: true,
                    createdAt: true,
                    driverDetails: {
                        select: {
                            vehicleType: true
                        }
                    }
                },
                skip,
                take: limit
            }),
            prisma.user.count({
                where: {
                    role: "DRIVER",
                    driverDetails: {
                        some: { isApproved: false }
                    },
                    ...searchFilter
                }
            })
        ]);
        // Flatten vehicleType to top-level for each driver
        const driversWithVehicleType = drivers.map(driver => ({
            id: driver.id,
            role: driver.role,
            username: driver.username,
            createdAt: driver.createdAt,
            vehicleType: driver.driverDetails && driver.driverDetails.length > 0 ? driver.driverDetails[0].vehicleType : null
        }));
        const driversWithStats = driversWithVehicleType.map(d => ({
            ...d,
            totalRides: 0,
            canceledRides: 0,
            completedRides: 0,
        }));
        const meta = {
            total,
            page,
            limit,
            totalPages: Math.ceil(total / limit)
        };


        const driversWithRides = driversWithStats.map(d => ({
            ...d,
        }));
        return { drivers: driversWithRides, meta };
    },
    async suspendDriver(userId, isSuspend) {
        const user = await prisma.user.findUnique({
            where: { id: userId, role: "DRIVER" }
        });
        if (!user) {
            throw createError(404, "DRIVER not found with this id");
        }
        const updatedUser = await prisma.user.update({
            where: { id: userId },
            data: { isSuspend }
        });
            await notificationServices.sendNotification({
        title: "Driver Account Update",
        body: `Your driver account has been ${isSuspend ? "suspended" : "unsuspended"}`,
        imageUrl: null,
        data: { type: "DRIVER_STATUS" },
        recipient: userId
    });
        return {
            message: `Driver has been ${isSuspend ? "suspended" : "unsuspended"}`,
            user: updatedUser
        };
    },
    async getApprovedDrivers({ page = 1, limit = 10, search = "" } = {}) {
        search = typeof search === 'string' ? search : "";
        const skip = (page - 1) * limit;
        const searchFilter = search
            ? {
                OR: [
                    { username: { contains: search, mode: "insensitive" } },
                    { email: { contains: search, mode: "insensitive" } }
                ]
            }
            : {};
        const [drivers, total] = await Promise.all([
            prisma.user.findMany({
                where: {
                    role: "DRIVER",
                    driverDetails: {
                        some: { isApproved: true }
                    },
                    ...searchFilter
                },
                include: {
                    driverDetails: {
                        select: {
                            vehicleType: true
                        }
                    },
                    Ride: {
                        select: {
                            id: true,
                            status: true,
                            createdAt: true,
                            completedAt: true,
                            canceledAt: true,
                            offeredFare: true
                        }
                    }
                },
                skip,
                take: limit
            }),
            prisma.user.count({
                where: {
                    role: "DRIVER",
                    driverDetails: {
                        some: { isApproved: true }
                    },
                    ...searchFilter
                }
            })
        ]);
        const driverIds = drivers.map(d => d.id);
        const rides = await prisma.ride.findMany({
            where: { riderId: { in: driverIds } },
            select: { riderId: true, status: true }
        });
        console.log("🚀 ~ getApprovedDrivers ~ rides:", rides)
        const rideStats = {};
        for (const id of driverIds) {
            rideStats[id] = { totalRides: 0, canceledRides: 0, completedRides: 0 };
        }
        for (const ride of rides) {
            if (!ride.riderId) continue;
            rideStats[ride.riderId].totalRides++;
            if (ride.status === 'canceled') rideStats[ride.riderId].canceledRides++;
            if (ride.status === 'completed') rideStats[ride.riderId].completedRides++;
        }
        const driversWithStats = drivers.map(driver => ({
            id: driver.id,
            role: driver.role,
            username: driver.username,
            createdAt: driver.createdAt,
            vehicleType: driver.driverDetails && driver.driverDetails.length > 0 ? driver.driverDetails[0].vehicleType : null,
            totalRides: rideStats[driver.id]?.totalRides || 0,
            canceledRides: rideStats[driver.id]?.canceledRides || 0,
            completedRides: rideStats[driver.id]?.completedRides || 0
        }));
        const meta = {
            total,
            page,
            limit,
            totalPages: Math.ceil(total / limit)
        };
        return { drivers: driversWithStats, meta };
    },
    async setDriverApproval(driverId, isApproved) {
        const driverDetail = await prisma.driverDetail.findFirst({
            where: { userId: driverId }
        });
        if (!driverDetail) {
            throw createError(404, "Driver detail not found");
        }
        const updated = await prisma.driverDetail.update({
            where: { id: driverDetail.id },
            data: { isApproved, isRejected: false }
        });
        const updatedDriver = await prisma.user.update({
            where: {
                id: driverId,
                role: "DRIVER"
            },
            data: {
                isVerified: true
            }
        });
             await notificationServices.sendNotification({
            title: "Driver Account Update",
            body: `Your driver account has been ${isApproved ? "approved" : "rejected"}`,
            imageUrl: null, 
            data: { type: "DRIVER_STATUS" },
            recipient: driverId
        });
        return {
            message: `Driver has been ${isApproved ? "approved" : "rejected"}`,
            driverDetail: updated
        };
    },
    async setDriverRejection(driverId, isReject) {
        const driverDetail = await prisma.driverDetail.findFirst({
            where: { userId: driverId }
        });
        if (!driverDetail) {
            throw createError(404, "Driver detail not found");
        }
        const updated = await prisma.driverDetail.update({
            where: { id: driverDetail.id },
            data: { isRejected: isReject, isApproved: false }
        });
        const updatedDriver = await prisma.user.update({
            where: {
                id: driverId,
                role: "DRIVER"
            },
            data: {
                isVerified: false
            }
        });
           await notificationServices.sendNotification({
            title: "Driver Account Update",
            body: `Your driver account has been ${isReject ? "rejected" : "unrejected"}`,
            imageUrl: null,
            data: { type: "DRIVER_STATUS" },
            recipient: driverId
        });
        return {
            message: `Driver has been ${isReject ? "rejected" : "Un Reject"}`,
            driverDetail: updated
        };
    },
    async updateDocumentDetail(body, userId) {
        const allowedVehicleTypes = ["Ride", "Comfort", "Moto"];
        const driverDetailRecord = await prisma.driverDetail.findFirst({ where: { userId } });
        if (!driverDetailRecord) throw createError(404, "Driver detail not found");
        const driverUpdateData = {
            isApproved:false,
isRejected:false,
        };
        const updatedDriver = await prisma.user.update({
            where: {
                id: userId,
                role: "DRIVER"
            },
            data: {
                isVerified: false
            }
        });
        if (body.licenceNumber !== undefined) driverUpdateData.licenseNumber = body.licenceNumber;
        if (body.licenceExpiry !== undefined) driverUpdateData.licenseExpiry = body.licenceExpiry;
        if (body.licenceFrontImage !== undefined) driverUpdateData.drivingLicenseFrontImage = body.licenceFrontImage;
        if (body.licenceBackImage !== undefined) driverUpdateData.drivingLicenseBackImage = body.licenceBackImage;
        if (body.driverSelfie !== undefined) driverUpdateData.selfieImage = body.driverSelfie;
        if (body.carPlateNumber !== undefined) driverUpdateData.vehicleNumber = body.carPlateNumber;
        if (body.issuedState !== undefined) driverUpdateData.vehicleIssueState = body.issuedState;
        if (body.vehicleType !== undefined) {
            if (!allowedVehicleTypes.includes(body.vehicleType)) {
                throw new Error("Invalid vehicleType. Allowed values are: Ride, Comfort, Moto");
            }
            driverUpdateData.vehicleType = body.vehicleType;
        }
        if (body.carModel !== undefined) driverUpdateData.vehicleModel = body.carModel;
        if (body.latitude !== undefined) driverUpdateData.latitude = body.latitude;
        if (body.longitude !== undefined) driverUpdateData.longitude = body.longitude;
        if (body.location !== undefined) driverUpdateData.address = body.location;
        let driverDetail = driverDetailRecord;
        if (Object.keys(driverUpdateData).length > 0) {
            driverDetail = await prisma.driverDetail.update({
                where: { id: driverDetailRecord.id },
                data: driverUpdateData
            });
        }
        const insuranceRecord = await prisma.insurenceDetail.findFirst({ where: { userId } });
        let insurance = insuranceRecord;
        if (insuranceRecord) {
            const insuranceUpdateData = {};
            if (body.firstName !== undefined) insuranceUpdateData.firstName = body.firstName;
            if (body.lastName !== undefined) insuranceUpdateData.lastName = body.lastName;
            if (body.country !== undefined) insuranceUpdateData.country = body.country;
            if (body.zip !== undefined) insuranceUpdateData.zipCode = body.zip;
            if (body.insuranceCompany !== undefined) insuranceUpdateData.insuranceCompany = body.insuranceCompany;
            if (body.policyNumber !== undefined) insuranceUpdateData.insurancePolicyNumber = body.policyNumber;
            if (body.policyStart !== undefined) insuranceUpdateData.policyStartDate = body.policyStart;
            if (body.policyEnd !== undefined) insuranceUpdateData.policyEndDate = body.policyEnd;
            if (body.isLiabilityForInjuries !== undefined) insuranceUpdateData.isLiabilityCovered = body.isLiabilityForInjuries;
            if (body.isFullInsuranceCoverage !== undefined) insuranceUpdateData.isInsurenceFullCovered = body.isFullInsuranceCoverage;
            if (body.isCoverageDamangePay !== undefined) insuranceUpdateData.isPayDamageVehicleCovered = body.isCoverageDamangePay;
            if (Object.keys(insuranceUpdateData).length > 0) {
                insurance = await prisma.insurenceDetail.update({
                    where: { id: insuranceRecord.id },
                    data: insuranceUpdateData
                });
            }
        }
        let interiorImages = [];
        if (Array.isArray(body.interiorImages)) {
            await prisma.interiorImages.deleteMany({ where: { userId } });
            interiorImages = await Promise.all(body.interiorImages.map(imageUrl =>
                prisma.interiorImages.create({
                    data: {
                        userId: userId,
                        imageUrl
                    }
                })
            ));
        }
        let exteriorImages = [];
        if (Array.isArray(body.exteriorImages)) {
            await prisma.exteriorImages.deleteMany({ where: { userId } });
            exteriorImages = await Promise.all(body.exteriorImages.map(imageUrl =>
                prisma.exteriorImages.create({
                    data: {
                        userId: userId,
                        imageUrl
                    }
                })
            ));
        }
        return {
            driverDetail,
            insuranceDetail: insurance,
            interiorImages,
            exteriorImages
        };
    },
    async getCompleteDriverDetailById(userId) {
        const user = await prisma.user.findUnique({
            where: { id: userId },
            include: {
                driverDetails: true,
                insurenceDetail: true,
                interiorImages: true,
                exteriorImages: true
            }
        });
        if (!user || user.role !== "DRIVER") {
            throw createError(404, "Driver not found with this id");
        }
        const rides = await prisma.ride.findMany({
            where: { riderId: userId },
            include:{
                customer:true
            }

        });
        const totalRides = rides.length;
        const canceledRides = rides.filter(r => r.status === 'canceled').length;
        const completedRides = rides.filter(r => r.status === 'completed').length;
        const totalEarnings = rides.filter(r => r.status === 'completed').reduce((sum, r) => sum + (parseFloat(r.offeredFare) || 0), 0);
        return {
            ...user,
            rides,
            totalRides,
            canceledRides,
            completedRides,
            totalEarnings,
        };
    },
    async getMyPreviousRides(userId, { page = 1, limit = 10, search = "" } = {}) {
        const skip = (page - 1) * limit;
        const searchFilter = search
            ? {
                OR: [
                    { from: { contains: search, mode: "insensitive" } },
                    { to: { contains: search, mode: "insensitive" } }
                ]
            }
            : {};
        const [rides, total] = await Promise.all([
            prisma.ride.findMany({
                where: {
                    riderId: userId,
                    ...searchFilter
                },
                orderBy: { createdAt: "desc" },
                skip,
                take: limit,
                select: {
                    id: true,
                    status: true,
                    createdAt: true,
                    completedAt: true,
                    canceledAt: true,
                    offeredFare: true,
                    from: true,
                    to: true,
                    customer: {
                        select: {
                            id: true,
                            username: true,
                            email: true,
                            profileImage: true
                        }
                    }
                }
            }),
            prisma.ride.count({
                where: {
                    riderId: userId,
                    ...searchFilter
                }
            })
        ]);
        const meta = {
            total,
            page,
            limit,
            totalPages: Math.ceil(total / limit)
        };
        return { rides, meta };
    },
    async getMyReviews(userId, { page = 1, limit = 10, search = "" } = {}) {
        const skip = (page - 1) * limit;
        const rideFilter = { riderId: userId };
        let reviewSearch = {};
        if (search) {
            reviewSearch = {
                OR: [
                    { message: { contains: search, mode: "insensitive" } },
                    { customer: { username: { contains: search, mode: "insensitive" } } }
                ]
            };
        }
        const rides = await prisma.ride.findMany({
            where: rideFilter,
            select: { id: true }
        });
        const rideIds = rides.map(r => r.id);
        if (rideIds.length === 0) {
            return { reviews: [], meta: { total: 0, page, limit, totalPages: 0 } };
        }
        const [reviews, total] = await Promise.all([
            prisma.reviews.findMany({
                where: {
                    rideId: { in: rideIds },
                    ...reviewSearch
                },
                skip,
                take: limit,
                orderBy: { createdAt: "desc" },
                include: {
                    customer: {
                        select: {
                            id: true,
                            username: true,
                            email: true,
                            profileImage: true,
                            phoneNumber: true,
                            isVerified: true,
                            createdAt: true
                        }
                    },
                    ride: true
                }
            }),
            prisma.reviews.count({
                where: {
                    rideId: { in: rideIds },
                    ...reviewSearch
                }
            })
        ]);
        const meta = {
            total,
            page,
            limit,
            totalPages: Math.ceil(total / limit)
        };
        return { reviews, meta };
    },
async driverReview(userId, rideId, rating) {
  if (!rating || Number(rating) < 1 || Number(rating) > 5) {
    throw new Error("Rating must be between 1 and 5.");
  }

  const driver = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true }
  });

  if (!driver || driver.role !== "DRIVER") {
    throw new Error("Only drivers can leave a review.");
  }

  const ride = await prisma.ride.findUnique({
    where: { id: rideId },
    select: { 
      status: true, 
      riderId: true, 
      customerId: true 
    }
  });

  if (!ride) {
    throw new Error("Ride not found.");
  }

//   if (ride.status !== "completed") {
//     throw new Error("Ride is not completed yet.");
//   }

  if (ride.riderId !== userId) {
    throw new Error("You are not the driver of this ride.");
  }

  const existingReview = await prisma.customerReview.findFirst({
    where: {
      rideId: rideId,
      userId: userId
    }
  });

  if (existingReview) {
    throw new Error("You have already reviewed this customer for this ride.");
  }

  const review = await prisma.customerReview.create({
    data: {
      rideId: rideId,
      rating: String(rating),
      userId: userId 
    }
  });

  return review;
}

}

export default driverServices;
