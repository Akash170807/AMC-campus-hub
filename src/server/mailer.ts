import nodemailer from 'nodemailer';

export interface ResetEmailResult {
  configured: boolean;
  sent: boolean;
}

export function isMailerConfigured(): boolean {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

export async function sendPasswordResetEmail(params: {
  toEmail: string;
  studentName: string;
  usn: string;
  resetToken: string;
  resetUrl: string;
}): Promise<ResetEmailResult> {
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS;

  if (!host || !user || !pass) {
    return { configured: false, sent: false };
  }

  const port = Number(process.env.SMTP_PORT || 587);
  const secure = process.env.SMTP_SECURE === 'true' || port === 465;
  const from = process.env.SMTP_FROM?.trim() || `AMC Campus Hub <${user}>`;

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass },
  });

  const safeName = params.studentName.replace(/[<>]/g, '');
  const textBody = [
    `Hello ${safeName} (${params.usn}),`,
    '',
    'We received a request to reset your AMC Campus Hub student password.',
    `Reset link (expires in 15 minutes): ${params.resetUrl}`,
    `Or paste this verification token on the Reset Password form: ${params.resetToken}`,
    '',
    'If you did not request this password reset, you can safely ignore this email.',
    'AMC Engineering College — AMC Campus Hub',
  ].join('\n');

  const htmlBody = `
    <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; color: #0B1D3A;">
      <h2 style="color: #0B1D3A; margin-bottom: 8px;">AMC Campus Hub Password Reset</h2>
      <p>Hello <strong>${safeName}</strong> (${params.usn}),</p>
      <p>We received a request to reset your AMC Engineering College Student Portal password.</p>
      <p style="margin: 20px 0;">
        <a href="${params.resetUrl}" style="background: #0B1D3A; color: #FFFFFF; padding: 12px 20px; border-radius: 8px; text-decoration: none; font-weight: bold; display: inline-block;">
          Reset Student Password
        </a>
      </p>
      <p style="font-size: 13px; color: #475569;">
        This link and token expire in <strong>15 minutes</strong> and can only be used once.
      </p>
      <p style="font-size: 12px; color: #475569;">
        Reset Token: <code style="background: #F1F5F9; padding: 2px 6px; border-radius: 4px;">${params.resetToken}</code>
      </p>
      <p style="font-size: 12px; color: #64748B;">If you did not request this reset, please ignore this email.</p>
    </div>
  `;

  await transporter.sendMail({
    from,
    to: params.toEmail,
    subject: 'AMC Campus Hub — Student Password Reset',
    text: textBody,
    html: htmlBody,
  });

  return { configured: true, sent: true };
}
