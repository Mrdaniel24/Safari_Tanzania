-- Standalone local runtime accounts. No plain-text password or session token is stored.
CREATE TABLE local_accounts(
 id TEXT PRIMARY KEY,email TEXT NOT NULL UNIQUE COLLATE NOCASE,
 password_hash TEXT NOT NULL,email_verified INTEGER NOT NULL DEFAULT 0 CHECK(email_verified IN (0,1)),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE local_sessions(
 token_hash TEXT PRIMARY KEY,account_id TEXT NOT NULL REFERENCES local_accounts(id) ON DELETE CASCADE,
 expires_at INTEGER NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX local_session_expiry ON local_sessions(expires_at);
