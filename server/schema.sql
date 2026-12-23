-- Dizimey — Neon PostgreSQL Idempotent Schema & Index Migration
-- Safe to run on both fresh databases and existing production tables.
-- Run manually in Neon SQL Editor before or after deploying backend updates.

-- ============================================================================
-- 1. USERS
-- ============================================================================
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  username VARCHAR(255) NOT NULL,
  email VARCHAR(255) NOT NULL,
  password TEXT,
  session_id VARCHAR(255),
  display_name VARCHAR(255),
  photo TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Ensure columns exist on legacy installations without touching live rows
ALTER TABLE users ADD COLUMN IF NOT EXISTS session_id VARCHAR(255);
ALTER TABLE users ADD COLUMN IF NOT EXISTS display_name VARCHAR(255);
ALTER TABLE users ADD COLUMN IF NOT EXISTS photo TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username
  ON users (username);

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email
  ON users (email);

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_session_id
  ON users (session_id)
  WHERE session_id IS NOT NULL;

-- ============================================================================
-- 2. WATCHLIST
-- ============================================================================
CREATE TABLE IF NOT EXISTS watchlist (
  id SERIAL PRIMARY KEY,
  user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  session_id VARCHAR(255) NOT NULL,
  tmdb_id INTEGER NOT NULL,
  media_type VARCHAR(20) NOT NULL,
  title TEXT NOT NULL,
  poster_path TEXT,
  vote_average DOUBLE PRECISION,
  added_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_watchlist_session_item UNIQUE (session_id, tmdb_id, media_type)
);

ALTER TABLE watchlist ADD COLUMN IF NOT EXISTS user_id INTEGER REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE watchlist ADD COLUMN IF NOT EXISTS poster_path TEXT;
ALTER TABLE watchlist ADD COLUMN IF NOT EXISTS vote_average DOUBLE PRECISION;
ALTER TABLE watchlist ADD COLUMN IF NOT EXISTS added_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- Backfill user_id from users.session_id where missing
UPDATE watchlist w
SET user_id = u.id
FROM users u
WHERE w.user_id IS NULL
  AND w.session_id = u.session_id;

-- Deduplicate exact (session_id, tmdb_id, media_type) rows if any exist in live data
-- before enforcing the unique index (keeps the most recently added row)
WITH ranked_watchlist AS (
  SELECT
    ctid,
    ROW_NUMBER() OVER (
      PARTITION BY session_id, tmdb_id, media_type
      ORDER BY added_at DESC NULLS LAST, ctid DESC
    ) AS rn
  FROM watchlist
)
DELETE FROM watchlist
WHERE ctid IN (SELECT ctid FROM ranked_watchlist WHERE rn > 1);

CREATE UNIQUE INDEX IF NOT EXISTS idx_watchlist_session_item
  ON watchlist (session_id, tmdb_id, media_type);

CREATE INDEX IF NOT EXISTS idx_watchlist_session_added
  ON watchlist (session_id, added_at DESC);

CREATE INDEX IF NOT EXISTS idx_watchlist_user_id
  ON watchlist (user_id);

-- ============================================================================
-- 3. WATCH PROGRESS
-- ============================================================================
CREATE TABLE IF NOT EXISTS watch_progress (
  id SERIAL PRIMARY KEY,
  user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  session_id VARCHAR(255) NOT NULL,
  tmdb_id INTEGER NOT NULL,
  media_type VARCHAR(20) NOT NULL,
  title TEXT NOT NULL,
  poster_path TEXT,
  backdrop_path TEXT,
  progress_percent DOUBLE PRECISION NOT NULL DEFAULT 0,
  current_time DOUBLE PRECISION NOT NULL DEFAULT 0,
  total_duration DOUBLE PRECISION NOT NULL DEFAULT 0,
  season_number INTEGER NOT NULL DEFAULT -1,
  episode_number INTEGER NOT NULL DEFAULT -1,
  last_watched TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_watch_progress_session_item
    UNIQUE (session_id, tmdb_id, media_type, season_number, episode_number)
);

ALTER TABLE watch_progress ADD COLUMN IF NOT EXISTS user_id INTEGER REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE watch_progress ADD COLUMN IF NOT EXISTS poster_path TEXT;
ALTER TABLE watch_progress ADD COLUMN IF NOT EXISTS backdrop_path TEXT;
ALTER TABLE watch_progress ADD COLUMN IF NOT EXISTS progress_percent DOUBLE PRECISION NOT NULL DEFAULT 0;
ALTER TABLE watch_progress ADD COLUMN IF NOT EXISTS current_time DOUBLE PRECISION NOT NULL DEFAULT 0;
ALTER TABLE watch_progress ADD COLUMN IF NOT EXISTS total_duration DOUBLE PRECISION NOT NULL DEFAULT 0;
ALTER TABLE watch_progress ADD COLUMN IF NOT EXISTS season_number INTEGER NOT NULL DEFAULT -1;
ALTER TABLE watch_progress ADD COLUMN IF NOT EXISTS episode_number INTEGER NOT NULL DEFAULT -1;
ALTER TABLE watch_progress ADD COLUMN IF NOT EXISTS last_watched TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE watch_progress ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- Normalize any legacy NULL season/episode values so ON CONFLICT matches deterministically
UPDATE watch_progress
SET season_number = -1
WHERE season_number IS NULL;

UPDATE watch_progress
SET episode_number = -1
WHERE episode_number IS NULL;

-- Backfill user_id from users.session_id where missing
UPDATE watch_progress wp
SET user_id = u.id
FROM users u
WHERE wp.user_id IS NULL
  AND wp.session_id = u.session_id;

-- Deduplicate exact (session_id, tmdb_id, media_type, season_number, episode_number) rows
-- before enforcing the unique index required by ON CONFLICT
WITH ranked_progress AS (
  SELECT
    ctid,
    ROW_NUMBER() OVER (
      PARTITION BY session_id, tmdb_id, media_type, season_number, episode_number
      ORDER BY updated_at DESC NULLS LAST, last_watched DESC NULLS LAST, ctid DESC
    ) AS rn
  FROM watch_progress
)
DELETE FROM watch_progress
WHERE ctid IN (SELECT ctid FROM ranked_progress WHERE rn > 1);

-- Required by POST /api/watch-progress ON CONFLICT (session_id, tmdb_id, media_type, season_number, episode_number)
CREATE UNIQUE INDEX IF NOT EXISTS idx_watch_progress_session_item
  ON watch_progress (session_id, tmdb_id, media_type, season_number, episode_number);

CREATE INDEX IF NOT EXISTS idx_watch_progress_session_last_watched
  ON watch_progress (session_id, last_watched DESC);

CREATE INDEX IF NOT EXISTS idx_watch_progress_user_id
  ON watch_progress (user_id);
