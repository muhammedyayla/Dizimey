import { createAsyncThunk, createSlice } from '@reduxjs/toolkit'
import axios from 'axios'
import { API_KEY, API_GENRE_URL } from '../../constants/api'

const initialState = {
  genres: [],
  status: 'idle',
  error: null,
}

const LANGUAGE_TR = 'tr-TR'

export const getGenres = createAsyncThunk('genres', async (_, { rejectWithValue }) => {
  try {
    const res = await axios.get(`${API_GENRE_URL}?api_key=${API_KEY}&language=${LANGUAGE_TR}`)
    return res.data.genres || []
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
        state.genres = action.payload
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
