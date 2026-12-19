# Silly Envelopes 💌

Little 3D envelopes you can spin, peel and open, with a hand-painted folded card inside.
The artist uploads her artwork in `/admin` and gets a shareable link: `/c/{slug}`.

- **Viewer** (`/c/[slug]`): three.js + React Three Fiber, GSAP transitions, Howler music.
- **Admin** (`/admin`): password login, cards list, new-card wizard with lossless in-browser encoding.
- **Backend**: Cloudflare R2 for files *and* card records (no database), Next.js on Vercel.

## Quick start (local, no accounts needed)

```bash
npm install
```

```bash
cp .env.example .env.local
```

Set at least `ADMIN_PASSWORD` in `.env.local`, then:

```bash
npm run dev
```

- http://localhost:3000/demo shows a demo envelope (template artwork). Add `?style=A7-euro-flap` etc.,
  `&pages=2` for a flat card, and seal options like `&seal=initial&letter=B&color=%2322396a&shimmer=1` (or `&seal=none`).
- http://localhost:3000/admin is the artist area.

Without the R2 variables the app runs in **local mode**: cards and files are saved in `.data/`
on your computer. That's for development only; Vercel needs R2.

## Going live (Cloudflare R2 + Vercel)

1. **R2 bucket** (e.g. `sillyenvelopes`):
   - *Settings → Public access*: connect a **custom domain** (e.g. `files.yourdomain.com`). The `r2.dev` URL also works,
     but Cloudflare rate-limits it and says it's for development only.
   - *Settings → CORS policy*: paste this, with your site's URL(s):
     ```json
     [
       {
         "AllowedOrigins": ["https://sillyenvelopes.vercel.app"],
         "AllowedMethods": ["GET", "PUT", "HEAD"],
         "AllowedHeaders": ["content-type", "cache-control"],
         "MaxAgeSeconds": 3600
       }
     ]
     ```
     Browsers upload straight to R2 (presigned URLs) and the viewer fetches images with progress, so both need CORS.
2. **R2 API token**: *R2 → Manage API tokens → Create*, permission **Object Read & Write**, limited to this bucket.
   Copy the Access Key ID and Secret Access Key (shown once).
3. **Vercel**: import the repo and set these environment variables (see `.env.example`):
   | Variable | Value |
   |---|---|
   | `R2_ACCOUNT_ID` | the hex id in `https://<id>.r2.cloudflarestorage.com` |
   | `R2_ACCESS_KEY_ID` | from step 2 |
   | `R2_SECRET_ACCESS_KEY` | from step 2 (server only) |
   | `R2_BUCKET` | `sillyenvelopes` |
   | `R2_PUBLIC_URL` | the public bucket URL from step 1, no trailing slash |
   | `ADMIN_PASSWORD` | the artist's password |
   | `SESSION_SECRET` | 32+ random characters (`openssl rand -base64 48`) |
   | `NEXT_PUBLIC_SITE_URL` | your site URL, e.g. `https://sillyenvelopes.vercel.app` |
4. Deploy.

Bucket layout: `{cardId}/…` card files, `meta/{cardId}.json` card record, `slugs/{slug}.json` link → card,
`presets/{presetId}/…` preset files, `preset-meta/{presetId}.json` preset record.
Records are readable by anyone who knows the id; they hold only the title, style, song name and file names.

## Making a card (for the artist)

1. `/admin` → **Download templates** (one folder per envelope style, plus `templates.json`).
2. Paint over the template PNGs and keep the exact pixel sizes. Export PNG.
3. **New card** → pick the envelope style and **2 faces** (flat card) or **4 faces** (folded) → drop all the PNGs at once (matched by file name) → wax seal (design, letter, colour) → optional background (colours or a picture) → optional song → **Create card**.
4. Copy the link and send it. 💌

- **Edit** a card from its tile: change anything (background, song, seal, title, even artwork). The link stays the same.
  Changes go live only once every new file has uploaded, and replaced files get new names (public files are cached for a year).
- **⭐ Save as preset** copies a card's whole design. **Use it** on a preset (or **⧉ New link from this** on a card) opens
  the form already filled in: swap the song, seal or anything else and you get a new link. Deleting a preset never
  breaks cards made from it, because each card has its own copy of its files.
- The lining is **one design**: it shows on the open flap and carries on down the pocket wall.

Uploads are validated against the template size. A file with the same aspect ratio (within 0.5%) is resized with Lanczos,
anything else is rejected with a clear message, and JPEGs get a quality warning. Everything is stored as **lossless WebP**
(2048 and 1024 tiers), so decoded pixels are identical to your PNG. The only lossy file is the 1200×630 `og.jpg` link preview.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` / `build` / `start` | Next.js |
| `npm run gen:templates` | Regenerates `public/templates/**` + zip from `src/lib/templates.ts` |
| `node scripts/check-lossless.mjs a.png b.webp` | QA: confirms a stored WebP is pixel-identical to the source |
| `npm run typecheck` / `lint` | Checks |

## Where things live

```
src/lib/templates.ts          single source of truth: sizes, flap shapes (validator + 3D geometry)
src/lib/config.ts             PEEL_MODE ('curl' | 'lift'), durations, tap thresholds
src/components/viewer/        Viewer, Scene, Envelope, Card, Stamp, curl shader, state machine, overlay
src/components/admin/         wizard, upload slots, style picker, encoder pool, uploader
src/workers/encode.worker.ts  decode → validate → resize → lossless WebP (+1024, og.jpg)
src/app/api/…                 create (presigned upload URLs), finalize, delete, dev-storage (local mode)
```

## Notes and decisions

- **Templates**: the PRD's `envelope-templates.zip` wasn't in the repo, so `scripts/generate-templates.mts` builds the
  templates from the §5 specs. If you have the artist's own template files, replace `public/templates/` with them,
  keeping the same names, and check the sizes match `templates.json`.
- **Back panel opening**: the back panel has a pocket opening cut out under the closed flap (marked
  "NEVER VISIBLE" on the back template), so the lining's pocket wall and the card show once the flap opens.
- **Controls**: drag-rotate is custom rather than drei's `PresentationControls`, so GSAP can drive the same rotation for
  auto-turns. Behaviour follows §6.3: tap < 6 px & < 300 ms, ±35° tilt, spring back from edge-on.
- **Stamp peel**: `PEEL_MODE = 'curl'` by default. If it isn't smooth enough on real phones (target 55 fps),
  set it to `'lift'` in `src/lib/config.ts`.
- **Rendering** uses no tone mapping (`flat`), so artwork colours stay true.
- **Wax seal** (`src/lib/seal.ts`, `src/components/viewer/sealArt.ts`, `WaxSeal.tsx`): procedural, no image upload.
  It sits on the flap tip in two halves that meet along a jagged crack. Opening cracks it (top half rides up with the
  flap, crumbs fly); closing presses it back together. Recipients can also **pull the seal (or flap) upward**: it strains,
  snaps past ~14% of the screen height, then the flap follows the finger; letting go early springs it back shut.
  The same generator draws the admin's 2D previews.
- **Reading mode** (`ReadingView.tsx`): tapping a card face (or pinching it, or the 🔍 button) shows that page flat and
  full-screen from the already-decoded image. Pinch / double-tap / ctrl+wheel zoom up to 5×, drag to pan, swipe or ‹ ›
  to change page, tap / ✕ / Esc to go back; the 3D card then turns to the page you stopped on.
- **Card faces**: 2 = flat card (front + back, the Flip button turns it over), 4 = folded card. Stored as `card_pages`;
  older cards without it are treated as 4.
- Replacing a single surface, and per-card background colours are P1 and not built yet.
