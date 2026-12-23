import { createAsyncThunk, createSlice } from '@reduxjs/toolkit'
import axios from 'axios'
import { API_KEY, API_TV_FIND_URL } from '../../constants/api'

const initialState = {
  tvDetail: {},
  status: 'idle',
  error: null,
}

const LANGUAGE_TR = 'tr-TR'
const LANGUAGE_EN = 'en-US'

export const getTvById = createAsyncThunk('getTvById', async (id, { rejectWithValue }) => {
  try {
    const trRes = await axios.get(
      `${API_TV_FIND_URL}/${id}?api_key=${API_KEY}&language=${LANGUAGE_TR}&append_to_response=credits,similar,videos,images&include_image_language=en,null&include_video_language=en,tr,null`
    )
    const trData = trRes.data

    let fallbackOverview = trData.overview
    let fallbackName = trData.name

    // Türkçe özet veya ad eksikse yalnızca o durumda hafif EN fallback isteği at
    if (!fallbackOverview || !fallbackName) {
      try {
        const enRes = await axios.get(
          `${API_TV_FIND_URL}/${id}?api_key=${API_KEY}&language=${LANGUAGE_EN}`
        )
        fallbackOverview = fallbackOverview || enRes.data.overview
        fallbackName = fallbackName || enRes.data.name
      } catch {
        // Fallback başarısız olursa mevcut Türkçe yanıtla devam et
      }
    }

    return {
      ...trData,
      overview: fallbackOverview,
      name: fallbackName || trData.original_name,
      original_name: trData.original_name || fallbackName,
      similar: {
        ...trData.similar,
        results: (trData.similar?.results || []).map((item) => ({
          ...item,
          media_type: 'tv',
          original_name: item.original_name || item.name,
        })),
      },
    }
  } catch (error) {
    return rejectWithValue(
      error?.response?.data?.status_message || error?.message || 'Dizi detayları yüklenemedi'
    )
  }
})

export const getTvSeasonEpisodes = createAsyncThunk(
  'getTvSeasonEpisodes',
  async ({ id, seasonNumber }, { rejectWithValue }) => {
    try {
      const res = await axios.get(
        `${API_TV_FIND_URL}/${id}/season/${seasonNumber}?api_key=${API_KEY}&language=${LANGUAGE_TR}`
      )
      return res.data
    } catch (error) {
      return rejectWithValue(
        error?.response?.data?.status_message || error?.message || 'Bölümler yüklenemedi'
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
        state.status = 'loading'
        state.error = null
        if (String(state.tvDetail?.id) !== String(action.meta.arg)) {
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
