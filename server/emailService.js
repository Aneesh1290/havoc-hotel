import nodemailer from 'nodemailer';
import db from './db.js';

// Retrieve an active SMTP transporter configured via Environment Variables or Admin Settings
export function getMailTransporter() {
  // 1. First check environment variables
  const envUser = process.env.SMTP_USER || process.env.GMAIL_USER;
  const envPass = process.env.SMTP_PASS || process.env.GMAIL_APP_PASSWORD;
  const envHost = process.env.SMTP_HOST || 'smtp.gmail.com';
  const envPort = process.env.SMTP_PORT ? parseInt(process.env.SMTP_PORT) : 465;

  if (envUser && envPass) {
    return {
      transporter: nodemailer.createTransport({
        host: envHost,
        port: envPort,
        secure: envPort === 465, // true for 465, false for 587
        auth: {
          user: envUser,
          pass: envPass
        }
      }),
      fromEmail: envUser,
      senderName: process.env.SMTP_FROM_NAME || 'Hotel Sabharwal Hospitality'
    };
  }

  // 2. Fall back to settings stored in SQLite database
  try {
    const getSetting = (key) => {
      const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
      if (!row) return '';
      try {
        return JSON.parse(row.value);
      } catch (e) {
        return row.value;
      }
    };

    const dbUser = getSetting('smtpUser');
    const dbPass = getSetting('smtpPass');
    const dbHost = getSetting('smtpHost') || 'smtp.gmail.com';
    const dbPort = parseInt(getSetting('smtpPort')) || 465;
    const dbFromName = getSetting('smtpFromName') || 'Hotel Sabharwal Hospitality';

    if (dbUser && dbPass) {
      return {
        transporter: nodemailer.createTransport({
          host: dbHost,
          port: dbPort,
          secure: dbPort === 465,
          auth: {
            user: dbUser,
            pass: dbPass
          }
        }),
        fromEmail: dbUser,
        senderName: dbFromName
      };
    }
  } catch (err) {
    console.error('[EmailService] Error retrieving SMTP settings from database:', err);
  }

  return null;
}

// Format date into human-readable format
function formatDate(dateStr) {
  try {
    const d = new Date(dateStr);
    return d.toLocaleDateString('en-IN', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    });
  } catch (e) {
    return dateStr;
  }
}

// Format order reference as #PAID_<PROP>_<ID> or #UNPAID_<PROP>_<ID>
function formatOrderRef(booking) {
  const id = booking?.id;
  if (id == null || id === '') return 'PENDING';
  const raw = String(id).replace(/^#/, '');
  const numPart = /^\d+$/.test(raw) ? raw.padStart(3, '0') : raw.slice(0, 8).toUpperCase();
  const status = String(booking?.status || '').toLowerCase();
  const method = String(booking?.paymentMethod || '').toLowerCase();
  const isPaid = !(status.includes('unpaid') || status.includes('pay at desk') || status.includes('pending')) &&
    (status.includes('paid') || method.includes('online') || method.includes('icici') || method.includes('gateway') || method.includes('upi') || method.includes('card'));
  const lowerName = String(booking?.hotelName || '').trim().toLowerCase();
  let propCode = 'HSH';
  if (lowerName.includes('residency')) propCode = 'HSR';
  else if (lowerName.includes('viceroy')) propCode = 'HSV';
  else if (lowerName.includes('inn')) propCode = 'HSI';
  else {
    const words = lowerName.split(/\s+/).filter(Boolean);
    propCode = words.length === 0 ? 'HSH' : (words.length === 1 ? words[0].slice(0, 3).toUpperCase() : words.map(w => w[0]).join('').slice(0, 4).toUpperCase());
  }
  return `#${isPaid ? 'PAID' : 'UNPAID'}_${propCode}_${numPart}`;
}

// Generate premium HTML confirmation email
export function generateBookingConfirmationHtml(booking) {
  const checkInFormatted = formatDate(booking.checkIn);
  const checkOutFormatted = formatDate(booking.checkOut);
  const bookingId = formatOrderRef(booking);
  const amountFormatted = Number(booking.amount || 0).toLocaleString('en-IN');

  return `
  <!DOCTYPE html>
  <html>
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Booking Confirmation - Hotel Sabharwal</title>
  </head>
  <body style="margin: 0; padding: 0; background-color: #F3F4F6; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1F2937;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color: #F3F4F6; padding: 30px 15px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" style="max-width: 600px; background-color: #FFFFFF; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.06);">
            
            <!-- Header Banner -->
            <tr>
              <td style="background-color: #0A192F; padding: 36px 30px; text-align: center;">
                <h1 style="color: #FFFFFF; margin: 0; font-size: 24px; font-weight: 700; letter-spacing: 1px; text-transform: uppercase;">
                  HOTEL SABHARWAL
                </h1>
                <p style="color: #93C5FD; margin: 6px 0 0 0; font-size: 13px; letter-spacing: 2px; text-transform: uppercase;">
                  HOSPITALITY • ESTD. 1965
                </p>
              </td>
            </tr>

            <!-- Confirmation Badge -->
            <tr>
              <td style="padding: 32px 30px 20px 30px; text-align: center;">
                <div style="display: inline-block; background-color: #ECFDF5; color: #047857; font-weight: 600; font-size: 14px; padding: 6px 18px; border-radius: 30px; border: 1px solid #A7F3D0;">
                  ✓ Reservation Confirmed
                </div>
                <h2 style="color: #111827; margin: 18px 0 8px 0; font-size: 22px; font-weight: 700;">
                  We look forward to welcoming you, ${booking.name}!
                </h2>
                <p style="color: #6B7280; margin: 0; font-size: 15px; line-height: 1.5;">
                  Thank you for booking with us. Below are the complete details of your confirmed reservation.
                </p>
              </td>
            </tr>

            <!-- Booking Overview Card -->
            <tr>
              <td style="padding: 10px 30px 20px 30px;">
                <table role="presentation" width="100%" style="background-color: #F9FAFB; border-radius: 12px; border: 1px solid #E5E7EB; padding: 20px;">
                  <tr>
                    <td style="padding-bottom: 12px; border-bottom: 1px solid #E5E7EB;">
                      <span style="font-size: 12px; text-transform: uppercase; color: #6B7280; font-weight: 600;">Booking Reference</span>
                      <div style="font-size: 18px; font-weight: 700; color: #1E3A8A; margin-top: 2px;">${bookingId}</div>
                    </td>
                  </tr>
                  <tr>
                    <td style="padding-top: 14px;">
                      <span style="font-size: 12px; text-transform: uppercase; color: #6B7280; font-weight: 600;">Property / Hotel</span>
                      <div style="font-size: 16px; font-weight: 700; color: #111827; margin-top: 2px;">${booking.hotelName}</div>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>

            <!-- Stay Details Grid -->
            <tr>
              <td style="padding: 0 30px 20px 30px;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                  <tr>
                    <td width="48%" style="background-color: #EFF6FF; border-radius: 10px; padding: 16px; border: 1px solid #DBEAFE;">
                      <div style="font-size: 12px; text-transform: uppercase; color: #1E40AF; font-weight: 600;">Check-In</div>
                      <div style="font-size: 15px; font-weight: 700; color: #1E3A8A; margin-top: 4px;">${checkInFormatted}</div>
                      <div style="font-size: 12px; color: #60A5FA; margin-top: 2px;">From 2:00 PM</div>
                    </td>
                    <td width="4%"></td>
                    <td width="48%" style="background-color: #EFF6FF; border-radius: 10px; padding: 16px; border: 1px solid #DBEAFE;">
                      <div style="font-size: 12px; text-transform: uppercase; color: #1E40AF; font-weight: 600;">Check-Out</div>
                      <div style="font-size: 15px; font-weight: 700; color: #1E3A8A; margin-top: 4px;">${checkOutFormatted}</div>
                      <div style="font-size: 12px; color: #60A5FA; margin-top: 2px;">Until 11:00 AM</div>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>

            <!-- Reservation Specifications -->
            <tr>
              <td style="padding: 0 30px 20px 30px;">
                <table role="presentation" width="100%" style="border-collapse: collapse; font-size: 14px;">
                  <tr style="border-bottom: 1px solid #F3F4F6;">
                    <td style="padding: 10px 0; color: #6B7280;">Number of Rooms:</td>
                    <td style="padding: 10px 0; text-align: right; font-weight: 600; color: #111827;">${booking.rooms || 1} Room(s)</td>
                  </tr>
                  <tr style="border-bottom: 1px solid #F3F4F6;">
                    <td style="padding: 10px 0; color: #6B7280;">Guests:</td>
                    <td style="padding: 10px 0; text-align: right; font-weight: 600; color: #111827;">${booking.adults || 1} Adult(s)${booking.children ? `, ${booking.children} Child(ren)` : ''}</td>
                  </tr>
                  <tr style="border-bottom: 1px solid #F3F4F6;">
                    <td style="padding: 10px 0; color: #6B7280;">Primary Contact:</td>
                    <td style="padding: 10px 0; text-align: right; font-weight: 600; color: #111827;">${booking.phone || 'N/A'}</td>
                  </tr>
                  ${booking.notes ? `
                  <tr style="border-bottom: 1px solid #F3F4F6;">
                    <td style="padding: 10px 0; color: #6B7280;">Special Requests:</td>
                    <td style="padding: 10px 0; text-align: right; font-weight: 500; color: #111827;">${booking.notes}</td>
                  </tr>
                  ` : ''}
                  <tr>
                    <td style="padding: 14px 0 6px 0; font-size: 16px; font-weight: 700; color: #111827;">Total Paid:</td>
                    <td style="padding: 14px 0 6px 0; text-align: right; font-size: 20px; font-weight: 800; color: #047857;">₹${amountFormatted}</td>
                  </tr>
                </table>
              </td>
            </tr>

            <!-- Notice / Help Box -->
            <tr>
              <td style="padding: 10px 30px 30px 30px;">
                <div style="background-color: #FFFBEB; border: 1px solid #FDE68A; border-radius: 10px; padding: 14px 18px; font-size: 13px; color: #92400E; line-height: 1.5;">
                  <strong>Need to manage or reschedule your stay?</strong><br>
                  Log into your account anytime at our guest portal using your email address <strong>${booking.email}</strong>.
                </div>
              </td>
            </tr>

            <!-- Footer -->
            <tr>
              <td style="background-color: #F9FAFB; border-top: 1px solid #E5E7EB; padding: 24px 30px; text-align: center; font-size: 12px; color: #9CA3AF; line-height: 1.6;">
                Sabharwal Hospitality • A unit of Sabharwal Group • Estd. 1965<br>
                For assistance or front desk enquiries, please reply to this email or contact support.
              </td>
            </tr>

          </table>
        </td>
      </tr>
    </table>
  </body>
  </html>
  `;
}

// Retrieve designated hotel email(s) that should receive a copy of every booking confirmation
export function getBookingNotificationEmails() {
  let raw = process.env.BOOKING_NOTIFICATION_EMAIL || '';
  if (!raw) {
    try {
      const row = db.prepare('SELECT value FROM settings WHERE key = ?').get('bookingNotificationEmail');
      if (row) {
        try {
          const parsed = JSON.parse(row.value);
          raw = Array.isArray(parsed) ? parsed.join(',') : String(parsed || '');
        } catch {
          raw = String(row.value || '');
        }
      }
    } catch (err) {
      console.error('[EmailService] Error reading bookingNotificationEmail:', err);
    }
  }
  return raw
    .split(',')
    .map(e => e.trim())
    .filter(e => e && e.includes('@'));
}

// Function to trigger sending confirmation mail (to guest + designated booking notification email(s))
export async function sendBookingConfirmationEmail(booking) {
  const adminEmails = getBookingNotificationEmails();
  const guestEmail = (booking.email || '').trim();

  if (!guestEmail && adminEmails.length === 0) {
    console.log('[EmailService] Skipped sending email: No customer email or booking notification email configured.');
    return { success: false, reason: 'No recipients configured' };
  }

  const mailConfig = getMailTransporter();
  if (!mailConfig) {
    console.warn('[EmailService] SMTP credentials not configured (GMAIL_USER & GMAIL_APP_PASSWORD or Admin Settings). Email was not sent.');
    return { success: false, reason: 'SMTP credentials not configured' };
  }

  const { transporter, fromEmail, senderName } = mailConfig;
  const bookingRef = formatOrderRef(booking);
  const htmlContent = generateBookingConfirmationHtml(booking);
  const textContent = `Hello ${booking.name},\n\nYour reservation at ${booking.hotelName} is confirmed!\n\nBooking ID: ${bookingRef}\nCheck-in: ${formatDate(booking.checkIn)}\nCheck-out: ${formatDate(booking.checkOut)}\nRooms: ${booking.rooms || 1}\nAmount: ₹${Number(booking.amount || 0).toLocaleString('en-IN')}\nGuest Email: ${guestEmail || 'N/A'}\nGuest Phone: ${booking.phone || 'N/A'}\n\nThank you for choosing Hotel Sabharwal Hospitality.`;

  let guestResult = null;
  if (guestEmail) {
    try {
      const info = await transporter.sendMail({
        from: `"${senderName}" <${fromEmail}>`,
        to: guestEmail,
        subject: `Booking Confirmed: ${booking.hotelName} (${bookingRef})`,
        html: htmlContent,
        text: textContent
      });
      console.log(`[EmailService] ✓ Booking confirmation email sent to ${guestEmail} (MessageId: ${info.messageId})`);
      guestResult = { success: true, messageId: info.messageId };
    } catch (error) {
      console.error(`[EmailService] ✕ Failed to send booking confirmation email to ${guestEmail}:`, error.message);
      guestResult = { success: false, error: error.message };
    }
  }

  // Send copy to designated booking notification email(s)
  const adminRecipients = adminEmails.filter(e => e.toLowerCase() !== guestEmail.toLowerCase());
  const adminResults = [];
  for (const adminEmail of adminRecipients) {
    try {
      const info = await transporter.sendMail({
        from: `"${senderName}" <${fromEmail}>`,
        to: adminEmail,
        subject: `[New Booking] ${bookingRef} — ${booking.hotelName} (${booking.name || 'Guest'})`,
        html: htmlContent,
        text: textContent
      });
      console.log(`[EmailService] ✓ Booking notification copy sent to ${adminEmail} (MessageId: ${info.messageId})`);
      adminResults.push({ to: adminEmail, success: true, messageId: info.messageId });
    } catch (error) {
      console.error(`[EmailService] ✕ Failed to send booking notification copy to ${adminEmail}:`, error.message);
      adminResults.push({ to: adminEmail, success: false, error: error.message });
    }
  }

  const anySuccess = Boolean(guestResult?.success) || adminResults.some(r => r.success);
  return { success: anySuccess, guestResult, adminResults };
}

// Send custom payment link email to a customer
export async function sendPaymentLinkEmail(link, paymentUrl) {
  if (!link || !link.customerEmail) {
    return { success: false, reason: 'No customer email provided' };
  }

  const mailConfig = getMailTransporter();
  if (!mailConfig) {
    console.warn('[EmailService] SMTP credentials not configured. Payment link email was not sent.');
    return { success: false, reason: 'SMTP credentials not configured' };
  }

  const { transporter, fromEmail, senderName } = mailConfig;
  const amountFormatted = Number(link.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const purposeText = link.purpose || 'Hotel Accommodation / Services Payment';

  const html = `
  <!DOCTYPE html>
  <html>
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Payment Request - Hotel Sabharwal</title>
  </head>
  <body style="margin: 0; padding: 0; background-color: #F3F4F6; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1F2937;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color: #F3F4F6; padding: 30px 15px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" style="max-width: 560px; background-color: #FFFFFF; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.06);">
            <tr>
              <td style="background-color: #0A192F; padding: 28px 30px; text-align: center;">
                <h1 style="color: #FFFFFF; margin: 0; font-size: 22px; font-weight: 700; letter-spacing: 1px; text-transform: uppercase;">
                  HOTEL SABHARWAL
                </h1>
                <p style="color: #93C5FD; margin: 6px 0 0 0; font-size: 12px; letter-spacing: 2px; text-transform: uppercase;">
                  SECURE PAYMENT REQUEST
                </p>
              </td>
            </tr>
            <tr>
              <td style="padding: 30px;">
                <p style="margin: 0 0 12px; font-size: 15px;">Hi <strong>${link.customerName || 'Guest'}</strong>,</p>
                <p style="margin: 0 0 22px; font-size: 14px; color: #4B5563; line-height: 1.6;">
                  Here is your secure online payment link from <strong>${link.hotelName || 'Hotel Sabharwal Hospitality'}</strong>.
                </p>
                <div style="background-color: #F9FAFB; border: 1px solid #E5E7EB; border-radius: 12px; padding: 18px 20px; margin-bottom: 24px;">
                  <div style="font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: #6B7280; font-weight: 600;">Amount Due</div>
                  <div style="font-size: 28px; font-weight: 800; color: #0A192F; margin: 4px 0 12px;">₹${amountFormatted}</div>
                  <div style="font-size: 13px; color: #374151; border-top: 1px solid #E5E7EB; padding-top: 10px;">
                    <strong>Purpose:</strong> ${purposeText}<br>
                    <strong>Reference ID:</strong> #${link.id}
                  </div>
                </div>
                <div style="text-align: center; margin-bottom: 20px;">
                  <a href="${paymentUrl}" style="display: inline-block; background-color: #0A192F; color: #FFFFFF; text-decoration: none; font-weight: 700; font-size: 15px; padding: 14px 36px; border-radius: 10px;">
                    Pay ₹${amountFormatted} Now
                  </a>
                </div>
                <p style="margin: 0; font-size: 12px; color: #6B7280; text-align: center; word-break: break-all;">
                  Or copy this link into your browser:<br>
                  <a href="${paymentUrl}" style="color: #2563EB;">${paymentUrl}</a>
                </p>
              </td>
            </tr>
            <tr>
              <td style="background-color: #F9FAFB; border-top: 1px solid #E5E7EB; padding: 18px 30px; text-align: center; font-size: 12px; color: #9CA3AF;">
                Hotel Sabharwal Hospitality • Secure Online Payments (Cards, UPI, Netbanking)
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
  </html>
  `;

  try {
    const info = await transporter.sendMail({
      from: `"${senderName}" <${fromEmail}>`,
      to: link.customerEmail,
      subject: `Payment Request: ₹${amountFormatted} — ${link.hotelName || 'Hotel Sabharwal'}`,
      html,
      text: `Hi ${link.customerName || 'Guest'},\n\nPlease complete your payment of ₹${amountFormatted} for ${purposeText}.\nReference: #${link.id}\n\nPay online: ${paymentUrl}\n\nThank you,\nHotel Sabharwal Hospitality`
    });
    console.log(`[EmailService] ✓ Payment link email sent to ${link.customerEmail} (MessageId: ${info.messageId})`);
    return { success: true, messageId: info.messageId };
  } catch (error) {
    console.error(`[EmailService] ✕ Failed to send payment link email to ${link.customerEmail}:`, error.message);
    return { success: false, error: error.message };
  }
}
