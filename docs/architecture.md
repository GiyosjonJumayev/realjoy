# Architecture

## Prototype (this repo)
- Static front end: one page, three roles, hash routing.
- `Store` wraps the Claude artifact `db` (shared, live) and falls back to an in-memory store elsewhere.
- `AI` wraps the artifact `sample` capability (Claude vision). Every prompt asks for strict JSON, and the code applies the pass/fail rules, so the decision logic stays auditable.
- File checks run in the browser: an EXIF parser for JPEG GPS and time, an ISO 6709 and `mvhd` reader for video, and frame extraction with `<video>` plus canvas.

## Data model
| Collection | Key fields |
|---|---|
| venues | deposit, lastVideoAt, visits30, challenge {code, issuedAt}, todayPhoto, todayPhotoAt |
| reviews | venueId, bookingId, author, rating, text, verified, status (live/hidden), fake {score, label, reasons, by}, ownerReply |
| reports | venueId, bookingId, claim[], note, photo, photoCheck, status (needs_review/confirmed/rejected/disputed/paid), amount, decision |
| bookings | venueId, author, date, nights, price, guaranteed, status (booked/checked_in), checkInMethod |
| checks | match, verdict, findings[], summary, runAt, by |

## Production plan (own GPU)

| Job | Model or tool |
|---|---|
| Same place? (photo or video vs listing) | DINOv2 or SigLIP embeddings with a similarity threshold |
| Does reality match each promise? | Qwen2.5-VL-7B or InternVL2.5, self-hosted |
| Challenge code in video | PaddleOCR on frames sampled with ffmpeg |
| Fake or generated media | AI-image detector, C2PA metadata check, screen-recapture detection |
| Fake reviews (uz / ru / en) | Fine-tuned XLM-RoBERTa plus behaviour signals (account age, posting bursts, shared devices) |
| Weather consistency | Open-Meteo historical API by GPS and date |
| Live location | Device GPS with mock-location detection (Android) in the Telegram mini app or native app |

Suggested services: NestJS API, PostgreSQL + PostGIS for venue geofences, a Python inference service (FastAPI) on the GPU box, and a queue (RabbitMQ) for video jobs.
