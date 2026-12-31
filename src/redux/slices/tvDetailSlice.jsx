import { createAsyncThunk, createSlice } from '@reduxjs/toolkit'
import axios from 'axios'
import { API_KEY, API_TV_FIND_URL } from '../../constants/api'
import { getLanguageMeta } from '../../i18n/translations'
import { pickOriginalPosterFromImages } from '../../services/originalPoster'

const initialState = {
  tvDetail: {},
  status: 'idle',
  error: null,
}

const IMAGE_LANGUAGES = 'en,tr,es,fr,de,ru,ar,ja,ko,it,pt,zh,hi,null'

export const getTvById = createAsyncThunk(
  'getTvById',
  async (arg, { getState, rejectWithValue }) => {
    const id = typeof arg === 'object' ? arg.id : arg
    const code = (typeof arg === 'object' ? arg.lang : null) || getState().language?.code || 'tr'
    const { tmdbLang } = getLanguageMeta(code)
    const langPrefix = code.toLowerCase()

    try {
      const res = await axios.get(
        `${API_TV_FIND_URL}/${id}?api_key=${API_KEY}&language=${tmdbLang}&append_to_response=credits,similar,videos,images&include_image_language=${IMAGE_LANGUAGES}&include_video_language=en,${langPrefix},null`
      )
      const data = res.data

      let fallbackOverview = data.overview
      let fallbackName = data.name

      if (tmdbLang !== 'en-US' && (!fallbackOverview || !fallbackName)) {
        try {
          const enRes = await axios.get(`${API_TV_FIND_URL}/${id}?api_key=${API_KEY}&language=en-US`)
          fallbackOverview = fallbackOverview || enRes.data.overview
          fallbackName = fallbackName || enRes.data.name
        } catch {
          // Keep localized payload
        }
      }

      const originalPosterPath = pickOriginalPosterFromImages(
        data.images?.posters || [],
        data.original_language,
        data.poster_path
      )

      return {
        ...data,
        poster_path: originalPosterPath || data.poster_path,
        _posterResolved: true,
        overview: fallbackOverview,
        name: fallbackName || data.original_name,
        original_name: data.original_name || fallbackName,
        similar: {
          ...data.similar,
          results: (data.similar?.results || []).map((item) => {
            const origLang = (item.original_language || '').toLowerCase()
            return {
              ...item,
              media_type: 'tv',
              original_name: item.original_name || item.name,
              _posterResolved: Boolean(origLang && origLang === langPrefix),
            }
          }),
        },
      }
    } catch (error) {
      return rejectWithValue(
        error?.response?.data?.status_message || error?.message || 'Dizi detayları yüklenemedi'
      )
    }
  }
)

export const tvDetailSlice = createSlice({
  name: 'tvDetail',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(getTvById.pending, (state, action) => {
        const targetId = typeof action.meta.arg === 'object' ? action.meta.arg.id : action.meta.arg
        state.status = 'loading'
        state.error = null
        if (String(state.tvDetail?.id) !== String(targetId)) {
          state.tvDetail = {}
        }
      })
      .addCase(getTvById.fulfilled, (state, action) => {
        state.tvDetail = action.payload
        state.status = 'succeeded'
        state.error = null
      })
      .addCase(getTvById.rejected, (state, action) => {
        state.status = 'failed'
        state.error = action.payload || action.error?.message || 'Dizi detayları yüklenemedi'
      })
  },
})

export default tvDetailSlice.reducer
