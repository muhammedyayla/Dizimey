import { createAsyncThunk, createSlice } from '@reduxjs/toolkit'
import axios from 'axios'
import {
  API_BASE_URL,
  createAuthConfig,
  getStoredToken,
} from '../../services/backendApi'
import {
  buildContinueKey,
  getAllContinueEntries,
} from '../../constants/playerProgress'
import { checkAuthSession, clearAuthSession, setAuthSession } from './authSlice'

const sortEntries = (entries) =>
  [...entries].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))

const writeGuestContinueEntry = (entry) => {
  try {
    if (!entry?.key) return
    localStorage.setItem(entry.key, JSON.stringify(entry))
  } catch {
    // Storage quota or private mode error
  }
}

const removeGuestContinueEntry = (key) => {
  try {
    if (!key) return
    localStorage.removeItem(key)
  } catch {
    // Storage access error
  }
}

const normalizeBackendProgressRow = (row) => {
  if (!row || row.tmdb_id === undefined || row.tmdb_id === null) return null

  const mediaType = row.media_type === 'tv' ? 'tv' : 'movie'
  const type = mediaType === 'tv' ? 'episode' : 'movie'
  const id = Number(row.tmdb_id)
  if (!Number.isFinite(id) || id <= 0) return null

  const season =
    mediaType === 'tv' && Number(row.season_number) > 0
      ? Number(row.season_number)
      : undefined
  const episode =
    mediaType === 'tv' && Number(row.episode_number) > 0
      ? Number(row.episode_number)
      : undefined

  const key = buildContinueKey({
    type,
    id,
    season: season || 1,
    episode: episode || 1,
  })

  const duration = Math.max(1, Number(row.total_duration) || 1)
  const time = Math.max(0, Number(row.current_time) || 0)
  const rawPercent = Number(row.progress_percent)
  const progressPercent = Number.isFinite(rawPercent)
    ? Math.min(100, Math.max(0, rawPercent))
    : Math.min(100, Math.max(0, (time / duration) * 100))

  const parsedUpdatedAt = row.last_watched
    ? new Date(row.last_watched).getTime()
    : row.updated_at
      ? new Date(row.updated_at).getTime()
      : Date.now()

  const normalized = {
    key,
    type,
    media_type: mediaType,
    id,
    title: row.title || '',
    poster_path: row.poster_path || '',
    backdrop_path: row.backdrop_path || null,
    time,
    duration,
    progress_percent: progressPercent,
    updatedAt: Number.isFinite(parsedUpdatedAt) ? parsedUpdatedAt : Date.now(),
  }

  if (type === 'episode') {
    normalized.season = season || 1
    normalized.episode = episode || 1
  }

  return normalized
}

const initialState = {
  entries: getStoredToken() ? [] : getAllContinueEntries(),
  status: getStoredToken() ? 'idle' : 'guest',
}

export const fetchWatchProgress = createAsyncThunk(
  'watchProgress/fetch',
  async (_, { getState, rejectWithValue }) => {
    const token = getState().auth?.token || getStoredToken()
    if (!token) return []

    try {
      const res = await axios.get(`${API_BASE_URL}/watch-progress`, createAuthConfig(token))
      if (!res.data?.success || !Array.isArray(res.data?.progress)) {
        return []
      }
      return sortEntries(
        res.data.progress
          .map(normalizeBackendProgressRow)
          .filter(Boolean)
      )
    } catch (error) {
      return rejectWithValue(error?.response?.data?.message || 'İzleme geçmişi yüklenemedi')
    }
  }
)

export const syncWatchProgressToBackend = createAsyncThunk(
  'watchProgress/syncToBackend',
  async (entry, { getState, rejectWithValue }) => {
    const { isAuthenticated, token } = getState().auth || {}
    if (!isAuthenticated || !token || !entry) return null

    const isEpisode = entry.type === 'episode' || entry.media_type === 'tv'
    const duration = Math.max(1, Number(entry.duration) || 1)
    const time = Math.max(0, Number(entry.time) || 0)
    const progressPercent = Math.min(100, Math.max(0, (time / duration) * 100))

    try {
      const res = await axios.post(
        `${API_BASE_URL}/watch-progress`,
        {
          tmdb_id: Number(entry.id),
          media_type: isEpisode ? 'tv' : 'movie',
          title: entry.title || 'Adsız İçerik',
          poster_path: entry.poster_path || null,
          backdrop_path: entry.backdrop_path || null,
          progress_percent: progressPercent,
          current_time: time,
          total_duration: duration,
          season_number: isEpisode ? Number(entry.season) || 1 : -1,
          episode_number: isEpisode ? Number(entry.episode) || 1 : -1,
        },
        createAuthConfig(token)
      )
      return res.data?.progress ? normalizeBackendProgressRow(res.data.progress) : null
    } catch (error) {
      return rejectWithValue(error?.response?.data?.message || 'İlerleme kaydedilemedi')
    }
  }
)

export const removeWatchProgress = createAsyncThunk(
  'watchProgress/remove',
  async (entry, { dispatch, getState }) => {
    if (!entry?.key) return null

    const { isAuthenticated, token } = getState().auth || {}
    if (!isAuthenticated || !token) {
      dispatch(removeWatchProgressLocal({ key: entry.key, persistGuest: true }))
      return entry.key
    }

    const previousEntry = (getState().watchProgress?.entries || []).find(
      (item) => item.key === entry.key
    )
    dispatch(removeWatchProgressLocal({ key: entry.key, persistGuest: false }))

    const mediaType = entry.type === 'episode' || entry.media_type === 'tv' ? 'tv' : 'movie'
    const params =
      mediaType === 'tv'
        ? {
            season: Number(entry.season) || 1,
            episode: Number(entry.episode) || 1,
          }
        : undefined

    try {
      await axios.delete(`${API_BASE_URL}/watch-progress/${entry.id}/${mediaType}`, {
        ...createAuthConfig(token),
        params,
      })
      return entry.key
    } catch (error) {
      if (previousEntry) {
        dispatch(upsertWatchProgressLocal({ entry: previousEntry, persistGuest: false }))
      }
      throw error
    }
  }
)

export const watchProgressSlice = createSlice({
  name: 'watchProgress',
  initialState,
  reducers: {
    upsertWatchProgressLocal: (state, action) => {
      const { entry, persistGuest = false } = action.payload || {}
      if (!entry?.key) return

      const filtered = (state.entries || []).filter((item) => item.key !== entry.key)
      state.entries = sortEntries([entry, ...filtered])

      if (persistGuest) {
        writeGuestContinueEntry(entry)
      }
    },
    removeWatchProgressLocal: (state, action) => {
      const { key, persistGuest = false } = action.payload || {}
      if (!key) return

      state.entries = (state.entries || []).filter((item) => item.key !== key)
      if (persistGuest) {
        removeGuestContinueEntry(key)
      }
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchWatchProgress.pending, (state) => {
        state.status = 'loading'
      })
      .addCase(fetchWatchProgress.fulfilled, (state, action) => {
        state.entries = Array.isArray(action.payload) ? action.payload : []
        state.status = 'synced'
      })
      .addCase(fetchWatchProgress.rejected, (state) => {
        state.status = 'error'
      })
      .addCase(setAuthSession, (state) => {
        state.entries = []
        state.status = 'loading'
      })
      .addCase(clearAuthSession, (state) => {
        state.entries = getAllContinueEntries()
        state.status = 'guest'
      })
      .addCase(checkAuthSession.fulfilled, (state, action) => {
        if (!action.payload?.isAuthenticated) {
          state.entries = getAllContinueEntries()
          state.status = 'guest'
        }
      })
  },
})

export const { upsertWatchProgressLocal, removeWatchProgressLocal } = watchProgressSlice.actions
export default watchProgressSlice.reducer
