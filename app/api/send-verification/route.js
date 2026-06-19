import nodemailer from 'nodemailer';
import { initializeApp, getApps, cert } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

export const runtime = 'nodejs';

export async function POST(request) {
  try {
    const { email } = await request.json();

    if (!email) {
      return Response.json({ error: 'Missing email' }, { status: 400 });
    }

    // Initialize Firebase Admin
    const adminApp =
      getApps().find((a) => a.name === 'admin') ??
      initializeApp(
        {
          credential: cert({
            projectId:   process.env.FIREBASE_ADMIN_PROJECT_ID,
            clientEmail: process.env.FIREBASE_ADMIN_CLIENT_EMAIL,
            privateKey:  process.env.FIREBASE_ADMIN_PRIVATE_KEY?.replace(/\\n/g, '\n'),
          }),
        },
        'admin'
      );

    const adminAuth = getAuth(adminApp);

    // Generate verification link
    const verificationLink = await adminAuth.generateEmailVerificationLink(email, {
      url: `${process.env.NEXT_PUBLIC_APP_URL}/landing_page`,
    });

    // Send via Gmail SMTP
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
      subject: 'Verify your AmbagPlus account',
     html: `
      <!DOCTYPE html>
      <html>
        <body style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 2rem; color: #333;">
          <h2 style="color: #1a6b3c;">Verify your AmbagPlus account</h2>
          <p>Click the button below to verify your email and activate your account.</p>
          
            href="${verificationLink}"
            style="display:inline-block; padding: 0.85rem 2rem; background-color: #2d7a2d; color: #fff; border-radius: 8px; text-decoration: none; font-weight: bold; margin: 1rem 0;"
          >
            Verify Email
          </a>
          <p style="color: #888; font-size: 0.85rem;">
            If you didn't sign up for AmbagPlus, ignore this email.
          </p>
        </body>
      </html>
    `,
    });

    return Response.json({ sent: true });

  } catch (err) {
    console.error('[send-verification] code:', err.code);
    console.error('[send-verification] message:', err.message);
    return Response.json({ error: err.message }, { status: 500 });
  }
}