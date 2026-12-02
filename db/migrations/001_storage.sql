CREATE TABLE IF NOT EXISTS alien_scopes (
  scope text PRIMARY KEY,
  generation bigint NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS alien_cache (
  scope text NOT NULL REFERENCES alien_scopes(scope),
  key text NOT NULL,
  generation bigint NOT NULL,
  value jsonb NOT NULL,
  expires_at timestamptz NOT NULL,
  PRIMARY KEY (scope, key)
);
CREATE INDEX IF NOT EXISTS alien_cache_expiry ON alien_cache(expires_at);
CREATE TABLE IF NOT EXISTS alien_wallets (
  scope text NOT NULL REFERENCES alien_scopes(scope),
  address text NOT NULL,
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (scope, address)
);
CREATE TABLE IF NOT EXISTS alien_transactions (
  scope text NOT NULL REFERENCES alien_scopes(scope),
  hash text NOT NULL,
  wallet text NOT NULL,
  contract text NOT NULL,
  method text NOT NULL,
  args jsonb NOT NULL,
  status text NOT NULL CHECK (status IN ('pending', 'success', 'failed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  confirmed_at timestamptz,
  checked_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (scope, hash)
);
CREATE INDEX IF NOT EXISTS alien_transactions_wallet_history ON alien_transactions(scope, wallet, created_at DESC, hash);
CREATE INDEX IF NOT EXISTS alien_transactions_pending ON alien_transactions(scope, wallet, checked_at) WHERE status = 'pending';
CREATE TABLE IF NOT EXISTS alien_assets (
  scope text PRIMARY KEY REFERENCES alien_scopes(scope),
  assets jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
