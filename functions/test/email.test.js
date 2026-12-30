const test = require('node:test'), assert = require('node:assert');
const E = require('../email');
const secret = 'test-secret', id = E.subscriberId(secret, ' Pat@Example.com ');
const base = { id, secret, endpoint: 'https://x.test/unsubscribe', from: 'GSA <news@gsalodi.com>', subject: 'Hi', html: '<p>Hi</p>', text: 'Hi' };

test('links are signed and cannot be altered', () => {
  assert.equal(id, E.subscriberId(secret, 'pat@example.com'));
  const t = E.makeToken(secret, id);
  assert.equal(E.readToken(secret, t), id);
  assert.ok(!t.includes('pat'));
  for (const bad of ['', id, t.slice(0, -1), 'A' + t.slice(1), t + 'x', E.makeToken('other', id)]) assert.equal(E.readToken(secret, bad), t === bad ? id : null);
});
test('marketing email has the footer, link and one-click headers', () => {
  const m = E.marketingEmail({ ...base, subscriber: { email: 'pat@example.com', subscribed: true } });
  assert.equal(m.category, 'marketing');
  assert.match(m.headers['List-Unsubscribe'], /^<https:\/\/x\.test\/unsubscribe\?token=[\w.-]+>, <mailto:/);
  assert.equal(m.headers['List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click');
  for (const body of [m.message.html, m.message.text]) for (const need of ['Golden State Automotive Group LLC', '4 Houston Ln, Lodi, CA 95240', 'You are receiving this email because', '/privacy-policy', '/terms-of-service', '/unsubscribe/?token=']) assert.ok(body.includes(need), need);
});
test('marketing email is refused unless subscribed is exactly true', () => {
  for (const s of [undefined, {}, { subscribed: false }, { subscribed: 'true' }, { subscribed: 1 }]) assert.throws(() => E.marketingEmail({ ...base, subscriber: s }));
});
test('transactional email has the address and no unsubscribe link', () => {
  const m = E.transactionalEmail({ to: 'a@b.co', subject: 'Quote', html: 'q', text: 'q' });
  assert.equal(m.category, 'transactional'); assert.equal(m.headers, undefined);
  assert.ok(m.message.html.includes('4 Houston Ln')); assert.ok(!/unsubscribe/i.test(m.message.html + m.message.text));
});
