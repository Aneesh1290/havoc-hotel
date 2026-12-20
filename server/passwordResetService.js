import crypto from 'crypto';
import bcrypt from 'bcrypt';
import db from './db.js';
import { getMailTransporter } from './emailService.js';
import { sendWhatsAppTemplate } from './whatsappService.js';

function getSettingValue(key, fallback = null) {
  try {
    const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
    if (!row) return fallback;
    try {
      return JSON.parse(row.value);
    } catch {
      return row.value;
    }
  } catch {
    return fallback;
  }
}

/**
 * Retrieve the 2 designated alert emails and 2 designated alert phone numbers
 * from SQLite settings (configured in Admin -> Settings), with env var fallback.
 */
export function getResetAlertRecipients() {
  let emails = getSettingValue('resetAlertEmails', null);
  if (!Array.isArray(emails)) {
    const envEmails = process.env.RESET_ALERT_EMAILS || '';
    emails = envEmails.split(',').map(e => e.trim()).filter(Boolean);
  }
  emails = emails.map(e => String(e || '').trim()).filter(Boolean).slice(0, 2);

  let phones = getSettingValue('resetAlertPhones', null);
  if (!Array.isArray(phones)) {
    const envPhones = process.env.RESET_ALERT_PHONES || '';
    phones = envPhones.split(',').map(p => p.trim()).filter(Boolean);
  }
  phones = phones.map(p => String(p || '').trim()).filter(Boolean).slice(0, 2);

  return { emails, phones };
}

/**
 * Normalize a phone number into { countryCode, phoneNumber } for Interakt API.
 */
function parsePhoneForInterakt(rawPhone) {
  const digits = String(rawPhone || '').replace(/\D/g, '');
  if (!digits) return null;
  if (digits.length === 10) {
    return { countryCode: '+91', phoneNumber: digits };
  }
  if (digits.length > 10) {
    const phoneNumber = digits.slice(-10);
    const countryCode = `+${digits.slice(0, -10)}`;
    return { countryCode, phoneNumber };
  }
  return { countryCode: '+91', phoneNumber: digits };
}

/**
 * Send a WhatsApp alert via Interakt API if configured.
 */
async function sendInteraktAlert(phone, templateName, bodyValues) {
  const apiKey = process.env.INTERAKT_API_KEY || getSettingValue('interaktApiKey', '');
  if (!apiKey) {
    console.warn(`[PasswordReset] Interakt API key not configured. Skipped WhatsApp alert to ${phone}.`);
    return { success: false, reason: 'Interakt API key not configured' };
  }

  const parsed = parsePhoneForInterakt(phone);
  if (!parsed) {
    return { success: false, reason: 'Invalid phone number' };
  }

  try {
    const res = await fetch('https://api.interakt.ai/v1/public/message/', {
      method: 'POST',
      headers: {
        'Authorization': `Basic ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        countryCode: parsed.countryCode,
        phoneNumber: parsed.phoneNumber,
        callbackData: 'password_reset_alert',
        type: 'Template',
        template: {
          name: templateName,
          languageCode: 'en',
          bodyValues
        }
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      console.error(`[PasswordReset] Interakt alert failed for ${phone}:`, data);
      return { success: false, error: data };
    }
    console.log(`[PasswordReset] ✓ WhatsApp reset alert sent to ${phone}`);
    return { success: true, data };
  } catch (err) {
    console.error(`[PasswordReset] Interakt network error for ${phone}:`, err.message);
    return { success: false, error: err.message };
  }
}

/**
 * Generate a 6-digit OTP, hash it with bcrypt, and store it in password_reset_tokens (15-min TTL).
 */
export function createResetOtp(accountType, identifier) {
  const cleanId = String(identifier || '').trim().toLowerCase();
  // Invalidate any previous unused tokens for this account
  db.prepare(
    'UPDATE password_reset_tokens SET used = 1 WHERE account_type = ? AND LOWER(identifier) = ? AND used = 0'
  ).run(accountType, cleanId);

  const otp = String(crypto.randomInt(100000, 1000000));
  const otpHash = bcrypt.hashSync(otp, 10);
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

  db.prepare(
    'INSERT INTO password_reset_tokens (account_type, identifier, otp_hash, expires_at, used) VALUES (?, ?, ?, ?, 0)'
  ).run(accountType, cleanId, otpHash, expiresAt);

  return { otp, expiresAt };
}

/**
 * Verify a 6-digit OTP and mark it used on success.
 */
export function verifyAndConsumeOtp(accountType, identifier, otp) {
  const cleanId = String(identifier || '').trim().toLowerCase();
  const cleanOtp = String(otp || '').trim();
  if (!cleanOtp || cleanOtp.length !== 6) {
    return { valid: false, error: 'Please enter a valid 6-digit reset code.' };
  }

  const token = db.prepare(
    `SELECT * FROM password_reset_tokens
     WHERE account_type = ? AND LOWER(identifier) = ? AND used = 0
     ORDER BY id DESC LIMIT 1`
  ).get(accountType, cleanId);

  if (!token) {
    return { valid: false, error: 'No active reset request found. Please request a new code.' };
  }

  if (new Date(token.expires_at).getTime() < Date.now()) {
    db.prepare('UPDATE password_reset_tokens SET used = 1 WHERE id = ?').run(token.id);
    return { valid: false, error: 'Reset code has expired. Please request a new code.' };
  }

  const match = bcrypt.compareSync(cleanOtp, token.otp_hash);
  if (!match) {
    return { valid: false, error: 'Invalid reset code. Please check and try again.' };
  }

  db.prepare('UPDATE password_reset_tokens SET used = 1 WHERE id = ?').run(token.id);
  return { valid: true };
}

/**
 * Dispatch password reset alerts to the 2 designated emails & 2 designated phone numbers
 * (plus the user's own email when resetting a guest account).
 */
export async function sendResetAlertNotifications({
  accountType,
  identifier,
  userName = null,
  userPhone = null,
  otp = null,
  eventType = 'OTP_REQUESTED',
  ipAddress = 'Unknown'
}) {
  const { emails, phones } = getResetAlertRecipients();
  const timestamp = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
  const roleLabel = accountType === 'admin' ? 'Staff/Admin' : 'Customer';
  const displayName = (userName && String(userName).trim()) || String(identifier);
  const isOtpEvent = eventType === 'OTP_REQUESTED';

  const subject = isOtpEvent
    ? `[Security Alert] ${roleLabel} Password Reset Requested (${identifier})`
    : `[Security Alert] ${roleLabel} Password Changed (${identifier})`;

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; max-width: 560px; margin: 0 auto; background: #FFFFFF; border: 1px solid #E5E7EB; border-radius: 12px; overflow: hidden;">
      <div style="background: #0A192F; color: #FFFFFF; padding: 20px 24px;">
        <h2 style="margin: 0; font-size: 18px;">Hotel Sabharwal Hospitality — Security Alert</h2>
      </div>
      <div style="padding: 24px; color: #1F2937; font-size: 14px; line-height: 1.6;">
        <p style="margin-top: 0;">
          ${isOtpEvent
            ? `A password reset verification code was requested for the <strong>${roleLabel}</strong> account <strong>${identifier}</strong>.`
            : `The password for the <strong>${roleLabel}</strong> account <strong>${identifier}</strong> was successfully reset.`}
        </p>
        ${isOtpEvent && otp ? `
          <div style="margin: 20px 0; padding: 16px; background: #F0F9FF; border: 1px solid #BAE6FD; border-radius: 8px; text-align: center;">
            <div style="font-size: 12px; text-transform: uppercase; letter-spacing: 1px; color: #0369A1; font-weight: 600;">One-Time Verification Code</div>
            <div style="font-size: 32px; font-weight: 800; letter-spacing: 6px; color: #0C4A6E; margin-top: 6px;">${otp}</div>
            <div style="font-size: 12px; color: #64748B; margin-top: 6px;">Valid for 15 minutes. Do not share this code.</div>
          </div>
        ` : ''}
        <table style="width: 100%; border-collapse: collapse; font-size: 13px; color: #4B5563; margin-top: 12px;">
          <tr><td style="padding: 6px 0; font-weight: 600;">Account Type:</td><td style="padding: 6px 0; text-align: right;">${roleLabel}</td></tr>
          <tr><td style="padding: 6px 0; font-weight: 600;">Account:</td><td style="padding: 6px 0; text-align: right;">${identifier}</td></tr>
          <tr><td style="padding: 6px 0; font-weight: 600;">Time (IST):</td><td style="padding: 6px 0; text-align: right;">${timestamp}</td></tr>
          <tr><td style="padding: 6px 0; font-weight: 600;">IP Address:</td><td style="padding: 6px 0; text-align: right;">${ipAddress}</td></tr>
        </table>
      </div>
    </div>
  `;

  const text = isOtpEvent
    ? `Security Alert: ${roleLabel} password reset requested for ${identifier}. Code: ${otp || 'N/A'} (valid 15 mins). Time: ${timestamp} IST. IP: ${ipAddress}.`
    : `Security Alert: ${roleLabel} password was successfully reset for ${identifier}. Time: ${timestamp} IST. IP: ${ipAddress}.`;

  // Email routing:
  // - Guest OTP requests go to the guest's own email.
  // - Staff/Admin OTP requests (and completion alerts) go to the 2 designated admin emails.
  const emailRecipientSet = new Set();
  if (accountType === 'guest') {
    if (identifier && identifier.includes('@')) {
      emailRecipientSet.add(String(identifier).trim().toLowerCase());
    }
    if (!isOtpEvent) {
      emails.forEach(e => emailRecipientSet.add(e.toLowerCase()));
    }
  } else {
    emails.forEach(e => emailRecipientSet.add(e.toLowerCase()));
  }
  const emailRecipients = Array.from(emailRecipientSet);

  const mailConfig = getMailTransporter();
  const emailResults = [];
  if (mailConfig && emailRecipients.length > 0) {
    const { transporter, fromEmail, senderName } = mailConfig;
    for (const to of emailRecipients) {
      try {
        await transporter.sendMail({
          from: `"${senderName}" <${fromEmail}>`,
          to,
          subject,
          html,
          text
        });
        console.log(`[PasswordReset] ✓ Alert email sent to ${to}`);
        emailResults.push({ to, success: true });
      } catch (err) {
        console.error(`[PasswordReset] ✕ Failed to send alert email to ${to}:`, err.message);
        emailResults.push({ to, success: false, error: err.message });
      }
    }
  } else {
    console.warn(`[PasswordReset] Email alert skipped (SMTP configured: ${!!mailConfig}, recipients: ${emailRecipients.length}).`);
  }

  // WhatsApp routing:
  // - Guest OTP goes to the customer's registered phone number (if present).
  // - Staff/Admin OTP & completion alerts go to the 2 designated admin alert phone numbers.
  const targetPhones = accountType === 'guest'
    ? (userPhone ? [userPhone] : [])
    : phones;

  // WhatsApp routing (Interakt Authentication OTP template with Copy Code button):
  // - Guest OTP goes to the customer's registered phone number (if present).
  // - Staff/Admin OTP goes to the 2 designated admin alert phone numbers.
  const templateName = getSettingValue('interaktResetTemplate', 'account_otp_code');
  const languageCode = getSettingValue('interaktLanguageCode', 'en') || 'en';
  const phoneResults = [];
  if (isOtpEvent && otp) {
    for (const phone of targetPhones) {
      const otpStr = String(otp);
      const r = await sendWhatsAppTemplate({
        phone,
        templateName,
        languageCode,
        bodyValues: [otpStr],
        buttonValues: { '0': [otpStr] },
        callbackData: `password_reset_${accountType}`
      });
      phoneResults.push({ phone, ...r });
    }
  }

  return {
    emailsSent: emailResults.filter(r => r.success).length,
    phonesSent: phoneResults.filter(r => r.success).length,
    configuredEmails: emails.length,
    configuredPhones: phones.length
  };
}
