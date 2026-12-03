# Try the Look. — Runway shop with admin panel

Two ways to run it:

## A. Netlify (live on the internet)
Files: `public/` (the site and admin), `netlify/functions/api.mjs` (the server part), `lib/`, `app.cjs` (shared logic), `netlify.toml`, `package.json`.

1. Put this whole folder in a **GitHub repository** (Netlify needs `package.json` to install `@netlify/blobs`; the drag-and-drop upload does not install it).
2. Netlify → **Add new site → Import an existing project** → pick the repository. Build command: leave empty. Publish directory: `public`. Deploy.
3. Site settings → **Environment variables**, add:
   - `ADMIN_PASSWORD` — at least 8 characters (required; without it the admin cannot be used).
   - `SESSION_SECRET` — any long random text (recommended).
   - `PUBLIC_URL` — your address, e.g. `https://idyllic-peony-00ed09.netlify.app` (needed for Google / Apple / WhatsApp links).
   - WhatsApp, Google and Apple variables from section "Support chat" and "Login" below, if you want them.
4. Redeploy. Open `https://your-site/admin` and sign in.

Data (products, stock, gallery, chats, accounts) is stored in **Netlify Blobs**, store name `runway`. Nothing else to set up.

## B. Your own computer
    ADMIN_PASSWORD='something-long' node server.js        # then open http://localhost:3000 and /admin

Data is saved in `./data` (set `DATA_DIR` to move it). Keep that folder private and back it up.

## What is on the site
- **Brand**: the logo is the text "FIXO" with "US (US & PEOPLE)" under it. No Nike names or links remain in the site.
- **Header**: utility bar (social icons, Find a Store, Help, Join Us, Log in), nav (New & Outstanding, Men, Women, Kids, Discount, Gift, Gallery), Search, Settings, bag.
- **Products**: named by type (Shoes 01-03, Shirt 01-03, Hoodie 01-02). Photos are still the original images and must be replaced with your own before you sell.
- **Category tiles**: Men / Women / Kids tiles sit above the product list.
- **Footer**: brand, shop and help links, and your social links (set in Admin → Site & social).
- **Shop filters** under the runway use categories you set in Admin → Products.
- **Gallery**: opens a window with Men / Women / Kids. Women and Kids are empty until you add photos in Admin → Gallery.
- **Settings**: account, appearance (Light / Dark / System), Products, Gallery, Find a store, Help, Chat, social links.
- **Stock**: per size, set in Admin → Stock. Empty = not tracked. 0 = sold out. 5 or fewer shows "Low stock". The bag will not take more than the stock. It does not go down by itself (no checkout here).
- **Customer accounts**: email + password, Google, Apple.
- **Support chat**: a chat window on the site, relayed to your WhatsApp.

## Support chat ↔ WhatsApp
Visitors chat on the site. Each message is sent to **your** WhatsApp as `#CODE · Name` + text. Reply to that WhatsApp message (or start with the `#CODE`) and your answer shows up in the visitor's chat window within a second. You can also answer from Admin → Chats.

This uses the WhatsApp Business **Cloud API** (Meta). Setup:
1. developers.facebook.com → create an app → add WhatsApp → note the **Phone number ID** and create a permanent **access token** (System User).
2. In WhatsApp → Configuration set the webhook to `https://YOUR-SITE/webhook/whatsapp`, with your own verify token, and subscribe to **messages**.
3. Start the server with:

        WA_TOKEN=...  WA_PHONE_ID=...  WA_OWNER=66812345678  WA_VERIFY_TOKEN=...  WA_APP_SECRET=...  PUBLIC_URL=https://YOUR-SITE  node server.js

   `WA_OWNER` is your personal number (digits, with country code). `WA_APP_SECRET` is the app secret (used to verify Meta's calls — replies are refused without it).
4. Important Meta rule: the business number can only message you inside 24 hours after you last messaged it. Send "hi" to the business number from your phone once a day (or whenever you start working); otherwise forwarding fails and the message stays visible in Admin → Chats.

## Admin panel (what you can change)
- **Products:** add new products (photo from your computer, name, price, sale price, sizes, description, Men/Women/Kids, New, Gift, Sold out, Hide). Open any product to change it. Built-in products can be reset; added products can be deleted.
- **Stock:** type the number per size. Empty = not tracked, 0 = sold out.
- **Looks:** each of the six looks has a name, a photo and up to six pieces. Pick a piece, press “Place on photo”, then click the photo where its number should sit. The order of pieces sets the numbers and the list order.
- **Gallery:** upload photos from your computer or paste a link, then choose Men, Women or Kids for each.
- **Stores & Help:** store addresses and the help questions.
- **Site & social:** announcement, titles, social links, WhatsApp number, chat on/off.
- **AI assistant:** turn the AI on or off, and add notes for it. It needs the `ANTHROPIC_API_KEY` variable (see below).

Uploaded photos are kept inside the site’s own storage (Netlify Blobs on Netlify, the `data` folder locally). Keep photos under about 4 MB; the admin resizes big photos for you.

## AI chat replies (optional)
Set `ANTHROPIC_API_KEY` (required) and optionally `ANTHROPIC_MODEL` (default `claude-haiku-5-5`). The AI answers only from your products, stores, help entries and notes. It stays quiet for 15 minutes after a person replies, and the admin can turn it off at any time. Each AI reply is billed by the AI provider.

## Login with Google / Apple
Set `PUBLIC_URL` to your https address, then:
- Google: create an OAuth Web client; authorised redirect `PUBLIC_URL/auth/google/callback`; set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`.
- Apple: Services ID + key (Sign in with Apple); return URL `PUBLIC_URL/auth/apple/callback`; set `APPLE_CLIENT_ID` (Services ID), `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY` (the .p8 text; newlines may be written as `\n`).
Admin → Site & social → Connections shows what is on and the exact URLs. Buttons show "Not set up yet" until configured.

## Other settings
`ANTHROPIC_API_KEY` and `ANTHROPIC_MODEL` (AI chat, optional), `PORT`, `ADMIN_PASSWORD` (min 8 chars; a temporary one is printed if unset), `SESSION_SECRET`, `TRUST_PROXY=1` behind a proxy/CDN, `PUBLIC_URL`.

## Limits
No payments or orders. No password reset or email verification for customer accounts. Chats are kept 30 days.
Live updates are checked every 4–5 seconds (the site polls the server), so a change can take up to about 5 seconds to appear.
On Netlify, several copies of the server can run at once; if two people save at the very same moment the later save wins. Set `SESSION_SECRET` so logins survive new copies of the server.
