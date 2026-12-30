// Shared email footer and message builders. No Firebase code here, so it can be tested on its own.
const { createHmac, timingSafeEqual } = require('node:crypto');

const BUSINESS = {
  name: 'Golden State Automotive Group LLC',
  address: '4 Houston Ln, Lodi, CA 95240',
  phone: '(209) 251-7597',
  email: 'goldenstate1auto@gmail.com',
  site: 'https://www.gsalodi.com',
};
const REASON = 'You are receiving this email because you signed up for updates or submitted an inquiry on gsalodi.com.';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const normalize = e => String(e || '').trim().toLowerCase();
const validEmail = e => /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]{2,}$/.test(e) && e.length <= 254;

// Subscriber IDs and links are made with a secret key, so nobody can guess them or work back to an address.
const mac = (secret, text) => createHmac('sha256', secret).update(text).digest('base64url');
const subscriberId = (secret, email) => mac(secret, 'id:' + normalize(email)).slice(0, 32);
const makeToken = (secret, id) => id + '.' + mac(secret, 'unsubscribe:' + id);
function readToken(secret, token) {
  const m = /^([\w-]{32})\.([\w-]{43})$/.exec(String(token || ''));
  if (!m) return null;
  const a = Buffer.from(m[2]), b = Buffer.from(mac(secret, 'unsubscribe:' + m[1]));
  return a.length === b.length && timingSafeEqual(a, b) ? m[1] : null;      // links do not expire
}

function footerHtml({ unsubscribeUrl, reason = REASON } = {}) {
  const link = (u, t) => `<a href="${esc(u)}" style="color:#101D40;text-decoration:underline">${t}</a>`;
  return `<table role="presentation" width="100%" style="border-top:1px solid #d9dce5;margin-top:32px"><tr><td style="padding:20px 0;font:13px/1.6 Arial,sans-serif;color:#4a5068">
${unsubscribeUrl ? `<p style="margin:0 0 12px">${esc(reason)}</p>
<p style="margin:0 0 12px;font-size:15px"><strong>${link(unsubscribeUrl, 'Unsubscribe')}</strong></p>` : ''}
<p style="margin:0 0 12px"><strong>${BUSINESS.name}</strong><br>${BUSINESS.address}<br>${BUSINESS.phone} · ${link('mailto:' + BUSINESS.email, BUSINESS.email)}</p>
<p style="margin:0">${link(BUSINESS.site + '/privacy-policy', 'Privacy Policy')} · ${link(BUSINESS.site + '/terms-of-service', 'Terms of Service')}</p>
</td></tr></table>`;
}
function footerText({ unsubscribeUrl, reason = REASON } = {}) {
  return ['', '--', ...(unsubscribeUrl ? [reason, 'Unsubscribe: ' + unsubscribeUrl, ''] : []),
    BUSINESS.name, BUSINESS.address, `${BUSINESS.phone} | ${BUSINESS.email}`,
    `Privacy Policy: ${BUSINESS.site}/privacy-policy`, `Terms of Service: ${BUSINESS.site}/terms-of-service`].join('\n');
}

// Marketing: only for a subscriber record that says subscribed === true.
function marketingEmail({ subscriber, id, secret, endpoint, from, subject, html, text }) {
  if (!subscriber || subscriber.subscribed !== true) throw new Error('Not subscribed');
  const token = makeToken(secret, id);
  const pageUrl = `${BUSINESS.site}/unsubscribe/?token=${token}`;      // the link people click
  return {
    category: 'marketing', to: [subscriber.email], from, replyTo: BUSINESS.email,
    headers: {
      'List-Unsubscribe': `<${endpoint}?token=${token}>, <mailto:${BUSINESS.email}?subject=Unsubscribe>`,   // the button Gmail and Apple Mail show
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    },
    message: { subject, html: html + footerHtml({ unsubscribeUrl: pageUrl }), text: text + '\n' + footerText({ unsubscribeUrl: pageUrl }) },
  };
}
// Transactional: replies, quotes, invoices, appointment messages. No promotions in these.
function transactionalEmail({ to, from, subject, html, text }) {
  return { category: 'transactional', to: [to], ...(from ? { from } : {}), replyTo: BUSINESS.email,
    message: { subject, html: html + footerHtml(), text: text + '\n' + footerText() } };
}

module.exports = { BUSINESS, normalize, validEmail, subscriberId, makeToken, readToken, footerHtml, footerText, marketingEmail, transactionalEmail };
