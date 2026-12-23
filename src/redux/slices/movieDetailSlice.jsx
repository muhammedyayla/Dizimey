import { createAsyncThunk, createSlice } from '@reduxjs/toolkit'
import axios from 'axios'
import { API_KEY, API_MOVIE_FIND_URL } from '../../constants/api'

const initialState = {
  movieDetail: {},
  status: 'idle',
  error: null,
}

const LANGUAGE_TR = 'tr-TR'
const LANGUAGE_EN = 'en-US'

export const getMovieById = createAsyncThunk('getMovieById', async (id, { rejectWithValue }) => {
  try {
    const trRes = await axios.get(
      `${API_MOVIE_FIND_URL}/${id}?api_key=${API_KEY}&language=${LANGUAGE_TR}&append_to_response=credits,similar,videos,images&include_image_language=en,null&include_video_language=en,tr,null`
    )
    const trData = trRes.data

    let fallbackOverview = trData.overview
    let fallbackTitle = trData.title

    // Türkçe özet veya başlık eksikse yalnızca o durumda hafif EN fallback isteği at
    if (!fallbackOverview || !fallbackTitle) {
      try {
        const enRes = await axios.get(
          `${API_MOVIE_FIND_URL}/${id}?api_key=${API_KEY}&language=${LANGUAGE_EN}`
        )
        fallbackOverview = fallbackOverview || enRes.data.overview
        fallbackTitle = fallbackTitle || enRes.data.title
      } catch {
        // Fallback başarısız olursa mevcut Türkçe yanıtla devam et
      }
    }

    return {
      ...trData,
      overview: fallbackOverview,
      title: fallbackTitle || trData.original_title,
      original_title: trData.original_title || fallbackTitle,
    }
  } catch (error) {
    return rejectWithValue(
      error?.response?.data?.status_message || error?.message || 'Film detayları yüklenemedi'
    )
  }
})

export const movieDetailSlice = createSlice({
  name: 'movieDetail',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(getMovieById.pending, (state, action) => {
        state.status = 'loading'
        state.error = null
        if (String(state.movieDetail?.id) !== String(action.meta.arg)) {
          state.movieDetail = {}
        }
      })
      .addCase(getMovieById.fulfilled, (state, action) => {
        state.movieDetail = action.payload
        state.status = 'succeeded'
        state.error = null
      })
      .addCase(getMovieById.rejected, (state, action) => {
        state.status = 'failed'
        state.error = action.payload || action.error?.message || 'Film detayları yüklenemedi'
      })
  },
})

export default movieDetailSlice.reducer
