# RealJoy

Know what a place is really like before you drive there.

RealJoy is our entry for **Lumora × Samsung IT Case Competition, Case C: Trusted Recreation Information** (Tashkent, 13 December 2026). Families around Tashkent pick weekend places from ads and Instagram photos, then arrive to a closed pool or a room that doesn't match. RealJoy shows how a place looks now, counts only reviews from guests who actually stayed, and refunds part of the booking from the owner's deposit when a place doesn't match its listing.

## Three roles

| Role | URL hash | What it does |
|---|---|---|
| Tourist | `#app` | Phone app: search, categories, filters, live crowd and open/closed status, ad-vs-today photo slider, trust score breakdown, booking, QR or photo-GPS check-in, verified reviews, problem reports with refunds |
| Venue owner | `#owner` → `#owner-<id>` | Dashboard: today's open status and crowd level for visitors, trust score and how to raise it, weekly proof video with a challenge code, daily check-in QR, today's photo, review replies, disputes, deposit |
| Admin | `#admin` | Console: fake-review queue, refund approvals, AI photo checks for every place, area statistics for tourism bodies, demo reset |

All three share one live database, so a review posted on a phone shows up on the owner's and admin's screens within seconds.

## What is real and what is sample

**Real logic**
- **Trust score** is a public formula: photo honesty 30%, proof-video freshness 20%, verified ratings 25%, confirmed problems 15%, checked-in visits 10%. Code: `trust()` in `app/js/core.js`.
- **AI checks** send the actual images and text to Claude (vision) and store the answer: listing-vs-today photo check, refund decisions, proof-video frames (is the challenge code visible, same place?), fake-review scoring. Nothing is pre-written.
- **Location and time** are read from the files themselves: EXIF GPS and capture time from JPEGs, ISO 6709 location and creation date from MP4/MOV. Distance to the venue must be under 1 km.
- **Owner photo check**: a "today's photo" is approved only if it is an original camera JPEG (camera make, model and exposure settings in EXIF), taken today (Tashkent date), at the venue (EXIF GPS, or the phone's live location when the browser stripped it), with no AI labels in its metadata (IPTC `trainedAlgorithmicMedia` as used by C2PA Content Credentials, generator signatures from OpenAI, Midjourney, Stable Diffusion, Firefly, Google and others, or photo-editor signatures), and if Claude vision doesn't judge it generated, edited or a photo of a screen. Anything else is denied with the reason and never reaches guests. Code: `app/js/verify.js`.
- **Proof videos are recorded in the app only**: the camera opens inside RealJoy (`getUserMedia` + `MediaRecorder`), there is no file upload. Recording can't start until GPS is on and within 1 km of the venue, GPS is tracked for the whole recording, and turning it off or walking away fails the video. Frames are taken from the live camera for the AI code and same-place check.
- **QR check-in** uses a code that changes daily per venue (`dailyCode()`); yesterday's code or another venue's code is rejected.
- **Live crowd and status** (`app/js/live.js`): each place shows whether it is open, partly open or closed today, and how busy it is right now (Quiet, Some people, Busy, Packed). The status comes from the owner, who posts it from the dashboard and must re-confirm it each day; yesterday's status is never shown as today's. Crowd level comes from reports by people proven to be at the place: guests who checked in with this booking, or visitors whose live location is within 1 km. Reports older than 3 hours are ignored, newer ones count more (one-hour half-life), one report per person every 30 minutes, and the page says when guests contradict the owner. With no recent reports it falls back to an estimate from tonight's bookings, labelled as an estimate, and otherwise says nobody has reported. Travellers can sort by "Quietest now".
- **Guarantee rule**: on only while the deposit is at least 1 000 000 UZS and the last proof video is under 7 days old.
- **Guaranteed booking**: every booking gets a code (`RJ-…`) and a confirmation screen listing what it promises. The payment is held by RealJoy and released to the place at check-in. If the place can't take the guest on arrival (no room, closed, asks for more money), the guest proves they came with a photo whose GPS and capture time put them at the place on the arrival day, and gets the full payment back, plus 20% from the owner's deposit when the booking was guaranteed. The owner can dispute, an admin approves the refund (only the 20% extra comes out of the deposit), and the trip shows guaranteed places with free rooms nearby to rebook. A guaranteed booking also keeps the "matches its listing" refund of up to 20%. Code: `app/js/booking.js`.
- **Verified visit reviews**: only a guest whose booking was checked in (daily QR or photo location) can post a review, checked again when the review is saved. Each review carries a Verified visit badge with the stay date and how the guest checked in, and the place shows the average of verified visits only.

**Sample**
- Past reviews, past refunds, visit counts and proof-video dates (seeded by `seedData()`).
- Venues are fictional and photos are AI-generated illustrations. The destinations (Charvak, Chimgan, Yusufhona in Bostanliq district) are real.
- Weather and road conditions are fixed values.
- Live phone GPS and the camera can't be used inside the Claude artifact sandbox, so check-in uses the QR photo or the photo's GPS. A deployed web or Telegram mini app would add live location.
- Owner proof videos need the live camera and GPS, so they must be recorded from the deployed app over https (or localhost), not inside the Claude artifact sandbox.

**Limits of the photo check, stated in the owner UI too**
- No tool detects every AI image. The metadata checks catch images that carry AI labels or lack camera data; the AI visual check catches common visual signs. A skilled person can strip labels and write fake EXIF, and a GPS-spoofing app can fake browser location. That's why the photo must also be from today at the venue, videos need a fresh handwritten code, and guests can report mismatches with refunds.
- A stronger next step is verifying C2PA signatures server-side (for phones that sign every photo, such as recent Pixel and Galaxy models) and a dedicated AI-image detection API behind a server key.

## Run it

The app is plain HTML, CSS and JavaScript with no build step.

```bash
cd app
python3 -m http.server 8000
# open http://localhost:8000/#start
```

Outside Claude the app runs in **offline mode**: data lives in memory and resets on reload, and AI checks report that AI isn't available. Inside the published Claude artifact it uses the shared `db` and `sample` (Claude vision) capabilities.

Libraries load from CDNs: `qrcode-generator` and `jsQR` from jsDelivr, and the Golos Text and Unbounded fonts from Google Fonts.

## Tests

End-to-end tests drive all three roles in headless Chromium, with the AI responses mocked:

```bash
pip install playwright piexif pillow && playwright install chromium
python3 tests/e2e.py            # screenshots go to tests/screenshots/
# CHROMIUM_PATH=/path/to/chrome python3 tests/e2e.py   to use an already installed Chromium
```

They cover 111 checks: filters, categories, search and sort; the photo slider; booking; QR check-in; GPS check-in rejecting a photo from the wrong place; booking rules (no duplicate stays, different-place warning, one booking per tap, cancel, check-in only from the arrival day); a review appearing on the place page with its Verified visit badge, only one review per stay, and no review without check-in; guaranteed booking terms, the confirmation and booking code, payment held until check-in; a "couldn't take my booking" claim refused for a photo taken elsewhere and accepted for one at the place, the refund paid with only the extra taken from the deposit, and rebooking a guaranteed place nearby; a report rejected for a wrong-location photo; a refund confirmed for a real gap; owner proof video recorded in the app with a fake test camera and GPS, blocked when location is off or away from the place; owner photo approval for a real photo from today and denial for old, AI-labelled, edited, PNG, no-camera-data, wrong-place and AI-looking photos; the trust score rising after proof; admin moderation; and no horizontal overflow on phones.

## Structure

```
app/
  index.html
  css/app.css        design tokens and all styles
  js/camera.js       in-app camera: live photo, video, QR scan, live GPS, fallback
  js/core.js         catalog, store (db / memory), trust formula, AI calls, EXIF + video GPS, QR
  js/tourist.js      tourist app
  js/owner.js        owner dashboard
  js/verify.js       owner photo authenticity checks and in-app video recorder with GPS
  js/admin.js        admin console
  js/booking.js      guaranteed booking: terms, confirmation, booking not honoured with refund and rebooking, Verified visit badge
  js/main.js         router, role picker, render scheduling
  img/               venue photos, demo guest photos with EXIF GPS, demo proof video with GPS metadata
tests/e2e.py
docs/test-plan.md
docs/architecture.md
```

## Team

Built at the Lumora IT Case Competition, Tashkent, 13 December 2026.
