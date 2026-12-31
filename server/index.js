/* eslint-env node */
import crypto from 'crypto'
import express from 'express'
import cors from 'cors'
import pg from 'pg'
import dotenv from 'dotenv'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { v4 as uuidv4 } from 'uuid'

dotenv.config()

const app = express()
const PORT = process.env.PORT || 3001

app.disable('x-powered-by')
app.set('trust proxy', 1)

// Lightweight security headers (zero extra dependencies)
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
  next()
})

const isProduction = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL)

// JWT Secret - Fail fast in production if missing
const JWT_SECRET = process.env.JWT_SECRET || (isProduction ? null : 'dizimey-dev-only-jwt-secret')

if (!JWT_SECRET) {
  throw new Error('JWT_SECRET environment variable must be set in production')
}

if (!process.env.JWT_SECRET) {
  console.warn('WARNING: JWT_SECRET is not set; using development-only fallback secret')
}

const normalizeOrigin = (value) => {
  if (!value) return null
  try {
    return new URL(value.trim()).origin
  } catch {
    return value.trim().replace(/\/+$/, '')
  }
}

// CORS Configuration - Exact origin match for localhost and production
const allowedOrigins = new Set(
  [
    ...(process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',') : []),
    process.env.FRONTEND_URL,
    ...(!isProduction ? ['http://localhost:5173', 'http://127.0.0.1:5173'] : [])
  ]
    .map(normalizeOrigin)
    .filter(Boolean)
)

const corsOptions = {
  origin: function (origin, callback) {
    if (!origin) return callback(null, true)

    const normalizedOrigin = normalizeOrigin(origin)
    if (normalizedOrigin && allowedOrigins.has(normalizedOrigin)) {
      callback(null, true)
    } else {
      callback(new Error('Not allowed by CORS'))
    }
  },
  credentials: true,
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Room-Token'],
  optionsSuccessStatus: 200
}
app.use(cors(corsOptions))
app.use(express.json({ limit: '120kb' }))

// Lightweight, serverless-compatible in-memory rate limiter
const createRateLimiter = ({
  windowMs = 15 * 60 * 1000,
  maxAttempts = 20,
  maxEntries = 1000
} = {}) => {
  const attempts = new Map()

  const pruneExpired = (now) => {
    for (const [key, entry] of attempts.entries()) {
      if (now >= entry.resetAt) {
        attempts.delete(key)
      }
    }
    if (attempts.size > maxEntries) {
      const overflow = attempts.size - maxEntries
      let removed = 0
      for (const key of attempts.keys()) {
        attempts.delete(key)
        removed += 1
        if (removed >= overflow) break
      }
    }
  }

  return (req, res, next) => {
    const now = Date.now()
    if (attempts.size > maxEntries) {
      pruneExpired(now)
    }

    const forwarded = req.headers['x-forwarded-for']
    const clientIp = (
      (typeof forwarded === 'string' ? forwarded.split(',')[0] : '') ||
      req.ip ||
      req.socket?.remoteAddress ||
      'unknown'
    ).trim()

    const key = `${req.path}:${clientIp}`
    const existing = attempts.get(key)

    if (!existing || now >= existing.resetAt) {
      attempts.set(key, { count: 1, resetAt: now + windowMs })
      res.setHeader('X-RateLimit-Limit', String(maxAttempts))
      res.setHeader('X-RateLimit-Remaining', String(Math.max(0, maxAttempts - 1)))
      return next()
    }

    existing.count += 1
    const remaining = Math.max(0, maxAttempts - existing.count)
    res.setHeader('X-RateLimit-Limit', String(maxAttempts))
    res.setHeader('X-RateLimit-Remaining', String(remaining))

    if (existing.count > maxAttempts) {
      const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - now) / 1000))
      res.setHeader('Retry-After', String(retryAfterSec))
      return res.status(429).json({
        success: false,
        message: 'Çok fazla deneme yapıldı. Lütfen biraz bekleyip tekrar deneyin.'
      })
    }

    return next()
  }
}

const authRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxAttempts: 20
})

const roomWriteRateLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  maxAttempts: 40
})

// PostgreSQL connection pool (optimized for Vercel serverless + Neon)
const { Pool } = pg
let pool = null

const resolveSslConfig = (connectionString) => {
  if (process.env.DB_SSL === 'false') {
    return false
  }

  let isLocalHost = false
  let requiresSsl = Boolean(process.env.DATABASE_URL)

  try {
    const parsedUrl = new URL(connectionString)
    const hostname = (parsedUrl.hostname || '').toLowerCase()
    const sslMode = (parsedUrl.searchParams.get('sslmode') || '').toLowerCase()

    isLocalHost = hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1'
    if (sslMode === 'disable') return false
    if (sslMode === 'require' || sslMode === 'verify-ca' || sslMode === 'verify-full') {
      requiresSsl = true
    } else if (isLocalHost) {
      requiresSsl = false
    }
  } catch {
    // Fallback to env-driven SSL check
  }

  if (!requiresSsl) return false

  return {
    rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== 'false'
  }
}

const getConnectionString = () => {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL
  if (!process.env.DB_HOST || !process.env.DB_USER || !process.env.DB_NAME) {
    return null
  }
  const port = process.env.DB_PORT || 5432
  return `postgresql://${process.env.DB_USER}:${process.env.DB_PASSWORD}@${process.env.DB_HOST}:${port}/${process.env.DB_NAME}?sslmode=require`
}

const parsePoolMax = () => {
  const configured = Number.parseInt(process.env.DB_POOL_MAX || '', 10)
  if (Number.isInteger(configured) && configured >= 1 && configured <= 10) {
    return configured
  }
  return process.env.VERCEL ? 3 : 5
}

const connectDB = async () => {
  try {
    if (!pool) {
      const connectionString = getConnectionString()
      if (!connectionString) {
        console.error('Database connection configuration is missing (DATABASE_URL or DB_HOST/DB_USER/DB_NAME)')
        return null
      }

      pool = new Pool({
        connectionString,
        ssl: resolveSslConfig(connectionString),
        max: parsePoolMax(),
        idleTimeoutMillis: process.env.VERCEL ? 10000 : 20000,
        connectionTimeoutMillis: 10000,
        allowExitOnIdle: Boolean(process.env.VERCEL)
      })

      pool.on('error', (err) => {
        console.error('Unexpected PostgreSQL idle client error:', err.message)
      })
    }
    return pool
  } catch (error) {
    console.error('Database connection error:', error.message)
    pool = null
    return null
  }
}

// Middleware to verify JWT token (Authorization Bearer header only)
const verifyToken = (req, res, next) => {
  const authHeader = req.headers.authorization
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null

  if (!token) {
    return res.status(401).json({ success: false, message: 'Token bulunamadı' })
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET)
    const sessionId = typeof decoded?.sessionId === 'string' ? decoded.sessionId.trim() : ''
    if (!decoded?.id || !sessionId) {
      return res.status(401).json({ success: false, message: 'Geçersiz token oturumu' })
    }

    req.user = {
      id: decoded.id,
      username: decoded.username,
      sessionId
    }
    next()
  } catch {
    return res.status(401).json({ success: false, message: 'Geçersiz token' })
  }
}

// Optional JWT middleware (used by Watch Together so both logged-in users and guests can participate)
const optionalAuth = (req, res, next) => {
  const authHeader = req.headers.authorization
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null
  if (!token) {
    req.user = null
    return next()
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET)
    const sessionId = typeof decoded?.sessionId === 'string' ? decoded.sessionId.trim() : ''
    if (decoded?.id && sessionId) {
      req.user = {
        id: decoded.id,
        username: decoded.username,
        sessionId
      }
    } else {
      req.user = null
    }
  } catch {
    req.user = null
  }
  return next()
}

// IDOR protection: user identity must come exclusively from the verified JWT.
const enforceOwnUserScope = (req, res, next) => {
  const sources = [req.query, req.body]
  const authUserId = String(req.user.id)
  const authSessionId = String(req.user.sessionId)

  for (const source of sources) {
    if (!source || typeof source !== 'object') continue

    const providedUserId = source.user_id ?? source.userId
    if (providedUserId !== undefined && providedUserId !== null && String(providedUserId) !== authUserId) {
      return res.status(403).json({
        success: false,
        message: 'Başka bir kullanıcıya ait verilere erişim yetkiniz yok'
      })
    }

    const providedSessionId = source.session_id ?? source.sessionId
    if (providedSessionId !== undefined && providedSessionId !== null && String(providedSessionId) !== authSessionId) {
      return res.status(403).json({
        success: false,
        message: 'Başka bir kullanıcıya ait verilere erişim yetkiniz yok'
      })
    }
  }

  next()
}

const parsePositiveInt = (value) => {
  const parsed = Number.parseInt(String(value ?? ''), 10)
  if (!Number.isInteger(parsed) || parsed <= 0 || String(parsed) !== String(value).trim()) {
    return null
  }
  return parsed
}

const normalizeMediaType = (value) => {
  const normalized = String(value ?? '').trim().toLowerCase()
  if (normalized === 'movie' || normalized === 'tv') {
    return normalized
  }
  return null
}

const parseFiniteNumber = (value, fallback = 0) => {
  if (value === undefined || value === null || value === '') return fallback
  const num = Number(value)
  return Number.isFinite(num) ? num : fallback
}

// Watch Together helpers
const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const AVATAR_PALETTE = ['#e50914', '#f59e0b', '#10b981', '#0ea5e9', '#f97316', '#ec4899', '#14b8a6']

const generateRoomCode = () => {
  const bytes = crypto.randomBytes(6)
  let suffix = ''
  for (let i = 0; i < 4; i += 1) {
    suffix += ROOM_CODE_ALPHABET[bytes[i] % ROOM_CODE_ALPHABET.length]
  }
  return `DZM-${suffix}`
}

const normalizeRoomCode = (raw) =>
  String(raw ?? '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 16)

const pickAvatarColor = (seed = '') => {
  let hash = 0
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0
  }
  return AVATAR_PALETTE[hash % AVATAR_PALETTE.length]
}

const sanitizeQueue = (rawQueue) => {
  if (!Array.isArray(rawQueue)) return []
  return rawQueue
    .slice(0, 25)
    .map((item) => {
      const tmdbId = parsePositiveInt(item?.tmdbId ?? item?.tmdb_id ?? item?.id)
      const mediaType = normalizeMediaType(item?.mediaType ?? item?.media_type) || 'movie'
      const title = typeof item?.title === 'string' ? item.title.trim().slice(0, 200) : ''
      if (!tmdbId || !title) return null
      return {
        uid: typeof item?.uid === 'string' && item.uid.trim() ? item.uid.trim().slice(0, 64) : uuidv4(),
        tmdbId,
        mediaType,
        title,
        posterPath: typeof item?.posterPath === 'string'
          ? item.posterPath.trim().slice(0, 300)
          : (typeof item?.poster_path === 'string' ? item.poster_path.trim().slice(0, 300) : null),
        backdropPath: typeof item?.backdropPath === 'string'
          ? item.backdropPath.trim().slice(0, 300)
          : (typeof item?.backdrop_path === 'string' ? item.backdrop_path.trim().slice(0, 300) : null),
        originalLanguage: typeof item?.originalLanguage === 'string'
          ? item.originalLanguage.trim().slice(0, 16)
          : (typeof item?.original_language === 'string' ? item.original_language.trim().slice(0, 16) : null),
        season: mediaType === 'tv' ? (parsePositiveInt(item?.season) || 1) : 1,
        episode: mediaType === 'tv' ? (parsePositiveInt(item?.episode) || 1) : 1
      }
    })
    .filter(Boolean)
}

const formatPublicRoom = (row, activeCount = null) => ({
  id: row.id,
  code: row.code,
  name: row.name,
  hostUsername: row.host_username,
  hasPassword: Boolean(row.password_hash),
  isPrivate: Boolean(row.is_private),
  tmdbId: row.tmdb_id,
  mediaType: row.media_type,
  title: row.title,
  posterPath: row.poster_path,
  backdropPath: row.backdrop_path,
  originalLanguage: row.original_language,
  seasonNumber: row.season_number,
  episodeNumber: row.episode_number,
  playbackState: row.playback_state,
  playbackTime: Number(row.playback_time) || 0,
  playbackUpdatedAt: row.playback_updated_at,
  queue: Array.isArray(row.queue_json) ? row.queue_json : [],
  isActive: Boolean(row.is_active),
  participantCount: activeCount !== null ? Number(activeCount) : Number(row.participant_count || 0),
  createdAt: row.created_at,
  updatedAt: row.updated_at
})

const signRoomToken = ({ roomCode, participantKey, username, avatarColor, isHost }) =>
  jwt.sign(
    {
      purpose: 'watch_room',
      roomCode,
      participantKey,
      username,
      avatarColor,
      isHost: Boolean(isHost)
    },
    JWT_SECRET,
    { expiresIn: '24h' }
  )

const readRoomToken = (req) => {
  const token = req.headers['x-room-token']
  if (!token || typeof token !== 'string') return null
  try {
    const decoded = jwt.verify(token.trim(), JWT_SECRET)
    if (decoded?.purpose !== 'watch_room' || !decoded?.roomCode || !decoded?.participantKey) {
      return null
    }
    return decoded
  } catch {
    return null
  }
}

// Health check endpoint
app.get('/api/health', async (req, res) => {
  try {
    const db = await connectDB()
    if (!db) {
      return res.status(503).json({ status: 'error', message: 'Database not connected' })
    }
    await db.query('SELECT 1')
    res.json({ status: 'ok', message: 'Server and database are running' })
  } catch (error) {
    console.error('Health check failed:', error.message)
    res.status(503).json({ status: 'error', message: 'Database health check failed' })
  }
})

// Auth Routes
app.post('/api/auth/signup', authRateLimiter, async (req, res) => {
  try {
    const { username, email, password } = req.body

    if (!username || !email || !password) {
      return res.status(400).json({ success: false, message: 'Tüm alanlar zorunludur' })
    }

    if (password.length < 6) {
      return res.status(400).json({ success: false, message: 'Şifre en az 6 karakter olmalıdır' })
    }

    const db = await connectDB()
    if (!db) {
      return res.status(503).json({ success: false, message: 'Veritabanı bağlantısı kurulamadı. Lütfen daha sonra tekrar deneyin.' })
    }

    const checkUser = await db.query(
      'SELECT * FROM users WHERE username = $1 OR email = $2',
      [username, email]
    )

    if (checkUser.rows.length > 0) {
      return res.status(400).json({ success: false, message: 'Kullanıcı adı veya e-posta zaten kullanılıyor' })
    }

    const hashedPassword = await bcrypt.hash(password, 10)
    const sessionId = uuidv4()

    const result = await db.query(
      `INSERT INTO users (username, email, password, session_id, created_at)
       VALUES ($1, $2, $3, $4, NOW())
       RETURNING id, username, email, session_id, created_at`,
      [username, email, hashedPassword, sessionId]
    )

    const user = result.rows[0]
    const token = jwt.sign({ id: user.id, username: user.username, sessionId: user.session_id }, JWT_SECRET, { expiresIn: '7d' })

    res.json({
      success: true,
      message: 'Kayıt başarılı',
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        sessionId: user.session_id
      },
      token
    })
  } catch (error) {
    console.error('Signup error:', error)
    res.status(500).json({ success: false, message: 'Sunucu hatası' })
  }
})

app.post('/api/auth/login', authRateLimiter, async (req, res) => {
  try {
    const { username, password } = req.body

    if (!username || !password) {
      return res.status(400).json({ success: false, message: 'Kullanıcı adı ve şifre zorunludur' })
    }

    const db = await connectDB()
    if (!db) {
      return res.status(503).json({ success: false, message: 'Veritabanı bağlantısı kurulamadı. Lütfen daha sonra tekrar deneyin.' })
    }

    const result = await db.query('SELECT * FROM users WHERE username = $1', [username])

    if (result.rows.length === 0) {
      return res.status(401).json({ success: false, message: 'Kullanıcı adı veya şifre hatalı' })
    }

    const user = result.rows[0]
    if (!user.password || typeof user.password !== 'string') {
      return res.status(401).json({
        success: false,
        message: 'Bu hesap için şifre tanımlı değil. Lütfen yeni bir hesap oluşturun.'
      })
    }

    const isValidPassword = await bcrypt.compare(password, user.password)

    if (!isValidPassword) {
      return res.status(401).json({ success: false, message: 'Kullanıcı adı veya şifre hatalı' })
    }

    if (!user.session_id) {
      const sessionId = uuidv4()
      await db.query('UPDATE users SET session_id = $1 WHERE id = $2', [sessionId, user.id])
      user.session_id = sessionId
    }

    const token = jwt.sign({ id: user.id, username: user.username, sessionId: user.session_id }, JWT_SECRET, { expiresIn: '7d' })

    res.json({
      success: true,
      message: 'Giriş başarılı',
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        sessionId: user.session_id
      },
      token
    })
  } catch (error) {
    console.error('Login error:', error)
    res.status(500).json({ success: false, message: 'Sunucu hatası' })
  }
})

// Logout route
app.post('/api/auth/logout', (req, res) => {
  res.json({ success: true, message: 'Çıkış başarılı' })
})

// Get current user info
app.get('/api/auth/me', verifyToken, async (req, res) => {
  try {
    const db = await connectDB()
    if (!db) {
      return res.status(503).json({ success: false, message: 'Veritabanı bağlantısı kurulamadı' })
    }

    const result = await db.query(
      'SELECT id, username, email, session_id, display_name, photo FROM users WHERE id = $1 AND session_id = $2',
      [req.user.id, req.user.sessionId]
    )

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Kullanıcı bulunamadı' })
    }

    res.json({ success: true, user: result.rows[0] })
  } catch (error) {
    console.error('Get user error:', error)
    res.status(500).json({ success: false, message: 'Sunucu hatası' })
  }
})

// Watchlist Routes
app.get('/api/watchlist', verifyToken, enforceOwnUserScope, async (req, res) => {
  try {
    const db = await connectDB()
    if (!db) {
      return res.status(503).json({ success: false, message: 'Veritabanı bağlantısı kurulamadı' })
    }

    const result = await db.query(
      'SELECT * FROM watchlist WHERE session_id = $1 ORDER BY added_at DESC',
      [req.user.sessionId]
    )

    res.json({ success: true, watchlist: result.rows })
  } catch (error) {
    console.error('Get watchlist error:', error)
    res.status(500).json({ success: false, message: 'Sunucu hatası' })
  }
})

app.post('/api/watchlist', verifyToken, enforceOwnUserScope, async (req, res) => {
  try {
    const { tmdb_id, media_type, title, poster_path, vote_average } = req.body
    const parsedTmdbId = parsePositiveInt(tmdb_id)
    const normalizedMediaType = normalizeMediaType(media_type)
    const cleanTitle = typeof title === 'string' ? title.trim().slice(0, 500) : ''

    if (!parsedTmdbId || !normalizedMediaType || !cleanTitle) {
      return res.status(400).json({ success: false, message: 'Geçersiz veya eksik watchlist bilgisi' })
    }

    const parsedVoteAverage =
      vote_average === undefined || vote_average === null || vote_average === ''
        ? null
        : parseFiniteNumber(vote_average, null)

    const db = await connectDB()
    if (!db) {
      return res.status(503).json({ success: false, message: 'Veritabanı bağlantısı kurulamadı' })
    }

    const check = await db.query(
      'SELECT * FROM watchlist WHERE session_id = $1 AND tmdb_id = $2 AND media_type = $3',
      [req.user.sessionId, parsedTmdbId, normalizedMediaType]
    )

    if (check.rows.length > 0) {
      return res.json({ success: true, item: check.rows[0], alreadyExists: true })
    }

    try {
      const result = await db.query(
        `INSERT INTO watchlist (user_id, session_id, tmdb_id, media_type, title, poster_path, vote_average, added_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
         RETURNING *`,
        [
          req.user.id,
          req.user.sessionId,
          parsedTmdbId,
          normalizedMediaType,
          cleanTitle,
          typeof poster_path === 'string' && poster_path.trim() ? poster_path.trim() : null,
          parsedVoteAverage
        ]
      )

      return res.json({ success: true, item: result.rows[0] })
    } catch (insertError) {
      if (insertError?.code === '23505') {
        const existing = await db.query(
          'SELECT * FROM watchlist WHERE session_id = $1 AND tmdb_id = $2 AND media_type = $3',
          [req.user.sessionId, parsedTmdbId, normalizedMediaType]
        )
        return res.json({ success: true, item: existing.rows[0] || null, alreadyExists: true })
      }
      throw insertError
    }
  } catch (error) {
    console.error('Add watchlist error:', error)
    res.status(500).json({ success: false, message: 'Sunucu hatası' })
  }
})

app.delete('/api/watchlist/:tmdbId/:mediaType', verifyToken, enforceOwnUserScope, async (req, res) => {
  try {
    const parsedTmdbId = parsePositiveInt(req.params.tmdbId)
    const normalizedMediaType = normalizeMediaType(req.params.mediaType)

    if (!parsedTmdbId || !normalizedMediaType) {
      return res.status(400).json({ success: false, message: 'Geçersiz içerik kimliği' })
    }

    const db = await connectDB()
    if (!db) {
      return res.status(503).json({ success: false, message: 'Veritabanı bağlantısı kurulamadı' })
    }

    await db.query(
      'DELETE FROM watchlist WHERE session_id = $1 AND tmdb_id = $2 AND media_type = $3',
      [req.user.sessionId, parsedTmdbId, normalizedMediaType]
    )

    res.json({ success: true, message: 'Listeden çıkarıldı' })
  } catch (error) {
    console.error('Remove watchlist error:', error)
    res.status(500).json({ success: false, message: 'Sunucu hatası' })
  }
})

// Watch Progress Routes
app.get('/api/watch-progress', verifyToken, enforceOwnUserScope, async (req, res) => {
  try {
    const db = await connectDB()
    if (!db) {
      return res.status(503).json({ success: false, message: 'Veritabanı bağlantısı kurulamadı' })
    }

    const result = await db.query(
      `SELECT * FROM watch_progress 
       WHERE session_id = $1 
       ORDER BY last_watched DESC`,
      [req.user.sessionId]
    )

    res.json({ success: true, progress: result.rows })
  } catch (error) {
    console.error('Get watch progress error:', error)
    res.status(500).json({ success: false, message: 'Sunucu hatası' })
  }
})

app.post('/api/watch-progress', verifyToken, enforceOwnUserScope, async (req, res) => {
  try {
    const {
      tmdb_id,
      media_type,
      title,
      poster_path,
      backdrop_path,
      progress_percent,
      current_time,
      total_duration,
      season_number,
      episode_number
    } = req.body

    const parsedTmdbId = parsePositiveInt(tmdb_id)
    const normalizedMediaType = normalizeMediaType(media_type)
    const cleanTitle = typeof title === 'string' ? title.trim().slice(0, 500) : ''

    if (!parsedTmdbId || !normalizedMediaType || !cleanTitle) {
      return res.status(400).json({ success: false, message: 'Geçersiz veya eksik ilerleme bilgisi' })
    }

    const safeCurrentTime = Math.max(0, parseFiniteNumber(current_time, 0))
    const safeTotalDuration = Math.max(0, parseFiniteNumber(total_duration, 0))
    const computedPercent = safeTotalDuration > 0
      ? (safeCurrentTime / safeTotalDuration) * 100
      : 0
    const safeProgressPercent = Math.min(
      100,
      Math.max(0, parseFiniteNumber(progress_percent, computedPercent))
    )

    let safeSeasonNumber = -1
    let safeEpisodeNumber = -1
    if (normalizedMediaType === 'tv') {
      const parsedSeason = parsePositiveInt(season_number)
      const parsedEpisode = parsePositiveInt(episode_number)
      safeSeasonNumber = parsedSeason ?? -1
      safeEpisodeNumber = parsedEpisode ?? -1
    }

    const db = await connectDB()
    if (!db) {
      return res.status(503).json({ success: false, message: 'Veritabanı bağlantısı kurulamadı' })
    }

    const result = await db.query(
      `INSERT INTO watch_progress 
       (user_id, session_id, tmdb_id, media_type, title, poster_path, backdrop_path, progress_percent, "current_time", total_duration, season_number, episode_number, last_watched, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, NOW(), NOW())
       ON CONFLICT (session_id, tmdb_id, media_type, season_number, episode_number)
       DO UPDATE SET 
         user_id = COALESCE(watch_progress.user_id, EXCLUDED.user_id),
         title = COALESCE(NULLIF(EXCLUDED.title, ''), watch_progress.title),
         poster_path = COALESCE(EXCLUDED.poster_path, watch_progress.poster_path),
         backdrop_path = COALESCE(EXCLUDED.backdrop_path, watch_progress.backdrop_path),
         progress_percent = EXCLUDED.progress_percent,
         "current_time" = EXCLUDED."current_time",
         total_duration = EXCLUDED.total_duration,
         last_watched = NOW(),
         updated_at = NOW()
       RETURNING *`,
      [
        req.user.id,
        req.user.sessionId,
        parsedTmdbId,
        normalizedMediaType,
        cleanTitle,
        typeof poster_path === 'string' && poster_path.trim() ? poster_path.trim() : null,
        typeof backdrop_path === 'string' && backdrop_path.trim() ? backdrop_path.trim() : null,
        safeProgressPercent,
        safeCurrentTime,
        safeTotalDuration,
        safeSeasonNumber,
        safeEpisodeNumber
      ]
    )

    res.json({ success: true, progress: result.rows[0] })
  } catch (error) {
    console.error('Update watch progress error:', error)
    res.status(500).json({ success: false, message: 'Sunucu hatası' })
  }
})

app.delete('/api/watch-progress/:tmdbId/:mediaType', verifyToken, enforceOwnUserScope, async (req, res) => {
  try {
    const parsedTmdbId = parsePositiveInt(req.params.tmdbId)
    const normalizedMediaType = normalizeMediaType(req.params.mediaType)

    if (!parsedTmdbId || !normalizedMediaType) {
      return res.status(400).json({ success: false, message: 'Geçersiz içerik kimliği' })
    }

    const seasonNumber = req.query.season !== undefined && req.query.season !== ''
      ? parsePositiveInt(req.query.season)
      : null
    const episodeNumber = req.query.episode !== undefined && req.query.episode !== ''
      ? parsePositiveInt(req.query.episode)
      : null

    const db = await connectDB()
    if (!db) {
      return res.status(503).json({ success: false, message: 'Veritabanı bağlantısı kurulamadı' })
    }

    const targetSeason = normalizedMediaType === 'tv' && seasonNumber !== null ? seasonNumber : -1
    const targetEpisode = normalizedMediaType === 'tv' && episodeNumber !== null ? episodeNumber : -1

    await db.query(
      `DELETE FROM watch_progress
       WHERE session_id = $1
         AND tmdb_id = $2
         AND media_type = $3
         AND season_number = $4
         AND episode_number = $5`,
      [req.user.sessionId, parsedTmdbId, normalizedMediaType, targetSeason, targetEpisode]
    )

    res.json({ success: true, message: 'İlerleme silindi' })
  } catch (error) {
    console.error('Delete watch progress error:', error)
    res.status(500).json({ success: false, message: 'Sunucu hatası' })
  }
})

// ============================================================================
// WATCH TOGETHER ROUTES (Serverless + Neon PostgreSQL compatible real-time sync)
// ============================================================================

// List active public Watch Together lobbies
app.get('/api/rooms', async (req, res) => {
  try {
    const db = await connectDB()
    if (!db) {
      return res.status(503).json({ success: false, message: 'Veritabanı bağlantısı kurulamadı' })
    }

    const result = await db.query(
      `SELECT r.*,
              COALESCE(p.active_count, 0) AS participant_count
       FROM watch_rooms r
       LEFT JOIN (
         SELECT room_id, COUNT(*)::int AS active_count
         FROM watch_room_participants
         WHERE last_seen >= NOW() - INTERVAL '45 seconds'
         GROUP BY room_id
       ) p ON p.room_id = r.id
       WHERE r.is_active = TRUE
         AND r.is_private = FALSE
         AND r.updated_at >= NOW() - INTERVAL '6 hours'
       ORDER BY COALESCE(p.active_count, 0) DESC, r.updated_at DESC
       LIMIT 30`
    )

    res.json({
      success: true,
      rooms: result.rows.map((row) => formatPublicRoom(row)),
      serverNow: new Date().toISOString()
    })
  } catch (error) {
    console.error('List rooms error:', error)
    res.status(500).json({ success: false, message: 'Lobiler yüklenemedi' })
  }
})

// Create a new Watch Together lobby (with optional password)
app.post('/api/rooms', roomWriteRateLimiter, optionalAuth, async (req, res) => {
  try {
    const {
      name,
      password,
      isPrivate = false,
      tmdbId,
      mediaType = 'movie',
      title,
      posterPath = null,
      backdropPath = null,
      originalLanguage = null,
      seasonNumber = 1,
      episodeNumber = 1,
      username,
      clientId,
      queue = []
    } = req.body || {}

    const cleanName = typeof name === 'string' ? name.trim().slice(0, 120) : ''
    const parsedTmdbId = parsePositiveInt(tmdbId)
    const normalizedMediaType = normalizeMediaType(mediaType)
    const cleanTitle = typeof title === 'string' ? title.trim().slice(0, 300) : ''

    if (!cleanName || !parsedTmdbId || !normalizedMediaType || !cleanTitle) {
      return res.status(400).json({ success: false, message: 'Lobi adı ve geçerli içerik seçimi zorunludur' })
    }

    const db = await connectDB()
    if (!db) {
      return res.status(503).json({ success: false, message: 'Veritabanı bağlantısı kurulamadı' })
    }

    const hostSessionId = req.user?.sessionId || (typeof clientId === 'string' && clientId.trim() ? clientId.trim().slice(0, 120) : uuidv4())
    const hostUsername = (
      req.user?.username ||
      (typeof username === 'string' && username.trim() ? username.trim().slice(0, 60) : '') ||
      'Host'
    )
    const avatarColor = pickAvatarColor(hostUsername)
    const passwordHash = typeof password === 'string' && password.trim()
      ? await bcrypt.hash(password.trim(), 10)
      : null

    const safeSeason = normalizedMediaType === 'tv' ? (parsePositiveInt(seasonNumber) || 1) : 1
    const safeEpisode = normalizedMediaType === 'tv' ? (parsePositiveInt(episodeNumber) || 1) : 1
    const safeQueue = sanitizeQueue(queue)

    let createdRoom = null
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const code = generateRoomCode()
      try {
        const result = await db.query(
          `INSERT INTO watch_rooms
           (code, name, host_user_id, host_session_id, host_username, password_hash, is_private,
            tmdb_id, media_type, title, poster_path, backdrop_path, original_language,
            season_number, episode_number, playback_state, playback_time, playback_updated_at, queue_json, is_active, created_at, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, 'playing', 0, NOW(), $16::jsonb, TRUE, NOW(), NOW())
           RETURNING *`,
          [
            code,
            cleanName,
            req.user?.id || null,
            hostSessionId,
            hostUsername,
            passwordHash,
            Boolean(isPrivate),
            parsedTmdbId,
            normalizedMediaType,
            cleanTitle,
            typeof posterPath === 'string' && posterPath.trim() ? posterPath.trim().slice(0, 300) : null,
            typeof backdropPath === 'string' && backdropPath.trim() ? backdropPath.trim().slice(0, 300) : null,
            typeof originalLanguage === 'string' && originalLanguage.trim() ? originalLanguage.trim().slice(0, 16) : null,
            safeSeason,
            safeEpisode,
            JSON.stringify(safeQueue)
          ]
        )
        createdRoom = result.rows[0]
        break
      } catch (err) {
        if (err?.code !== '23505') throw err
      }
    }

    if (!createdRoom) {
      return res.status(500).json({ success: false, message: 'Benzersiz lobi kodu oluşturulamadı' })
    }

    await db.query(
      `INSERT INTO watch_room_participants (room_id, participant_key, username, avatar_color, is_host, last_seen, joined_at)
       VALUES ($1, $2, $3, $4, TRUE, NOW(), NOW())
       ON CONFLICT (room_id, participant_key)
       DO UPDATE SET username = EXCLUDED.username, is_host = TRUE, last_seen = NOW()`,
      [createdRoom.id, hostSessionId, hostUsername, avatarColor]
    )

    await db.query(
      `INSERT INTO watch_room_messages (room_id, sender_key, sender_name, avatar_color, message_type, content, meta_json)
       VALUES ($1, $2, $3, $4, 'system', $5, '{}'::jsonb)`,
      [createdRoom.id, hostSessionId, hostUsername, avatarColor, `${hostUsername} • ${cleanTitle}`]
    )

    const roomToken = signRoomToken({
      roomCode: createdRoom.code,
      participantKey: hostSessionId,
      username: hostUsername,
      avatarColor,
      isHost: true
    })

    res.json({
      success: true,
      room: formatPublicRoom(createdRoom, 1),
      roomToken,
      participant: {
        participantKey: hostSessionId,
        username: hostUsername,
        avatarColor,
        isHost: true
      },
      serverNow: new Date().toISOString()
    })
  } catch (error) {
    console.error('Create room error:', error)
    res.status(500).json({ success: false, message: 'Lobi oluşturulamadı' })
  }
})

// Join an existing Watch Together lobby (verifies optional password)
app.post('/api/rooms/:code/join', roomWriteRateLimiter, optionalAuth, async (req, res) => {
  try {
    const code = normalizeRoomCode(req.params.code)
    if (!code) {
      return res.status(400).json({ success: false, message: 'Geçersiz lobi kodu' })
    }

    const { password = '', username, clientId } = req.body || {}

    const db = await connectDB()
    if (!db) {
      return res.status(503).json({ success: false, message: 'Veritabanı bağlantısı kurulamadı' })
    }

    const roomResult = await db.query(
      'SELECT * FROM watch_rooms WHERE code = $1 AND is_active = TRUE',
      [code]
    )

    if (roomResult.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Lobi bulunamadı veya kapatılmış' })
    }

    const room = roomResult.rows[0]
    const participantKey = req.user?.sessionId || (typeof clientId === 'string' && clientId.trim() ? clientId.trim().slice(0, 120) : uuidv4())
    const isHost = String(room.host_session_id) === String(participantKey)

    if (room.password_hash && !isHost) {
      if (!password || typeof password !== 'string') {
        return res.status(401).json({
          success: false,
          passwordRequired: true,
          roomName: room.name,
          message: 'Bu lobi şifre ile korunuyor'
        })
      }

      const validPassword = await bcrypt.compare(password.trim(), room.password_hash)
      if (!validPassword) {
        return res.status(401).json({
          success: false,
          passwordRequired: true,
          message: 'Lobi şifresi hatalı'
        })
      }
    }

    const displayName = (
      req.user?.username ||
      (typeof username === 'string' && username.trim() ? username.trim().slice(0, 60) : '') ||
      `Misafir-${participantKey.slice(0, 4).toUpperCase()}`
    )
    const avatarColor = pickAvatarColor(displayName)

    await db.query(
      `INSERT INTO watch_room_participants (room_id, participant_key, username, avatar_color, is_host, last_seen, joined_at)
       VALUES ($1, $2, $3, $4, $5, NOW(), NOW())
       ON CONFLICT (room_id, participant_key)
       DO UPDATE SET username = EXCLUDED.username, avatar_color = EXCLUDED.avatar_color, is_host = EXCLUDED.is_host, last_seen = NOW()`,
      [room.id, participantKey, displayName, avatarColor, isHost]
    )

    await db.query('UPDATE watch_rooms SET updated_at = NOW() WHERE id = $1', [room.id])

    if (!isHost) {
      await db.query(
        `INSERT INTO watch_room_messages (room_id, sender_key, sender_name, avatar_color, message_type, content, meta_json)
         VALUES ($1, $2, $3, $4, 'system', $5, '{}'::jsonb)`,
        [room.id, participantKey, displayName, avatarColor, `${displayName} +`]
      )
    }

    const countRes = await db.query(
      `SELECT COUNT(*)::int AS active_count
       FROM watch_room_participants
       WHERE room_id = $1 AND last_seen >= NOW() - INTERVAL '45 seconds'`,
      [room.id]
    )

    const roomToken = signRoomToken({
      roomCode: room.code,
      participantKey,
      username: displayName,
      avatarColor,
      isHost
    })

    res.json({
      success: true,
      room: formatPublicRoom(room, countRes.rows[0]?.active_count || 1),
      roomToken,
      participant: {
        participantKey,
        username: displayName,
        avatarColor,
        isHost
      },
      serverNow: new Date().toISOString()
    })
  } catch (error) {
    console.error('Join room error:', error)
    res.status(500).json({ success: false, message: 'Lobiye katılınamadı' })
  }
})

// Poll real-time room state, active participants, delta messages, and latest polls
app.get('/api/rooms/:code/state', async (req, res) => {
  try {
    const code = normalizeRoomCode(req.params.code)
    if (!code) {
      return res.status(400).json({ success: false, message: 'Geçersiz lobi kodu' })
    }

    const db = await connectDB()
    if (!db) {
      return res.status(503).json({ success: false, message: 'Veritabanı bağlantısı kurulamadı' })
    }

    const roomRes = await db.query('SELECT * FROM watch_rooms WHERE code = $1', [code])
    if (roomRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Lobi bulunamadı' })
    }

    const room = roomRes.rows[0]
    const roomAuth = readRoomToken(req)
    const hasValidToken = roomAuth && roomAuth.roomCode === room.code

    if ((room.password_hash || room.is_private) && !hasValidToken) {
      return res.status(401).json({
        success: false,
        passwordRequired: Boolean(room.password_hash),
        roomName: room.name,
        message: 'Oda erişim doğrulaması gerekli'
      })
    }

    if (hasValidToken) {
      await db.query(
        `UPDATE watch_room_participants
         SET last_seen = NOW()
         WHERE room_id = $1 AND participant_key = $2`,
        [room.id, roomAuth.participantKey]
      )
    }

    const afterIdRaw = Number.parseInt(String(req.query.afterMessageId ?? '0'), 10)
    const afterMessageId = Number.isInteger(afterIdRaw) && afterIdRaw > 0 ? afterIdRaw : 0

    const [participantsRes, messagesRes, pollsRes] = await Promise.all([
      db.query(
        `SELECT participant_key, username, avatar_color, is_host, joined_at, last_seen
         FROM watch_room_participants
         WHERE room_id = $1 AND last_seen >= NOW() - INTERVAL '45 seconds'
         ORDER BY is_host DESC, joined_at ASC`,
        [room.id]
      ),
      db.query(
        `SELECT id, sender_key, sender_name, avatar_color, message_type, content, meta_json, created_at
         FROM watch_room_messages
         WHERE room_id = $1 AND id > $2
         ORDER BY id ASC
         LIMIT 80`,
        [room.id, afterMessageId]
      ),
      db.query(
        `SELECT id, sender_key, sender_name, avatar_color, message_type, content, meta_json, created_at
         FROM watch_room_messages
         WHERE room_id = $1 AND message_type = 'poll'
         ORDER BY id DESC
         LIMIT 8`,
        [room.id]
      )
    ])

    res.json({
      success: true,
      room: formatPublicRoom(room, participantsRes.rows.length),
      participants: participantsRes.rows.map((p) => ({
        participantKey: p.participant_key,
        username: p.username,
        avatarColor: p.avatar_color,
        isHost: Boolean(p.is_host),
        joinedAt: p.joined_at
      })),
      messages: messagesRes.rows.map((m) => ({
        id: m.id,
        senderKey: m.sender_key,
        senderName: m.sender_name,
        avatarColor: m.avatar_color,
        type: m.message_type,
        content: m.content,
        meta: m.meta_json || {},
        createdAt: m.created_at
      })),
      polls: pollsRes.rows.map((m) => ({
        id: m.id,
        senderKey: m.sender_key,
        senderName: m.sender_name,
        avatarColor: m.avatar_color,
        type: m.message_type,
        content: m.content,
        meta: m.meta_json || {},
        createdAt: m.created_at
      })),
      serverNow: new Date().toISOString()
    })
  } catch (error) {
    console.error('Get room state error:', error)
    res.status(500).json({ success: false, message: 'Oda durumu alınamadı' })
  }
})

// Host playback, media switch, and queue sync
app.patch('/api/rooms/:code/playback', async (req, res) => {
  try {
    const code = normalizeRoomCode(req.params.code)
    const roomAuth = readRoomToken(req)

    if (!roomAuth || roomAuth.roomCode !== code || !roomAuth.isHost) {
      return res.status(403).json({ success: false, message: 'Yalnızca oda sahibi oynatmayı kontrol edebilir' })
    }

    const db = await connectDB()
    if (!db) {
      return res.status(503).json({ success: false, message: 'Veritabanı bağlantısı kurulamadı' })
    }

    const roomRes = await db.query(
      'SELECT * FROM watch_rooms WHERE code = $1 AND is_active = TRUE',
      [code]
    )
    if (roomRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Lobi bulunamadı' })
    }

    const current = roomRes.rows[0]
    if (String(current.host_session_id) !== String(roomAuth.participantKey)) {
      return res.status(403).json({ success: false, message: 'Oda sahibi yetkisi doğrulanamadı' })
    }

    const {
      playbackState,
      playbackTime,
      tmdbId,
      mediaType,
      title,
      posterPath,
      backdropPath,
      originalLanguage,
      seasonNumber,
      episodeNumber,
      queue,
      announce
    } = req.body || {}

    const nextState = playbackState === 'playing' || playbackState === 'paused'
      ? playbackState
      : current.playback_state
    const nextTime = playbackTime !== undefined
      ? Math.max(0, parseFiniteNumber(playbackTime, current.playback_time))
      : Number(current.playback_time || 0)

    const nextTmdbId = tmdbId !== undefined ? (parsePositiveInt(tmdbId) || current.tmdb_id) : current.tmdb_id
    const nextMediaType = mediaType !== undefined ? (normalizeMediaType(mediaType) || current.media_type) : current.media_type
    const nextTitle = typeof title === 'string' && title.trim() ? title.trim().slice(0, 300) : current.title
    const nextPoster = posterPath !== undefined
      ? (typeof posterPath === 'string' && posterPath.trim() ? posterPath.trim().slice(0, 300) : null)
      : current.poster_path
    const nextBackdrop = backdropPath !== undefined
      ? (typeof backdropPath === 'string' && backdropPath.trim() ? backdropPath.trim().slice(0, 300) : null)
      : current.backdrop_path
    const nextOrigLang = originalLanguage !== undefined
      ? (typeof originalLanguage === 'string' && originalLanguage.trim() ? originalLanguage.trim().slice(0, 16) : null)
      : current.original_language
    const nextSeason = seasonNumber !== undefined
      ? (parsePositiveInt(seasonNumber) || 1)
      : current.season_number
    const nextEpisode = episodeNumber !== undefined
      ? (parsePositiveInt(episodeNumber) || 1)
      : current.episode_number
    const nextQueue = queue !== undefined ? sanitizeQueue(queue) : (Array.isArray(current.queue_json) ? current.queue_json : [])

    const updatedRes = await db.query(
      `UPDATE watch_rooms
       SET playback_state = $1,
           playback_time = $2,
           playback_updated_at = NOW(),
           tmdb_id = $3,
           media_type = $4,
           title = $5,
           poster_path = $6,
           backdrop_path = $7,
           original_language = $8,
           season_number = $9,
           episode_number = $10,
           queue_json = $11::jsonb,
           updated_at = NOW()
       WHERE id = $12
       RETURNING *`,
      [
        nextState,
        nextTime,
        nextTmdbId,
        nextMediaType,
        nextTitle,
        nextPoster,
        nextBackdrop,
        nextOrigLang,
        nextSeason,
        nextEpisode,
        JSON.stringify(nextQueue),
        current.id
      ]
    )

    if (typeof announce === 'string' && announce.trim()) {
      await db.query(
        `INSERT INTO watch_room_messages (room_id, sender_key, sender_name, avatar_color, message_type, content, meta_json)
         VALUES ($1, $2, $3, $4, 'system', $5, '{}'::jsonb)`,
        [current.id, roomAuth.participantKey, roomAuth.username, roomAuth.avatarColor || '#e50914', announce.trim().slice(0, 200)]
      )
    }

    res.json({
      success: true,
      room: formatPublicRoom(updatedRes.rows[0]),
      serverNow: new Date().toISOString()
    })
  } catch (error) {
    console.error('Update room playback error:', error)
    res.status(500).json({ success: false, message: 'Oynatma durumu güncellenemedi' })
  }
})

// Send live chat message, emoji reaction, poll, or poll vote
app.post('/api/rooms/:code/messages', async (req, res) => {
  try {
    const code = normalizeRoomCode(req.params.code)
    const roomAuth = readRoomToken(req)

    if (!roomAuth || roomAuth.roomCode !== code) {
      return res.status(401).json({ success: false, message: 'Mesaj göndermek için odaya katılmalısınız' })
    }

    const db = await connectDB()
    if (!db) {
      return res.status(503).json({ success: false, message: 'Veritabanı bağlantısı kurulamadı' })
    }

    const roomRes = await db.query('SELECT id FROM watch_rooms WHERE code = $1 AND is_active = TRUE', [code])
    if (roomRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Lobi bulunamadı' })
    }
    const roomId = roomRes.rows[0].id

    const { type = 'chat', content = '', pollQuestion, pollOptions, pollId, optionIndex } = req.body || {}

    if (type === 'poll_vote') {
      const targetPollId = parsePositiveInt(pollId)
      const optIdx = Number.parseInt(String(optionIndex ?? '-1'), 10)
      if (!targetPollId || !Number.isInteger(optIdx) || optIdx < 0 || optIdx > 3) {
        return res.status(400).json({ success: false, message: 'Geçersiz oy bilgisi' })
      }

      const pollRow = await db.query(
        `SELECT id, meta_json FROM watch_room_messages
         WHERE id = $1 AND room_id = $2 AND message_type = 'poll'`,
        [targetPollId, roomId]
      )
      if (pollRow.rows.length === 0) {
        return res.status(404).json({ success: false, message: 'Anket bulunamadı' })
      }

      const meta = pollRow.rows[0].meta_json || {}
      const options = Array.isArray(meta.options) ? meta.options : []
      if (optIdx >= options.length) {
        return res.status(400).json({ success: false, message: 'Geçersiz anket seçeneği' })
      }

      const votes = meta.votes && typeof meta.votes === 'object' ? { ...meta.votes } : {}
      votes[roomAuth.participantKey] = optIdx

      const updatedMeta = { ...meta, votes }
      const updated = await db.query(
        `UPDATE watch_room_messages SET meta_json = $1::jsonb WHERE id = $2 RETURNING *`,
        [JSON.stringify(updatedMeta), targetPollId]
      )

      const m = updated.rows[0]
      return res.json({
        success: true,
        message: {
          id: m.id,
          senderKey: m.sender_key,
          senderName: m.sender_name,
          avatarColor: m.avatar_color,
          type: m.message_type,
          content: m.content,
          meta: m.meta_json,
          createdAt: m.created_at
        }
      })
    }

    if (type === 'poll') {
      const cleanQuestion = typeof pollQuestion === 'string' ? pollQuestion.trim().slice(0, 160) : ''
      const cleanOptions = Array.isArray(pollOptions)
        ? pollOptions
            .map((opt) => (typeof opt === 'string' ? opt.trim().slice(0, 80) : ''))
            .filter(Boolean)
            .slice(0, 4)
        : []

      if (!cleanQuestion || cleanOptions.length < 2) {
        return res.status(400).json({ success: false, message: 'Anket sorusu ve en az 2 seçenek gereklidir' })
      }

      const inserted = await db.query(
        `INSERT INTO watch_room_messages (room_id, sender_key, sender_name, avatar_color, message_type, content, meta_json)
         VALUES ($1, $2, $3, $4, 'poll', $5, $6::jsonb)
         RETURNING *`,
        [
          roomId,
          roomAuth.participantKey,
          roomAuth.username,
          roomAuth.avatarColor || '#e50914',
          cleanQuestion,
          JSON.stringify({ options: cleanOptions, votes: {} })
        ]
      )

      const m = inserted.rows[0]
      return res.json({
        success: true,
        message: {
          id: m.id,
          senderKey: m.sender_key,
          senderName: m.sender_name,
          avatarColor: m.avatar_color,
          type: m.message_type,
          content: m.content,
          meta: m.meta_json,
          createdAt: m.created_at
        }
      })
    }

    const normalizedType = type === 'reaction' ? 'reaction' : 'chat'
    const cleanContent = typeof content === 'string'
      ? content.trim().slice(0, normalizedType === 'reaction' ? 12 : 500)
      : ''

    if (!cleanContent) {
      return res.status(400).json({ success: false, message: 'Boş mesaj gönderilemez' })
    }

    const inserted = await db.query(
      `INSERT INTO watch_room_messages (room_id, sender_key, sender_name, avatar_color, message_type, content, meta_json)
       VALUES ($1, $2, $3, $4, $5, $6, '{}'::jsonb)
       RETURNING *`,
      [
        roomId,
        roomAuth.participantKey,
        roomAuth.username,
        roomAuth.avatarColor || '#e50914',
        normalizedType,
        cleanContent
      ]
    )

    await db.query('UPDATE watch_rooms SET updated_at = NOW() WHERE id = $1', [roomId])

    const m = inserted.rows[0]
    res.json({
      success: true,
      message: {
        id: m.id,
        senderKey: m.sender_key,
        senderName: m.sender_name,
        avatarColor: m.avatar_color,
        type: m.message_type,
        content: m.content,
        meta: m.meta_json || {},
        createdAt: m.created_at
      }
    })
  } catch (error) {
    console.error('Send room message error:', error)
    res.status(500).json({ success: false, message: 'Mesaj gönderilemedi' })
  }
})

// Leave Watch Together room
app.post('/api/rooms/:code/leave', async (req, res) => {
  try {
    const code = normalizeRoomCode(req.params.code)
    const roomAuth = readRoomToken(req)
    if (!roomAuth || roomAuth.roomCode !== code) {
      return res.json({ success: true })
    }

    const db = await connectDB()
    if (!db) return res.json({ success: true })

    const roomRes = await db.query('SELECT id FROM watch_rooms WHERE code = $1', [code])
    if (roomRes.rows.length > 0) {
      const roomId = roomRes.rows[0].id
      await db.query(
        'DELETE FROM watch_room_participants WHERE room_id = $1 AND participant_key = $2',
        [roomId, roomAuth.participantKey]
      )
      await db.query(
        `INSERT INTO watch_room_messages (room_id, sender_key, sender_name, avatar_color, message_type, content, meta_json)
         VALUES ($1, $2, $3, $4, 'system', $5, '{}'::jsonb)`,
        [roomId, roomAuth.participantKey, roomAuth.username, roomAuth.avatarColor || '#e50914', `${roomAuth.username} -`]
      )
    }

    res.json({ success: true })
  } catch (error) {
    console.error('Leave room error:', error)
    res.status(500).json({ success: false, message: 'Odadan çıkılamadı' })
  }
})

// Host closes Watch Together room
app.delete('/api/rooms/:code', async (req, res) => {
  try {
    const code = normalizeRoomCode(req.params.code)
    const roomAuth = readRoomToken(req)
    if (!roomAuth || roomAuth.roomCode !== code || !roomAuth.isHost) {
      return res.status(403).json({ success: false, message: 'Yalnızca oda sahibi lobiyi kapatabilir' })
    }

    const db = await connectDB()
    if (!db) {
      return res.status(503).json({ success: false, message: 'Veritabanı bağlantısı kurulamadı' })
    }

    await db.query(
      'UPDATE watch_rooms SET is_active = FALSE, updated_at = NOW() WHERE code = $1 AND host_session_id = $2',
      [code, roomAuth.participantKey]
    )

    res.json({ success: true, message: 'Lobi kapatıldı' })
  } catch (error) {
    console.error('Delete room error:', error)
    res.status(500).json({ success: false, message: 'Lobi kapatılamadı' })
  }
})

// Unknown API routes -> consistent JSON 404
app.use('/api', (req, res) => {
  res.status(404).json({ success: false, message: 'İstenen API uç noktası bulunamadı' })
})

// Global Express error handler (CORS, malformed JSON, unexpected errors)
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err?.message === 'Not allowed by CORS') {
    return res.status(403).json({ success: false, message: 'CORS politikası tarafından engellendi' })
  }
  if (err?.type === 'entity.parse.failed' || (err instanceof SyntaxError && err.status === 400)) {
    return res.status(400).json({ success: false, message: 'Geçersiz JSON istek gövdesi' })
  }
  if (err?.type === 'entity.too.large') {
    return res.status(413).json({ success: false, message: 'İstek boyutu sınırı aşıldı' })
  }
  console.error('Unhandled server error:', err)
  const statusCode = Number.isInteger(err?.status) && err.status >= 400 && err.status < 600 ? err.status : 500
  return res.status(statusCode).json({
    success: false,
    message: statusCode >= 500 ? 'Sunucu hatası' : (err?.message || 'İstek işlenemedi')
  })
})

// Vercel serverless function compatibility
export default app

// For local development (never bind port inside Vercel serverless runtime)
if (!process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`)
  })
}
