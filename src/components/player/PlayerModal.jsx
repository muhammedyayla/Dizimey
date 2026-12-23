import { getContinueEntry, buildContinueKey } from '../../constants/playerProgress'
import { MdMovieFilter } from 'react-icons/md'
import { useState, useEffect, useRef, useMemo, useCallback } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import {
  syncWatchProgressToBackend,
  upsertWatchProgressLocal,
} from '../../redux/slices/watchProgressSlice'
import './playerModal.css'

const BRAND_COLOR = 'ea2a33'
const DEFAULT_PLAYER_BASE_URL = 'https://www.vidking.net/embed'
const BACKEND_PROGRESS_THROTTLE_MS = 20000
const LOCAL_PROGRESS_THROTTLE_MS = 5000

const getAllowedPlayerOrigins = () => {
  const playerBase = import.meta.env.VITE_PLAYER_BASE_URL || DEFAULT_PLAYER_BASE_URL
  try {
    const configuredOrigin = new URL(playerBase).origin
    const origins = new Set([configuredOrigin])
    if (configuredOrigin === 'https://www.vidking.net') {
      origins.add('https://vidking.net')
    } else if (configuredOrigin === 'https://vidking.net') {
      origins.add('https://www.vidking.net')
    }
    return origins
  } catch {
    return new Set(['https://www.vidking.net', 'https://vidking.net'])
  }
}

const buildPlayerSrc = ({ mediaType, tmdbId, season, episode, startTime, autoNext = true }) => {
  if (!tmdbId) return ''

  const playerBase = import.meta.env.VITE_PLAYER_BASE_URL || DEFAULT_PLAYER_BASE_URL
  const params = new URLSearchParams({
    color: BRAND_COLOR,
    autoPlay: 'true',
  })

  if (mediaType === 'tv') {
    params.set('nextEpisode', autoNext ? 'true' : 'false')
    params.set('episodeSelector', 'true')
  }

  if (Number(startTime) > 0) {
    params.set('startTime', String(Math.floor(startTime)))
  }

  const path = mediaType === 'tv'
    ? `tv/${tmdbId}/${season}/${episode}`
    : `movie/${tmdbId}`

  return `${playerBase}/${path}?${params.toString()}`
}

const PlayerModal = ({
  open,
  onClose,
  mediaType = 'movie',
  tmdbId,
  title,
  season: initialSeason,
  episode: initialEpisode,
  startTime = 0,
  posterPath = '',
  autoNext = true,
  onEpisodeEnded,
  onPlayerEvent,
}) => {
  const dispatch = useDispatch()
  const isAuthenticated = useSelector((state) => state.auth.isAuthenticated)
  const watchProgressEntries = useSelector((state) => state.watchProgress.entries)

  const [season, setSeason] = useState(initialSeason || 1)
  const [episode, setEpisode] = useState(initialEpisode || 1)
  const [lastEvent, setLastEvent] = useState(null)
  const [playerNotFound, setPlayerNotFound] = useState(false)

  const playerWrapperRef = useRef(null)
  const autoAdvanceLockRef = useRef(null)
  const lastEventRef = useRef(null)
  const watchProgressEntriesRef = useRef(watchProgressEntries)
  const lastLocalSyncAtRef = useRef(0)
  const lastBackendSyncAtRef = useRef(0)
  const lastBackendSyncTimeRef = useRef(null)
  const lastBackendSyncKeyRef = useRef(null)

  watchProgressEntriesRef.current = watchProgressEntries

  const continueMeta = useMemo(() => {
    if (!tmdbId) return null
    const isMovie = mediaType !== 'tv'
    return {
      type: isMovie ? 'movie' : 'episode',
      id: Number(tmdbId),
      season,
      episode,
      title: title || '',
      poster_path: posterPath || '',
    }
  }, [tmdbId, mediaType, season, episode, title, posterPath])

  // Snapshot resume time once per opened item/episode so progress updates never reload the iframe
  const resumeTime = useMemo(() => {
    if (!open || !continueMeta) return 0
    const targetKey = buildContinueKey(continueMeta)
    const syncedEntry = (watchProgressEntriesRef.current || []).find(
      (entry) => entry.key === targetKey
    )
    if (syncedEntry) return Number(syncedEntry.time) || 0
    if (!isAuthenticated) {
      const localEntry = getContinueEntry(continueMeta)
      if (localEntry) return Number(localEntry.time) || 0
    }
    return 0
  }, [open, continueMeta, isAuthenticated])

  const persistContinueProgress = useCallback(
    (manualEvent = null, { forceBackend = false, forceLocal = true } = {}) => {
      if (!continueMeta) return
      const eventToUse = manualEvent || lastEventRef.current
      if (!eventToUse) return

      const rawTime = Number(eventToUse.currentTime ?? eventToUse.time ?? eventToUse.current_time)
      const rawDuration = Number(eventToUse.duration ?? eventToUse.totalDuration ?? eventToUse.total_duration)
      if (!Number.isFinite(rawTime) || !Number.isFinite(rawDuration) || rawDuration <= 0) return

      const key = buildContinueKey(continueMeta)
      const now = Date.now()
      const safeTime = Math.max(0, rawTime)
      const safeDuration = Math.max(1, rawDuration)
      const progressPercent = Math.min(100, Math.max(0, (safeTime / safeDuration) * 100))

      const payload = {
        key,
        time: safeTime,
        duration: safeDuration,
        progress_percent: progressPercent,
        title: continueMeta.title,
        poster_path: continueMeta.poster_path,
        type: continueMeta.type,
        media_type: continueMeta.type === 'episode' ? 'tv' : 'movie',
        id: continueMeta.id,
        updatedAt: now,
      }

      if (continueMeta.type === 'episode') {
        payload.season = continueMeta.season
        payload.episode = continueMeta.episode
      }

      const shouldUpdateLocal =
        forceLocal || now - lastLocalSyncAtRef.current >= LOCAL_PROGRESS_THROTTLE_MS

      if (shouldUpdateLocal) {
        lastLocalSyncAtRef.current = now
        dispatch(
          upsertWatchProgressLocal({
            entry: payload,
            persistGuest: !isAuthenticated,
          })
        )
      }

      if (!isAuthenticated) return

      const isSameItem = lastBackendSyncKeyRef.current === key
      const elapsedSinceBackendSync = now - lastBackendSyncAtRef.current
      const timeDelta =
        isSameItem && lastBackendSyncTimeRef.current !== null
          ? Math.abs(safeTime - lastBackendSyncTimeRef.current)
          : Infinity

      const shouldSyncBackend = forceBackend
        ? (!isSameItem || timeDelta >= 1)
        : elapsedSinceBackendSync >= BACKEND_PROGRESS_THROTTLE_MS && (!isSameItem || timeDelta >= 2)

      if (shouldSyncBackend) {
        lastBackendSyncAtRef.current = now
        lastBackendSyncTimeRef.current = safeTime
        lastBackendSyncKeyRef.current = key
        dispatch(syncWatchProgressToBackend(payload))
      }
    },
    [continueMeta, dispatch, isAuthenticated]
  )

  const closePlayer = useCallback(() => {
    persistContinueProgress(null, { forceBackend: true, forceLocal: true })
    onClose()
  }, [persistContinueProgress, onClose])

  // Tam ekran fonksiyonu
  const handleFullscreen = useCallback(() => {
    const el = playerWrapperRef.current
    if (!el || playerNotFound) return

    const isMobile = window.innerWidth <= 768

    if (el.requestFullscreen) el.requestFullscreen()
    else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen()
    else if (el.mozRequestFullScreen) el.mozRequestFullScreen()
    else if (el.msRequestFullscreen) el.msRequestFullscreen()
    else if (isMobile && import.meta.env.DEV) {
      console.warn('PlayerModal: Fullscreen API not supported')
    }
  }, [playerNotFound])

  // Modal açıldığında mümkünse player sarmalayıcıyı tam ekran yap (Android vb.; iOS çoğu zaman yoksayar)
  useEffect(() => {
    if (!open) return
    const timer = setTimeout(() => {
      handleFullscreen()
    }, 400)
    return () => clearTimeout(timer)
  }, [open, tmdbId, handleFullscreen])

  // Arka plan scroll kilidi (özellikle mobil Safari: yalnız overflow yetmez)
  useEffect(() => {
    if (!open) return undefined

    const html = document.documentElement
    const body = document.body
    const scrollY = window.scrollY || window.pageYOffset || 0

    const prev = {
      htmlOverflow: html.style.overflow,
      bodyOverflow: body.style.overflow,
      bodyPosition: body.style.position,
      bodyTop: body.style.top,
      bodyLeft: body.style.left,
      bodyRight: body.style.right,
      bodyWidth: body.style.width,
    }

    html.classList.add('player-open')
    body.classList.add('player-open')
    html.style.overflow = 'hidden'
    body.style.overflow = 'hidden'
    body.style.position = 'fixed'
    body.style.top = `-${scrollY}px`
    body.style.left = '0'
    body.style.right = '0'
    body.style.width = '100%'

    return () => {
      html.classList.remove('player-open')
      body.classList.remove('player-open')
      html.style.overflow = prev.htmlOverflow
      body.style.overflow = prev.bodyOverflow
      body.style.position = prev.bodyPosition
      body.style.top = prev.bodyTop
      body.style.left = prev.bodyLeft
      body.style.right = prev.bodyRight
      body.style.width = prev.bodyWidth
      window.scrollTo(0, scrollY)
    }
  }, [open])

  // Modal açıkken site genelinde (iframe hariç) sağ tık engelle
  // (Çapraz domain (cross-origin) iframe içine tarayıcı güvenliği gereği müdahale edilemez 
  // ancak wrapper ve çevresi korunur)
  useEffect(() => {
    if (!open) return
    const blockContext = (e) => e.preventDefault()
    window.addEventListener('contextmenu', blockContext)

    // Wrapper özelinde de dinleyiciyi ekle
    const el = playerWrapperRef.current
    if (el) el.addEventListener('contextmenu', blockContext)

    return () => {
      window.removeEventListener('contextmenu', blockContext)
      if (el) el.removeEventListener('contextmenu', blockContext)
    }
  }, [open])

  // Tam ekrandan çıkıldığında modal açık kalsın; ilerlemeyi kaydet
  useEffect(() => {
    if (!open) return

    const onFullscreenChange = () => {
      if (!document.fullscreenElement) {
        persistContinueProgress(null, { forceBackend: true, forceLocal: true })
      }
    }

    document.addEventListener('fullscreenchange', onFullscreenChange)
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange)
  }, [open, persistContinueProgress])

  useEffect(() => {
    if (!open) return undefined

    const allowedOrigins = getAllowedPlayerOrigins()
    const currentEpisodeKey = `${tmdbId}-${season}-${episode}`

    const handleMessage = (event) => {
      if (!allowedOrigins.has(event.origin)) return
      if (typeof event.data !== 'string' && typeof event.data !== 'object') return

      try {
        const payload = typeof event.data === 'string' ? JSON.parse(event.data) : event.data

        // Vidking Eventleri
        if (payload?.type === 'PLAYER_EVENT') {
          const eventData = payload.data
          lastEventRef.current = eventData
          setLastEvent(eventData)

          if (!isAuthenticated) {
            try {
              localStorage.setItem(`player-progress-${tmdbId}`, JSON.stringify(eventData))
            } catch {
              // Storage quota or private mode error
            }
          }

          if (typeof onPlayerEvent === 'function') {
            onPlayerEvent(eventData)
          }

          if (eventData) {
            const eventName = String(eventData.event || '').toLowerCase()
            const progress = Number(eventData.progress || 0)
            const rawTime = Number(eventData.currentTime ?? eventData.time ?? eventData.current_time)
            const rawDuration = Number(
              eventData.duration ?? eventData.totalDuration ?? eventData.total_duration
            )
            const isPaused = eventName.includes('pause')
            const hasEnded =
              eventName.includes('ended') ||
              progress >= 99.9 ||
              (Number.isFinite(rawTime) &&
                Number.isFinite(rawDuration) &&
                rawDuration > 0 &&
                rawTime / rawDuration >= 0.999)

            if (isPaused || hasEnded) {
              persistContinueProgress(eventData, { forceBackend: true, forceLocal: true })
            } else {
              persistContinueProgress(eventData, { forceBackend: false, forceLocal: false })
            }

            if (mediaType === 'tv' && autoNext && typeof onEpisodeEnded === 'function') {
              if (hasEnded && autoAdvanceLockRef.current !== currentEpisodeKey) {
                autoAdvanceLockRef.current = currentEpisodeKey
                onEpisodeEnded()
              }
            }
          }
        }
      } catch {
        // yoksay
      }
    }

    window.addEventListener('message', handleMessage)
    return () => window.removeEventListener('message', handleMessage)
  }, [open, tmdbId, mediaType, season, episode, autoNext, onEpisodeEnded, onPlayerEvent, persistContinueProgress, isAuthenticated])

  useEffect(() => {
    if (!open) return
    if (initialSeason) setSeason(initialSeason)
    if (initialEpisode) setEpisode(initialEpisode)
    lastEventRef.current = null
    setLastEvent(null)
    autoAdvanceLockRef.current = null
    lastLocalSyncAtRef.current = 0
    lastBackendSyncAtRef.current = Date.now()
    lastBackendSyncTimeRef.current = null
    lastBackendSyncKeyRef.current = null
  }, [open, tmdbId, mediaType, initialSeason, initialEpisode])

  const src = useMemo(
    () => buildPlayerSrc({
      mediaType,
      tmdbId,
      season,
      episode,
      startTime: startTime || resumeTime,
      autoNext,
    }),
    [mediaType, tmdbId, season, episode, startTime, resumeTime, autoNext]
  )

  useEffect(() => {
    if (!open) return
    setPlayerNotFound(false)
  }, [open, src])

  if (!open) return null

  return (
    <div className='player-modal'>
      <div className='player-modal__backdrop' onClick={closePlayer} />
      <div className='player-modal__body'>
        <button type='button' className='player-modal__close-fab' onClick={closePlayer} aria-label='Kapat'>
          ×
        </button>

        <div
          ref={playerWrapperRef}
          className='player-wrapper'
        >

          {playerNotFound ? (
            <div className="player-not-found">
              <MdMovieFilter size={64} />
              <h3>İçerik Bulunamadı</h3>
              <p>Bu içerik şu an mevcut değil, yakında eklenecek.</p>
            </div>
          ) : (
            <iframe
              title='Media Player'
              src={src}
              width='100%'
              height='100%'
              allow='autoplay; fullscreen; encrypted-media; picture-in-picture'
              frameBorder='0'
              allowFullScreen
              referrerPolicy='strict-origin-when-cross-origin'
              onError={() => setPlayerNotFound(true)}
            />
          )}
        </div>

        {import.meta.env.DEV && lastEvent && (
          <div className='player-modal__event'>
            <p>
              Son olay: <strong>{lastEvent.event}</strong> • İlerleme: % {lastEvent.progress?.toFixed?.(1)}
            </p>
          </div>
        )}
      </div>
    </div>
  )
}

export default PlayerModal


