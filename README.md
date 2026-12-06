# Algeria Product Finder AI

Research, score and test products to import from China and sell in Algeria (COD + Facebook/Instagram ads).

**Features:** product database (FR/AR names, images, supplier, costs, specs) · search & filters (category, status, seasonal/evergreen, solves-a-problem, score) · 0–100 scoring with data-coverage and AI-share indicators · profit calculator (break-even ad cost/ROAS) · AI analysis reports · dashboard · CSV / Excel / PDF export · authentication · manual entry everywhere.

**Data honesty:** the app never invents demand or sales statistics. Market ratings come from *your* evidence (with research links to the Meta Ad Library, Google Trends, Jumia, etc.) or from clearly-labelled **AI estimates**. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Run locally
Requirements: Node 20.9+ (tested on 22), PostgreSQL 14+.

```bash
npm install
cp .env.example .env        # set DATABASE_URL and AUTH_SECRET (openssl rand -base64 48)
npx prisma migrate deploy   # create tables  (use `npm run db:migrate` while developing)
npm run dev                 # http://localhost:3000  → create the first account
```
The first account can always be created; later sign-ups need `ALLOW_REGISTRATION="true"`.
Then open **Settings** and enter your real USD→DZD rate (the default 135 is only a placeholder and the app warns until you confirm it).

### AI analysis (optional)
Set `ANTHROPIC_API_KEY` (and optionally `AI_MODEL`, default `claude-sonnet-5-5`) in the server environment. The key never reaches the browser; only product research fields are sent. Without a key the AI panel explains how to enable it and everything else works.

## Deploy
**Docker (recommended):**
```bash
cp .env.example .env   # set AUTH_SECRET, ANTHROPIC_API_KEY, ALLOW_REGISTRATION
docker compose up -d --build   # app on :3000, Postgres + uploads in volumes; migrations run on start
```
Put it behind HTTPS (Caddy/nginx/Cloudflare). Cookies are `Secure` in production; only for plain-HTTP testing set `COOKIE_SECURE=false`.

**Node server:** `npm ci && npx prisma migrate deploy && npm run build && npm start` with env vars set. Back up the Postgres DB and `UPLOAD_DIR`.
**Vercel + Neon/Supabase:** works for everything except image uploads (local disk) — paste image URLs instead, or swap `services/uploads.ts` for object storage. PDF/Excel routes are Node-runtime.

## Test
```bash
npm test                    # unit tests: scoring, profit, CSV, validation
# end-to-end API (needs a fresh DB and the app started with the mock AI provider):
node scripts/mock-anthropic.mjs 4010 &
ANTHROPIC_BASE_URL=http://127.0.0.1:4010 ANTHROPIC_API_KEY=test-key COOKIE_SECURE=false npm start &
node scripts/e2e.mjs        # 121 API checks
node scripts/ui-smoke.mjs   # browser checks (requires Playwright)
```

## Notes & limits
* Rate limiting is in-memory (per instance). Use a proxy-level limit if you run several instances.
* PDF text: Arabic is shaped and right-to-left, but strings mixing Arabic and Latin inside one sentence may order imperfectly.
* Exports are capped at 5,000 rows.
