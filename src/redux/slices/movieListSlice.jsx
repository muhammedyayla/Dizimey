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

export const getMovieList = createAsyncThunk('movies', async () => {
  const res = await axios.get(`${API_MOVIE_LIST_URL}?api_key=${API_KEY}&language=${LANGUAGE_TR}`)
  return normalizeItems(res.data.results)
})

export const getMovieListByGenre = createAsyncThunk('moviesByGenre', async (id) => {
  const res = await axios.get(
    `${API_MOVIE_LIST_URL}?api_key=${API_KEY}&language=${LANGUAGE_TR}&with_genres=${id}`
  )
  return normalizeItems(res.data.results)
})

export const getTopRatedMovies = createAsyncThunk('topRatedMovies', async () => {
  const res = await axios.get(`${API_MOVIE_TOP_RATED_URL}?api_key=${API_KEY}&language=${LANGUAGE_TR}`)
  return normalizeItems(res.data.results)
})

export const getTopRatedTv = createAsyncThunk('topRatedTv', async () => {
  const res = await axios.get(`${API_TV_TOP_RATED_URL}?api_key=${API_KEY}&language=${LANGUAGE_TR}`)
  return normalizeItems(res.data.results)
})

export const getTrending = createAsyncThunk('trending', async () => {
  const res = await axios.get(`${API_TRENDING_URL}/week?api_key=${API_KEY}&language=${LANGUAGE_TR}`)
  return normalizeItems(res.data.results)
})

export const movieListSlice = createSlice({
  name: 'movieList',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder.addCase(getMovieList.fulfilled, (state, action) => {
      state.movieList = action.payload
    })
    builder.addCase(getMovieListByGenre.fulfilled, (state, action) => {
      state.genreMovieList = action.payload
    })
    builder.addCase(getTopRatedMovies.fulfilled, (state, action) => {
      state.topRatedMovies = action.payload
    })
    builder.addCase(getTopRatedTv.fulfilled, (state, action) => {
      state.topRatedTv = action.payload
    })
    builder.addCase(getTrending.fulfilled, (state, action) => {
      state.trending = action.payload
    })
  },
})

export default movieListSlice.reducer
