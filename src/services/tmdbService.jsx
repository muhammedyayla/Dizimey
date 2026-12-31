import axios from 'axios'
import { API_KEY } from '../constants/api'

/**
 * Fetches a TMDB list endpoint in the active UI language for localized titles/overviews,
 * while guaranteeing original-language (never Turkish-localized foreign) posters by merging
 * with an `en-US` response when UI language is non-English.
 */
export const fetchTmdbListWithOriginalPosters = async (
  url,
  { params = {}, tmdbLang = 'tr-TR', defaultMediaType } = {}
) => {
  const langPrefix = String(tmdbLang || 'tr-TR').split('-')[0].toLowerCase()
  const baseParams = {
    api_key: API_KEY,
    ...params,
  }

  const normalizeSingle = (item, enItem) => {
    const mediaType = item.media_type || defaultMediaType || (item.first_air_date ? 'tv' : 'movie')
    const origLang = (item.original_language || '').toLowerCase()

    // Choose original-language poster:
    // - If item's original language matches active UI language (e.g. Turkish movie in TR UI),
    //   TMDB's localized poster IS its original-language poster.
    // - Otherwise use the en-US poster immediately (never Turkish localized poster for foreign films);
    //   if origLang !== 'en', `_posterResolved: false` allows useOriginalPoster to upgrade to exact native poster.
    const isNativeToUiLang = origLang && origLang === langPrefix
    const preferredPoster = isNativeToUiLang
      ? item.poster_path || enItem?.poster_path || ''
      : enItem?.poster_path || item.poster_path || ''

    const posterResolved = Boolean(isNativeToUiLang || origLang === 'en')

    return {
      ...item,
      media_type: mediaType,
      title: item.title || enItem?.title || item.original_title,
      name: item.name || enItem?.name || item.original_name,
      original_title: item.original_title || enItem?.original_title || item.title,
      original_name: item.original_name || enItem?.original_name || item.name,
      overview: item.overview || enItem?.overview || '',
      poster_path: preferredPoster,
      backdrop_path: enItem?.backdrop_path || item.backdrop_path || '',
      _posterResolved: posterResolved,
    }
  }

  if (langPrefix === 'en') {
    const res = await axios.get(url, {
      params: { ...baseParams, language: 'en-US' },
    })
    const results = (res.data?.results || []).map((item) => normalizeSingle(item, item))
    return {
      ...res.data,
      results,
    }
  }

  const [localizedRes, enRes] = await Promise.all([
    axios.get(url, { params: { ...baseParams, language: tmdbLang } }),
    axios.get(url, { params: { ...baseParams, language: 'en-US' } }).catch(() => null),
  ])

  const enMap = new Map()
  ;(enRes?.data?.results || []).forEach((item) => {
    const mType = item.media_type || defaultMediaType || (item.first_air_date ? 'tv' : 'movie')
    enMap.set(`${mType}-${item.id}`, item)
  })

  const results = (localizedRes.data?.results || []).map((item) => {
    const mType = item.media_type || defaultMediaType || (item.first_air_date ? 'tv' : 'movie')
    const enItem = enMap.get(`${mType}-${item.id}`)
    return normalizeSingle(item, enItem)
  })

  return {
    ...localizedRes.data,
    results,
  }
}
