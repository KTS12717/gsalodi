// Email functions for gsalodi.com. Setup and testing: see README.md in this folder.
const { onRequest, onCall, HttpsError } = require('firebase-functions/v2/https');
const { defineSecret, defineString } = require('firebase-functions/params');
const { initializeApp } = require('firebase-admin/app');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');
const E = require('./email');

initializeApp();
const db = getFirestore();
const SECRET = defineSecret('EMAIL_LINK_SECRET');                       // long random text; changing it breaks links already sent
const FROM = defineString('MARKETING_FROM', { default: '' });           // e.g. Golden State Automotive <news@gsalodi.com>
const PAGE = E.BUSINESS.site + '/unsubscribe/';
const ENDPOINT = 'https://us-central1-gsalodi.cloudfunctions.net/unsubscribe';
const opts = { region: 'us-central1', maxInstances: 5, secrets: [SECRET] };

// Used by the /unsubscribe page and by the Unsubscribe button in Gmail and Apple Mail. No login.
exports.unsubscribe = onRequest({ ...opts, cors: ['https://www.gsalodi.com', 'https://gsalodi.com'] }, async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const token = String(req.query.token || req.body?.token || '');
  if (req.method === 'GET') { res.redirect(302, PAGE + '?token=' + encodeURIComponent(token)); return; }   // opened by hand; mail scanners that only read links change nothing
  if (req.method !== 'POST') { res.status(405).send('Method not allowed'); return; }
  const id = E.readToken(SECRET.value(), token);
  if (!id) { res.status(400).send('Invalid link'); return; }
  const ref = db.doc('subscribers/' + id);
  await db.runTransaction(async t => {
    const d = await t.get(ref);
    if (d.exists && d.data().subscribed === false) return;               // keep the first date
    t.set(ref, { subscribed: false, unsubscribed_at: FieldValue.serverTimestamp() }, { merge: true });
  });
  res.status(200).send('Unsubscribed');
});

async function ownerOnly(req) {
  if (!req.auth) throw new HttpsError('unauthenticated', 'Sign in with the owner email account.');
  const d = await db.doc('admins/' + req.auth.uid).get();
  if (!d.exists || d.data().role !== 'owner') throw new HttpsError('permission-denied', 'Owner account required.');
}
const text = (v, max, name) => { const s = String(v ?? '').trim(); if (!s || s.length > max) throw new HttpsError('invalid-argument', `${name} is missing or too long.`); return s; };

// Adds a person who agreed to marketing email. Someone who unsubscribed stays unsubscribed unless they sign up again themselves.
exports.addSubscriber = onCall(opts, async req => {
  await ownerOnly(req);
  const email = E.normalize(req.data?.email);
  if (!E.validEmail(email)) throw new HttpsError('invalid-argument', 'Enter a valid email address.');
  const source = text(req.data?.source, 200, 'Source'), consentText = text(req.data?.consentText, 1000, 'Consent wording');
  const signedUpAgain = req.data?.signedUpAgain === true;
  const ref = db.doc('subscribers/' + E.subscriberId(SECRET.value(), email));
  return db.runTransaction(async t => {
    const d = await t.get(ref);
    if (d.exists && d.data().subscribed === true) return { status: 'already-subscribed' };
    if (d.exists && !signedUpAgain) return { status: 'unsubscribed' };
    t.set(ref, { email, subscribed: true, subscribed_at: FieldValue.serverTimestamp(), unsubscribed_at: null, source, consentText });
    return { status: 'subscribed' };
  });
});

// Queues one campaign in the "mail" collection, which the Firebase Trigger Email extension sends.
// mode "test" sends to one subscribed address. mode "send" goes to every subscriber. Repeating a campaign ID never sends twice to the same person.
exports.sendMarketingEmail = onCall({ ...opts, timeoutSeconds: 540, maxInstances: 1 }, async req => {
  await ownerOnly(req);
  const { mode, testEmail } = req.data || {};
  if (mode !== 'test' && mode !== 'send') throw new HttpsError('invalid-argument', 'Mode must be "test" or "send".');
  const campaign = text(req.data.campaignId, 60, 'Campaign ID');
  if (!/^[\w-]+$/.test(campaign)) throw new HttpsError('invalid-argument', 'Campaign ID can use letters, numbers, - and _.');
  const subject = text(req.data.subject, 200, 'Subject').replace(/[\r\n]+/g, ' ');
  const html = text(req.data.html, 200000, 'HTML'), plain = text(req.data.text, 100000, 'Text');
  const from = FROM.value();
  if (!/@gsalodi\.com>?$/i.test(from)) throw new HttpsError('failed-precondition', 'Set MARKETING_FROM to an @gsalodi.com address first. Bulk email sent as @gmail.com is rejected or marked as spam.');
  const secret = SECRET.value();
  const ids = mode === 'test' ? [E.subscriberId(secret, testEmail)]
    : (await db.collection('subscribers').where('subscribed', '==', true).select().get()).docs.map(d => d.id);
  let queued = 0, skipped = 0;
  for (const id of ids) {
    const mailId = `mkt_${campaign}_${mode === 'test' ? 'test' + Date.now() + '_' : ''}${id}`;
    const ok = await db.runTransaction(async t => {
      const [s, m] = await t.getAll(db.doc('subscribers/' + id), db.doc('mail/' + mailId));      // checked again at the moment of sending
      if (m.exists || !s.exists || s.data().subscribed !== true) return false;
      t.create(m.ref, E.marketingEmail({ subscriber: s.data(), id, secret, endpoint: ENDPOINT, from, subject, html, text: plain }));
      return true;
    });
    ok ? queued++ : skipped++;
  }
  return { queued, skipped };
});
