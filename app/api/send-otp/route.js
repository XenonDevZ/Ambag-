import nodemailer from 'nodemailer';

export const runtime = 'nodejs';

export async function POST(request) {
  try {
    const { email, otp } = await request.json();

    if (!email || !otp) {
      return Response.json({ error: 'Missing email or OTP' }, { status: 400 });
    }

    const transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: process.env.GMAIL_USER,
        pass: process.env.GMAIL_APP_PASSWORD,
      },
    });

    await transporter.sendMail({
      from: `"AmbagPlus" <${process.env.GMAIL_USER}>`,
      to: email,
      subject: 'Your AmbagPlus One-Time PIN',
      html: `
        <!DOCTYPE html>
        <html>
          <body style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 2rem; color: #333;">
            <h2 style="color: #1a6b3c;">Your AmbagPlus OTP</h2>
            <p>Use the code below to verify your account. It expires in <strong>10 minutes</strong>.</p>
            <div style="font-size: 2.5rem; font-weight: bold; letter-spacing: 0.5rem; color: #1a6b3c; background: #f0faf4; padding: 1.5rem; border-radius: 12px; text-align: center; margin: 1.5rem 0;">
              ${otp}
            </div>
            <p style="color: #888; font-size: 0.85rem;">
              If you didn't sign up for AmbagPlus, ignore this email.<br/>
              Note: Delivery may take 2–10 minutes depending on your email provider.
            </p>
          </body>
        </html>
      `,
    });

    return Response.json({ sent: true });
  } catch (err) {
    console.error('[send-otp] code:', err.code);
    console.error('[send-otp] message:', err.message);
    return Response.json({ error: err.message }, { status: 500 });
  }
}