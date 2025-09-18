import dotenv from "dotenv";
dotenv.config();

import twilio from "twilio";

const accountSid = process.env.TWILIO_ACCOUNT_SID;
const authToken = process.env.TWILIO_AUTH_TOKEN;
const phoneNumber = process.env.TWILIO_NUMBER;
if (!accountSid || !authToken) {
    throw new Error('Twilio credentials are not set in environment variables.');
}
const client = twilio(accountSid, authToken);

export async function sendMessage(from, to, body) {
    try {
        const message = await client.messages.create({
            from:phoneNumber,
            to,
            body
        });
        console.log(`Message sent: ${message.sid}`);
        return message.sid;
    } catch (error) {
        console.error('Failed to send message:', error.message);
        throw error;
    }
}