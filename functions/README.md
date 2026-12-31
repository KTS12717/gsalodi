# Marketing email and unsubscribe

Nothing here runs until it is deployed. No customer email is sent by the website today.

| File | What it does |
|---|---|
| `email.js` | Shared footer, signed unsubscribe links, marketing and transactional message builders |
| `index.js` | `unsubscribe` (public), `addSubscriber` and `sendMarketingEmail` (owner account only) |
| `../unsubscribe/`, `../assets/unsubscribe.js` | The page people land on |

Each `subscribers` record holds `email`, `subscribed`, `subscribed_at`, `unsubscribed_at`, `source` and `consentText`.

## Before the first deploy
1. **Database rules.** Visitors must not be able to read or write `subscribers` or `admins`, or read `mail`. In the live Firestore rules, make sure no broader rule allows it, and add:
   ```
   match /subscribers/{id} { allow read, write: if false; }
   ```
   The website writes shop alerts to `mail` from the visitor's browser. If the rules let anyone create any `mail` record, anyone could send email as the shop. Limit `to` to the shop's own address.
2. **Sending domain.** Install the Firebase extension "Trigger Email from Firestore" with an email provider that sends as `@gsalodi.com`, with SPF, DKIM and DMARC set up.
3. **Deploy.** From the repository folder:
   ```
   npm --prefix functions install
   firebase functions:secrets:set EMAIL_LINK_SECRET     # paste 40 or more random characters
   echo 'MARKETING_FROM="Golden State Automotive <news@gsalodi.com>"' > functions/.env.gsalodi
   firebase deploy --only functions
   ```
   This does not change database rules.

## Test before the first campaign
1. Add your own address with `addSubscriber`, then call `sendMarketingEmail` with `mode: "test"`.
2. Check the footer: name, address, reason, policy links, Unsubscribe.
3. In Gmail choose "Show original": SPF, DKIM and DMARC say PASS, and both `List-Unsubscribe` headers are there.
4. Click Unsubscribe while signed out. The confirmation shows at once.
5. In Firestore, your record says `subscribed: false` with a date.
6. Send the test again. The result must be `queued: 0`.
7. Sign up again (`signedUpAgain: true`), send a test, and use Gmail's own Unsubscribe button.

Run the code tests with `npm test`.
