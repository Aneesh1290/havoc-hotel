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

function getPropertyCode(hotelName) {
  const name = String(hotelName || '').trim().toLowerCase();
  if (name.includes('residency')) return 'HSR';
  if (name.includes('viceroy')) return 'HSV';
  if (name.includes('inn')) return 'HSI';
  const words = name.split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'HSH';
  if (words.length === 1) return words[0].slice(0, 3).toUpperCase();
  return words.map(w => w[0]).join('').slice(0, 4).toUpperCase();
}

function isBookingPaid(booking) {
  const status = String(booking?.status || '').toLowerCase();
  const method = String(booking?.paymentMethod || '').toLowerCase();
  if (status.includes('unpaid') || status.includes('pay at desk') || status.includes('pending')) return false;
  if (status.includes('paid') || method.includes('online') || method.includes('icici') || method.includes('gateway') || method.includes('upi') || method.includes('card')) return true;
  return false;
}

function formatOrderRef(booking) {
  const id = typeof booking === 'object' ? booking?.id : booking;
  if (id == null || id === '') return '#UNPAID_HSH_000';
  const raw = String(id).replace(/^#/, '');
  const numPart = /^\d+$/.test(raw) ? raw.padStart(3, '0') : raw.slice(0, 8).toUpperCase();
  const prefix = isBookingPaid(booking) ? 'PAID' : 'UNPAID';
  const propCode = getPropertyCode(typeof booking === 'object' ? booking?.hotelName : '');
  return `#${prefix}_${propCode}_${numPart}`;
}

export async function sendWhatsAppTemplate({
  phone,
  templateName,
  languageCode = 'en',
  bodyValues = [],
  buttonValues = null,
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

  const templatePayload = {
    name: templateName,
    languageCode,
    bodyValues: bodyValues.map(v => String(v ?? ''))
  };
  if (buttonValues && typeof buttonValues === 'object') {
    templatePayload.buttonValues = buttonValues;
  }

  const payload = {
    countryCode: parsed.countryCode,
    phoneNumber: parsed.phoneNumber,
    callbackData,
    type: 'Template',
    template: templatePayload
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
  const bookingRef = formatOrderRef(booking);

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

/**
 * Send Payment Link WhatsApp message using Interakt template `havoc_payment_link`.
 * Template body:
 *  Hi {{1}}!
 *  Here is your secure payment link for {{2}}:
 *  • Amount Due: ₹{{3}}
 *  • Payment Link: {{4}}
 *  Tap the link above to complete your payment online.
 */
export async function sendPaymentLinkWhatsApp(link, paymentUrl) {
  if (!link || !link.customerPhone) {
    console.log('[WhatsAppService] Skipped payment link WhatsApp: No phone provided.');
    return { success: false, reason: 'No phone number provided' };
  }

  const { paymentLinkTemplate, languageCode } = getInteraktConfig();
  const amountValue = Number(link.amount || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
  const purposeLabel = link.purpose || link.hotelName || 'Hotel Sabharwal Hospitality';

  return sendWhatsAppTemplate({
    phone: link.customerPhone,
    templateName: paymentLinkTemplate,
    languageCode,
    callbackData: `payment_link_${link.id || 'new'}`,
    bodyValues: [
      link.customerName || 'Guest',
      purposeLabel,
      amountValue,
      paymentUrl
    ]
  });
}
