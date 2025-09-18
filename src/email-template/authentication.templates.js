export function getForgotPasswordTemplate(userName, otp){
    return `
      <div style="max-width: 600px; margin: 0 auto; padding: 20px; font-family: Arial, sans-serif; border: 1px solid #ddd; border-radius: 10px;">
        <h2 style="color: #333; text-align: center;">Hi ${userName},</h2>
        <p style="font-size: 16px; color: #666; text-align: center;">
          We received a request to reset the password for your <strong>${process.env.APP_NAME}</strong> account. Use the One-Time Password (OTP) below to reset your password:
        </p>
        
        <div style="text-align: center; margin: 30px 0;">
          <span style="font-size: 22px; font-weight: bold; color: #E91E63; padding: 10px 20px; border: 2px dashed #E91E63; border-radius: 5px;">${otp}</span>
        </div>

        <p style="font-size: 16px; color: #666; text-align: center;">This OTP is valid for the next 10 minutes.</p>

        <p style="font-size: 16px; color: #666; text-align: center;">If you did not request this, you can safely ignore this email.</p>
      </div>
    `
}