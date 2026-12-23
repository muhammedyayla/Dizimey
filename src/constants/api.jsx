export const API_MOVIE_LIST_URL = `https://api.themoviedb.org/3/discover/movie`
export const API_MOVIE_FIND_URL = `https://api.themoviedb.org/3/movie`
export const API_MOVIE_TOP_RATED_URL = `https://api.themoviedb.org/3/movie/top_rated`
export const API_TV_TOP_RATED_URL = `https://api.themoviedb.org/3/tv/top_rated`
export const API_TV_FIND_URL = `https://api.themoviedb.org/3/tv`
export const API_GENRE_URL = `https://api.themoviedb.org/3/genre/movie/list`
export const API_TRENDING_URL = `https://api.themoviedb.org/3/trending/all`
export const API_MOVIE_VIDEOS_URL = `https://api.themoviedb.org/3/movie`
export const API_TV_VIDEOS_URL = `https://api.themoviedb.org/3/tv`
export const API_MOVIE_IMAGES_URL = `https://api.themoviedb.org/3/movie`
export const API_TV_IMAGES_URL = `https://api.themoviedb.org/3/tv`

export const API_WATCH_PROVIDERS_URL = `https://api.themoviedb.org/3/watch/providers/movie`
export const API_DISCOVER_MOVIE_URL = `https://api.themoviedb.org/3/discover/movie`
export const API_DISCOVER_TV_URL = `https://api.themoviedb.org/3/discover/tv`
export const API_KEY = import.meta.env.VITE_API_KEY

export const API_IMG_BASE = `https://image.tmdb.org/t/p`
export const API_IMG = `${API_IMG_BASE}/w780`
export const API_PROVIDER_IMG = `${API_IMG_BASE}/w185`

export const TMDB_IMG_SIZES = {
  card: 'w342',
  poster: 'w500',
  still: 'w500',
  avatar: 'w185',
  logo: 'w500',
  backdrop: 'w1280',
}

export const buildTmdbImageUrl = (path, size = TMDB_IMG_SIZES.poster) => {
  if (!path || typeof path !== 'string') return ''
  const trimmed = path.trim()
  if (!trimmed) return ''
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) return trimmed
  const normalizedPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`
  return `${API_IMG_BASE}/${size}${normalizedPath}`
}
