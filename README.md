# RealJoy

Know what a place is really like before you drive there.

RealJoy is our entry for **Lumora × Samsung IT Case Competition, Case C: Trusted Recreation Information** (Tashkent, 13 December 2026). Families around Tashkent pick weekend places from ads and Instagram photos, then arrive to a closed pool or a room that doesn't match. RealJoy shows how a place looks now, counts only reviews from guests who actually stayed, and refunds part of the booking from the owner's deposit when a place doesn't match its listing.

## Three roles

| Role | URL hash | What it does |
|---|---|---|
| Tourist | `#app` | Phone app: search, categories, filters, ad-vs-today photo slider, trust score breakdown, booking, QR or photo-GPS check-in, verified reviews, problem reports with refunds |
| Venue owner | `#owner` → `#owner-<id>` | Dashboard: trust score and how to raise it, weekly proof video with a challenge code, daily check-in QR, today's photo, review replies, disputes, deposit |
| Admin | `#admin` | Console: fake-review queue, refund approvals, AI photo checks for every place, area statistics for tourism bodies, demo reset |

All three share one live database, so a review posted on a phone shows up on the owner's and admin's screens within seconds.

## What is real and what is sample

**Real logic**
- **Trust score** is a public formula: photo honesty 30%, proof-video freshness 20%, verified ratings 25%, confirmed problems 15%, checked-in visits 10%. Code: `trust()` in `app/js/core.js`.
- **AI checks** send the actual images and text to Claude (vision) and store the answer: listing-vs-today photo check, refund decisions, proof-video frames (is the challenge code visible, same place?), fake-review scoring. Nothing is pre-written.
- **Location and time** are read from the files themselves: EXIF GPS and capture time from JPEGs, ISO 6709 location and creation date from MP4/MOV. Distance to the venue must be under 1 km.
- **QR check-in** uses a code that changes daily per venue (`dailyCode()`); yesterday's code or another venue's code is rejected.
- **Guarantee rule**: on only while the deposit is at least 1 000 000 UZS and the last proof video is under 7 days old.

**Sample**
- Past reviews, past refunds, visit counts and proof-video dates (seeded by `seedData()`).
- Venues are fictional and photos are AI-generated illustrations. The destinations (Charvak, Chimgan, Yusufhona in Bostanliq district) are real.
- Weather and road conditions are fixed values.
- The **in-app camera** (live viewfinder, live QR scan, proof-video recording) uses live phone GPS. Where the browser blocks the camera (for example inside the Claude preview), the app falls back to the phone's camera app and reads GPS and time from the file. Every piece of evidence records which path it came from.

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
pip install playwright && playwright install chromium
python3 tests/e2e.py            # screenshots go to tests/screenshots/
```

They cover 61 checks, including the live in-app camera driven by a fake camera feed (today's QR code) and a simulated GPS position: filters, categories, search and sort; the photo slider; booking; QR check-in; GPS check-in rejecting a photo from the wrong place; booking rules (no duplicate stays, different-place warning, one booking per tap, cancel, check-in only from the arrival day); a review appearing on the place page and only one review per stay; a report rejected for a wrong-location photo; a refund confirmed for a real gap; owner video verification reading GPS from the file; the trust score rising after proof; admin moderation; and no horizontal overflow on phones.

## Structure

```
app/
  index.html
  css/app.css        design tokens and all styles
  js/camera.js       in-app camera: live photo, video, QR scan, live GPS, fallback
  js/core.js         catalog, store (db / memory), trust formula, AI calls, EXIF + video GPS, QR
  js/tourist.js      tourist app
  js/owner.js        owner dashboard
  js/admin.js        admin console
  js/main.js         router, role picker, render scheduling
  img/               venue photos, demo guest photos with EXIF GPS, demo proof video with GPS metadata
tests/e2e.py
docs/test-plan.md
docs/architecture.md
```

## Team

Built at the Lumora IT Case Competition, Tashkent, 13 December 2026.
