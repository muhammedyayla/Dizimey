import { useState, useRef, useCallback, useEffect } from 'react'
import axios from 'axios'
import { API_KEY, API_MOVIE_VIDEOS_URL, API_TV_VIDEOS_URL } from '../constants/api'

const useTrailerHover = (id, mediaType = 'movie') => {
  const [isHovered, setIsHovered] = useState(false)
  const [showVideo, setShowVideo] = useState(false)
  const [trailerUrl, setTrailerUrl] = useState(null)

  const trailerUrlRef = useRef(null)
  const hoverTimerRef = useRef(null)
  const isHoveredRef = useRef(false)
  const isMountedRef = useRef(true)
  const requestIdRef = useRef(0)

  // Kart kimliği veya medya tipi değiştiğinde eski önbelleği ve zamanlayıcıyı sıfırla
  useEffect(() => {
    requestIdRef.current += 1
    trailerUrlRef.current = null
    setTrailerUrl(null)
    setShowVideo(false)
    if (hoverTimerRef.current) {
      clearTimeout(hoverTimerRef.current)
      hoverTimerRef.current = null
    }
  }, [id, mediaType])

  // Unmount sırasında bekleyen zamanlayıcıyı ve async callback'leri iptal et
  useEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
      isHoveredRef.current = false
      requestIdRef.current += 1
      if (hoverTimerRef.current) {
        clearTimeout(hoverTimerRef.current)
        hoverTimerRef.current = null
      }
    }
  }, [])

  const fetchVideo = useCallback(async (reqId) => {
    if (trailerUrlRef.current) return trailerUrlRef.current
    if (!id) return null

    try {
      const baseUrl = mediaType === 'tv' ? API_TV_VIDEOS_URL : API_MOVIE_VIDEOS_URL
      const res = await axios.get(`${baseUrl}/${id}/videos?api_key=${API_KEY}`)

      if (!isMountedRef.current || requestIdRef.current !== reqId) return null

      const videos = res.data.results || []
      const trailer =
        videos.find((v) => v.type === 'Trailer' && v.site === 'YouTube') ||
        videos.find((v) => v.site === 'YouTube')

      if (trailer?.key) {
        const url = `https://www.youtube.com/embed/${trailer.key}?autoplay=1&mute=1&controls=0&loop=1&playlist=${trailer.key}&rel=0&iv_load_policy=3&showinfo=0&modestbranding=1`
        trailerUrlRef.current = url
        setTrailerUrl(url)
        return url
      }
      return null
    } catch (error) {
      console.error('Trailer fetch error:', error)
      return null
    }
  }, [id, mediaType])

  const handleMouseEnter = useCallback(() => {
    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      !window.matchMedia('(hover: hover) and (pointer: fine)').matches
    ) {
      return
    }

    isHoveredRef.current = true
    setIsHovered(true)

    if (hoverTimerRef.current) {
      clearTimeout(hoverTimerRef.current)
    }

    const reqId = ++requestIdRef.current
    hoverTimerRef.current = setTimeout(async () => {
      hoverTimerRef.current = null
      if (!isMountedRef.current || !isHoveredRef.current) return

      const vUrl = await fetchVideo(reqId)
      if (isMountedRef.current && isHoveredRef.current && requestIdRef.current === reqId && vUrl) {
        setShowVideo(true)
      }
    }, 500)
  }, [fetchVideo])

  const handleMouseLeave = useCallback(() => {
    isHoveredRef.current = false
    requestIdRef.current += 1
    setIsHovered(false)
    setShowVideo(false)
    if (hoverTimerRef.current) {
      clearTimeout(hoverTimerRef.current)
      hoverTimerRef.current = null
    }
  }, [])

  return {
    isHovered,
    showVideo,
    trailerUrl,
    handleMouseEnter,
    handleMouseLeave,
  }
}

export default useTrailerHover
