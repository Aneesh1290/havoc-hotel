/**
 * Flexible HTML/Text parser for AxisRooms & OTA reservation/cancellation emails
 * (MakeMyTrip, Goibibo, Booking.com, Agoda, Expedia, Cleartrip, Yatra, Airbnb, EaseMyTrip).
 */

const OTA_KEYWORDS = [
  { name: 'MakeMyTrip', patterns: [/makemytrip/i, /\bmmt\b/i, /ingoibibo/i] },
  { name: 'Goibibo', patterns: [/goibibo/i, /\bgib\b/i] },
  { name: 'Booking.com', patterns: [/booking\.com/i, /\bbdc\b/i] },
  { name: 'Agoda', patterns: [/agoda/i] },
  { name: 'Expedia', patterns: [/expedia/i] },
  { name: 'Cleartrip', patterns: [/cleartrip/i] },
  { name: 'Yatra', patterns: [/yatra/i] },
  { name: 'Airbnb', patterns: [/airbnb/i] },
  { name: 'EaseMyTrip', patterns: [/easemytrip/i] },
  { name: 'AxisRooms', patterns: [/axisrooms/i, /axis\s*rooms/i] }
];

export function isLikelyOtaEmail({ subject = '', from = '' } = {}) {
  const hay = `${subject} ${from}`;
  if (/axisrooms|makemytrip|\bmmt\b|goibibo|booking\.com|agoda|expedia|cleartrip|yatra|airbnb|easemytrip/i.test(hay)) {
    return true;
  }
  if (/(new\s*booking|booking\s*confirm|reservation\s*confirm|voucher|cancellation|booking\s*cancelled)/i.test(subject)) {
    return true;
  }
  return false;
}

export function htmlToCleanText(html = '') {
  if (!html) return '';
  return String(html)
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|tr|li|h[1-6])>/gi, '\n')
    .replace(/<\/t[dh]>/gi, ' : ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#8377;|₹/g, 'INR ')
    .replace(/&#\d+;/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();
}

function detectOtaSource(text, subject = '', from = '') {
  // Check explicit "Channel:" or "Source:" or "OTA:" field first (common in AxisRooms emails)
  const channelMatch = text.match(/(?:channel|ota(?:\s*name)?|booking\s*source|source)\s*[:\-]\s*([^\n,|]+)/i);
  const channelRaw = channelMatch ? channelMatch[1].trim() : '';

  const candidates = [channelRaw, subject, from, text].filter(Boolean);
  for (const chunk of candidates) {
    for (const ota of OTA_KEYWORDS) {
      if (ota.name === 'AxisRooms') continue; // Prefer underlying OTA over AxisRooms aggregator
      if (ota.patterns.some(re => re.test(chunk))) {
        return ota.name;
      }
    }
  }
  return channelRaw ? channelRaw.slice(0, 30) : 'AxisRooms';
}

function parseFlexibleDate(raw) {
  if (!raw) return null;
  const cleaned = String(raw).trim().replace(/(\d+)(st|nd|rd|th)\b/gi, '$1');

  // YYYY-MM-DD
  let m = cleaned.match(/\b(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b/);
  if (m) {
    const y = m[1], mo = m[2].padStart(2, '0'), d = m[3].padStart(2, '0');
    return `${y}-${mo}-${d}`;
  }

  // DD/MM/YYYY or DD-MM-YYYY
  m = cleaned.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})\b/);
  if (m) {
    const d = m[1].padStart(2, '0');
    const mo = m[2].padStart(2, '0');
    const y = m[3].length === 2 ? `20${m[3]}` : m[3];
    if (Number(mo) >= 1 && Number(mo) <= 12 && Number(d) >= 1 && Number(d) <= 31) {
      return `${y}-${mo}-${d}`;
    }
  }

  // Named month formats: "20 Dec 2026" or "Dec 20, 2026"
  const parsed = new Date(cleaned);
  if (!isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    const mo = String(parsed.getMonth() + 1).padStart(2, '0');
    const d = String(parsed.getDate()).padStart(2, '0');
    return `${y}-${mo}-${d}`;
  }

  return null;
}

function extractField(text, regexList) {
  for (const re of regexList) {
    const m = text.match(re);
    if (m && m[1]) {
      const val = m[1].trim().replace(/\s+/g, ' ').replace(/^[:\-]\s*/, '');
      if (val && val !== '-' && val.toLowerCase() !== 'n/a') {
        return val;
      }
    }
  }
  return '';
}

function extractAmount(text) {
  const raw = extractField(text, [
    /(?:total\s*(?:booking\s*)?amount|grand\s*total|net\s*amount|total\s*price|total\s*payable|total\s*tariff|amount\s*payable|gross\s*amount|total)\s*[:\-]\s*(?:inr|rs\.?|₹)?\s*([\d,]+(?:\.\d{1,2})?)/i,
    /(?:inr|rs\.?)\s*([\d,]+(?:\.\d{1,2})?)/i
  ]);
  if (!raw) return 0;
  const num = parseFloat(raw.replace(/,/g, ''));
  return isNaN(num) ? 0 : Math.round(num);
}

export function matchProperty(rawHotelName, properties = []) {
  const hay = String(rawHotelName || '').toLowerCase();
  if (hay) {
    const exact = properties.find(p => p.name && hay.includes(p.name.toLowerCase()));
    if (exact) return exact;

    if (hay.includes('residency')) {
      const r = properties.find(p => (p.name || '').toLowerCase().includes('residency'));
      if (r) return r;
    }
    if (hay.includes('viceroy')) {
      const v = properties.find(p => (p.name || '').toLowerCase().includes('viceroy'));
      if (v) return v;
    }
    if (hay.includes('inn')) {
      const inn = properties.find(p => (p.name || '').toLowerCase().includes('inn'));
      if (inn) return inn;
    }
  }
  return properties[0] || { id: '1', name: rawHotelName || 'Hotel Sabharwal Residency' };
}

export function parseOtaEmail({ subject = '', from = '', text = '', html = '', properties = [] }) {
  const combinedText = [
    subject,
    text || '',
    html ? htmlToCleanText(html) : ''
  ].join('\n');

  const source = detectOtaSource(combinedText, subject, from);
  const isCancellation = /\b(cancel(?:led|ed|lation))\b/i.test(subject) ||
    /(?:booking\s*status|status)\s*[:\-]\s*cancel/i.test(combinedText);

  const otaBookingId = extractField(combinedText, [
    /(?:booking\s*(?:id|no|number|ref(?:erence)?)|reservation\s*(?:id|no|number)|cm\s*booking\s*id|axisrooms\s*id|voucher\s*(?:id|no)|confirmation\s*(?:no|number|#))\s*[:\-#]?\s*([A-Z0-9][A-Z0-9\-_\/]{3,35})/i
  ]) || '';

  const guestName = extractField(combinedText, [
    /(?:guest\s*name|primary\s*guest|customer\s*name|traveller\s*name|booked\s*by|name\s*of\s*(?:the\s*)?guest)\s*[:\-]\s*([^\n,|]{2,60})/i
  ]) || 'OTA Guest';

  const guestEmail = extractField(combinedText, [
    /(?:guest\s*email|customer\s*email|email\s*(?:id|address)?)\s*[:\-]\s*([a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,})/i
  ]) || '';

  const guestPhone = extractField(combinedText, [
    /(?:guest\s*(?:phone|mobile|contact)|mobile\s*(?:no|number)?|phone\s*(?:no|number)?|contact\s*(?:no|number)?)\s*[:\-]\s*(\+?\d[\d\s\-]{8,16})/i
  ]).replace(/\s+/g, '') || '';

  const rawHotelName = extractField(combinedText, [
    /(?:hotel\s*name|property\s*name|property|hotel)\s*[:\-]\s*([^\n,|]{3,80})/i
  ]) || subject;
  const matchedProp = matchProperty(rawHotelName, properties);

  const rawCheckIn = extractField(combinedText, [
    /(?:check[\s\-]*in(?:\s*date)?|arrival(?:\s*date)?)\s*[:\-]\s*([^\n|]{4,30})/i
  ]);
  const rawCheckOut = extractField(combinedText, [
    /(?:check[\s\-]*out(?:\s*date)?|departure(?:\s*date)?)\s*[:\-]\s*([^\n|]{4,30})/i
  ]);

  const checkIn = parseFlexibleDate(rawCheckIn) || new Date().toISOString().slice(0, 10);
  const checkOut = parseFlexibleDate(rawCheckOut) || new Date(Date.now() + 86400000).toISOString().slice(0, 10);

  const roomType = extractField(combinedText, [
    /(?:room\s*type|room\s*category|room\s*name|accommodation)\s*[:\-]\s*([^\n,|]{2,80})/i
  ]) || '';

  const roomsRaw = extractField(combinedText, [
    /(?:no\.?\s*of\s*rooms?|number\s*of\s*rooms?|rooms?\s*booked|total\s*rooms?|rooms?)\s*[:\-]\s*(\d{1,2})\b/i
  ]);
  const rooms = Math.max(1, parseInt(roomsRaw, 10) || 1);

  const adultsRaw = extractField(combinedText, [
    /(?:no\.?\s*of\s*adults?|adults?|pax|guests?)\s*[:\-]\s*(\d{1,2})\b/i
  ]);
  const adults = Math.max(1, parseInt(adultsRaw, 10) || 1);

  const childrenRaw = extractField(combinedText, [
    /(?:no\.?\s*of\s*children|children|kids?)\s*[:\-]\s*(\d{1,2})\b/i
  ]);
  const children = Math.max(0, parseInt(childrenRaw, 10) || 0);

  const amount = extractAmount(combinedText);

  const isPrepaid = /\b(prepaid|paid\s*online|payment\s*received|collect\s*from\s*ota|virtual\s*card|vcc|already\s*paid)\b/i.test(combinedText) &&
    !/\b(pay\s*at\s*hotel|collect\s*at\s*hotel|pay\s*at\s*property|postpaid|unpaid)\b/i.test(combinedText);

  const status = isCancellation
    ? `Cancelled (${source})`
    : (isPrepaid ? `Confirmed (Paid - ${source})` : `Confirmed (Pay at Hotel - ${source})`);

  const paymentMethod = isPrepaid ? `OTA Prepaid (${source})` : `Pay at Hotel (${source})`;
  const paymentRef = otaBookingId ? `${source}: ${otaBookingId}` : '';

  const noteParts = [`[OTA: ${source}]`];
  if (otaBookingId) noteParts.push(`Ref: ${otaBookingId}`);
  if (roomType) noteParts.push(`Room: ${roomType}`);
  noteParts.push(`Source Subject: ${subject.slice(0, 120)}`);

  return {
    eventType: isCancellation ? 'CANCELLATION' : 'NEW_BOOKING',
    source,
    otaBookingId,
    guestName,
    guestEmail,
    guestPhone,
    hotelId: matchedProp.id,
    hotelName: matchedProp.name,
    checkIn,
    checkOut,
    roomType,
    rooms,
    adults,
    children,
    amount,
    status,
    paymentMethod,
    paymentRef,
    notes: noteParts.join(' | ')
  };
}
