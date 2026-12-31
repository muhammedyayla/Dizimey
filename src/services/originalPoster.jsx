import axios from 'axios'
import { API_KEY, API_MOVIE_IMAGES_URL, API_TV_IMAGES_URL } from '../constants/api'

// In-memory cache + sessionStorage mirror to avoid repeated TMDB /images calls
const memoryPosterCache = new Map()
const inflightRequests = new Map()
const SESSION_PREFIX = 'dzm_orig_poster_'

// Concurrency limiter so scrolling a long genre-rich page never floods TMDB
const MAX_CONCURRENT = 4
let activeCount = 0
const queue = []

const runQueued = (task) =>
  new Promise((resolve, reject) => {
    const execute = async () => {
      activeCount += 1
      try {
        resolve(await task())
      } catch (error) {
        reject(error)
      } finally {
        activeCount -= 1
        if (queue.length > 0) {
          const next = queue.shift()
          next()
        }
      }
    }

    if (activeCount < MAX_CONCURRENT) {
      execute()
    } else {
      queue.push(execute)
    }
  })

const readSessionCache = (cacheKey) => {
  try {
    return sessionStorage.getItem(`${SESSION_PREFIX}${cacheKey}`)
  } catch {
    return null
  }
}

const writeSessionCache = (cacheKey, value) => {
  try {
    if (value) {
      sessionStorage.setItem(`${SESSION_PREFIX}${cacheKey}`, value)
    }
  } catch {
    // Ignore storage quota errors
  }
}

const sortPostersBest = (posters) =>
  [...posters].sort((a, b) => {
    const scoreA = (a.vote_average || 0) * Math.log1p(a.vote_count || 0) + (a.vote_count || 0) * 0.05
    const scoreB = (b.vote_average || 0) * Math.log1p(b.vote_count || 0) + (b.vote_count || 0) * 0.05
    return scoreB - scoreA
  })

/**
 * Picks the true original-language poster from a TMDB `images.posters` array.
 * Never picks a localized foreign translation (e.g. Turkish poster for a US/Korean/Japanese film).
 */
export const pickOriginalPosterFromImages = (posters = [], originalLanguage, fallbackPosterPath = '') => {
  if (!Array.isArray(posters) || posters.length === 0) {
    return fallbackPosterPath || ''
  }

  const orig = typeof originalLanguage === 'string' ? originalLanguage.toLowerCase() : ''

  if (orig) {
    const origMatches = posters.filter((p) => p?.file_path && p.iso_639_1?.toLowerCase() === orig)
    if (origMatches.length > 0) {
      return sortPostersBest(origMatches)[0].file_path
    }
  }

  const enMatches = posters.filter((p) => p?.file_path && p.iso_639_1?.toLowerCase() === 'en')
  if (enMatches.length > 0) {
    return sortPostersBest(enMatches)[0].file_path
  }

  const textlessMatches = posters.filter((p) => p?.file_path && !p.iso_639_1)
  if (textlessMatches.length > 0) {
    return sortPostersBest(textlessMatches)[0].file_path
  }

  return fallbackPosterPath || posters[0]?.file_path || ''
}

export const getCachedOriginalPoster = (id, mediaType = 'movie') => {
  if (!id) return null
  const key = `${mediaType === 'tv' ? 'tv' : 'movie'}_${id}`
  if (memoryPosterCache.has(key)) return memoryPosterCache.get(key)
  const stored = readSessionCache(key)
  if (stored) {
    memoryPosterCache.set(key, stored)
    return stored
  }
  return null
}

/**
 * Lazily resolves the original-language poster for titles whose original language
 * wasn't already matched by the list fetch (e.g. Korean/Japanese/French/Spanish films).
 */
export const resolveOriginalPoster = async ({
  id,
  mediaType = 'movie',
  originalLanguage,
  fallbackPosterPath = '',
}) => {
  if (!id || !originalLanguage) return fallbackPosterPath || ''

  const normalizedType = mediaType === 'tv' ? 'tv' : 'movie'
  const orig = originalLanguage.toLowerCase()
  const cacheKey = `${normalizedType}_${id}`

  const cached = getCachedOriginalPoster(id, normalizedType)
  if (cached) return cached

  if (inflightRequests.has(cacheKey)) {
    return inflightRequests.get(cacheKey)
  }

  const promise = runQueued(async () => {
    try {
      const baseUrl = normalizedType === 'tv' ? API_TV_IMAGES_URL : API_MOVIE_IMAGES_URL
      const includeLangs = orig === 'en' ? 'en,null' : `${orig},en,null`
      const res = await axios.get(`${baseUrl}/${id}/images`, {
        params: {
          api_key: API_KEY,
          include_image_language: includeLangs,
        },
      })

      const bestPath = pickOriginalPosterFromImages(
        res.data?.posters || [],
        orig,
        fallbackPosterPath
      )
      if (bestPath) {
        memoryPosterCache.set(cacheKey, bestPath)
        writeSessionCache(cacheKey, bestPath)
      }
      return bestPath || fallbackPosterPath || ''
    } catch {
      return fallbackPosterPath || ''
    } finally {
      inflightRequests.delete(cacheKey)
    }
  })

  inflightRequests.set(cacheKey, promise)
  return promise
}
