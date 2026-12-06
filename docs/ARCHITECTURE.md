# Architecture

```
Browser ──► Next.js App Router (pages: server + client components)
              │  fetch /api/*
              ▼
        Route handlers  (src/app/api/**)   auth check · Origin check · zod validation · uniform errors
              ▼
        Services        (src/server/services/*)   business logic, Prisma queries, owner scoping
              ▼                       ▼                         ▼
        PostgreSQL (Prisma)     AI client (src/server/ai)   Export (src/server/export)
                                 Anthropic Messages API       CSV · XLSX (exceljs) · PDF (pdfkit)
        Pure logic      (src/lib/*)  profit, scoring, csv, research links, validation — no I/O, unit-tested
```

## Data honesty model
* **Entered** — typed by the user (supplier quote, evidence from Meta Ad Library, etc.).
* **AI estimate** — produced by the model from general knowledge, with no live data.
* `ProductSignal.source` and `Product.fieldSources` record which is which. AI values are applied only when the user clicks *Apply*, and never overwrite entered values unless explicitly chosen.
* The score (0–100) counts missing inputs as **0** and reports **data coverage** and **AI share**; low coverage renders as "Not enough data".
* The app collects no market data itself and never generates sales/search/competitor numbers. It offers deep links (Meta Ad Library DZ, Google Trends DZ, Jumia, Ouedkniss, AliExpress, Alibaba) so the user can gather real evidence.

## Scoring (src/lib/scoring.ts)
| Component | Pts | Rule |
|---|---|---|
| Market demand | 25 | rating 1–5 → 0..25 linear |
| Profit margin | 25 | net margin: 0 pts ≤10%, full ≥45%, linear between |
| Competition | 15 | rating 1–5 (5 = saturated), inverted |
| Advertising potential | 15 | rating 1–5 |
| Shipping suitability | 10 | chargeable weight = max(actual, L×W×H/5000): ≤0.3 kg 100%, ≤0.5 85%, ≤1 70%, ≤2 45%, ≤5 20%, else 0; −20% fragile, −30% restricted |
| Uniqueness | 10 | rating 1–5 |

Net profit = selling price − (China price + shipping + customs) × USD/DZD − Algerian delivery − ad cost per order. Blank costs count as 0 and are flagged as optimistic.

## Database (prisma/schema.prisma)
`User` 1—1 `Setting`; `User` 1—n `Category`, `Product`; `Product` 1—n `ProductSignal` (unique per kind), `AiReport`. Every query is scoped by `ownerId`. `Product.score/scoreCoverage/netProfitDzd/netMarginPct` are cached and recomputed on every relevant write (and for all products when the exchange rate changes).

## Security
bcrypt password hashes · signed JWT in httpOnly SameSite=Lax cookie · Origin check on mutations · zod validation with strict objects (no mass-assignment) · http(s)-only URLs · login/register/AI rate limits (in-memory, per instance) · magic-byte image validation · CSV/XLSX formula-injection guard · API key only server-side.
