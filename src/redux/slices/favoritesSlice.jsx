import { createAsyncThunk, createSlice } from '@reduxjs/toolkit'
import axios from 'axios'
import {
  API_BASE_URL,
  createAuthConfig,
  getStoredToken,
} from '../../services/backendApi'
import { checkAuthSession, clearAuthSession, setAuthSession } from './authSlice'

const getFavoriteFromStorage = () => {
  try {
    const raw = localStorage.getItem('favorite')
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

const writeFromFavoriteToStorage = (favorite) => {
  try {
    localStorage.setItem('favorite', JSON.stringify(favorite))
  } catch {
    // Storage quota or private mode error
  }
}

const matchesFavoriteItem = (item, payload) => {
  if (String(item.id) !== String(payload.id)) return false
  if (payload.media_type && item.media_type) {
    return item.media_type === payload.media_type
  }
  return true
}

const normalizeFavoritePayload = (payload) => {
  if (!payload || payload.id === undefined || payload.id === null) return null

  const mediaType =
    payload.media_type === 'tv' || (!payload.media_type && payload.first_air_date)
      ? 'tv'
      : 'movie'
  const rawVote = payload.vote_average
  const numericVote =
    rawVote !== undefined && rawVote !== null && rawVote !== ''
      ? Number(rawVote)
      : null

  const displayTitle =
    payload.title || payload.name || payload.original_title || payload.original_name || ''

  return {
    ...payload,
    id: Number(payload.id) || payload.id,
    media_type: mediaType,
    title: displayTitle,
    ...(mediaType === 'tv' ? { name: payload.name || displayTitle } : {}),
    poster_path: payload.poster_path || '',
    vote_average: Number.isFinite(numericVote) ? numericVote : null,
  }
}

const normalizeBackendWatchlistItem = (row) => {
  if (!row || row.tmdb_id === undefined || row.tmdb_id === null) return null

  const mediaType = row.media_type === 'tv' ? 'tv' : 'movie'
  const rawVote = row.vote_average
  const numericVote =
    rawVote !== undefined && rawVote !== null && rawVote !== ''
      ? Number(rawVote)
      : null

  return {
    id: Number(row.tmdb_id) || row.tmdb_id,
    media_type: mediaType,
    title: row.title || '',
    ...(mediaType === 'tv' ? { name: row.title || '' } : {}),
    poster_path: row.poster_path || '',
    vote_average: Number.isFinite(numericVote) ? numericVote : null,
    added_at: row.added_at || null,
  }
}

const initialState = {
  movies: getStoredToken() ? [] : getFavoriteFromStorage(),
  status: getStoredToken() ? 'idle' : 'guest',
}

export const fetchWatchlist = createAsyncThunk(
  'favorites/fetchWatchlist',
  async (_, { getState, rejectWithValue }) => {
    const token = getState().auth?.token || getStoredToken()
    if (!token) return []

    try {
      const res = await axios.get(`${API_BASE_URL}/watchlist`, createAuthConfig(token))
      if (!res.data?.success || !Array.isArray(res.data?.watchlist)) {
        return []
      }
      return res.data.watchlist.map(normalizeBackendWatchlistItem).filter(Boolean)
    } catch (error) {
      return rejectWithValue(error?.response?.data?.message || 'Watchlist yüklenemedi')
    }
  }
)

export const addToFavorite = createAsyncThunk(
  'favorites/add',
  async (payload, { dispatch, getState }) => {
    const normalized = normalizeFavoritePayload(payload)
    if (!normalized) return null

    const { isAuthenticated, token } = getState().auth || {}
    if (!isAuthenticated || !token) {
      dispatch(addFavoriteLocal({ item: normalized, persistGuest: true }))
      return normalized
    }

    const alreadyInState = (getState().favorite?.movies || []).some((movie) =>
      matchesFavoriteItem(movie, normalized)
    )
    if (alreadyInState) return normalized

    dispatch(addFavoriteLocal({ item: normalized, persistGuest: false }))

    try {
      await axios.post(
        `${API_BASE_URL}/watchlist`,
        {
          tmdb_id: Number(normalized.id),
          media_type: normalized.media_type,
          title: normalized.title || normalized.name || 'Adsız İçerik',
          poster_path: normalized.poster_path || null,
          vote_average: normalized.vote_average,
        },
        createAuthConfig(token)
      )
      return normalized
    } catch (error) {
      dispatch(removeFavoriteLocal({ item: normalized, persistGuest: false }))
      throw error
    }
  }
)

export const removeFromFavorite = createAsyncThunk(
  'favorites/remove',
  async (payload, { dispatch, getState }) => {
    if (!payload || payload.id === undefined || payload.id === null) return null

    const { isAuthenticated, token } = getState().auth || {}
    if (!isAuthenticated || !token) {
      dispatch(removeFavoriteLocal({ item: payload, persistGuest: true }))
      return payload
    }

    const existing = (getState().favorite?.movies || []).find((movie) =>
      matchesFavoriteItem(movie, payload)
    )
    const mediaType =
      payload.media_type || existing?.media_type || (payload.first_air_date ? 'tv' : 'movie')

    dispatch(removeFavoriteLocal({ item: { ...payload, media_type: mediaType }, persistGuest: false }))

    try {
      await axios.delete(
        `${API_BASE_URL}/watchlist/${Number(payload.id)}/${mediaType}`,
        createAuthConfig(token)
      )
      return payload
    } catch (error) {
      if (existing) {
        dispatch(addFavoriteLocal({ item: existing, persistGuest: false }))
      }
      throw error
    }
  }
)

export const favoritesSlice = createSlice({
  name: 'favorites',
  initialState,
  reducers: {
    addFavoriteLocal: (state, action) => {
      const { item, persistGuest = false } = action.payload || {}
      if (!item || item.id === undefined || item.id === null) return

      const exists = (state.movies || []).some((movie) => matchesFavoriteItem(movie, item))
      if (!exists) {
        state.movies = [item, ...(state.movies || [])]
        if (persistGuest) {
          writeFromFavoriteToStorage(state.movies)
        }
      }
    },
    removeFavoriteLocal: (state, action) => {
      const { item, persistGuest = false } = action.payload || {}
      if (!item || item.id === undefined || item.id === null) return

      state.movies = (state.movies || []).filter((movie) => !matchesFavoriteItem(movie, item))
      if (persistGuest) {
        writeFromFavoriteToStorage(state.movies)
      }
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchWatchlist.pending, (state) => {
        state.status = 'loading'
      })
      .addCase(fetchWatchlist.fulfilled, (state, action) => {
        state.movies = Array.isArray(action.payload) ? action.payload : []
        state.status = 'synced'
      })
      .addCase(fetchWatchlist.rejected, (state) => {
        state.status = 'error'
      })
      .addCase(setAuthSession, (state) => {
        state.movies = []
        state.status = 'loading'
      })
      .addCase(clearAuthSession, (state) => {
        state.movies = getFavoriteFromStorage()
        state.status = 'guest'
      })
      .addCase(checkAuthSession.fulfilled, (state, action) => {
        if (!action.payload?.isAuthenticated) {
          state.movies = getFavoriteFromStorage()
          state.status = 'guest'
        }
      })
  },
})

export const { addFavoriteLocal, removeFavoriteLocal } = favoritesSlice.actions
export default favoritesSlice.reducer
