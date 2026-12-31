/**
 * HTML/Text parser tuned specifically for AxisRooms & OTA reservation/cancellation emails
 * (Booking.com, MakeMyTrip, Goibibo, Agoda, Expedia, Cleartrip, Yatra, Airbnb, EaseMyTrip).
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

const IGNORED_GUEST_NAMES = new Set(['none', 'n/a', 'na', 'null', '-', 'guest', 'nil', 'details', 'detail', 'info', 'name']);

export function isLikelyOtaEmail({ subject = '', from = '' } = {}) {
  const hay = `${subject} ${from}`;
  if (/axisrooms|makemytrip|\bmmt\b|goibibo|booking\.com|agoda|expedia|cleartrip|yatra|airbnb|easemytrip/i.test(hay)) {
    return true;
  }
  if (/(booking\s+on\s+|cancellation\s+on\s+|new\s*booking|booking\s*confirm|reservation\s*confirm|voucher|booking\s*cancelled)/i.test(subject)) {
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

function cleanVal(raw) {
  if (!raw) return '';
  return String(raw)
    .replace(/\s+/g, ' ')
    .replace(/^[:\-\s]+/, '')
    .replace(/[:\-\s]+$/, '')
    .trim();
}

function extractField(text, regexList) {
  for (const re of regexList) {
    const m = text.match(re);
    if (m && m[1]) {
      const val = cleanVal(m[1]);
      if (val && val !== '-' && val.toLowerCase() !== 'n/a') {
        return val;
      }
    }
  }
  return '';
}

function detectOtaSource(text, subject = '', from = '') {
  // Check explicit AxisRooms "Channel Name : Booking.com" first
  const channelMatch = extractField(text, [
    /channel\s*name\s*[:\-]?\s*([^\n,|]+)/i,
    /booking\s+on\s+([A-Za-z0-9.\s]+?)(?:\s*\[|\n|$)/i,
    /cancellation\s+on\s+([A-Za-z0-9.\s]+?)(?:\s*\[|\n|$)/i,
    /(?:ota(?:\s*name)?|booking\s*source|channel|source)\s*[:\-]\s*([^\n,|]+)/i
  ]);

  const candidates = [channelMatch, subject, from, text].filter(Boolean);
  for (const chunk of candidates) {
    for (const ota of OTA_KEYWORDS) {
      if (ota.name === 'AxisRooms') continue;
      if (ota.patterns.some(re => re.test(chunk))) {
        return ota.name;
      }
    }
  }
  if (channelMatch && /^(direct(\s*booking)?|booking\s*engine|axis\s*rooms?\s*be|be|website)$/i.test(channelMatch.trim())) {
    return 'AxisRooms';
  }
  return channelMatch ? channelMatch.slice(0, 30) : 'AxisRooms';
}

function parseFlexibleDate(raw) {
  if (!raw) return null;
  const cleaned = String(raw).trim().replace(/(\d+)(st|nd|rd|th)\b/gi, '$1');

  // YYYY-MM-DD
  let m = cleaned.match(/\b(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b/);
  if (m) {
    return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  }

  // DD/MM/YYYY or DD-MM-YYYY (AxisRooms uses 27/12/2026)
  m = cleaned.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})\b/);
  if (m) {
    const d = m[1].padStart(2, '0');
    const mo = m[2].padStart(2, '0');
    const y = m[3].length === 2 ? `20${m[3]}` : m[3];
    if (Number(mo) >= 1 && Number(mo) <= 12 && Number(d) >= 1 && Number(d) <= 31) {
      return `${y}-${mo}-${d}`;
    }
  }

  const parsed = new Date(cleaned);
  if (!isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    const mo = String(parsed.getMonth() + 1).padStart(2, '0');
    const d = String(parsed.getDate()).padStart(2, '0');
    return `${y}-${mo}-${d}`;
  }
  return null;
}

function extractSpecificAmount(text, regexList) {
  const raw = extractField(text, regexList);
  if (!raw) return null;
  const num = parseFloat(raw.replace(/,/g, ''));
  return isNaN(num) ? null : Number(num.toFixed(2));
}

function extractAmount(text) {
  // Prefer explicit "Total Amount" (NOT "Supplier Amount", "Tax", or "Commission Amount")
  const raw = extractField(text, [
    /\btotal\s*amount\s*[:\-]?\s*(?:inr|rs\.?|₹)?\s*([\d,]+(?:\.\d{1,2})?)/i,
    /(?:grand\s*total|total\s*(?:booking\s*)?amount|total\s*price|total\s*payable|total\s*tariff|amount\s*payable|gross\s*amount)\s*[:\-]?\s*(?:inr|rs\.?|₹)?\s*([\d,]+(?:\.\d{1,2})?)/i,
    /\bsupplier\s*amount\s*[:\-]?\s*(?:inr|rs\.?|₹)?\s*([\d,]+(?:\.\d{1,2})?)/i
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
  // Strip AxisRooms footer so support phone (+91-70265 68280) is never picked up as guest phone
  const rawCombined = [
    subject,
    text || '',
    html ? htmlToCleanText(html) : ''
  ].join('\n');

  const combinedText = rawCombined.split(/Best Regards,\s*AxisRooms/i)[0] || rawCombined;

  const source = detectOtaSource(combinedText, subject, from);
  const isCancellation = /\b(cancel(?:led|ed|lation))\b/i.test(subject) ||
    /we have received a\s+cancellation/i.test(combinedText) ||
    /(?:booking\s*status|status)\s*[:\-]?\s*cancel/i.test(combinedText);

  const isModification = !isCancellation && (
    /\b(modif(?:ication|ied)|amend(?:ment|ed)|updat(?:ed|e)|reschedul(?:ed|e))\b/i.test(subject) ||
    /we have received a\s+(?:modification|amendment|update)/i.test(combinedText)
  );

  // AxisRooms subject has [5402761537] AND body has "Booking Confirmation Number : 5402761537"
  const otaBookingId = extractField(combinedText, [
    /booking\s*confirmation\s*(?:number|no|#)\s*[:\-]?\s*([A-Z0-9][A-Z0-9\-_\/]{3,35})/i,
    /\[([A-Z0-9\-_]{5,25})\]/,
    /(?:booking\s*(?:id|no|number|ref(?:erence)?)|reservation\s*(?:id|no|number)|cm\s*booking\s*id|axisrooms\s*id|voucher\s*(?:id|no)|confirmation\s*(?:no|number|#))\s*[:\-#]?\s*([A-Z0-9][A-Z0-9\-_\/]{3,35})/i
  ]) || '';

  // AxisRooms often puts "Guest Name : NONE" and the real name in "Booker Name : Yasodhan Jothi Prakash"
  const rawGuestName = extractField(combinedText, [
    /(?:guest\s*name|primary\s*guest)\s*[:\-]?\s*([^\n,|]{2,60})/i
  ]);
  const rawBookerName = extractField(combinedText, [
    /(?:booker\s*name|customer\s*name|traveller\s*name|booked\s*by|name\s*of\s*(?:the\s*)?guest)\s*[:\-]?\s*([^\n,|]{2,60})/i
  ]);

  const sanitizeGuestName = (raw) => {
    if (!raw) return '';
    return String(raw)
      .replace(/\b(none|n\/a|null|nil|genius)\b/gi, ' ')
      .replace(/[:\-]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  };

  const cleanedGuestName = sanitizeGuestName(rawGuestName);
  const cleanedBookerName = sanitizeGuestName(rawBookerName);

  let guestName = 'OTA Guest';
  if (cleanedGuestName && !IGNORED_GUEST_NAMES.has(cleanedGuestName.toLowerCase())) {
    guestName = cleanedGuestName;
  } else if (cleanedBookerName && !IGNORED_GUEST_NAMES.has(cleanedBookerName.toLowerCase())) {
    guestName = cleanedBookerName;
  }

  const guestEmail = extractField(combinedText, [
    /(?:guest\s*email|booker\s*email|customer\s*email|email\s*(?:id|address)?)\s*[:\-]?\s*([a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,})/i
  ]) || '';

  const guestPhone = extractField(combinedText, [
    /(?:guest\s*(?:phone|mobile|contact)|booker\s*(?:phone|mobile|contact)|mobile\s*(?:no|number)?|phone\s*(?:no|number)?|contact\s*(?:no|number)?)\s*[:\-]?\s*(\+?\d[\d\s\-]{8,16})/i
  ]).replace(/\s+/g, '') || '';

  // Strip trailing property ID like "(17736196)"
  const rawHotelName = (extractField(combinedText, [
    /hotel\s*name\s*[:\-]?\s*([^\n,|]{3,80})/i,
    /property\s*name\s*[:\-]?\s*([^\n,|]{3,80})/i,
    /dear\s+([^\n,]{3,80})/i
  ]) || subject).replace(/\(\d+\)\s*$/, '').trim();
  const matchedProp = matchProperty(rawHotelName, properties);

  const rawCheckIn = extractField(combinedText, [
    /check[\s\-]*in(?:\s*date)?\s*[:\-]?\s*([^\n|]{4,30})/i,
    /arrival(?:\s*date)?\s*[:\-]?\s*([^\n|]{4,30})/i
  ]);
  const rawCheckOut = extractField(combinedText, [
    /check[\s\-]*out(?:\s*date)?\s*[:\-]?\s*([^\n|]{4,30})/i,
    /departure(?:\s*date)?\s*[:\-]?\s*([^\n|]{4,30})/i
  ]);

  const checkIn = parseFlexibleDate(rawCheckIn) || new Date().toISOString().slice(0, 10);
  const checkOut = parseFlexibleDate(rawCheckOut) || new Date(Date.now() + 86400000).toISOString().slice(0, 10);

  const roomType = extractField(combinedText, [
    /room\s*name\s*[:\-]?\s*([^\n,|]{2,100})/i,
    /(?:room\s*type|room\s*category|accommodation)\s*[:\-]?\s*([^\n,|]{2,100})/i
  ]) || '';

  const roomsRaw = extractField(combinedText, [
    /(?:number\s*of\s*rooms?|no\.?\s*of\s*rooms?|rooms?\s*booked|total\s*rooms?)\s*[:\-]?\s*(\d{1,2})\b/i
  ]);
  const rooms = Math.max(1, parseInt(roomsRaw, 10) || 1);

  const adultsRaw = extractField(combinedText, [
    /(?:adults?|number\s*of\s*adults?|no\.?\s*of\s*adults?|number\s*of\s*persons?|pax)\s*[:\-]?\s*(\d{1,2})\b/i
  ]);
  const adults = Math.max(1, parseInt(adultsRaw, 10) || 1);

  const childrenRaw = extractField(combinedText, [
    /(?:children|no\.?\s*of\s*children|kids?)\s*[:\-]?\s*(\d{1,2})\b/i
  ]);
  const children = Math.max(0, parseInt(childrenRaw, 10) || 0);

  const amount = extractAmount(combinedText);

  const supplierAmount = extractSpecificAmount(combinedText, [
    /\bsupplier\s*amount\s*[:\-]?\s*(?:inr|rs\.?|₹)?\s*([\d,]+(?:\.\d{1,2})?)/i
  ]);
  const totalTax = extractSpecificAmount(combinedText, [
    /\btotal\s*tax\s*[:\-]?\s*(?:inr|rs\.?|₹)?\s*([\d,]+(?:\.\d{1,2})?)/i
  ]);
  const variableTax = extractSpecificAmount(combinedText, [
    /\bvariable\s*tax\s*[:\-]?\s*(?:inr|rs\.?|₹)?\s*([\d,]+(?:\.\d{1,2})?)/i
  ]);
  const commissionAmount = extractSpecificAmount(combinedText, [
    /\bcommission\s*amount\s*[:\-]?\s*(?:inr|rs\.?|₹)?\s*([\d,]+(?:\.\d{1,2})?)/i
  ]);
  const exactTotalAmount = extractSpecificAmount(combinedText, [
    /\btotal\s*amount\s*[:\-]?\s*(?:inr|rs\.?|₹)?\s*([\d,]+(?:\.\d{1,2})?)/i
  ]);

  const paymentStatusRaw = extractField(combinedText, [
    /payment\s*status\s*[:\-]?\s*([^\n,|]{2,40})/i
  ]);

  const pricing = (supplierAmount !== null || totalTax !== null || variableTax !== null || commissionAmount !== null || exactTotalAmount !== null)
    ? {
        supplierAmount,
        totalTax,
        variableTax,
        commissionAmount,
        totalAmount: exactTotalAmount ?? amount,
        paymentStatus: paymentStatusRaw || (isCancellation ? 'Cancelled' : '')
      }
    : null;

  const isPayAtHotel = paymentStatusRaw
    ? /pay\s*at\s*hotel|collect\s*at\s*hotel|pay\s*at\s*property|postpaid|unpaid/i.test(paymentStatusRaw)
    : false;
  // Default OTA bookings to Paid unless Payment Status explicitly states "Pay At Hotel" / "Unpaid"
  const isPrepaid = !isPayAtHotel;

  const status = isCancellation
    ? `Cancelled (${source})`
    : (isPrepaid ? `Confirmed (Paid - ${source})` : `Confirmed (Pay at Hotel - ${source})`);

  const paymentMethod = isPrepaid ? `OTA Prepaid (${source})` : `Pay at Hotel (${source})`;
  const paymentRef = otaBookingId ? `${source}: ${otaBookingId}` : '';

  const noteParts = [`[OTA: ${source}]`];
  if (otaBookingId) noteParts.push(`Ref: ${otaBookingId}`);
  if (roomType) noteParts.push(`Room: ${roomType}`);
  if (paymentStatusRaw) noteParts.push(`Payment: ${paymentStatusRaw}`);

  return {
    eventType: isCancellation ? 'CANCELLATION' : (isModification ? 'MODIFICATION' : 'NEW_BOOKING'),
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
    pricing,
    notes: noteParts.join(' | ')
  };
}
