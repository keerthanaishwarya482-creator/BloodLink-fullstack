const Notification = require('../models/Notification');
const User = require('../models/User');

async function sendEmail(user, data) {
  if (!process.env.RESEND_API_KEY || !process.env.NOTIFICATION_FROM_EMAIL || !user.email) return false;
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: process.env.NOTIFICATION_FROM_EMAIL,
      to: [user.email],
      subject: 'New BloodLink notification',
      text: 'You have a new notification in BloodLink. Sign in to your account to view the details.',
    }),
  });
  if (!response.ok) throw new Error(`RESEND_HTTP_${response.status}`);
  return true;
}

async function sendSms(user, data) {
  const { TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER } = process.env;
  if (!TWILIO_ACCOUNT_SID || !TWILIO_AUTH_TOKEN || !TWILIO_FROM_NUMBER || !user.phone) return false;
  const body = new URLSearchParams({
    To: user.phone,
    From: TWILIO_FROM_NUMBER,
    Body: 'BloodLink: You have a new notification. Sign in to your account to view the details.',
  });
  const credentials = Buffer.from(`${TWILIO_ACCOUNT_SID}:${TWILIO_AUTH_TOKEN}`).toString('base64');
  const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${TWILIO_ACCOUNT_SID}/Messages.json`, {
    method: 'POST',
    headers: { Authorization: `Basic ${credentials}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  if (!response.ok) throw new Error(`TWILIO_HTTP_${response.status}`);
  return true;
}

async function deliverExternalNotifications(user, data) {
  const jobs = [];
  if (user.emailNotificationsEnabled !== false) jobs.push(['email', () => sendEmail(user, data)]);
  if (user.smsNotificationsEnabled === true) jobs.push(['sms', () => sendSms(user, data)]);
  await Promise.all(jobs.map(async ([channel, send]) => {
    try { await send(); }
    catch (error) {
      // Do not log addresses, phone numbers, message contents, or provider secrets.
      console.error(`[notifications] ${channel} delivery failed:`, error.message || 'UNKNOWN');
    }
  }));
}

/** Persist in-app notification and attempt enabled external channels. */
async function createInAppNotification(data) {
  try {
    await Notification.create(data);
  } catch (error) {
    console.error('[notifications] Could not persist in-app notification:', error.code || error.name || 'UNKNOWN');
    return false;
  }
  try {
    const user = await User.findById(data.recipient).select('email phone emailNotificationsEnabled smsNotificationsEnabled').lean();
    if (user) await deliverExternalNotifications(user, data);
  } catch (error) {
    console.error('[notifications] Could not load recipient for external delivery:', error.code || error.name || 'UNKNOWN');
  }
  return true;
}

async function notifyUsers(recipientIds, data) {
  const uniqueIds = [...new Set(recipientIds.filter(Boolean).map(String))];
  const results = await Promise.all(uniqueIds.map((recipient) => createInAppNotification({ ...data, recipient })));
  return results.every(Boolean);
}

module.exports = { createInAppNotification, notifyUsers };
