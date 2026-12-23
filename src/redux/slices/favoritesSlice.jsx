import { createSlice } from '@reduxjs/toolkit'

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

const initialState = {
  movies: getFavoriteFromStorage(),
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

export const favoritesSlice = createSlice({
  name: 'favorites',
  initialState,
  reducers: {
    addToFavorite: (state, action) => {
      const payload = action.payload
      if (!payload || payload.id === undefined || payload.id === null) return

      const normalized = {
        ...payload,
        id: Number(payload.id) || payload.id,
        media_type: payload.media_type || 'movie',
      }

      const exists = state.movies?.some((movie) => matchesFavoriteItem(movie, normalized))
      if (!exists) {
        state.movies = [...state.movies, normalized]
        writeFromFavoriteToStorage(state.movies)
      }
    },
    removeFromFavorite: (state, action) => {
      const payload = action.payload
      if (!payload || payload.id === undefined || payload.id === null) return

      const filtered = (state.movies || []).filter((movie) => !matchesFavoriteItem(movie, payload))
      state.movies = filtered
      writeFromFavoriteToStorage(state.movies)
    },
  },
})

export const { addToFavorite, removeFromFavorite } = favoritesSlice.actions
export default favoritesSlice.reducer
