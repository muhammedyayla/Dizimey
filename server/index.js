/* eslint-env node */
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
    // Allow requests with no origin (like server-to-server or curl requests)
    if (!origin) return callback(null, true)

    const normalizedOrigin = normalizeOrigin(origin)
    if (normalizedOrigin && allowedOrigins.has(normalizedOrigin)) {
      callback(null, true)
    } else {
      callback(new Error('Not allowed by CORS'))
    }
  },
  credentials: true,
  optionsSuccessStatus: 200
}
app.use(cors(corsOptions))
app.use(express.json({ limit: '100kb' }))

// Lightweight, serverless-compatible in-memory rate limiter for auth endpoints
// (No background timers; bounded Map size to avoid memory growth in warm containers)
const createAuthRateLimiter = ({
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

const authRateLimiter = createAuthRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxAttempts: 20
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

// IDOR protection: user identity must come exclusively from the verified JWT.
// Reject requests attempting to read/write another user's ID or session_id via body/query.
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

// Health check endpoint
app.get('/api/health', async (req, res) => {
  try {
    const pool = await connectDB()
    if (!pool) {
      return res.status(503).json({ status: 'error', message: 'Database not connected' })
    }
    await pool.query('SELECT 1')
    res.json({ status: 'ok', message: 'Server and database are running' })
  } catch (error) {
    res.status(503).json({ status: 'error', message: error.message })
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

    const pool = await connectDB()
    if (!pool) {
      return res.status(503).json({ success: false, message: 'Veritabanı bağlantısı kurulamadı. Lütfen daha sonra tekrar deneyin.' })
    }

    const checkUser = await pool.query(
      'SELECT * FROM users WHERE username = $1 OR email = $2',
      [username, email]
    )

    if (checkUser.rows.length > 0) {
      return res.status(400).json({ success: false, message: 'Kullanıcı adı veya e-posta zaten kullanılıyor' })
    }

    const hashedPassword = await bcrypt.hash(password, 10)
    const sessionId = uuidv4()

    const result = await pool.query(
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

    const pool = await connectDB()
    if (!pool) {
      return res.status(503).json({ success: false, message: 'Veritabanı bağlantısı kurulamadı. Lütfen daha sonra tekrar deneyin.' })
    }

    const result = await pool.query('SELECT * FROM users WHERE username = $1', [username])

    if (result.rows.length === 0) {
      return res.status(401).json({ success: false, message: 'Kullanıcı adı veya şifre hatalı' })
    }

    const user = result.rows[0]
    // Guard against legacy OAuth-created accounts without a local password hash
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

    // Ensure session_id exists
    if (!user.session_id) {
      const sessionId = uuidv4()
      await pool.query('UPDATE users SET session_id = $1 WHERE id = $2', [sessionId, user.id])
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
    const pool = await connectDB()
    if (!pool) {
      return res.status(503).json({ success: false, message: 'Veritabanı bağlantısı kurulamadı' })
    }

    const result = await pool.query(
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
    const pool = await connectDB()
    if (!pool) {
      return res.status(503).json({ success: false, message: 'Veritabanı bağlantısı kurulamadı' })
    }

    const result = await pool.query(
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

    const pool = await connectDB()
    if (!pool) {
      return res.status(503).json({ success: false, message: 'Veritabanı bağlantısı kurulamadı' })
    }

    const check = await pool.query(
      'SELECT * FROM watchlist WHERE session_id = $1 AND tmdb_id = $2 AND media_type = $3',
      [req.user.sessionId, parsedTmdbId, normalizedMediaType]
    )

    if (check.rows.length > 0) {
      return res.json({ success: true, item: check.rows[0], alreadyExists: true })
    }

    try {
      const result = await pool.query(
        `INSERT INTO watchlist (session_id, tmdb_id, media_type, title, poster_path, vote_average, added_at)
         VALUES ($1, $2, $3, $4, $5, $6, NOW())
         RETURNING *`,
        [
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
      // Handle race-condition unique constraint violations idempotently
      if (insertError?.code === '23505') {
        const existing = await pool.query(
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

    const pool = await connectDB()
    if (!pool) {
      return res.status(503).json({ success: false, message: 'Veritabanı bağlantısı kurulamadı' })
    }

    await pool.query(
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
    const pool = await connectDB()
    if (!pool) {
      return res.status(503).json({ success: false, message: 'Veritabanı bağlantısı kurulamadı' })
    }

    const result = await pool.query(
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

    const pool = await connectDB()
    if (!pool) {
      return res.status(503).json({ success: false, message: 'Veritabanı bağlantısı kurulamadı' })
    }

    // Upsert using PostgreSQL ON CONFLICT
    const result = await pool.query(
      `INSERT INTO watch_progress 
       (session_id, tmdb_id, media_type, title, poster_path, backdrop_path, progress_percent, "current_time", total_duration, season_number, episode_number, last_watched, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, NOW(), NOW())
       ON CONFLICT (session_id, tmdb_id, media_type, season_number, episode_number)
       DO UPDATE SET 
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

    const pool = await connectDB()
    if (!pool) {
      return res.status(503).json({ success: false, message: 'Veritabanı bağlantısı kurulamadı' })
    }

    const targetSeason = normalizedMediaType === 'tv' && seasonNumber !== null ? seasonNumber : -1
    const targetEpisode = normalizedMediaType === 'tv' && episodeNumber !== null ? episodeNumber : -1

    await pool.query(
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
