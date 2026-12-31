import { createAsyncThunk, createSlice } from '@reduxjs/toolkit'
import {
  API_MOVIE_LIST_URL,
  API_MOVIE_TOP_RATED_URL,
  API_TV_TOP_RATED_URL,
  API_TRENDING_URL,
} from '../../constants/api'
import { getLanguageMeta } from '../../i18n/translations'
import { fetchTmdbListWithOriginalPosters } from '../../services/tmdbService'

const initialState = {
  movieList: [],
  genreMovieList: [],
  moviesByGenre: {},
  topRatedMovies: [],
  topRatedTv: [],
  trending: [],
  loadedLang: null,
  status: 'idle',
  error: null,
}

const getActiveTmdbLang = (getState, langOverride) => {
  const code = langOverride || getState().language?.code || 'tr'
  return { code, tmdbLang: getLanguageMeta(code).tmdbLang }
}

const extractErrorMessage = (error, fallback) =>
  error?.response?.data?.status_message || error?.message || fallback

export const getMovieList = createAsyncThunk('movies', async (langOverride, { getState, rejectWithValue }) => {
  const { code, tmdbLang } = getActiveTmdbLang(getState, langOverride)
  try {
    const data = await fetchTmdbListWithOriginalPosters(API_MOVIE_LIST_URL, {
      tmdbLang,
      defaultMediaType: 'movie',
    })
    return { items: data.results || [], lang: code }
  } catch (error) {
    return rejectWithValue(extractErrorMessage(error, 'Film listesi yüklenemedi'))
  }
})

export const getMovieListByGenre = createAsyncThunk(
  'moviesByGenre',
  async (arg, { getState, rejectWithValue }) => {
    const genreId = typeof arg === 'object' ? arg.genreId : arg
    const langOverride = typeof arg === 'object' ? arg.lang : undefined
    const { code, tmdbLang } = getActiveTmdbLang(getState, langOverride)
    try {
      const data = await fetchTmdbListWithOriginalPosters(API_MOVIE_LIST_URL, {
        tmdbLang,
        defaultMediaType: 'movie',
        params: {
          with_genres: genreId,
          sort_by: 'popularity.desc',
          page: 1,
        },
      })
      return { genreId: String(genreId), items: (data.results || []).slice(0, 20), lang: code }
    } catch (error) {
      return rejectWithValue({
        genreId: String(genreId),
        message: extractErrorMessage(error, 'Tür filmleri yüklenemedi'),
      })
    }
  }
)

export const getTopRatedMovies = createAsyncThunk(
  'topRatedMovies',
  async (langOverride, { getState, rejectWithValue }) => {
    const { code, tmdbLang } = getActiveTmdbLang(getState, langOverride)
    try {
      const data = await fetchTmdbListWithOriginalPosters(API_MOVIE_TOP_RATED_URL, {
        tmdbLang,
        defaultMediaType: 'movie',
      })
      return { items: data.results || [], lang: code }
    } catch (error) {
      return rejectWithValue(extractErrorMessage(error, 'En yüksek puanlı filmler yüklenemedi'))
    }
  }
)

export const getTopRatedTv = createAsyncThunk(
  'topRatedTv',
  async (langOverride, { getState, rejectWithValue }) => {
    const { code, tmdbLang } = getActiveTmdbLang(getState, langOverride)
    try {
      const data = await fetchTmdbListWithOriginalPosters(API_TV_TOP_RATED_URL, {
        tmdbLang,
        defaultMediaType: 'tv',
      })
      return { items: data.results || [], lang: code }
    } catch (error) {
      return rejectWithValue(extractErrorMessage(error, 'En yüksek puanlı diziler yüklenemedi'))
    }
  }
)

export const getTrending = createAsyncThunk('trending', async (langOverride, { getState, rejectWithValue }) => {
  const { code, tmdbLang } = getActiveTmdbLang(getState, langOverride)
  try {
    const data = await fetchTmdbListWithOriginalPosters(`${API_TRENDING_URL}/week`, {
      tmdbLang,
    })
    return { items: data.results || [], lang: code }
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
      state.error =
        (typeof action.payload === 'string' ? action.payload : action.payload?.message) ||
        action.error?.message ||
        fallback
    }

    builder
      .addCase(getMovieList.pending, handlePending)
      .addCase(getMovieList.fulfilled, (state, action) => {
        state.movieList = action.payload.items
        state.loadedLang = action.payload.lang
        state.status = 'succeeded'
        state.error = null
      })
      .addCase(getMovieList.rejected, (state, action) =>
        handleRejected(state, action, 'Film listesi yüklenemedi')
      )
      .addCase(getMovieListByGenre.pending, (state, action) => {
        const arg = action.meta.arg
        const genreId = String(typeof arg === 'object' ? arg.genreId : arg)
        state.moviesByGenre[genreId] = {
          items: state.moviesByGenre[genreId]?.items || [],
          lang: state.moviesByGenre[genreId]?.lang || null,
          status: 'loading',
          error: null,
        }
      })
      .addCase(getMovieListByGenre.fulfilled, (state, action) => {
        const { genreId, items, lang } = action.payload
        state.genreMovieList = items
        state.moviesByGenre[genreId] = {
          items,
          lang,
          status: 'succeeded',
          error: null,
        }
      })
      .addCase(getMovieListByGenre.rejected, (state, action) => {
        const arg = action.meta.arg
        const genreId = String(typeof arg === 'object' ? arg.genreId : arg)
        state.moviesByGenre[genreId] = {
          items: state.moviesByGenre[genreId]?.items || [],
          lang: state.moviesByGenre[genreId]?.lang || null,
          status: 'failed',
          error: action.payload?.message || action.error?.message || 'Tür filmleri yüklenemedi',
        }
      })
      .addCase(getTopRatedMovies.pending, handlePending)
      .addCase(getTopRatedMovies.fulfilled, (state, action) => {
        state.topRatedMovies = action.payload.items
        state.loadedLang = action.payload.lang
        state.status = 'succeeded'
        state.error = null
      })
      .addCase(getTopRatedMovies.rejected, (state, action) =>
        handleRejected(state, action, 'En yüksek puanlı filmler yüklenemedi')
      )
      .addCase(getTopRatedTv.pending, handlePending)
      .addCase(getTopRatedTv.fulfilled, (state, action) => {
        state.topRatedTv = action.payload.items
        state.loadedLang = action.payload.lang
        state.status = 'succeeded'
        state.error = null
      })
      .addCase(getTopRatedTv.rejected, (state, action) =>
        handleRejected(state, action, 'En yüksek puanlı diziler yüklenemedi')
      )
      .addCase(getTrending.pending, handlePending)
      .addCase(getTrending.fulfilled, (state, action) => {
        state.trending = action.payload.items
        state.loadedLang = action.payload.lang
        state.status = 'succeeded'
        state.error = null
      })
      .addCase(getTrending.rejected, (state, action) =>
        handleRejected(state, action, 'Trend içerikler yüklenemedi')
      )
  },
})

export default movieListSlice.reducer
