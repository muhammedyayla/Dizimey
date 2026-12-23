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
app.use(express.json())

// PostgreSQL connection pool
const { Pool } = pg
let pool = null

const connectDB = async () => {
  try {
    if (!pool) {
      const connectionString = process.env.DATABASE_URL ||
        `postgresql://${process.env.DB_USER}:${process.env.DB_PASSWORD}@${process.env.DB_HOST}:${process.env.DB_PORT}/${process.env.DB_NAME}?sslmode=require`

      pool = new Pool({
        connectionString,
        ssl: process.env.DATABASE_URL ? { rejectUnauthorized: false } : false,
        max: 10,
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 30000
      })

      const client = await pool.connect()
      const result = await client.query('SELECT version()')
      console.log('PostgreSQL Database connected successfully')
      console.log('Database version:', result.rows[0].version.substring(0, 50) + '...')
      client.release()
    }
    return pool
  } catch (error) {
    console.error('Database connection error:', error.message)
    pool = null
    return null
  }
}

connectDB().catch(() => {
  console.error('Initial database connection failed, will retry on first request')
})

// Middleware to verify JWT token (Authorization Bearer header only)
const verifyToken = (req, res, next) => {
  const authHeader = req.headers.authorization
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null

  if (!token) {
    return res.status(401).json({ success: false, message: 'Token bulunamadı' })
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET)
    req.user = decoded
    next()
  } catch (error) {
    return res.status(401).json({ success: false, message: 'Geçersiz token' })
  }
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
app.post('/api/auth/signup', async (req, res) => {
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

app.post('/api/auth/login', async (req, res) => {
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
      'SELECT id, username, email, session_id, display_name, photo FROM users WHERE session_id = $1',
      [req.user.sessionId]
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
app.get('/api/watchlist', verifyToken, async (req, res) => {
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

app.post('/api/watchlist', verifyToken, async (req, res) => {
  try {
    const { tmdb_id, media_type, title, poster_path, vote_average } = req.body

    if (!tmdb_id || !media_type || !title) {
      return res.status(400).json({ success: false, message: 'Eksik bilgi' })
    }

    const pool = await connectDB()
    if (!pool) {
      return res.status(503).json({ success: false, message: 'Veritabanı bağlantısı kurulamadı' })
    }

    const check = await pool.query(
      'SELECT * FROM watchlist WHERE session_id = $1 AND tmdb_id = $2 AND media_type = $3',
      [req.user.sessionId, tmdb_id, media_type]
    )

    if (check.rows.length > 0) {
      return res.status(400).json({ success: false, message: 'Zaten listede' })
    }

    const result = await pool.query(
      `INSERT INTO watchlist (session_id, tmdb_id, media_type, title, poster_path, vote_average, added_at)
       VALUES ($1, $2, $3, $4, $5, $6, NOW())
       RETURNING *`,
      [req.user.sessionId, tmdb_id, media_type, title, poster_path || null, vote_average || null]
    )

    res.json({ success: true, item: result.rows[0] })
  } catch (error) {
    console.error('Add watchlist error:', error)
    res.status(500).json({ success: false, message: 'Sunucu hatası' })
  }
})

app.delete('/api/watchlist/:tmdbId/:mediaType', verifyToken, async (req, res) => {
  try {
    const { tmdbId, mediaType } = req.params

    const pool = await connectDB()
    if (!pool) {
      return res.status(503).json({ success: false, message: 'Veritabanı bağlantısı kurulamadı' })
    }

    await pool.query(
      'DELETE FROM watchlist WHERE session_id = $1 AND tmdb_id = $2 AND media_type = $3',
      [req.user.sessionId, tmdbId, mediaType]
    )

    res.json({ success: true, message: 'Listeden çıkarıldı' })
  } catch (error) {
    console.error('Remove watchlist error:', error)
    res.status(500).json({ success: false, message: 'Sunucu hatası' })
  }
})

// Watch Progress Routes
app.get('/api/watch-progress', verifyToken, async (req, res) => {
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

app.post('/api/watch-progress', verifyToken, async (req, res) => {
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

    if (!tmdb_id || !media_type || !title) {
      return res.status(400).json({ success: false, message: 'Eksik bilgi' })
    }

    const pool = await connectDB()
    if (!pool) {
      return res.status(503).json({ success: false, message: 'Veritabanı bağlantısı kurulamadı' })
    }

    // Upsert using PostgreSQL ON CONFLICT
    const result = await pool.query(
      `INSERT INTO watch_progress 
       (session_id, tmdb_id, media_type, title, poster_path, backdrop_path, progress_percent, current_time, total_duration, season_number, episode_number, last_watched, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, NOW(), NOW())
       ON CONFLICT (session_id, tmdb_id, media_type, season_number, episode_number)
       DO UPDATE SET 
         progress_percent = EXCLUDED.progress_percent,
         current_time = EXCLUDED.current_time,
         total_duration = EXCLUDED.total_duration,
         last_watched = NOW(),
         updated_at = NOW()
       RETURNING *`,
      [
        req.user.sessionId, tmdb_id, media_type, title,
        poster_path || null, backdrop_path || null,
        progress_percent || 0, current_time || 0, total_duration || 0,
        season_number || -1, episode_number || -1
      ]
    )

    res.json({ success: true, progress: result.rows[0] })
  } catch (error) {
    console.error('Update watch progress error:', error)
    res.status(500).json({ success: false, message: 'Sunucu hatası' })
  }
})

app.delete('/api/watch-progress/:tmdbId/:mediaType', verifyToken, async (req, res) => {
  try {
    const { tmdbId, mediaType } = req.params
    const seasonNumber = req.query.season ? parseInt(req.query.season) : null
    const episodeNumber = req.query.episode ? parseInt(req.query.episode) : null

    const pool = await connectDB()
    if (!pool) {
      return res.status(503).json({ success: false, message: 'Veritabanı bağlantısı kurulamadı' })
    }

    let query = 'DELETE FROM watch_progress WHERE session_id = $1 AND tmdb_id = $2 AND media_type = $3'
    const params = [req.user.sessionId, tmdbId, mediaType]

    if (seasonNumber !== null && seasonNumber !== -1) {
      query += ' AND season_number = $4'
      params.push(seasonNumber)
      if (episodeNumber !== null && episodeNumber !== -1) {
        query += ' AND episode_number = $5'
        params.push(episodeNumber)
      } else {
        query += ' AND episode_number = -1'
      }
    } else if (episodeNumber !== null && episodeNumber !== -1) {
      query += ' AND season_number = -1 AND episode_number = $4'
      params.push(episodeNumber)
    } else {
      query += ' AND season_number = -1 AND episode_number = -1'
    }

    await pool.query(query, params)

    res.json({ success: true, message: 'İlerleme silindi' })
  } catch (error) {
    console.error('Delete watch progress error:', error)
    res.status(500).json({ success: false, message: 'Sunucu hatası' })
  }
})

// CORS & unexpected error handler
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err?.message === 'Not allowed by CORS') {
    return res.status(403).json({ success: false, message: 'CORS politikası tarafından engellendi' })
  }
  console.error('Unhandled server error:', err)
  return res.status(500).json({ success: false, message: 'Sunucu hatası' })
})

// Vercel serverless function compatibility
export default app

// For local development (never bind port inside Vercel serverless runtime)
if (!process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`)
  })
}
