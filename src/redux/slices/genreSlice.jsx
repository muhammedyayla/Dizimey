import { createAsyncThunk, createSlice } from '@reduxjs/toolkit'
import axios from 'axios'
import { API_KEY, API_GENRE_URL } from '../../constants/api'
import { getLanguageMeta } from '../../i18n/translations'

const initialState = {
  genres: [],
  loadedLang: null,
  status: 'idle',
  error: null,
}

export const getGenres = createAsyncThunk('genres', async (langOverride, { getState, rejectWithValue }) => {
  const code = langOverride || getState().language?.code || 'tr'
  const { tmdbLang } = getLanguageMeta(code)
  try {
    const res = await axios.get(`${API_GENRE_URL}?api_key=${API_KEY}&language=${tmdbLang}`)
    return { genres: res.data.genres || [], lang: code }
  } catch (error) {
    return rejectWithValue(error?.response?.data?.status_message || 'Tür listesi yüklenemedi')
  }
})

export const genreSlice = createSlice({
  name: 'genre',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(getGenres.pending, (state) => {
        state.status = 'loading'
        state.error = null
      })
      .addCase(getGenres.fulfilled, (state, action) => {
        state.genres = action.payload.genres
        state.loadedLang = action.payload.lang
        state.status = 'succeeded'
        state.error = null
      })
      .addCase(getGenres.rejected, (state, action) => {
        state.status = 'failed'
        state.error = action.payload || action.error?.message || 'Tür listesi yüklenemedi'
      })
  },
})

export default genreSlice.reducer
