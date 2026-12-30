import { ImapFlow } from 'imapflow';
import { simpleParser } from 'mailparser';
import db from './db.js';
import { isLikelyOtaEmail, parseOtaEmail } from './otaEmailParser.js';
import { sendBookingConfirmationEmail } from './emailService.js';
import { sendBookingConfirmationWhatsApp } from './whatsappService.js';

let isSyncing = false;
let pollerInterval = null;
let lastSyncAt = null;
let lastSyncSummary = null;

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

function setSetting(key, value) {
  const stringVal = typeof value === 'string' ? value : JSON.stringify(value);
  db.prepare(`
    INSERT INTO settings (key, value)
    VALUES (?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
  `).run(key, stringVal);
}

export function getOtaImapConfig() {
  const host = (process.env.OTA_IMAP_HOST || getSetting('otaImapHost', 'imap.gmail.com') || 'imap.gmail.com').trim();
  const port = Number(process.env.OTA_IMAP_PORT || getSetting('otaImapPort', 993)) || 993;
  const user = (process.env.OTA_IMAP_USER || getSetting('otaImapUser', '') || '').trim();
  const pass = (process.env.OTA_IMAP_PASS || getSetting('otaImapPass', '') || '').trim();
  return { host, port, user, pass, configured: Boolean(user && pass) };
}

export function isOtaAutoSyncEnabled() {
  const val = getSetting('ota_auto_sync_enabled', true);
  if (val === false || val === 'false' || val === 0 || val === '0') return false;
  return true;
}

export function setOtaAutoSyncEnabled(enabled, intervalMs = 60000) {
  const flag = Boolean(enabled);
  setSetting('ota_auto_sync_enabled', flag);
  if (!flag) {
    if (pollerInterval) {
      clearInterval(pollerInterval);
      pollerInterval = null;
    }
    console.log('[OTA Sync] Auto-sync PAUSED by admin (stopped checking emails).');
  } else {
    console.log('[OTA Sync] Auto-sync RESUMED by admin.');
    startOtaEmailPoller(intervalMs);
  }
  return flag;
}

export function getOtaSyncStatus() {
  const cfg = getOtaImapConfig();
  const lastUid = Number(getSetting('ota_imap_last_uid', 0)) || 0;
  const logs = db.prepare('SELECT * FROM ota_email_sync_log ORDER BY id DESC LIMIT 50').all();
  return {
    configured: cfg.configured,
    autoSyncEnabled: isOtaAutoSyncEnabled(),
    host: cfg.host,
    port: cfg.port,
    user: cfg.user ? cfg.user.replace(/(.{2}).+(@.+)/, '$1***$2') : '',
    lastUid,
    isSyncing,
    lastSyncAt,
    lastSyncSummary,
    logs
  };
}

function logSyncEvent({ messageId, imapUid, otaSource, otaBookingId, bookingId, subject, status, errorMessage }) {
  try {
    db.prepare(`
      INSERT INTO ota_email_sync_log
        (message_id, imap_uid, ota_source, ota_booking_id, booking_id, subject, status, error_message)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(message_id) DO NOTHING
    `).run(
      messageId || null,
      imapUid || null,
      otaSource || null,
      otaBookingId || null,
      bookingId || null,
      subject ? String(subject).slice(0, 200) : null,
      status || 'SKIPPED',
      errorMessage ? String(errorMessage).slice(0, 500) : null
    );
  } catch (err) {
    console.error('[OTA Sync] Failed to write sync log:', err.message);
  }
}

export async function runOtaEmailSync({ manual = false } = {}) {
  if (!manual && !isOtaAutoSyncEnabled()) {
    return {
      success: true,
      paused: true,
      scanned: 0,
      imported: 0,
      modified: 0,
      cancelled: 0,
      skipped: 0,
      failed: 0,
      message: 'OTA auto-sync is turned off.'
    };
  }
  const cfg = getOtaImapConfig();
  if (!cfg.configured) {
    return {
      success: false,
      configured: false,
      scanned: 0,
      imported: 0,
      cancelled: 0,
      skipped: 0,
      failed: 0,
      message: 'OTA IMAP credentials not configured (set OTA_IMAP_USER and OTA_IMAP_PASS env vars).'
    };
  }

  if (isSyncing) {
    return {
      success: true,
      alreadyRunning: true,
      scanned: 0,
      imported: 0,
      cancelled: 0,
      skipped: 0,
      failed: 0,
      message: 'OTA email sync is already running.'
    };
  }

  isSyncing = true;
  const summary = {
    success: true,
    configured: true,
    scanned: 0,
    imported: 0,
    modified: 0,
    cancelled: 0,
    skipped: 0,
    failed: 0,
    message: ''
  };

  let client;
  try {
    client = new ImapFlow({
      host: cfg.host,
      port: cfg.port,
      secure: cfg.port === 993,
      auth: { user: cfg.user, pass: cfg.pass },
      logger: false
    });

    await client.connect();
    const lock = await client.getMailboxLock('INBOX');
    try {
      const properties = db.prepare('SELECT id, name FROM properties').all();
      const lastUid = Number(getSetting('ota_imap_last_uid', 0)) || 0;
      const searchRange = lastUid > 0 ? { uid: `${lastUid + 1}:*` } : { all: true };

      const uids = await client.search(searchRange, { uid: true });
      const newUids = (uids || []).filter(u => u > lastUid).sort((a, b) => a - b);

      let maxUidSeen = lastUid;

      for (const uid of newUids) {
        summary.scanned += 1;
        if (uid > maxUidSeen) maxUidSeen = uid;

        try {
          // Step 1: Lightweight envelope header check (~200 bytes)
          const meta = await client.fetchOne(uid, { uid: true, envelope: true }, { uid: true });
          const env = meta?.envelope || {};
          const subject = env.subject || '';
          const fromAddr = env.from?.[0]?.address || '';
          const messageId = env.messageId || `uid-${uid}`;

          // Duplicate check by Message-ID
          const existingLog = db.prepare('SELECT id FROM ota_email_sync_log WHERE message_id = ?').get(messageId);
          if (existingLog) {
            summary.skipped += 1;
            continue;
          }

          if (!isLikelyOtaEmail({ subject, from: fromAddr })) {
            logSyncEvent({
              messageId,
              imapUid: uid,
              subject,
              status: 'SKIPPED_NON_OTA'
            });
            summary.skipped += 1;
            continue;
          }

          // Step 2: Download full email body only for likely OTA / AxisRooms emails
          const msg = await client.fetchOne(uid, { uid: true, source: true }, { uid: true });
          if (!msg?.source) {
            summary.skipped += 1;
            continue;
          }

          const parsedMail = await simpleParser(msg.source);
          const data = parseOtaEmail({
            subject: parsedMail.subject || subject,
            from: fromAddr,
            text: parsedMail.text || '',
            html: parsedMail.html || '',
            properties
          });

          // Handle Cancellation Emails
          if (data.eventType === 'CANCELLATION') {
            if (data.otaBookingId) {
              const match = db.prepare('SELECT id, status FROM bookings WHERE ota_booking_id = ?').get(data.otaBookingId);
              if (match) {
                db.prepare('UPDATE bookings SET status = ? WHERE id = ?').run(`Cancelled (${data.source})`, match.id);
                logSyncEvent({
                  messageId,
                  imapUid: uid,
                  otaSource: data.source,
                  otaBookingId: data.otaBookingId,
                  bookingId: match.id,
                  subject,
                  status: 'CANCELLED'
                });
                summary.cancelled += 1;
                continue;
              }
            }
            logSyncEvent({
              messageId,
              imapUid: uid,
              otaSource: data.source,
              otaBookingId: data.otaBookingId,
              subject,
              status: 'SKIPPED_CANCEL_UNMATCHED'
            });
            summary.skipped += 1;
            continue;
          }

          // Handle Modification / Amendment Emails
          if (data.eventType === 'MODIFICATION' && data.otaBookingId) {
            const existing = db.prepare('SELECT * FROM bookings WHERE ota_booking_id = ?').get(data.otaBookingId);
            if (existing) {
              const updatedNotes = `${existing.notes || ''}\n[Modified ${new Date().toLocaleDateString('en-IN')}] ${data.notes}`.trim();
              db.prepare(`
                UPDATE bookings
                SET name = ?, hotelId = ?, hotelName = ?, checkIn = ?, checkOut = ?,
                    amount = ?, rooms = ?, adults = ?, children = ?, notes = ?,
                    pricing_json = ?, status = ?
                WHERE id = ?
              `).run(
                data.guestName !== 'OTA Guest' ? data.guestName : existing.name,
                data.hotelId || existing.hotelId,
                data.hotelName || existing.hotelName,
                data.checkIn || existing.checkIn,
                data.checkOut || existing.checkOut,
                data.amount > 0 ? data.amount : existing.amount,
                data.rooms || existing.rooms,
                data.adults || existing.adults,
                data.children ?? existing.children,
                updatedNotes,
                data.pricing ? JSON.stringify(data.pricing) : existing.pricing_json,
                data.status || existing.status,
                existing.id
              );
              logSyncEvent({
                messageId,
                imapUid: uid,
                otaSource: data.source,
                otaBookingId: data.otaBookingId,
                bookingId: existing.id,
                subject,
                status: 'MODIFIED'
              });
              summary.modified = (summary.modified || 0) + 1;
              continue;
            }
          }

          // Duplicate check by OTA Booking ID
          if (data.otaBookingId) {
            const dupBooking = db.prepare('SELECT id FROM bookings WHERE ota_booking_id = ?').get(data.otaBookingId);
            if (dupBooking) {
              logSyncEvent({
                messageId,
                imapUid: uid,
                otaSource: data.source,
                otaBookingId: data.otaBookingId,
                bookingId: dupBooking.id,
                subject,
                status: 'DUPLICATE'
              });
              summary.skipped += 1;
              continue;
            }
          }

          // Insert new OTA booking
          const info = db.prepare(`
            INSERT INTO bookings
              (name, hotelId, hotelName, checkIn, checkOut, amount, status, rooms, email, phone, adults, children, notes, paymentMethod, source, ota_booking_id, payment_ref, pricing_json)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `).run(
            data.guestName,
            data.hotelId,
            data.hotelName,
            data.checkIn,
            data.checkOut,
            data.amount,
            data.status,
            data.rooms,
            data.guestEmail,
            data.guestPhone,
            data.adults,
            data.children,
            data.notes,
            data.paymentMethod,
            data.source,
            data.otaBookingId || null,
            data.paymentRef || null,
            data.pricing ? JSON.stringify(data.pricing) : null
          );

          const bookingId = info.lastInsertRowid;

          logSyncEvent({
            messageId,
            imapUid: uid,
            otaSource: data.source,
            otaBookingId: data.otaBookingId,
            bookingId,
            subject,
            status: 'IMPORTED'
          });
          summary.imported += 1;

          // Fire email & WhatsApp notifications asynchronously (once only)
          sendBookingConfirmationEmail({
            id: bookingId,
            name: data.guestName,
            email: data.guestEmail,
            phone: data.guestPhone,
            hotelId: data.hotelId,
            hotelName: data.hotelName,
            checkIn: data.checkIn,
            checkOut: data.checkOut,
            amount: data.amount,
            status: data.status,
            rooms: data.rooms,
            adults: data.adults,
            children: data.children,
            notes: data.notes,
            paymentMethod: data.paymentMethod
          }).catch(e => console.error('[OTA Sync] Email notify error:', e.message));

          if (data.guestPhone) {
            sendBookingConfirmationWhatsApp({
              id: bookingId,
              name: data.guestName,
              phone: data.guestPhone,
              hotelName: data.hotelName,
              checkIn: data.checkIn,
              checkOut: data.checkOut,
              amount: data.amount,
              status: data.status,
              paymentMethod: data.paymentMethod
            }).catch(e => console.error('[OTA Sync] WhatsApp notify error:', e.message));
          }
        } catch (itemErr) {
          console.error(`[OTA Sync] Error processing UID ${uid}:`, itemErr.message);
          summary.failed += 1;
          logSyncEvent({
            messageId: `uid-${uid}`,
            imapUid: uid,
            status: 'FAILED',
            errorMessage: itemErr.message
          });
        }
      }

      if (maxUidSeen > lastUid) {
        setSetting('ota_imap_last_uid', maxUidSeen);
      }
    } finally {
      lock.release();
    }

    await client.logout();
    summary.message = `Scanned ${summary.scanned} • Imported ${summary.imported} • Cancelled ${summary.cancelled} • Skipped ${summary.skipped} • Failed ${summary.failed}`;
    if (manual || summary.imported > 0 || summary.cancelled > 0 || summary.failed > 0) {
      console.log(`[OTA Sync] ${summary.message}`);
    }
  } catch (err) {
    console.error('[OTA Sync] Connection/sync error:', err.message);
    summary.success = false;
    summary.message = err.message;
  } finally {
    isSyncing = false;
    lastSyncAt = new Date().toISOString();
    lastSyncSummary = summary;
  }

  return summary;
}

export function startOtaEmailPoller(intervalMs = 60000) {
  if (pollerInterval) return;
  const cfg = getOtaImapConfig();
  if (!cfg.configured) {
    console.log('[OTA Sync] Background poller idle (set OTA_IMAP_USER & OTA_IMAP_PASS to enable auto-sync).');
    return;
  }
  if (!isOtaAutoSyncEnabled()) {
    console.log('[OTA Sync] Background poller PAUSED (ota_auto_sync_enabled is false).');
    return;
  }
  console.log(`[OTA Sync] Starting automatic OTA email poller every ${Math.round(intervalMs / 1000)}s for ${cfg.user}`);
  // Initial check 10s after server boot
  setTimeout(() => runOtaEmailSync({ manual: false }).catch(() => {}), 10000);
  pollerInterval = setInterval(() => {
    runOtaEmailSync({ manual: false }).catch(() => {});
  }, intervalMs);
}
