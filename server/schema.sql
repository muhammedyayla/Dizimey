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
  session_id UUID,
  display_name VARCHAR(255),
  photo TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Ensure columns exist on legacy installations without touching live rows
ALTER TABLE users ADD COLUMN IF NOT EXISTS session_id UUID;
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
  session_id UUID NOT NULL,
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
  AND w.session_id::text = u.session_id::text;

-- Deduplicate exact (session_id, tmdb_id, media_type) rows if any exist in live data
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
  session_id UUID NOT NULL,
  tmdb_id INTEGER NOT NULL,
  media_type VARCHAR(20) NOT NULL,
  title TEXT NOT NULL,
  poster_path TEXT,
  backdrop_path TEXT,
  progress_percent DOUBLE PRECISION NOT NULL DEFAULT 0,
  "current_time" DOUBLE PRECISION NOT NULL DEFAULT 0,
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
ALTER TABLE watch_progress ADD COLUMN IF NOT EXISTS "current_time" DOUBLE PRECISION NOT NULL DEFAULT 0;
ALTER TABLE watch_progress ADD COLUMN IF NOT EXISTS total_duration DOUBLE PRECISION NOT NULL DEFAULT 0;
ALTER TABLE watch_progress ADD COLUMN IF NOT EXISTS season_number INTEGER NOT NULL DEFAULT -1;
ALTER TABLE watch_progress ADD COLUMN IF NOT EXISTS episode_number INTEGER NOT NULL DEFAULT -1;
ALTER TABLE watch_progress ADD COLUMN IF NOT EXISTS last_watched TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE watch_progress ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

UPDATE watch_progress
SET season_number = -1
WHERE season_number IS NULL;

UPDATE watch_progress
SET episode_number = -1
WHERE episode_number IS NULL;

UPDATE watch_progress wp
SET user_id = u.id
FROM users u
WHERE wp.user_id IS NULL
  AND wp.session_id::text = u.session_id::text;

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

CREATE UNIQUE INDEX IF NOT EXISTS idx_watch_progress_session_item
  ON watch_progress (session_id, tmdb_id, media_type, season_number, episode_number);

CREATE INDEX IF NOT EXISTS idx_watch_progress_session_last_watched
  ON watch_progress (session_id, last_watched DESC);

CREATE INDEX IF NOT EXISTS idx_watch_progress_user_id
  ON watch_progress (user_id);

-- ============================================================================
-- 4. WATCH TOGETHER — ROOMS, PARTICIPANTS & LIVE MESSAGES
-- ============================================================================
CREATE TABLE IF NOT EXISTS watch_rooms (
  id SERIAL PRIMARY KEY,
  code VARCHAR(16) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  host_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  host_session_id VARCHAR(128) NOT NULL,
  host_username VARCHAR(80) NOT NULL,
  password_hash TEXT,
  is_private BOOLEAN NOT NULL DEFAULT FALSE,
  tmdb_id INTEGER NOT NULL,
  media_type VARCHAR(20) NOT NULL DEFAULT 'movie',
  title TEXT NOT NULL,
  poster_path TEXT,
  backdrop_path TEXT,
  original_language VARCHAR(16),
  season_number INTEGER NOT NULL DEFAULT 1,
  episode_number INTEGER NOT NULL DEFAULT 1,
  playback_state VARCHAR(20) NOT NULL DEFAULT 'paused',
  playback_time DOUBLE PRECISION NOT NULL DEFAULT 0,
  playback_updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  queue_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE watch_rooms ADD COLUMN IF NOT EXISTS original_language VARCHAR(16);
ALTER TABLE watch_rooms ADD COLUMN IF NOT EXISTS queue_json JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE watch_rooms ADD COLUMN IF NOT EXISTS is_private BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE watch_rooms ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;

CREATE UNIQUE INDEX IF NOT EXISTS idx_watch_rooms_code
  ON watch_rooms (code);

CREATE INDEX IF NOT EXISTS idx_watch_rooms_active_updated
  ON watch_rooms (is_active, is_private, updated_at DESC);

CREATE TABLE IF NOT EXISTS watch_room_participants (
  id SERIAL PRIMARY KEY,
  room_id INTEGER NOT NULL REFERENCES watch_rooms(id) ON DELETE CASCADE,
  participant_key VARCHAR(128) NOT NULL,
  username VARCHAR(80) NOT NULL,
  avatar_color VARCHAR(32) NOT NULL DEFAULT '#e50914',
  is_host BOOLEAN NOT NULL DEFAULT FALSE,
  last_seen TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_watch_room_participant UNIQUE (room_id, participant_key)
);

CREATE INDEX IF NOT EXISTS idx_watch_room_participants_room_seen
  ON watch_room_participants (room_id, last_seen DESC);

CREATE TABLE IF NOT EXISTS watch_room_messages (
  id SERIAL PRIMARY KEY,
  room_id INTEGER NOT NULL REFERENCES watch_rooms(id) ON DELETE CASCADE,
  sender_key VARCHAR(128) NOT NULL,
  sender_name VARCHAR(80) NOT NULL,
  avatar_color VARCHAR(32) NOT NULL DEFAULT '#e50914',
  message_type VARCHAR(20) NOT NULL DEFAULT 'chat',
  content TEXT NOT NULL,
  meta_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_watch_room_messages_room_id
  ON watch_room_messages (room_id, id ASC);

CREATE INDEX IF NOT EXISTS idx_watch_room_messages_room_type
  ON watch_room_messages (room_id, message_type, id DESC);
