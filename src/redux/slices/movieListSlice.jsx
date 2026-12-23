import { createAsyncThunk, createSlice } from '@reduxjs/toolkit'
import axios from 'axios'
import {
  API_KEY,
  API_MOVIE_LIST_URL,
  API_MOVIE_TOP_RATED_URL,
  API_TV_TOP_RATED_URL,
  API_TRENDING_URL,
} from '../../constants/api'

const initialState = {
  movieList: [],
  genreMovieList: [],
  topRatedMovies: [],
  topRatedTv: [],
  trending: [],
  status: 'idle',
  error: null,
}

const LANGUAGE_TR = 'tr-TR'

const normalizeItems = (results = []) =>
  results.map((item) => ({
    ...item,
    original_title: item.original_title || item.title,
    original_name: item.original_name || item.name,
    title: item.title || item.original_title,
    name: item.name || item.original_name,
  }))

const extractErrorMessage = (error, fallback) =>
  error?.response?.data?.status_message || error?.message || fallback

export const getMovieList = createAsyncThunk('movies', async (_, { rejectWithValue }) => {
  try {
    const res = await axios.get(`${API_MOVIE_LIST_URL}?api_key=${API_KEY}&language=${LANGUAGE_TR}`)
    return normalizeItems(res.data.results)
  } catch (error) {
    return rejectWithValue(extractErrorMessage(error, 'Film listesi yüklenemedi'))
  }
})

export const getMovieListByGenre = createAsyncThunk('moviesByGenre', async (id, { rejectWithValue }) => {
  try {
    const res = await axios.get(
      `${API_MOVIE_LIST_URL}?api_key=${API_KEY}&language=${LANGUAGE_TR}&with_genres=${id}`
    )
    return normalizeItems(res.data.results)
  } catch (error) {
    return rejectWithValue(extractErrorMessage(error, 'Tür filmleri yüklenemedi'))
  }
})

export const getTopRatedMovies = createAsyncThunk('topRatedMovies', async (_, { rejectWithValue }) => {
  try {
    const res = await axios.get(`${API_MOVIE_TOP_RATED_URL}?api_key=${API_KEY}&language=${LANGUAGE_TR}`)
    return normalizeItems(res.data.results)
  } catch (error) {
    return rejectWithValue(extractErrorMessage(error, 'En yüksek puanlı filmler yüklenemedi'))
  }
})

export const getTopRatedTv = createAsyncThunk('topRatedTv', async (_, { rejectWithValue }) => {
  try {
    const res = await axios.get(`${API_TV_TOP_RATED_URL}?api_key=${API_KEY}&language=${LANGUAGE_TR}`)
    return normalizeItems(res.data.results)
  } catch (error) {
    return rejectWithValue(extractErrorMessage(error, 'En yüksek puanlı diziler yüklenemedi'))
  }
})

export const getTrending = createAsyncThunk('trending', async (_, { rejectWithValue }) => {
  try {
    const res = await axios.get(`${API_TRENDING_URL}/week?api_key=${API_KEY}&language=${LANGUAGE_TR}`)
    return normalizeItems(res.data.results)
  } catch (error) {
    return rejectWithValue(extractErrorMessage(error, 'Trend içerikler yüklenemedi'))
  }
})

export const movieListSlice = createSlice({
  name: 'movieList',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    const handlePending = (state) => {
      state.status = 'loading'
      state.error = null
    }
    const handleRejected = (state, action, fallback) => {
      state.status = 'failed'
      state.error = action.payload || action.error?.message || fallback
    }

    builder
      .addCase(getMovieList.pending, handlePending)
      .addCase(getMovieList.fulfilled, (state, action) => {
        state.movieList = action.payload
        state.status = 'succeeded'
        state.error = null
      })
      .addCase(getMovieList.rejected, (state, action) =>
        handleRejected(state, action, 'Film listesi yüklenemedi')
      )
      .addCase(getMovieListByGenre.pending, handlePending)
      .addCase(getMovieListByGenre.fulfilled, (state, action) => {
        state.genreMovieList = action.payload
        state.status = 'succeeded'
        state.error = null
      })
      .addCase(getMovieListByGenre.rejected, (state, action) =>
        handleRejected(state, action, 'Tür filmleri yüklenemedi')
      )
      .addCase(getTopRatedMovies.pending, handlePending)
      .addCase(getTopRatedMovies.fulfilled, (state, action) => {
        state.topRatedMovies = action.payload
        state.status = 'succeeded'
        state.error = null
      })
      .addCase(getTopRatedMovies.rejected, (state, action) =>
        handleRejected(state, action, 'En yüksek puanlı filmler yüklenemedi')
      )
      .addCase(getTopRatedTv.pending, handlePending)
      .addCase(getTopRatedTv.fulfilled, (state, action) => {
        state.topRatedTv = action.payload
        state.status = 'succeeded'
        state.error = null
      })
      .addCase(getTopRatedTv.rejected, (state, action) =>
        handleRejected(state, action, 'En yüksek puanlı diziler yüklenemedi')
      )
      .addCase(getTrending.pending, handlePending)
      .addCase(getTrending.fulfilled, (state, action) => {
        state.trending = action.payload
        state.status = 'succeeded'
        state.error = null
      })
      .addCase(getTrending.rejected, (state, action) =>
        handleRejected(state, action, 'Trend içerikler yüklenemedi')
      )
  },
})

export default movieListSlice.reducer
