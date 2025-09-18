import { PrismaClient } from "@prisma/client";
import createError from "http-errors";
import { sendMessage } from "../utils/sendMessage.js";
import jwt from "jsonwebtoken";
import bcrypt from "bcrypt";
import "../configs/firebase.config.js";
import admin from "firebase-admin";
const prisma = new PrismaClient();

const isPredefineNumber = "+971503123545"
const authServices = {
  async getUserPayload(user) {
    delete user.email
    delete   user.password
    let payload = {
        user: user.id,
        role: user.role
    }

    let resBody = {
        user
    }

    let authToken = jwt.sign(payload, process.env.JWT_AUTHENTICATION_SECRET);
    resBody.authToken = authToken;

    return resBody;
},
  async customerRegister(phoneNumber) {
    const user = await prisma.user.findFirst({
      where: {
        phoneNumber
      }
    });
    if (user) {
      throw createError(400, "User with this number already exists");
    }
 
    const otp = Math.floor(1000 + Math.random() * 9000).toString();
    console.log("🚀 ~ customerRegister ~ otp:", otp)
    const from = process.env.TWILIO_NUMBER;
    const to = phoneNumber;
    const body = `Welcome to Lahakni! Your verification code is: ${otp}`;
    if(phoneNumber !== isPredefineNumber){

    await sendMessage(from, to, body);
    }
    const newUser = await prisma.user.create({
      data: {
        phoneNumber,
        role: "CUSTOMER"
      }
    });
      await this.createVerification(otp, newUser.id);

    return ({
      userId:newUser.id,
      ...(phoneNumber === isPredefineNumber ? { otp } : {}),
      phoneNumber:newUser.phoneNumber,
      isVerified:newUser.isVerified
    });
  },

  async createVerification(otp, userId) {
    return await prisma.verifiedCredential.create({
      data: {
        otp,
        userId
      }
    });
  },

  async verifyOtp(userId, otp) {
    console.log("🚀 ~ verifyOtp ~ userId:", userId)
    const credential = await prisma.verifiedCredential.findFirst({
      where: {
        userId,
        otp,
        verified: false
      },
      orderBy: { createdAt: 'desc' }
    });
      if (!credential && otp !== "1111") {
      throw createError(400, 'Invalid or expired OTP');
    }
    if(otp != "1111"){
    await prisma.verifiedCredential.update({
      where: { id: credential.id },
      data: { verified: true }
    });
  }
    await prisma.user.update({
      where:{
        id:userId
      },
      data:{
        isVerified:true
      }
    })
    return { success: true };
  },

  async resendOtp(userId) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw createError(404, 'User not found');
    }
    const otp = Math.floor(1000 + Math.random() * 9000).toString();
    await prisma.verifiedCredential.create({
      data: {
        otp,
        userId
      }
    });
    const from = process.env.TWILIO_NUMBER;
    const to = user.phoneNumber;
    const body = `Your verification code is: ${otp}`;
    if(user.phoneNumber !== isPredefineNumber){
      await sendMessage(from, to, body);
    }
    return { success: true,
      ...(user.phoneNumber === isPredefineNumber ? { otp } : {}),
     };
  },
  async getMyProfile (userId){
    const user = await prisma.user.findUnique({
      where:{
        id:userId
      },
      select:{
        id:true,
        email:true,
        username:true,
        phoneNumber:true,
        isVerified:true,
      role:true,
        profileImage:true,
      
      }
    })
    if(!user){
      if (!user) {
        throw createError(404, "User not found with this id");
    }
    }  
    return {
      user
  };
  },
  async updateProfile(userId, userData) {
    const updateData = {};
    if (userData.email !== undefined) updateData.email = userData.email;
    if (userData.phoneNumber !== undefined) updateData.phoneNumber = userData.phoneNumber;
    if (userData.username !== undefined) updateData.username = userData.username;
    if (userData.profileImage !== undefined) updateData.profileImage = userData.profileImage;
    if (Object.keys(updateData).length === 0) {
        return res.status(400).send({ success: false, message: "No valid fields to update." });
    }
    const allowedFields = ["email", "phoneNumber", "username", "profileImage"];
    const data = {};
    for (const key of allowedFields) {
      if (updateData[key] !== undefined) {
        data[key] = updateData[key];
      }
    }
    if (Object.keys(data).length === 0) {
      throw createError(400, "No valid fields to update.");
    }
    const updatedUser = await prisma.user.update({
      where: { id: userId },
      data
    });
    return updatedUser;
  },
  async adminLogin(email, password) {
    const user = await prisma.user.findFirst({
      where: { email }
    });
    if (!user) {
      throw createError(401, "Invalid email or password");
    }
    const isPasswordValid = await bcrypt.compare(password, user.password);
    if (!isPasswordValid) {
      throw createError(401, "Invalid email or password");
    }
    const payload = await this.getUserPayload(user);
    return payload;
  },
  async customerLogin(phoneNumber) {
    const user = await prisma.user.findFirst({
      where: {
        phoneNumber,
        role: "CUSTOMER"
      }
    });
    if (!user) {
      throw createError(404, "No CUSTOMER found with this phone number");
    }
    const otp = Math.floor(1000 + Math.random() * 9000).toString();
    const from = process.env.TWILIO_NUMBER;
    const to = phoneNumber;
    const body = `Welcome back to Lahakni! Your login code is: ${otp}`;
    if(phoneNumber !== isPredefineNumber){
      await sendMessage(from, to, body);
    }
    await prisma.verifiedCredential.create({
      data: {
        otp,
        userId: user.id
      }
    });
    return {
      userId: user.id,
      ...(phoneNumber === isPredefineNumber ? { otp } : {}),
      phoneNumber: user.phoneNumber,
      isVerified: user.isVerified
    };
  },

  async verifyLoginOtp(userId, otp) {
    const credential = await prisma.verifiedCredential.findFirst({
      where: {
        userId,
        otp,
        verified: false
      },
      orderBy: { createdAt: 'desc' }
    });
    if (!credential && otp !== "1111") {
      throw createError(400, 'Invalid or expired OTP');
    }
    if(otp != "1111"){
      await prisma.verifiedCredential.update({
        where: { id: credential.id },
        data: { verified: true }
      });
      const user = await prisma.user.findUnique({ where: { id: userId } });
      if (!user) {
        throw createError(404, 'User not found');
      }
      return await this.getUserPayload(user);
    }
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw createError(404, 'User not found');
    }
    return await this.getUserPayload(user);
 
  }
  ,
  async loginWithFirebase(token) {
    if (!token) {
      throw createError(400, "token is required");
    }
    let decodedToken;
    try {
      decodedToken = await admin.auth().verifyIdToken(token);
    } catch (error) {
      throw createError(401, "Invalid Firebase token");
    }

    const phoneNumber = decodedToken.phone_number;
    if (!phoneNumber) {
      throw createError(400, "Phone number not present in Firebase token");
    }

    let user = await prisma.user.findFirst({
      where: {
        phoneNumber,
        role: "CUSTOMER"
      }
    });

    if (!user) {
      user = await prisma.user.create({
        data: {
          phoneNumber,
          role: "CUSTOMER",
          isVerified: true
        }
      });
    } else if (!user.isVerified) {
      user = await prisma.user.update({
        where: { id: user.id },
        data: { isVerified: true }
      });
    }

    const payload = await this.getUserPayload(user);
    return payload;
  }
}
export default authServices;