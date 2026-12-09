-- Money is always integer cents. Dates the merchant sees (sale_date, due_date) are in
-- Brasilia time and stored as YYYY-MM-DD, so filters and reports never do timezone math.

CREATE TABLE merchants (
    id            TEXT PRIMARY KEY,
    store_name    TEXT NOT NULL,
    cnpj          TEXT NOT NULL UNIQUE,
    email         TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at    TEXT NOT NULL
);

CREATE TABLE sales (
    id              TEXT PRIMARY KEY,
    merchant_id     TEXT NOT NULL REFERENCES merchants (id),
    amount_cents    INTEGER NOT NULL CHECK (amount_cents > 0),
    method          TEXT NOT NULL CHECK (method IN ('credit', 'debit', 'pix')),
    installments    INTEGER NOT NULL CHECK (installments BETWEEN 1 AND 12),
    status          TEXT NOT NULL CHECK (status IN ('approved', 'declined', 'pending', 'expired', 'refunded')),
    decline_reason  TEXT,
    nsu             TEXT NOT NULL,
    auth_code       TEXT,
    pix_txid        TEXT UNIQUE,
    pix_br_code     TEXT,
    pix_expires_at  TEXT,
    idempotency_key TEXT,
    sale_date       TEXT NOT NULL,
    created_at      TEXT NOT NULL,
    refunded_at     TEXT,
    UNIQUE (merchant_id, idempotency_key)
);

CREATE INDEX sales_merchant_created ON sales (merchant_id, created_at DESC);
CREATE INDEX sales_merchant_date ON sales (merchant_id, sale_date);

CREATE TABLE receivables (
    id           TEXT PRIMARY KEY,
    sale_id      TEXT NOT NULL REFERENCES sales (id),
    merchant_id  TEXT NOT NULL REFERENCES merchants (id),
    installment  INTEGER NOT NULL,
    amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
    due_date     TEXT NOT NULL,
    status       TEXT NOT NULL CHECK (status IN ('scheduled', 'canceled'))
);

CREATE INDEX receivables_merchant_due ON receivables (merchant_id, due_date);
