# Augusto Pay

A card terminal ("maquininha") I'm building as a portfolio project: a Rust API and an Android app
in Expo. A store signs up, charges credit, debit or Pix, refunds, and follows its sales and
receivables.

**It's a demo.** There is no acquirer and no real money. Card outcomes come from a simulated
acquirer, and the Pix code points to a fictitious key, so a bank app reads it but nothing settles.

## What's in it

| Area | Details |
|---|---|
| Accounts | Store sign-up with CNPJ check digits, argon2id passwords, 1 h JWT, login rate limit per IP |
| Sales | Credit (up to 12x, min R$ 5,00 per installment), debit and Pix; `Idempotency-Key` so a double tap never charges twice |
| Simulated acquirer | The cents pick the outcome, like gateway test cards (table below) |
| Pix | Static BR Code in the EMV layout from the Banco Central manual, CRC16 included; expires in 5 min |
| Refunds | Full refund of approved sales within 90 days; future receivables are canceled |
| Reports | Dashboard (totals, average ticket, by method, by day) and receivables (Pix D+0, debit D+1, credit every 30 days) |
| API docs | OpenAPI generated from the code, browsable at `/docs` |

### Test amounts

| Cents | Card result |
|---|---|
| `,51` | declined: insufficient_funds |
| `,52` | declined: card_blocked |
| `,53` | declined: expired_card |
| anything else | approved |

## Run the API

Needs Rust (stable). The database is a SQLite file created on first start.

```bash
cd api
export JWT_SECRET=$(openssl rand -hex 32)   # required, 32+ characters
cargo run                                   # http://localhost:8080, docs at /docs
```

| Variable | Default | |
|---|---|---|
| `JWT_SECRET` | none | required |
| `DATABASE_URL` | `sqlite://augusto-pay.db` | |
| `PORT` | `8080` | |

```bash
cargo test     # unit + HTTP integration tests (in-memory SQLite)
```

## Run the app

Needs Node 22.13+ and the API running. On a phone, point the app at your machine's LAN IP.

```bash
cd app
npm ci
EXPO_PUBLIC_API_URL=http://localhost:8080 npx expo start   # a = Android, w = browser
npm run typecheck && npm test
```

| Screen | What it does |
|---|---|
| Sign up / log in | CNPJ mask and check digits, password rules shown as you type |
| Home | Today's total, sales count, average ticket, declines, last 7 days, split by method, latest sales |
| New sale | Amount keypad, then credit (installments sheet), debit or Pix |
| Tap | Waits for a contactless card over NFC; tapping the symbol on screen also simulates it, so the demo works without NFC |
| Pix | QR Code and copy-paste code, polls until paid, countdown to expiry, a demo button that plays the bank |
| Result | Approved with receipt, or the decline reason with what to do next |
| Sales | Infinite list filtered by method and status; detail with refund and shareable PDF receipt |
| Receivables | What lands in the next 60 days, by day |

Light and dark follow the system. The token lives in the Android Keystore (`expo-secure-store`); the
browser build, used only for testing, keeps it in `sessionStorage`. Losing the connection doesn't
log you out: only a 401 from the API ends the session.

## API at a glance

```
POST /v1/auth/signup                      create the store, returns a token
POST /v1/auth/login
GET  /v1/me
POST /v1/sales                            charge (Idempotency-Key header)
GET  /v1/sales?method=&status=&from=&to=&cursor=
GET  /v1/sales/{id}
POST /v1/sales/{id}/refund
POST /v1/sales/{id}/pix/simulate-payment  demo only: plays the bank paying the Pix
GET  /v1/dashboard?from=&to=
GET  /v1/receivables?from=&to=
```

Errors always look like `{"error": {"code": "invalid_cnpj", "message": "CNPJ inválido"}}`.
The `code` is stable; the message is in Portuguese for the app user.

## Design notes

- **Money is integer cents** end to end, never floats.
- **Dates the store sees are Brasilia days**, stored as `YYYY-MM-DD`, so reports never do timezone
  math. Timestamps are UTC with fixed width, so they sort as text.
- **Every query is scoped by the store in the token**; a store asking for another store's sale gets
  404. There's a test for it.
- **Login costs the same** whether the e-mail exists or not, so timing doesn't reveal accounts.
- **Pix expiry happens on read**: no background job, a pending charge past its deadline is marked
  `expired` the next time someone looks.
- **SQLite** keeps the project zero-install. Queries are plain SQL, so moving to Postgres is mostly
  changing the pool type.

## Known limits

- `simulate-payment` lets the store mark its own Pix as paid. With a real PSP that becomes a signed
  webhook.
- The rate limiter is in memory and reads the socket IP; behind a proxy it has to read
  `X-Forwarded-For`.
- Sign-up says when an e-mail or CNPJ is already taken (common trade-off; login doesn't leak it).
- Tokens aren't revoked on logout; they expire in an hour.

## Roadmap

- [x] API: accounts, sales, refunds, Pix BR Code, dashboard, receivables
- [x] Android app (Expo + TypeScript): checkout flow, contactless tap detection, shareable receipt
- [ ] Deploy and a demo GIF
