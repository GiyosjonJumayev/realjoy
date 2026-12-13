# Test plan

Use two devices at once: a phone as the tourist and a laptop as owner or admin, so you can watch the shared data sync.

## Before testing
1. Open `#admin` → **Places** → **Run AI photo check on all places**. Approve the AI prompt. The scores it gives are real results.
2. Teammates need **Editor or Contributor** access to the artifact, or their actions won't save.
3. Before each rehearsal: `#admin` → **Demo data** → **Reset demo data**.

## Steps

| # | Role | Do this | Expect |
|---|---|---|---|
| 1 | Tourist | Tap a category, search "pool", open Filters, change sort | List updates; empty state with "Clear filters" when nothing matches |
| 2 | Tourist | Open Sohil View, drag the photo slider | Ad vs recent photo; every trust-score factor explains itself |
| 3 | Tourist | Book Moviy Ko'l for "Tonight" → My trips → **Use the demo QR** | Booking shows "Checked in" |
| 4 | Tourist | Try "Check in with a photo's location" using a photo from elsewhere | Rejected with distance and time |
| 5 | Tourist | Write a review → Post | It appears on the place page, and in admin → Reviews on the other device |
| 6 | Tourist | Report a problem → demo photo "taken in Tashkent" | Shows ~64 km away; report rejected without calling the AI |
| 7 | Tourist | Past Sohil stay → Report → "taken at a venue" → Send | Location ✓ → Claude decides; refund pending if confirmed |
| 8 | Admin | Refund requests → **Refund** | Status changes to Refunded; Sohil's deposit drops for the owner |
| 9 | Owner | `#owner-sohil` → Proof and check-in → **Use demo clip** | GPS read from the file, 4 frames, code RJ-4817 read → Video accepted |
| 10 | Owner | Deposit → Top up → Overview | Guarantee on; trust score rises |
| 11 | Owner | Reviews → reply to a guest | Reply shows on the tourist's place page |
| 12 | Admin | Reviews → Check with AI → Hide the fake one | Hidden from guests; flagged count updates |
| 13 | Everyone | Rotate the phone, use Back, refresh mid-flow | Nothing breaks; data persists (shared database) |

## Known behaviour
- Don't press **New code** before using the demo clip. The clip was recorded with RJ-4817 and will correctly fail against a newer code.
- If the AI judges a place differently than you expect, that is a real result. Tune the prompt in `AI.realityPrompt()`, not the score.
