# Zibonsathi: Features

What the platform does today, grouped by who uses it. Paths in brackets are the pages where each feature lives.

Features marked **(new)** were added in December 2026.

---

## Accounts

- **Sign up and log in** with email and password, or with Google (`/register`, `/login`).
- **Email verification** after sign-up (`/verify-email`).
- **Forgot / reset password** by email link (`/forgot-password`, `/reset-password`).
- **Complete account**: users who signed in with Google finish their details (`/complete-account`).
- **Settings**: change password (`/settings`).
- **Suspension**: an admin can suspend or restore an account; suspended users are signed out.

## Biodata

- **Biodata form in 7 steps** (`/profile`): basic info, education & profession, family, religious life, about me & expectations, contact, pledges.
- **Biodata number** assigned automatically: `ZBM-00001` for grooms, `ZBF-00001` for brides. Gender is locked once saved, because it decides the number.
- **Review before publishing**: a submitted biodata waits for an admin. Editing an approved biodata sends it back for review.
- **Hide or delete my biodata** (`/delete-biodata`), which also removes its photos and photo requests.
- **Pledges**: hadia (thank-you gift) amount and the promise to remove the biodata after marriage.
- **Structured expected partner** **(new)**: age range, height range, minimum education, prayer, mazhab, accepted marital statuses and preferred divisions, next to the free-text expectations. Every field is optional; empty means "any". Shown publicly in the biodata's "প্রত্যাশিত জীবনসঙ্গী" section.

## Finding a match

- **Browse biodatas** (`/browse`) with filters: groom/bride, biodata no., division, district, age range, marital status, education, occupation, mazhab, family status. Sort order selectable. Filters live in the URL, so a search can be shared or bookmarked.
- **Filter panel** **(redesigned)**: green header with the number of active filters, all / groom / bride switch, pill toggles for every option, a count on each section, age slider. On phones it opens as a bottom sheet.
- **Browse cards** **(redesigned)**: photo on top (or a silhouette with a "no photo" badge), match % and favourite button over it; below, the biodata no., last active time, five key facts and a "view biodata" button. 1–4 cards per row depending on screen width.
- **Pagination** **(redesigned)**: numbered pages with previous / next and "showing 1–12 of 21".
- **Public biodata page** (`/biodata/ZBM-00012`): every section of the biodata, shareable link, report button.
- **Favourites** (`/favorites`) and **who liked me** (`/liked-me`).
- **Ignore list** (`/ignored`): ignored biodatas stop appearing in browse.
- **Recently viewed** is recorded for each member (it powers "who viewed me").

### Match score (new)

- **Based on the member's expected partner**: how well each biodata meets the age, height, education, marital status, area, prayer and mazhab the member asked for.
- **On browse cards**: a % chip, colour-coded green / amber / grey.
- **On the biodata page**: a section at the top showing the score, a label (খুব ভালো মিল / মোটামুটি মিল / কম মিল) and a card for each point, "you want … / they are …", marked matches, nearly or doesn't match.
- **Both directions**: the page also shows how well the visitor meets *that* biodata's expectations.
- **Free for every member** with a biodata. Logged-out visitors, members without a biodata and members who haven't set expectations get a prompt explaining how to see it.

### Last active (new)

- **Recorded automatically** whenever a member uses the site (at most once every 5 minutes).
- **Shown publicly**: "এখন সক্রিয়" with a green dot within 10 minutes, otherwise "সক্রিয় ৩ ঘণ্টা আগে". Hovering shows the exact date and time.
- **Where**: browse cards, the biodata page (under the biodata no.) and Admin → Users.
- **Fallback**: members not seen since tracking began, and imported biodatas, show their last biodata update instead.

## Photos (new)

- **Up to 3 photos** per biodata, 2 MB each, JPG / PNG / WebP (`/profile`, bottom of the page). Location and camera data are stripped on upload.
- **Admin approval first**: a new photo is shown to nobody but its owner and admins until approved. Members see "রিভিউ চলছে" / "বাতিল হয়েছে" on their own photos and get a notification when a photo is approved or rejected.
- **Who can see approved photos**, chosen by the member:
  - **Paid members**: anyone who has bought a package, or has paid to connect with this biodata.
  - **Only with my permission**: visitors send a request; the member approves or declines on `/photo-requests` and can revoke later.
- **Cannot be bypassed**: photos are never public files. Every request goes through `/api/photo/[id]`, which checks the viewer each time and sends a blurred copy to anyone without access. Copying the URL or inspecting the page gives nothing more.
- **Carousel and full-screen viewer** on the biodata page: arrows, dots, thumbnails, keyboard (← → Esc) and swipe on phones.
- **"No photo" state**: a gender silhouette with a "ছবি নেই" badge.

## Who viewed my biodata (new)

- **`/viewers`**: total views and views this week.
- **Paid members** see the list: each viewer's biodata no., age, district and when they viewed, with a link to their biodata.
- **Free members** see the count and blurred cards with a "buy a package" button. No viewer details are sent to their browser.
- **Dashboard card**: views in the last 30 days, last 7 days and today.

## Connections, contacts and messages

- **Credits unlock contacts**: sending a connection request costs 1 credit and reveals the biodata's phone numbers and email straight away (`/connections/sent`).
- **Received requests** can be accepted or declined (`/connections/received`); accepting reveals the sender's contact details.
- **Imported biodatas** are free to contact for logged-in members who have submitted their own biodata.
- **Messages** between accepted connections (`/messages`).
- **Credit balance and history** (`/credits`).

## Credit back for a fake number (new)

- **Members report a fake number**: someone who paid for a contact and found the number fake or switched off reports it from the biodata page (once per connection).
- **The admin checks**: the report shows the numbers to call. **ক্রেডিট ফেরত** returns the credit, with a refund entry in the member's credit history and a notification. **সমাধান** closes the report without a refund.
- **No refund for a normal rejection**: if the number is real but the person declines, no credit is returned.

## Verified badge (new)

- **Admin verified**: after calling the member or guardian, the admin marks the biodata verified (one button on the admin biodata page). No documents are collected or stored.
- **Shown publicly**: a green "অ্যাডমিন যাচাইকৃত" badge on the biodata page and a tick on browse cards.

## Payments

- **Credit packages** set by the admin (`/credits`, `/checkout`).
- **CodePay online payment**, confirmed by webhook, with a re-check if the return page misses it (`/credits/payment-return`).
- **Manual bKash / Nagad / Rocket**: the member sends money and submits the transaction ID; an admin confirms it, which adds the credits.

## Notifications

- **In-app notifications** (`/notifications`, bell in the navbar) for:
  - liked your biodata
  - connection request, accepted, declined
  - biodata approved or rejected
  - photo request, photo request approved **(new)**
  - photo approved or rejected **(new)**
  - credit refunded **(new)**
- **Admin Telegram alerts** for new biodata submissions and imports.

## Member dashboard

- **`/dashboard`**: biodata status banner, connection balance, profile views (30 days / 7 days / today), who liked me, and quick links to favourites, ignored, purchases and proposals sent/received.
- **Sidebar**: browse, dashboard, edit biodata, favourites, ignored, liked me, who viewed me **(new)**, photo requests **(new)**, purchases, proposals sent/received, notifications, settings, delete biodata.

## Admin panel (`/admin`)

- **SaaS-style layout** **(new)**:
  - Dark sidebar grouped into ওভারভিউ / বায়োডাটা / সদস্য / আয় / সিস্টেম, with red badges counting waiting items.
  - Top bar with the page title, dark mode and a **ওয়েবসাইট দেখুন** button that opens the public site in a new tab.
  - Anek Bangla font. The public navbar and footer are hidden inside the admin panel.
- **Dashboard** **(new)**:
  - KPI cards: revenue in 30 days, new members, connections (each with change vs the previous 30 days), active in 7 days, paid conversion.
  - "Needs attention" cards, daily revenue bar chart, daily sign-ups line chart.
  - Biodata status breakdown, groom/bride split, recent payments, review queue.
- **Biodatas**: review queue, all biodatas, approve / reject with a note, suspend, edit, delete, verified badge **(new)**, photos with approve / reject / delete **(new)**.
- **Photo review** **(new)** (`/admin/photos`): pending / approved / rejected tabs, approve or reject each photo.
- **Biodata import**: paste biodata text; Google Gemini extracts it into the form for checking before import. A webhook (`/api/webhook/import-biodata`) also accepts imports.
- **Users**: list with last active time **(new)**, suspend / restore, grant credits.
- **Reports**: resolve reports; fake-number reports show the numbers to call and a credit-back button **(new)**.
- **Payments**: CodePay and manual payments; confirm or fail manual ones.
- **Credit packages**: create, enable / disable, delete.
- **Settings**: WhatsApp number for the support widget, show / hide home page statistics.
- **My account**: admin password change.

## Public site

- **Home page** with search and optional live statistics.
- **Information pages**: about, guide, FAQ, contact, privacy policy, terms, refund policy.
- **Support chat widget**: collects name and phone, then hands off to WhatsApp.
- **Languages**: Bangla and English throughout (next-intl).
- **Dark mode** on the public site and the admin panel.

---

## Operations notes

- **Database changes are applied with `npx prisma db push`.** The Docker image does not run it, so run it against the production database whenever `prisma/schema.prisma` changes, before deploying.
- **One-off backfill after enabling last active:** `npx tsx prisma/backfill-last-active.ts` gives existing members a last-active time from their past activity.
- **Photo storage:** uploads are kept in `UPLOAD_DIR` (`/app/uploads` in Docker, the `uploads_data` volume). Include this volume in backups. Each photo is stored in three sizes (full, thumbnail, blurred), roughly 150–250 KB in total.
- **Access rules** for photos and paid features live in one place, `src/lib/access.ts`.
