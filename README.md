# Silly Envelopes 💌

Little 3D envelopes you can spin, peel and open, with a hand-painted folded card inside.
The artist uploads her artwork in `/admin` and gets a shareable link: `/c/{slug}`.

- **Viewer** (`/c/[slug]`): three.js + React Three Fiber, GSAP transitions, Howler music.
- **Admin** (`/admin`): password login, cards list, new-card wizard with lossless in-browser encoding.
- **Backend**: Supabase Postgres + Storage (free tier), Vercel Hobby.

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

- http://localhost:3000/demo shows a demo envelope (template artwork). Add `?style=A7-euro-flap` etc.
- http://localhost:3000/admin is the artist area.

Without Supabase variables the app runs in **local mode**: cards and files are saved in `.data/`
on your computer. That's for development only; Vercel needs Supabase.

## Going live (Supabase + Vercel)

1. **Supabase**: create a free project. In *SQL Editor* run [`supabase/schema.sql`](supabase/schema.sql).
   It creates the `cards` and `app_heartbeat` tables (RLS on, no public policies) and the public `cards` bucket
   (50 MB per file, only webp/jpeg/mp3/m4a allowed).
2. **Vercel**: import the repo and set these environment variables (see `.env.example`):
   | Variable | Value |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Settings → API → Project URL |
   | `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Settings → API → service_role key (server only) |
   | `ADMIN_PASSWORD` | the artist's password |
   | `SESSION_SECRET` | 32+ random characters (`openssl rand -base64 48`) |
   | `CRON_SECRET` | 16+ random letters/numbers |
   | `NEXT_PUBLIC_SITE_URL` | your site URL, e.g. `https://sillyenvelopes.vercel.app` |
3. Deploy. `vercel.json` adds a daily cron to `/api/keepalive` so the free Supabase project doesn't pause
   after a week without activity (Hobby crons can run at most once a day).

## Making a card (for the artist)

1. `/admin` → **Download templates** (one folder per envelope style, plus `templates.json`).
2. Paint over the template PNGs and keep the exact pixel sizes. Export PNG.
3. **New card** → pick the envelope style → drop all 9 PNGs at once (matched by file name) → optional song → **Create card**.
4. Copy the link and send it. 💌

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
src/app/api/…                 create (signed upload URLs), finalize, delete, keepalive, dev-storage (local mode)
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
- Pinch-zoom, replacing a single surface, and per-card background colours are P1 and not built yet.
