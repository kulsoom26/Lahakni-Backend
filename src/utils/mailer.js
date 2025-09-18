import nodemailer from "nodemailer";
import dotenv from "dotenv";

dotenv.config();

let transporter = null;

export const createTransporter = () => {
    console.log("Creating new transporter...",process.env.SMTP_HOST, process.env.SMTP_PORT, process.env.SMTP_USERNAME, process.env.SMTP_PASSWORD);

    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT), 
      secure: Number(process.env.SMTP_PORT) === 465, 
      auth: {
        user: process.env.SMTP_USERNAME,
        pass: process.env.SMTP_PASSWORD,
      },
    });
  return transporter;
};

// 🚀 test send
// (async () => {
//   try {
//     const transporter = createTransporter();

//     const info = await transporter.sendMail({
//       from: `"Lahakni" <${process.env.SMTP_USERNAME}>`,
//       to: "test-vlrdip1as@srv1.mail-tester.com", // Mail-tester address
//       subject: "Test email from Lahakni",
//       text: "This is a test email to check SPF, DKIM, DMARC setup.",
//     });

//     console.log("✅ Message sent:", info.messageId);
//   } catch (err) {
//     console.error("❌ Error sending email:", err);
//   }
// })();
