import db from './db.js';

function getSetting(key, fallback = '') {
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

export function getInteraktConfig() {
  const apiKey = (process.env.INTERAKT_API_KEY || getSetting('interaktApiKey', '') || '').trim();
  const bookingTemplate = (process.env.INTERAKT_BOOKING_TEMPLATE || getSetting('interaktBookingTemplate', 'hotel_booking_confirmation') || 'hotel_booking_confirmation').trim();
  const paymentLinkTemplate = (process.env.INTERAKT_PAYMENT_TEMPLATE || getSetting('interaktPaymentTemplate', 'havoc_payment_link') || 'havoc_payment_link').trim();
  const languageCode = (getSetting('interaktLanguageCode', 'en') || 'en').trim();
  return { apiKey, bookingTemplate, paymentLinkTemplate, languageCode };
}

export function parsePhoneForInterakt(rawPhone) {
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
  return null;
}

function formatBookingDate(dateStr) {
  if (!dateStr) return '-';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return String(dateStr);
    return d.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  } catch {
    return String(dateStr);
  }
}

function formatOrderRef(id) {
  if (id == null || id === '') return '#ORD-0000';
  const str = String(id).replace(/^#/, '');
  if (/^\d+$/.test(str)) {
    return `#ORD-${str.padStart(4, '0')}`;
  }
  return `#ORD-${str.slice(0, 8).toUpperCase()}`;
}

export async function sendWhatsAppTemplate({
  phone,
  templateName,
  languageCode = 'en',
  bodyValues = [],
  callbackData = 'havoc_hotels'
}) {
  const { apiKey } = getInteraktConfig();
  if (!apiKey) {
    console.warn('[WhatsAppService] Interakt API key not configured. Skipped WhatsApp message.');
    return { success: false, reason: 'Interakt API key not configured' };
  }

  const parsed = parsePhoneForInterakt(phone);
  if (!parsed) {
    console.warn(`[WhatsAppService] Invalid phone number: "${phone}". Skipped WhatsApp message.`);
    return { success: false, reason: 'Invalid phone number' };
  }

  const payload = {
    countryCode: parsed.countryCode,
    phoneNumber: parsed.phoneNumber,
    callbackData,
    type: 'Template',
    template: {
      name: templateName,
      languageCode,
      bodyValues: bodyValues.map(v => String(v ?? ''))
    }
  };

  try {
    const res = await fetch('https://api.interakt.ai/v1/public/message/', {
      method: 'POST',
      headers: {
        'Authorization': `Basic ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      console.error(`[WhatsAppService] ✕ Interakt failed for ${parsed.countryCode}${parsed.phoneNumber} (${templateName}):`, data);
      return { success: false, error: data?.message || JSON.stringify(data) };
    }
    console.log(`[WhatsAppService] ✓ Sent template "${templateName}" to ${parsed.countryCode}${parsed.phoneNumber}`);
    return { success: true, data };
  } catch (err) {
    console.error(`[WhatsAppService] ✕ Network error sending "${templateName}" to ${phone}:`, err.message);
    return { success: false, error: err.message };
  }
}

/**
 * Send Booking Confirmation WhatsApp message using Interakt template `hotel_booking_confirmation`.
 * Body variable order:
 *  {{1}} Guest Name
 *  {{2}} Booking Reference (#ORD-0008)
 *  {{3}} Hotel Name
 *  {{4}} Check-in Date
 *  {{5}} Check-out Date
 *  {{6}} Amount (e.g. ₹2,048)
 */
export async function sendBookingConfirmationWhatsApp(booking) {
  if (!booking || !booking.phone) {
    console.log('[WhatsAppService] Skipped booking confirmation: No guest phone provided.');
    return { success: false, reason: 'No guest phone provided' };
  }

  const { bookingTemplate, languageCode } = getInteraktConfig();
  const amountFormatted = `₹${Number(booking.amount || 0).toLocaleString('en-IN')}`;
  const bookingRef = formatOrderRef(booking.id);

  return sendWhatsAppTemplate({
    phone: booking.phone,
    templateName: bookingTemplate,
    languageCode,
    callbackData: `booking_confirmation_${booking.id || 'new'}`,
    bodyValues: [
      booking.name || 'Guest',
      bookingRef,
      booking.hotelName || 'Hotel Sabharwal',
      formatBookingDate(booking.checkIn),
      formatBookingDate(booking.checkOut),
      amountFormatted
    ]
  });
}
