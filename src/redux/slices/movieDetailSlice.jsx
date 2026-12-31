import { createAsyncThunk, createSlice } from '@reduxjs/toolkit'
import axios from 'axios'
import { API_KEY, API_MOVIE_FIND_URL } from '../../constants/api'
import { getLanguageMeta } from '../../i18n/translations'
import { pickOriginalPosterFromImages } from '../../services/originalPoster'

const initialState = {
  movieDetail: {},
  status: 'idle',
  error: null,
}

const IMAGE_LANGUAGES = 'en,tr,es,fr,de,ru,ar,ja,ko,it,pt,zh,hi,null'

export const getMovieById = createAsyncThunk(
  'getMovieById',
  async (arg, { getState, rejectWithValue }) => {
    const id = typeof arg === 'object' ? arg.id : arg
    const code = (typeof arg === 'object' ? arg.lang : null) || getState().language?.code || 'tr'
    const { tmdbLang } = getLanguageMeta(code)
    const langPrefix = code.toLowerCase()

    try {
      const res = await axios.get(
        `${API_MOVIE_FIND_URL}/${id}?api_key=${API_KEY}&language=${tmdbLang}&append_to_response=credits,similar,videos,images&include_image_language=${IMAGE_LANGUAGES}&include_video_language=en,${langPrefix},null`
      )
      const data = res.data

      let fallbackOverview = data.overview
      let fallbackTitle = data.title

      if (tmdbLang !== 'en-US' && (!fallbackOverview || !fallbackTitle)) {
        try {
          const enRes = await axios.get(`${API_MOVIE_FIND_URL}/${id}?api_key=${API_KEY}&language=en-US`)
          fallbackOverview = fallbackOverview || enRes.data.overview
          fallbackTitle = fallbackTitle || enRes.data.title
        } catch {
          // Keep localized payload
        }
      }

      const originalPosterPath = pickOriginalPosterFromImages(
        data.images?.posters || [],
        data.original_language,
        data.poster_path
      )

      const similarResults = (data.similar?.results || []).map((item) => {
        const origLang = (item.original_language || '').toLowerCase()
        return {
          ...item,
          media_type: 'movie',
          _posterResolved: Boolean(origLang && origLang === langPrefix),
        }
      })

      return {
        ...data,
        poster_path: originalPosterPath || data.poster_path,
        _posterResolved: true,
        overview: fallbackOverview,
        title: fallbackTitle || data.original_title,
        original_title: data.original_title || fallbackTitle,
        similar: {
          ...data.similar,
          results: similarResults,
        },
      }
    } catch (error) {
      return rejectWithValue(
        error?.response?.data?.status_message || error?.message || 'Film detayları yüklenemedi'
      )
    }
  }
)

export const movieDetailSlice = createSlice({
  name: 'movieDetail',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(getMovieById.pending, (state, action) => {
        const targetId = typeof action.meta.arg === 'object' ? action.meta.arg.id : action.meta.arg
        state.status = 'loading'
        state.error = null
        if (String(state.movieDetail?.id) !== String(targetId)) {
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
