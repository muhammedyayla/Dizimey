import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import {
  MdAdd,
  MdArrowBack,
  MdChat,
  MdClose,
  MdContentCopy,
  MdDelete,
  MdDragIndicator,
  MdForward10,
  MdGroups,
  MdLock,
  MdLockOpen,
  MdPause,
  MdPeople,
  MdPlayArrow,
  MdPoll,
  MdQueueMusic,
  MdRefresh,
  MdReplay10,
  MdSearch,
  MdSend,
  MdSwapHoriz,
  MdSync,
  MdTheaters,
} from 'react-icons/md'
import { FaCrown } from 'react-icons/fa6'
import { buildTmdbImageUrl, TMDB_IMG_SIZES } from '../../constants/api'
import { WATCH_TOGETHER } from '../../constants/path'
import { fetchTmdbListWithOriginalPosters } from '../../services/tmdbService'
import { pushToast } from '../../redux/slices/uiSlice'
import useTranslation from '../../hooks/useTranslation'
import {
  closeRoomApi,
  createRoom,
  fetchRoomState,
  getOrCreateClientId,
  getSavedRoomToken,
  joinRoom,
  leaveRoomApi,
  listRooms,
  sendRoomMessage,
  subscribeLocalRoomChannel,
  updateRoomPlayback,
} from '../../services/watchTogetherApi'
import './WatchTogether.css'

const DEFAULT_PLAYER_BASE_URL = 'https://player.vidgold.net/embed'
const DEFAULT_PLAYER_ORIGIN = 'https://player.vidgold.net'
const REACTION_EMOJIS = ['🔥', '😂', '😱', '😭', '❤️', '👏', '🍿']
const VALID_PLAYER_EVENTS = new Set(['play', 'pause', 'seeked', 'timeupdate', 'ended'])

const getPlayerBaseUrl = () => {
  const configured = import.meta.env.VITE_PLAYER_BASE_URL
  const raw =
    typeof configured === 'string' && configured.trim()
      ? configured.trim()
      : DEFAULT_PLAYER_BASE_URL
  return raw.replace(/\/+$/, '')
}

const getAllowedPlayerOrigins = () => {
  const origins = new Set([DEFAULT_PLAYER_ORIGIN])
  const configured = import.meta.env.VITE_PLAYER_BASE_URL
  if (typeof configured === 'string' && configured.trim()) {
    try {
      origins.add(new URL(configured.trim()).origin)
    } catch {
      // keep default
    }
  }
  return origins
}

const getPlayerTargetOrigin = () => {
  try {
    return new URL(getPlayerBaseUrl()).origin
  } catch {
    return DEFAULT_PLAYER_ORIGIN
  }
}

const buildVidGoldRoomSrc = ({ mediaType, tmdbId, season = 1, episode = 1 }) => {
  if (!tmdbId) return ''
  const baseUrl = getPlayerBaseUrl()
  const params = new URLSearchParams({
    autoplay: 'true',
    primarycolor: 'e50914',
    secondarycolor: '161822',
    iconcolor: 'f5f6f8',
  })
  if (mediaType === 'tv') {
    params.set('autonext', 'false')
    params.set('showNextEpisode', 'false')
  }
  const path = mediaType === 'tv' ? `tv/${tmdbId}/${season}/${episode}` : `movie/${tmdbId}`
  return `${baseUrl}/${path}?${params.toString()}`
}

const formatClock = (seconds) => {
  const total = Math.max(0, Math.floor(Number(seconds) || 0))
  const hrs = Math.floor(total / 3600)
  const mins = Math.floor((total % 3600) / 60)
  const secs = total % 60
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

const computeLiveRoomTime = (room, serverOffsetMs = 0) => {
  if (!room) return 0
  const baseTime = Number(room.playbackTime) || 0
  if (room.playbackState !== 'playing') return baseTime
  const updatedMs = room.playbackUpdatedAt ? new Date(room.playbackUpdatedAt).getTime() : Date.now()
  const nowServerMs = Date.now() + serverOffsetMs
  const elapsedSec = Math.max(0, (nowServerMs - updatedMs) / 1000)
  return baseTime + elapsedSec
}

const WatchTogether = () => {
  const { roomCode } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const dispatch = useDispatch()
  const { tmdbLang, t } = useTranslation()
  const authUser = useSelector((state) => state.auth.user)

  // Shared Lobby Hub State
  const [hubTab, setHubTab] = useState('create')
  const [syncMode, setSyncMode] = useState('cloud')
  const [publicRooms, setPublicRooms] = useState([])
  const [loadingRooms, setLoadingRooms] = useState(true)

  // Create Lobby Form State
  const [roomName, setRoomName] = useState('')
  const [nickname, setNickname] = useState(authUser?.username || '')
  const [usePassword, setUsePassword] = useState(false)
  const [roomPassword, setRoomPassword] = useState('')
  const [isPrivate, setIsPrivate] = useState(false)
  const [selectedMedia, setSelectedMedia] = useState(null)
  const [selectedSeason, setSelectedSeason] = useState(1)
  const [selectedEpisode, setSelectedEpisode] = useState(1)
  const [mediaQuery, setMediaQuery] = useState('')
  const [mediaResults, setMediaResults] = useState([])
  const [searchingMedia, setSearchingMedia] = useState(false)
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  // Join Lobby State
  const [joinCode, setJoinCode] = useState('')
  const [joinPassword, setJoinPassword] = useState('')
  const [passwordModalRoom, setPasswordModalRoom] = useState(null)
  const [modalPassword, setModalPassword] = useState('')
  const [modalError, setModalError] = useState('')

  // Active Cinema Room State
  const [room, setRoom] = useState(null)
  const [roomToken, setRoomToken] = useState(null)
  const [participant, setParticipant] = useState(null)
  const [participants, setParticipants] = useState([])
  const [messages, setMessages] = useState([])
  const [sidebarTab, setSidebarTab] = useState('chat')
  const [chatInput, setChatInput] = useState('')
  const [cinemaMode, setCinemaMode] = useState(false)
  const [showSwitchModal, setShowSwitchModal] = useState(false)
  const [switchQuery, setSwitchQuery] = useState('')
  const [switchResults, setSwitchResults] = useState([])

  // Queue Search + Drag Reorder State
  const [queueQuery, setQueueQuery] = useState('')
  const [queueResults, setQueueResults] = useState([])
  const [queueDragIdx, setQueueDragIdx] = useState(null)
  const [queueDragOverIdx, setQueueDragOverIdx] = useState(null)

  // Live Poll Composer State
  const [showPollForm, setShowPollForm] = useState(false)
  const [pollQuestion, setPollQuestion] = useState('')
  const [pollOptions, setPollOptions] = useState(['', ''])

  // Floating Reactions + Live Clock
  const [floatingReactions, setFloatingReactions] = useState([])
  const [displayClock, setDisplayClock] = useState(0)
  const [copiedCode, setCopiedCode] = useState(false)

  // Refs for sync accuracy
  const iframeRef = useRef(null)
  const chatEndRef = useRef(null)
  const lastMessageIdRef = useRef(0)
  const serverOffsetMsRef = useRef(0)
  const localPlayerTimeRef = useRef(0)
  const lastHostBroadcastAtRef = useRef(0)
  const lastGuestSeekAtRef = useRef(0)
  const initialGuestSeekDoneRef = useRef(null)
  const roomRef = useRef(null)
  const participantRef = useRef(null)
  const seenReactionIdsRef = useRef(new Set())

  roomRef.current = room
  participantRef.current = participant

  // Keep nickname synced with logged-in user
  useEffect(() => {
    if (authUser?.username && !nickname) {
      setNickname(authUser.username)
    }
  }, [authUser?.username, nickname])

  // Accept pre-selected media from Drag-to-Dock / Hero / Detail pages
  useEffect(() => {
    const preset = location.state?.presetMedia
    if (preset?.tmdbId || preset?.id) {
      setSelectedMedia({
        tmdbId: Number(preset.tmdbId || preset.id),
        mediaType: preset.mediaType === 'tv' ? 'tv' : 'movie',
        title: preset.title || '',
        posterPath: preset.posterPath || '',
        backdropPath: preset.backdropPath || '',
        originalLanguage: preset.originalLanguage || '',
      })
      if (!roomName && preset.title) {
        setRoomName(`${preset.title} • Cinema`)
      }
      setHubTab('create')
    }
  }, [location.state, roomName])

  // Load public lobbies on hub
  const refreshLobbies = useCallback(async () => {
    setLoadingRooms(true)
    try {
      const res = await listRooms()
      setSyncMode(res.mode)
      setPublicRooms(res.rooms || [])
    } catch {
      setPublicRooms([])
    } finally {
      setLoadingRooms(false)
    }
  }, [])

  useEffect(() => {
    if (!roomCode) {
      refreshLobbies()
      const unsub = subscribeLocalRoomChannel(refreshLobbies)
      return unsub
    }
    return undefined
  }, [roomCode, refreshLobbies])

  // Reusable TMDB Search helper (with original-language posters!)
  const searchTmdbMedia = useCallback(
    async (q, setter, setBusy) => {
      if (!q.trim()) {
        setter([])
        return
      }
      if (setBusy) setBusy(true)
      try {
        const data = await fetchTmdbListWithOriginalPosters('https://api.themoviedb.org/3/search/multi', {
          tmdbLang,
          params: { query: q.trim(), include_adult: false, page: 1 },
        })
        const filtered = (data.results || [])
          .filter((item) => item.media_type === 'movie' || item.media_type === 'tv')
          .slice(0, 8)
        setter(filtered)
      } catch {
        setter([])
      } finally {
        if (setBusy) setBusy(false)
      }
    },
    [tmdbLang]
  )

  useEffect(() => {
    const timer = setTimeout(() => {
      searchTmdbMedia(mediaQuery, setMediaResults, setSearchingMedia)
    }, 280)
    return () => clearTimeout(timer)
  }, [mediaQuery, searchTmdbMedia])

  useEffect(() => {
    const timer = setTimeout(() => {
      searchTmdbMedia(queueQuery, setQueueResults)
    }, 280)
    return () => clearTimeout(timer)
  }, [queueQuery, searchTmdbMedia])

  useEffect(() => {
    const timer = setTimeout(() => {
      searchTmdbMedia(switchQuery, setSwitchResults)
    }, 280)
    return () => clearTimeout(timer)
  }, [switchQuery, searchTmdbMedia])

  // Spawn floating emoji reaction (positioned strictly above right chat column — never over video!)
  const spawnReaction = useCallback((emoji, senderName) => {
    const id = `rx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
    const leftOffset = 10 + Math.random() * 72
    setFloatingReactions((prev) => [...prev.slice(-14), { id, emoji, senderName, leftOffset }])
    setTimeout(() => {
      setFloatingReactions((prev) => prev.filter((item) => item.id !== id))
    }, 2300)
  }, [])

  // Merge incoming messages & updated polls cleanly
  const applyStateSnapshot = useCallback(
    (snapshot) => {
      if (!snapshot?.room) return
      if (snapshot.serverNow) {
        serverOffsetMsRef.current = new Date(snapshot.serverNow).getTime() - Date.now()
      }
      setSyncMode(snapshot.mode || 'cloud')
      setRoom(snapshot.room)
      if (Array.isArray(snapshot.participants)) {
        setParticipants(snapshot.participants)
      }

      const incoming = Array.isArray(snapshot.messages) ? snapshot.messages : []
      const latestPolls = Array.isArray(snapshot.polls) ? snapshot.polls : []

      if (incoming.length > 0) {
        incoming.forEach((m) => {
          if (m.id > lastMessageIdRef.current) lastMessageIdRef.current = m.id
          if (m.type === 'reaction' && !seenReactionIdsRef.current.has(m.id)) {
            seenReactionIdsRef.current.add(m.id)
            spawnReaction(m.content, m.senderName)
          }
        })
      }

      if (incoming.length > 0 || latestPolls.length > 0) {
        setMessages((prev) => {
          const map = new Map(prev.map((m) => [m.id, m]))
          incoming.forEach((m) => map.set(m.id, m))
          latestPolls.forEach((p) => {
            if (map.has(p.id)) map.set(p.id, p)
          })
          return Array.from(map.values()).sort((a, b) => a.id - b.id).slice(-140)
        })
      }
    },
    [spawnReaction]
  )

  // Enter room via direct URL (/watch-together/:roomCode)
  const enterRoomByCode = useCallback(
    async (code, passwordAttempt = '') => {
      const normalized = String(code || '').trim().toUpperCase()
      if (!normalized) return
      const existingToken = getSavedRoomToken(normalized)

      try {
        if (existingToken) {
          const state = await fetchRoomState(normalized, { afterMessageId: 0, roomToken: existingToken })
          setRoomToken(existingToken)
          const clientId = getOrCreateClientId()
          const myKey = authUser?.sessionId || clientId
          const me = (state.participants || []).find(
            (p) => p.participantKey === myKey || p.participantKey === clientId
          )
          setParticipant(
            me || {
              participantKey: myKey,
              username: nickname || authUser?.username || 'Host',
              isHost: state.room.hostUsername === (authUser?.username || nickname),
            }
          )
          lastMessageIdRef.current = 0
          setMessages([])
          applyStateSnapshot(state)
          setPasswordModalRoom(null)
          return
        }

        const joined = await joinRoom(normalized, {
          password: passwordAttempt,
          username: nickname || authUser?.username || '',
        })
        setSyncMode(joined.mode)
        setRoomToken(joined.roomToken)
        setParticipant(joined.participant)
        lastMessageIdRef.current = 0
        setMessages([])
        const state = await fetchRoomState(normalized, {
          afterMessageId: 0,
          roomToken: joined.roomToken,
          modeHint: joined.mode,
        })
        applyStateSnapshot(state)
        setPasswordModalRoom(null)
        setModalPassword('')
        setModalError('')
      } catch (err) {
        if (err?.response?.status === 401 && err?.response?.data?.passwordRequired) {
          setPasswordModalRoom({
            code: normalized,
            name: err.response.data.roomName || normalized,
          })
          if (passwordAttempt) {
            setModalError(t('wt.wrongPassword'))
          }
          return
        }
        dispatch(
          pushToast({
            message: err?.response?.data?.message || t('wt.roomNotFound'),
            tone: 'error',
          })
        )
        navigate(WATCH_TOGETHER, { replace: true })
      }
    },
    [authUser?.sessionId, authUser?.username, nickname, applyStateSnapshot, dispatch, navigate, t]
  )

  useEffect(() => {
    if (roomCode && (!room || room.code !== roomCode.toUpperCase())) {
      enterRoomByCode(roomCode)
    }
    if (!roomCode) {
      setRoom(null)
      setMessages([])
      setParticipants([])
      lastMessageIdRef.current = 0
    }
  }, [roomCode, room, enterRoomByCode])

  // Real-time Polling Loop (1.8s adaptive interval + instant BroadcastChannel in local mode)
  useEffect(() => {
    if (!room?.code || !roomToken) return undefined

    let cancelled = false
    const poll = async () => {
      try {
        const snapshot = await fetchRoomState(room.code, {
          afterMessageId: lastMessageIdRef.current,
          roomToken,
          modeHint: syncMode,
        })
        if (!cancelled) {
          applyStateSnapshot(snapshot)
        }
      } catch {
        // Transient network hiccup — next tick retries cleanly
      }
    }

    const timer = setInterval(poll, 1800)
    const unsubLocal = syncMode === 'local' ? subscribeLocalRoomChannel(poll) : () => {}

    return () => {
      cancelled = true
      clearInterval(timer)
      unsubLocal()
    }
  }, [room?.code, roomToken, syncMode, applyStateSnapshot])

  // Live synced clock display
  useEffect(() => {
    if (!room) return undefined
    const tick = () => setDisplayClock(computeLiveRoomTime(room, serverOffsetMsRef.current))
    tick()
    const timer = setInterval(tick, 1000)
    return () => clearInterval(timer)
  }, [room])

  // Auto-scroll chat to bottom
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages.length, sidebarTab])

  const isHost = Boolean(participant?.isHost)

  // Send SET_TIME / PAUSE / PLAY commands to VidGold iframe safely
  const postToPlayer = useCallback((payload) => {
    const win = iframeRef.current?.contentWindow
    if (!win) return
    try {
      win.postMessage(payload, getPlayerTargetOrigin())
    } catch {
      // Ignore cross-origin post error
    }
  }, [])

  // Host broadcast helper
  const hostSyncAction = useCallback(
    async (updates) => {
      const currentRoom = roomRef.current
      if (!currentRoom || !participantRef.current?.isHost) return
      try {
        const res = await updateRoomPlayback(currentRoom.code, updates, {
          roomToken,
          modeHint: syncMode,
        })
        if (res?.room) {
          if (res.serverNow) {
            serverOffsetMsRef.current = new Date(res.serverNow).getTime() - Date.now()
          }
          setRoom(res.room)
        }
      } catch {
        // Ignore transient sync error
      }
    },
    [roomToken, syncMode]
  )

  // Listen to VidGold PLAYER_EVENT messages from iframe
  useEffect(() => {
    if (!room?.code) return undefined
    const allowedOrigins = getAllowedPlayerOrigins()

    const handleMessage = (event) => {
      if (!allowedOrigins.has(event.origin)) return
      if (typeof event.data !== 'string' && (typeof event.data !== 'object' || event.data === null)) return

      try {
        const msg = typeof event.data === 'string' ? JSON.parse(event.data) : event.data
        if (msg?.type !== 'PLAYER_EVENT' || !msg.data || typeof msg.data !== 'object') return

        const eventName = String(msg.data.event || '').toLowerCase()
        if (!VALID_PLAYER_EVENTS.has(eventName)) return

        const currentTime = Number(msg.data.currentTime)
        if (!Number.isFinite(currentTime)) return
        localPlayerTimeRef.current = currentTime

        const currentRoom = roomRef.current
        const me = participantRef.current
        if (!currentRoom) return

        // HOST: broadcast play/pause/seeked/periodic timeupdate to every participant
        if (me?.isHost) {
          const now = Date.now()
          if (eventName === 'pause') {
            lastHostBroadcastAtRef.current = now
            hostSyncAction({
              playbackState: 'paused',
              playbackTime: currentTime,
              announce: `⏸ ${me.username} • ${formatClock(currentTime)}`,
            })
          } else if (eventName === 'play') {
            lastHostBroadcastAtRef.current = now
            hostSyncAction({
              playbackState: 'playing',
              playbackTime: currentTime,
            })
          } else if (eventName === 'seeked') {
            lastHostBroadcastAtRef.current = now
            hostSyncAction({
              playbackState: currentRoom.playbackState || 'playing',
              playbackTime: currentTime,
            })
          } else if (eventName === 'timeupdate' && now - lastHostBroadcastAtRef.current >= 5000) {
            lastHostBroadcastAtRef.current = now
            hostSyncAction({
              playbackState: 'playing',
              playbackTime: currentTime,
            })
          }
          return
        }

        // GUEST: synchronize playback position to host automatically
        const mediaKey = `${currentRoom.tmdbId}-${currentRoom.seasonNumber}-${currentRoom.episodeNumber}-${currentRoom.playbackUpdatedAt}`
        const expectedTime = computeLiveRoomTime(currentRoom, serverOffsetMsRef.current)

        if (currentRoom.playbackState === 'playing') {
          const needsInitialSeek =
            expectedTime > 2 && initialGuestSeekDoneRef.current !== mediaKey && (eventName === 'play' || eventName === 'timeupdate')
          const drift = Math.abs(currentTime - expectedTime)
          const now = Date.now()

          if (needsInitialSeek || (drift > 4 && now - lastGuestSeekAtRef.current > 4500)) {
            initialGuestSeekDoneRef.current = mediaKey
            lastGuestSeekAtRef.current = now
            postToPlayer({ type: 'SET_TIME', time: Math.floor(expectedTime) })
          }
        }
      } catch {
        // Ignore malformed message
      }
    }

    window.addEventListener('message', handleMessage)
    return () => window.removeEventListener('message', handleMessage)
  }, [room?.code, hostSyncAction, postToPlayer])

  // When room playback switches to playing on guest, nudge SET_TIME
  useEffect(() => {
    if (!room || isHost) return
    if (room.playbackState === 'paused') {
      postToPlayer({ type: 'PAUSE' })
    } else if (room.playbackState === 'playing') {
      const expected = computeLiveRoomTime(room, serverOffsetMsRef.current)
      if (expected > 2) {
        const timer = setTimeout(() => {
          postToPlayer({ type: 'SET_TIME', time: Math.floor(expected) })
        }, 1200)
        return () => clearTimeout(timer)
      }
    }
    return undefined
  }, [room, isHost, postToPlayer])

  // Create Lobby Submit
  const handleCreateLobby = async (e) => {
    e.preventDefault()
    setFormError('')

    if (!roomName.trim()) {
      setFormError(t('wt.needRoomNameError'))
      return
    }
    if (!selectedMedia?.tmdbId) {
      setFormError(t('wt.needMediaError'))
      return
    }

    setSubmitting(true)
    try {
      const created = await createRoom({
        name: roomName.trim(),
        password: usePassword ? roomPassword.trim() : '',
        isPrivate,
        tmdbId: selectedMedia.tmdbId,
        mediaType: selectedMedia.mediaType,
        title: selectedMedia.title,
        posterPath: selectedMedia.posterPath,
        backdropPath: selectedMedia.backdropPath,
        originalLanguage: selectedMedia.originalLanguage,
        seasonNumber: selectedSeason,
        episodeNumber: selectedEpisode,
        username: nickname.trim() || authUser?.username || 'Host',
      })
      setSyncMode(created.mode)
      setRoomToken(created.roomToken)
      setParticipant(created.participant)
      setRoom(created.room)
      lastMessageIdRef.current = 0
      setMessages([])
      navigate(`${WATCH_TOGETHER}/${created.room.code}`)
    } catch (err) {
      setFormError(err?.response?.data?.message || t('auth.genericError'))
    } finally {
      setSubmitting(false)
    }
  }

  // Join by Code Submit
  const handleJoinByCode = async (e) => {
    e.preventDefault()
    setFormError('')
    const code = joinCode.trim().toUpperCase()
    if (!code) {
      setFormError(t('wt.needCodeError'))
      return
    }
    setSubmitting(true)
    try {
      const joined = await joinRoom(code, {
        password: joinPassword,
        username: nickname.trim() || authUser?.username || '',
      })
      setSyncMode(joined.mode)
      setRoomToken(joined.roomToken)
      setParticipant(joined.participant)
      setRoom(joined.room)
      navigate(`${WATCH_TOGETHER}/${joined.room.code}`)
    } catch (err) {
      setFormError(err?.response?.data?.message || t('wt.roomNotFound'))
    } finally {
      setSubmitting(false)
    }
  }

  // Submit password prompt modal
  const handlePasswordModalSubmit = async (e) => {
    e.preventDefault()
    setModalError('')
    if (!passwordModalRoom?.code) return
    await enterRoomByCode(passwordModalRoom.code, modalPassword)
  }

  // Send Chat Message
  const handleSendChat = async (e) => {
    e.preventDefault()
    if (!chatInput.trim() || !room?.code) return
    const text = chatInput.trim()
    setChatInput('')
    try {
      const res = await sendRoomMessage(
        room.code,
        { type: 'chat', content: text },
        { roomToken, modeHint: syncMode, participant }
      )
      if (res?.message) {
        if (res.message.id > lastMessageIdRef.current) lastMessageIdRef.current = res.message.id
        setMessages((prev) => [...prev, res.message])
      }
    } catch {
      // ignore
    }
  }

  // Send Live Reaction
  const handleSendReaction = async (emoji) => {
    if (!room?.code) return
    try {
      const res = await sendRoomMessage(
        room.code,
        { type: 'reaction', content: emoji },
        { roomToken, modeHint: syncMode, participant }
      )
      if (res?.message) {
        seenReactionIdsRef.current.add(res.message.id)
        if (res.message.id > lastMessageIdRef.current) lastMessageIdRef.current = res.message.id
      }
      spawnReaction(emoji, participant?.username || 'You')
    } catch {
      // ignore
    }
  }

  // Create Poll
  const handleCreatePoll = async (e) => {
    e.preventDefault()
    const cleanOpts = pollOptions.map((o) => o.trim()).filter(Boolean)
    if (!pollQuestion.trim() || cleanOpts.length < 2 || !room?.code) return
    try {
      const res = await sendRoomMessage(
        room.code,
        { type: 'poll', pollQuestion: pollQuestion.trim(), pollOptions: cleanOpts },
        { roomToken, modeHint: syncMode, participant }
      )
      if (res?.message) {
        if (res.message.id > lastMessageIdRef.current) lastMessageIdRef.current = res.message.id
        setMessages((prev) => [...prev, res.message])
      }
      setPollQuestion('')
      setPollOptions(['', ''])
      setShowPollForm(false)
    } catch {
      // ignore
    }
  }

  // Vote on Poll
  const handleVotePoll = async (pollId, optionIndex) => {
    if (!room?.code) return
    try {
      const res = await sendRoomMessage(
        room.code,
        { type: 'poll_vote', pollId, optionIndex },
        { roomToken, modeHint: syncMode, participant }
      )
      if (res?.message) {
        setMessages((prev) => prev.map((m) => (m.id === pollId ? res.message : m)))
      }
    } catch {
      // ignore
    }
  }

  // Host Control Bar Actions
  const handleHostPlay = () => {
    const tNow = localPlayerTimeRef.current || displayClock
    postToPlayer({ type: 'PLAY' })
    hostSyncAction({
      playbackState: 'playing',
      playbackTime: tNow,
      announce: `▶ ${participant?.username || 'Host'} • ${formatClock(tNow)}`,
    })
  }

  const handleHostPause = () => {
    const tNow = localPlayerTimeRef.current || displayClock
    postToPlayer({ type: 'PAUSE' })
    hostSyncAction({
      playbackState: 'paused',
      playbackTime: tNow,
      announce: `⏸ ${participant?.username || 'Host'} • ${formatClock(tNow)}`,
    })
  }

  const handleHostSeekDelta = (deltaSec) => {
    const nextTime = Math.max(0, (localPlayerTimeRef.current || displayClock) + deltaSec)
    localPlayerTimeRef.current = nextTime
    postToPlayer({ type: 'SET_TIME', time: Math.floor(nextTime) })
    hostSyncAction({
      playbackState: room?.playbackState || 'playing',
      playbackTime: nextTime,
    })
  }

  const handleGuestManualSync = () => {
    if (!room) return
    const expected = computeLiveRoomTime(room, serverOffsetMsRef.current)
    postToPlayer({ type: 'SET_TIME', time: Math.floor(expected) })
    dispatch(pushToast({ message: t('toast.synced'), tone: 'success' }))
  }

  // Host Switch Active Movie / Series
  const handleSwitchMedia = (item) => {
    const mType = item.media_type === 'tv' ? 'tv' : 'movie'
    const title = item.title || item.name || item.original_title || item.original_name
    localPlayerTimeRef.current = 0
    hostSyncAction({
      tmdbId: item.id,
      mediaType: mType,
      title,
      posterPath: item.poster_path || null,
      backdropPath: item.backdrop_path || null,
      originalLanguage: item.original_language || null,
      seasonNumber: 1,
      episodeNumber: 1,
      playbackState: 'playing',
      playbackTime: 0,
      announce: `🎬 ${title}`,
    })
    setShowSwitchModal(false)
    setSwitchQuery('')
    setSwitchResults([])
  }

  // Queue Add / Play / Remove / Drag-and-Drop Reorder
  const handleAddToQueue = (item) => {
    if (!isHost || !room) return
    const mType = item.media_type === 'tv' ? 'tv' : 'movie'
    const nextQueue = [
      ...(room.queue || []),
      {
        uid: `${mType}-${item.id}-${Date.now()}`,
        tmdbId: item.id,
        mediaType: mType,
        title: item.title || item.name || item.original_title || item.original_name,
        posterPath: item.poster_path || null,
        backdropPath: item.backdrop_path || null,
        originalLanguage: item.original_language || null,
        season: 1,
        episode: 1,
      },
    ]
    hostSyncAction({ queue: nextQueue })
    setQueueQuery('')
    setQueueResults([])
  }

  const handlePlayFromQueue = (queueItem) => {
    if (!isHost || !room) return
    const remaining = (room.queue || []).filter((q) => q.uid !== queueItem.uid)
    localPlayerTimeRef.current = 0
    hostSyncAction({
      tmdbId: queueItem.tmdbId,
      mediaType: queueItem.mediaType,
      title: queueItem.title,
      posterPath: queueItem.posterPath || null,
      backdropPath: queueItem.backdropPath || null,
      originalLanguage: queueItem.originalLanguage || null,
      seasonNumber: queueItem.season || 1,
      episodeNumber: queueItem.episode || 1,
      playbackState: 'playing',
      playbackTime: 0,
      queue: remaining,
      announce: `🎬 ${queueItem.title}`,
    })
  }

  const handleRemoveFromQueue = (uid) => {
    if (!isHost || !room) return
    hostSyncAction({ queue: (room.queue || []).filter((q) => q.uid !== uid) })
  }

  const handleQueueDrop = (targetIdx) => {
    if (!isHost || !room || queueDragIdx === null || queueDragIdx === targetIdx) {
      setQueueDragIdx(null)
      setQueueDragOverIdx(null)
      return
    }
    const next = [...(room.queue || [])]
    const [moved] = next.splice(queueDragIdx, 1)
    next.splice(targetIdx, 0, moved)
    hostSyncAction({ queue: next })
    setQueueDragIdx(null)
    setQueueDragOverIdx(null)
  }

  const handleCopyInvite = async () => {
    if (!room?.code) return
    const inviteUrl = `${window.location.origin}${window.location.pathname}#${WATCH_TOGETHER}/${room.code}`
    try {
      await navigator.clipboard.writeText(inviteUrl)
      setCopiedCode(true)
      dispatch(pushToast({ message: t('toast.linkCopied'), tone: 'success' }))
      setTimeout(() => setCopiedCode(false), 2000)
    } catch {
      // Fallback ignored
    }
  }

  const handleLeaveRoom = async () => {
    if (room?.code) {
      await leaveRoomApi(room.code, { roomToken, modeHint: syncMode })
    }
    setRoom(null)
    setRoomToken(null)
    navigate(WATCH_TOGETHER)
  }

  const handleCloseRoom = async () => {
    if (room?.code && isHost) {
      await closeRoomApi(room.code, { roomToken, modeHint: syncMode })
    }
    setRoom(null)
    setRoomToken(null)
    navigate(WATCH_TOGETHER)
  }

  const playerSrc = useMemo(() => {
    if (!room?.tmdbId) return ''
    return buildVidGoldRoomSrc({
      mediaType: room.mediaType,
      tmdbId: room.tmdbId,
      season: room.seasonNumber || 1,
      episode: room.episodeNumber || 1,
    })
  }, [room?.mediaType, room?.tmdbId, room?.seasonNumber, room?.episodeNumber])

  // ============================================================================
  // RENDER: ACTIVE WATCH TOGETHER ROOM
  // ============================================================================
  if (roomCode && room) {
    const guestPausedGate = !isHost && room.playbackState === 'paused'
    const backdropUrl = buildTmdbImageUrl(room.backdropPath || room.posterPath, TMDB_IMG_SIZES.backdrop)
    const visibleChatMessages = messages.filter((m) => m.type !== 'reaction')

    return (
      <div className={`wt-room ${cinemaMode ? 'wt-room--cinema' : ''}`}>
        {/* Top Room Toolbar (strictly above the player) */}
        <div className='wt-room__topbar'>
          <div className='wt-room__topbar-left'>
            <button type='button' className='wt-icon-pill' onClick={handleLeaveRoom} title={t('wt.leaveRoom')}>
              <MdArrowBack />
              <span>{t('wt.leaveRoom')}</span>
            </button>

            <div className='wt-room__title-group'>
              <div className='wt-room__name-row'>
                <h1>{room.name}</h1>
                {room.hasPassword && (
                  <span className='wt-tag wt-tag--lock'>
                    <MdLock /> {t('wt.locked')}
                  </span>
                )}
                <span className='wt-tag wt-tag--code'>{room.code}</span>
              </div>
              <p className='wt-room__now-playing'>
                {room.title}
                {room.mediaType === 'tv' ? ` • S${room.seasonNumber}E${room.episodeNumber}` : ''}
                {' • '}
                {room.playbackState === 'playing'
                  ? t('wt.playingAt', { time: formatClock(displayClock) })
                  : t('wt.pausedAt', { time: formatClock(displayClock) })}
              </p>
            </div>
          </div>

          <div className='wt-room__topbar-right'>
            <button type='button' className='wt-icon-pill' onClick={handleCopyInvite}>
              <MdContentCopy />
              <span>{copiedCode ? t('wt.copied') : t('wt.copyInvite')}</span>
            </button>

            <button
              type='button'
              className={`wt-icon-pill ${cinemaMode ? 'is-active' : ''}`}
              onClick={() => setCinemaMode((prev) => !prev)}
            >
              <MdTheaters />
              <span>{t('wt.cinemaMode')}</span>
            </button>

            {isHost && (
              <>
                <button
                  type='button'
                  className='wt-icon-pill'
                  onClick={() => setShowSwitchModal(true)}
                >
                  <MdSwapHoriz />
                  <span>{t('wt.changeMedia')}</span>
                </button>
                <button
                  type='button'
                  className='wt-icon-pill wt-icon-pill--danger'
                  onClick={handleCloseRoom}
                >
                  <MdClose />
                  <span>{t('wt.closeRoom')}</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Sync mode strip */}
        <div className={`wt-sync-strip ${syncMode === 'local' ? 'is-local' : ''}`}>
          <span className='wt-sync-strip__dot' />
          <span>{syncMode === 'local' ? t('wt.localSyncBanner') : t('wt.cloudSyncBanner')}</span>
          <span className='wt-sync-strip__role'>
            {isHost ? (
              <>
                <FaCrown /> {t('wt.hostRole')}
              </>
            ) : (
              t('wt.guestRole')
            )}
          </span>
        </div>

        {/* Main Cinema Stage: Unobstructed Player on Left + Live Chat Sidebar on Right */}
        <div className='wt-room__stage'>
          <div className='wt-stage-left'>
            <div className='wt-player-frame'>
              {guestPausedGate ? (
                <div
                  className='wt-paused-gate'
                  style={{ backgroundImage: backdropUrl ? `url(${backdropUrl})` : undefined }}
                >
                  <div className='wt-paused-gate__scrim' />
                  <div className='wt-paused-gate__card'>
                    <div className='wt-paused-gate__icon'>
                      <MdPause />
                    </div>
                    <h2>{t('wt.pausedByHost')}</h2>
                    <p>
                      {t('wt.pausedByHostDesc', {
                        host: room.hostUsername,
                        time: formatClock(room.playbackTime),
                      })}
                    </p>
                  </div>
                </div>
              ) : (
                <iframe
                  ref={iframeRef}
                  key={`${room.mediaType}-${room.tmdbId}-${room.seasonNumber}-${room.episodeNumber}`}
                  title={room.title || 'Watch Together Player'}
                  src={playerSrc}
                  width='100%'
                  height='100%'
                  allow='autoplay; fullscreen; picture-in-picture; encrypted-media'
                  frameBorder='0'
                  allowFullScreen
                  referrerPolicy='strict-origin-when-cross-origin'
                />
              )}
            </div>

            {/* Clean Control Deck BELOW the player (never covering video!) */}
            <div className='wt-control-deck'>
              {isHost ? (
                <>
                  <div className='wt-control-deck__group'>
                    <span className='wt-control-deck__label'>
                      <FaCrown /> {t('wt.hostControls')}
                    </span>
                    <button type='button' className='wt-ctrl-btn wt-ctrl-btn--primary' onClick={handleHostPlay}>
                      <MdPlayArrow />
                      <span>{t('wt.playForAll')}</span>
                    </button>
                    <button type='button' className='wt-ctrl-btn' onClick={handleHostPause}>
                      <MdPause />
                      <span>{t('wt.pauseForAll')}</span>
                    </button>
                    <button type='button' className='wt-ctrl-btn' onClick={() => handleHostSeekDelta(-15)}>
                      <MdReplay10 />
                      <span>-15s</span>
                    </button>
                    <button type='button' className='wt-ctrl-btn' onClick={() => handleHostSeekDelta(15)}>
                      <MdForward10 />
                      <span>+15s</span>
                    </button>
                    <button
                      type='button'
                      className='wt-ctrl-btn'
                      onClick={() =>
                        hostSyncAction({
                          playbackState: room.playbackState,
                          playbackTime: localPlayerTimeRef.current || displayClock,
                          announce: `🔄 ${formatClock(localPlayerTimeRef.current || displayClock)}`,
                        })
                      }
                    >
                      <MdSync />
                      <span>{t('wt.syncEveryone')}</span>
                    </button>
                  </div>

                  {room.mediaType === 'tv' && (
                    <div className='wt-control-deck__episode'>
                      <label>
                        S
                        <input
                          type='number'
                          min={1}
                          max={50}
                          value={room.seasonNumber || 1}
                          onChange={(e) =>
                            hostSyncAction({
                              seasonNumber: Math.max(1, Number(e.target.value) || 1),
                              episodeNumber: 1,
                              playbackTime: 0,
                              playbackState: 'playing',
                            })
                          }
                        />
                      </label>
                      <label>
                        E
                        <input
                          type='number'
                          min={1}
                          max={100}
                          value={room.episodeNumber || 1}
                          onChange={(e) =>
                            hostSyncAction({
                              episodeNumber: Math.max(1, Number(e.target.value) || 1),
                              playbackTime: 0,
                              playbackState: 'playing',
                            })
                          }
                        />
                      </label>
                    </div>
                  )}
                </>
              ) : (
                <div className='wt-control-deck__group'>
                  <span className='wt-sync-badge'>
                    <span className='wt-sync-badge__dot' />
                    {t('wt.synced')} • {formatClock(displayClock)}
                  </span>
                  <button type='button' className='wt-ctrl-btn' onClick={handleGuestManualSync}>
                    <MdSync />
                    <span>{t('wt.syncNow')}</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Right Live Sidebar: Chat + Reactions + Polls + Drag Queue + People */}
          <aside className='wt-sidebar'>
            <div className='wt-sidebar__tabs'>
              <button
                type='button'
                className={`wt-sidebar__tab ${sidebarTab === 'chat' ? 'is-active' : ''}`}
                onClick={() => setSidebarTab('chat')}
              >
                <MdChat />
                <span>{t('wt.chatTab')}</span>
              </button>
              <button
                type='button'
                className={`wt-sidebar__tab ${sidebarTab === 'queue' ? 'is-active' : ''}`}
                onClick={() => setSidebarTab('queue')}
              >
                <MdQueueMusic />
                <span>{t('wt.queueTab', { count: room.queue?.length || 0 })}</span>
              </button>
              <button
                type='button'
                className={`wt-sidebar__tab ${sidebarTab === 'people' ? 'is-active' : ''}`}
                onClick={() => setSidebarTab('people')}
              >
                <MdPeople />
                <span>{t('wt.peopleTab', { count: Math.max(1, participants.length) })}</span>
              </button>
            </div>

            {sidebarTab === 'chat' && (
              <div className='wt-chat'>
                {/* Floating Emoji Reaction Stream inside chat container */}
                <div className='wt-reactions-layer' aria-hidden='true'>
                  {floatingReactions.map((rx) => (
                    <span
                      key={rx.id}
                      className='wt-reaction-float'
                      style={{ left: `${rx.leftOffset}%` }}
                    >
                      {rx.emoji}
                    </span>
                  ))}
                </div>

                <div className='wt-chat__messages'>
                  {visibleChatMessages.map((msg) => {
                    if (msg.type === 'system') {
                      return (
                        <div key={msg.id} className='wt-chat-system'>
                          <span>{msg.content}</span>
                        </div>
                      )
                    }

                    if (msg.type === 'poll') {
                      const options = msg.meta?.options || []
                      const votesMap = msg.meta?.votes || {}
                      const voteValues = Object.values(votesMap)
                      const totalVotes = voteValues.length
                      const myVote = votesMap[participant?.participantKey]

                      return (
                        <div key={msg.id} className='wt-chat-poll'>
                          <div className='wt-chat-poll__head'>
                            <MdPoll />
                            <strong>{msg.content}</strong>
                          </div>
                          <div className='wt-chat-poll__options'>
                            {options.map((opt, idx) => {
                              const count = voteValues.filter((v) => v === idx).length
                              const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0
                              return (
                                <button
                                  key={idx}
                                  type='button'
                                  className={`wt-chat-poll__opt ${myVote === idx ? 'is-voted' : ''}`}
                                  onClick={() => handleVotePoll(msg.id, idx)}
                                >
                                  <span className='wt-chat-poll__fill' style={{ width: `${pct}%` }} />
                                  <span className='wt-chat-poll__opt-text'>{opt}</span>
                                  <span className='wt-chat-poll__opt-pct'>{pct}%</span>
                                </button>
                              )
                            })}
                          </div>
                          <span className='wt-chat-poll__meta'>
                            {msg.senderName} • {t('wt.pollVotes', { count: totalVotes })}
                          </span>
                        </div>
                      )
                    }

                    const isMe = msg.senderKey === participant?.participantKey
                    return (
                      <div key={msg.id} className={`wt-chat-msg ${isMe ? 'is-me' : ''}`}>
                        <div
                          className='wt-chat-msg__avatar'
                          style={{ backgroundColor: msg.avatarColor || '#e50914' }}
                        >
                          {(msg.senderName || '?').charAt(0).toUpperCase()}
                        </div>
                        <div className='wt-chat-msg__body'>
                          <div className='wt-chat-msg__header'>
                            <span className='wt-chat-msg__name'>{msg.senderName}</span>
                            <span className='wt-chat-msg__time'>
                              {new Date(msg.createdAt).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          </div>
                          <p className='wt-chat-msg__bubble'>{msg.content}</p>
                        </div>
                      </div>
                    )
                  })}
                  <div ref={chatEndRef} />
                </div>

                {/* Live Poll Composer Drawer */}
                {showPollForm && (
                  <form className='wt-poll-composer' onSubmit={handleCreatePoll}>
                    <div className='wt-poll-composer__head'>
                      <span>{t('wt.createPoll')}</span>
                      <button type='button' onClick={() => setShowPollForm(false)}>
                        <MdClose />
                      </button>
                    </div>
                    <input
                      type='text'
                      value={pollQuestion}
                      onChange={(e) => setPollQuestion(e.target.value)}
                      placeholder={t('wt.pollQuestionPlaceholder')}
                      maxLength={140}
                      required
                    />
                    {pollOptions.map((opt, idx) => (
                      <input
                        key={idx}
                        type='text'
                        value={opt}
                        onChange={(e) =>
                          setPollOptions((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))
                        }
                        placeholder={t('wt.pollOption', { n: idx + 1 })}
                        maxLength={70}
                        required={idx < 2}
                      />
                    ))}
                    <div className='wt-poll-composer__actions'>
                      {pollOptions.length < 4 && (
                        <button
                          type='button'
                          className='wt-poll-composer__add'
                          onClick={() => setPollOptions((prev) => [...prev, ''])}
                        >
                          <MdAdd /> +1
                        </button>
                      )}
                      <button type='submit' className='button button--primary wt-poll-composer__submit'>
                        {t('wt.pollStartBtn')}
                      </button>
                    </div>
                  </form>
                )}

                {/* Quick Reactions Bar */}
                <div className='wt-reactions-bar'>
                  {REACTION_EMOJIS.map((emoji) => (
                    <button
                      key={emoji}
                      type='button'
                      className='wt-reaction-btn'
                      onClick={() => handleSendReaction(emoji)}
                    >
                      {emoji}
                    </button>
                  ))}
                  <button
                    type='button'
                    className={`wt-reaction-btn wt-reaction-btn--poll ${showPollForm ? 'is-active' : ''}`}
                    onClick={() => setShowPollForm((prev) => !prev)}
                    title={t('wt.createPoll')}
                  >
                    <MdPoll />
                  </button>
                </div>

                {/* Chat Message Input */}
                <form className='wt-chat__composer' onSubmit={handleSendChat}>
                  <input
                    type='text'
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder={t('wt.chatPlaceholder')}
                    maxLength={450}
                  />
                  <button type='submit' disabled={!chatInput.trim()} aria-label={t('wt.send')}>
                    <MdSend />
                  </button>
                </form>
              </div>
            )}

            {sidebarTab === 'queue' && (
              <div className='wt-queue'>
                <div className='wt-queue__header'>
                  <h3>{t('wt.queueTitle')}</h3>
                  {isHost && <span>{t('wt.queueHint')}</span>}
                </div>

                {isHost && (
                  <div className='wt-queue__search'>
                    <MdSearch />
                    <input
                      type='text'
                      value={queueQuery}
                      onChange={(e) => setQueueQuery(e.target.value)}
                      placeholder={t('wt.queueAddPlaceholder')}
                    />
                  </div>
                )}

                {queueResults.length > 0 && (
                  <div className='wt-mini-results'>
                    {queueResults.map((item) => (
                      <button
                        key={`${item.media_type}-${item.id}`}
                        type='button'
                        className='wt-mini-result'
                        onClick={() => handleAddToQueue(item)}
                      >
                        <img
                          src={buildTmdbImageUrl(item.poster_path, TMDB_IMG_SIZES.avatar)}
                          alt={item.title || item.name}
                        />
                        <span>{item.title || item.name}</span>
                        <MdAdd />
                      </button>
                    ))}
                  </div>
                )}

                <div className='wt-queue__list'>
                  {(room.queue || []).length === 0 ? (
                    <p className='wt-queue__empty'>{t('wt.queueEmpty')}</p>
                  ) : (
                    (room.queue || []).map((qItem, idx) => (
                      <div
                        key={qItem.uid || `${qItem.tmdbId}-${idx}`}
                        draggable={isHost}
                        onDragStart={() => setQueueDragIdx(idx)}
                        onDragOver={(e) => {
                          e.preventDefault()
                          if (queueDragOverIdx !== idx) setQueueDragOverIdx(idx)
                        }}
                        onDrop={(e) => {
                          e.preventDefault()
                          handleQueueDrop(idx)
                        }}
                        onDragEnd={() => {
                          setQueueDragIdx(null)
                          setQueueDragOverIdx(null)
                        }}
                        className={`wt-queue-item ${queueDragOverIdx === idx ? 'is-drop-target' : ''}`}
                      >
                        {isHost && <MdDragIndicator className='wt-queue-item__grip' />}
                        <img
                          src={buildTmdbImageUrl(qItem.posterPath, TMDB_IMG_SIZES.avatar)}
                          alt={qItem.title}
                        />
                        <div className='wt-queue-item__info'>
                          <strong>{qItem.title}</strong>
                          <span>{qItem.mediaType === 'tv' ? t('card.series') : t('card.movie')}</span>
                        </div>
                        {isHost && (
                          <div className='wt-queue-item__actions'>
                            <button
                              type='button'
                              onClick={() => handlePlayFromQueue(qItem)}
                              title={t('wt.playNow')}
                            >
                              <MdPlayArrow />
                            </button>
                            <button
                              type='button'
                              onClick={() => handleRemoveFromQueue(qItem.uid)}
                              title={t('myList.remove')}
                            >
                              <MdDelete />
                            </button>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {sidebarTab === 'people' && (
              <div className='wt-people'>
                <div className='wt-people__list'>
                  {participants.map((p) => (
                    <div key={p.participantKey} className='wt-person-row'>
                      <div
                        className='wt-person-row__avatar'
                        style={{ backgroundColor: p.avatarColor || '#e50914' }}
                      >
                        {(p.username || '?').charAt(0).toUpperCase()}
                      </div>
                      <div className='wt-person-row__info'>
                        <strong>
                          {p.username}
                          {p.isHost && <FaCrown className='wt-person-row__crown' />}
                        </strong>
                        <span>{p.isHost ? t('wt.hostRole') : t('wt.guestRole')}</span>
                      </div>
                      <span className='wt-person-row__online' />
                    </div>
                  ))}
                </div>

                <button type='button' className='button button--secondary wt-people__copy' onClick={handleCopyInvite}>
                  <MdContentCopy />
                  <span>{copiedCode ? t('wt.copied') : `${t('wt.copyInvite')} (${room.code})`}</span>
                </button>
              </div>
            )}
          </aside>
        </div>

        {/* Host Switch Title Modal */}
        {showSwitchModal && (
          <div className='wt-modal' onClick={() => setShowSwitchModal(false)}>
            <div className='wt-modal__panel' onClick={(e) => e.stopPropagation()}>
              <div className='wt-modal__header'>
                <h3>{t('wt.changeMedia')}</h3>
                <button type='button' onClick={() => setShowSwitchModal(false)}>
                  <MdClose />
                </button>
              </div>
              <div className='wt-queue__search'>
                <MdSearch />
                <input
                  type='text'
                  value={switchQuery}
                  onChange={(e) => setSwitchQuery(e.target.value)}
                  placeholder={t('wt.searchMediaPlaceholder')}
                  autoFocus
                />
              </div>
              <div className='wt-mini-results wt-mini-results--tall'>
                {switchResults.map((item) => (
                  <button
                    key={`${item.media_type}-${item.id}`}
                    type='button'
                    className='wt-mini-result'
                    onClick={() => handleSwitchMedia(item)}
                  >
                    <img
                      src={buildTmdbImageUrl(item.poster_path, TMDB_IMG_SIZES.avatar)}
                      alt={item.title || item.name}
                    />
                    <span>{item.title || item.name}</span>
                    <MdPlayArrow />
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    )
  }

  // ============================================================================
  // RENDER: LOBBY HUB (/watch-together)
  // ============================================================================
  return (
    <div className='wt-hub'>
      <section className='wt-hub__hero'>
        <div className='wt-hub__hero-inner'>
          <p className='eyebrow'>{t('wt.eyebrow')}</p>
          <h1>{t('wt.hubTitle')}</h1>
          <p className='wt-hub__subtitle'>{t('wt.hubSubtitle')}</p>
          <div className={`wt-hub__mode-pill ${syncMode === 'local' ? 'is-local' : ''}`}>
            <span className='wt-sync-strip__dot' />
            <span>{syncMode === 'local' ? t('wt.localSyncBanner') : t('wt.cloudSyncBanner')}</span>
          </div>
        </div>
      </section>

      <div className='wt-hub__grid'>
        {/* Left: Create or Join Lobby Card */}
        <div className='wt-card wt-card--form'>
          <div className='wt-card__tabs'>
            <button
              type='button'
              className={`wt-card__tab ${hubTab === 'create' ? 'is-active' : ''}`}
              onClick={() => {
                setHubTab('create')
                setFormError('')
              }}
            >
              <MdAdd /> {t('wt.createTab')}
            </button>
            <button
              type='button'
              className={`wt-card__tab ${hubTab === 'join' ? 'is-active' : ''}`}
              onClick={() => {
                setHubTab('join')
                setFormError('')
              }}
            >
              <MdGroups /> {t('wt.joinTab')}
            </button>
          </div>

          {hubTab === 'create' ? (
            <form className='wt-form' onSubmit={handleCreateLobby}>
              <label className='wt-field'>
                <span>{t('wt.roomName')}</span>
                <input
                  type='text'
                  value={roomName}
                  onChange={(e) => setRoomName(e.target.value)}
                  placeholder={t('wt.roomNamePlaceholder')}
                  maxLength={100}
                  required
                />
              </label>

              <label className='wt-field'>
                <span>{t('wt.nickname')}</span>
                <input
                  type='text'
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  placeholder={t('wt.nicknamePlaceholder')}
                  maxLength={50}
                />
              </label>

              <div className='wt-toggles'>
                <label className='wt-checkbox'>
                  <input
                    type='checkbox'
                    checked={usePassword}
                    onChange={(e) => setUsePassword(e.target.checked)}
                  />
                  <span>{t('wt.protectPassword')}</span>
                </label>

                {usePassword && (
                  <input
                    type='password'
                    className='wt-password-input'
                    value={roomPassword}
                    onChange={(e) => setRoomPassword(e.target.value)}
                    placeholder={t('wt.roomPasswordPlaceholder')}
                    maxLength={60}
                    required
                  />
                )}

                <label className='wt-checkbox'>
                  <input
                    type='checkbox'
                    checked={isPrivate}
                    onChange={(e) => setIsPrivate(e.target.checked)}
                  />
                  <span>{t('wt.privateRoom')}</span>
                </label>
              </div>

              {/* TMDB Movie/Series Picker */}
              <div className='wt-field'>
                <span>{t('wt.selectMedia')}</span>
                <div className='wt-queue__search'>
                  <MdSearch />
                  <input
                    type='text'
                    value={mediaQuery}
                    onChange={(e) => setMediaQuery(e.target.value)}
                    placeholder={t('wt.searchMediaPlaceholder')}
                  />
                </div>

                {searchingMedia && <span className='wt-hint'>{t('search.searching')}</span>}

                {mediaResults.length > 0 && (
                  <div className='wt-mini-results'>
                    {mediaResults.map((item) => {
                      const title = item.title || item.name || item.original_title || item.original_name
                      return (
                        <button
                          key={`${item.media_type}-${item.id}`}
                          type='button'
                          className='wt-mini-result'
                          onClick={() => {
                            setSelectedMedia({
                              tmdbId: item.id,
                              mediaType: item.media_type === 'tv' ? 'tv' : 'movie',
                              title,
                              posterPath: item.poster_path || '',
                              backdropPath: item.backdrop_path || '',
                              originalLanguage: item.original_language || '',
                            })
                            if (!roomName) setRoomName(`${title} • Cinema`)
                            setMediaQuery('')
                            setMediaResults([])
                          }}
                        >
                          <img
                            src={buildTmdbImageUrl(item.poster_path, TMDB_IMG_SIZES.avatar)}
                            alt={title}
                          />
                          <div className='wt-mini-result__meta'>
                            <strong>{title}</strong>
                            <span>
                              {item.media_type === 'tv' ? t('card.series') : t('card.movie')} •{' '}
                              {(item.release_date || item.first_air_date || '').slice(0, 4)}
                            </span>
                          </div>
                        </button>
                      )
                    })}
                  </div>
                )}

                {selectedMedia && (
                  <div className='wt-selected-media'>
                    <img
                      src={buildTmdbImageUrl(selectedMedia.posterPath, TMDB_IMG_SIZES.avatar)}
                      alt={selectedMedia.title}
                    />
                    <div className='wt-selected-media__info'>
                      <span className='wt-selected-media__label'>{t('wt.selectedMedia')}</span>
                      <strong>{selectedMedia.title}</strong>
                      {selectedMedia.mediaType === 'tv' && (
                        <div className='wt-selected-media__se'>
                          <label>
                            S
                            <input
                              type='number'
                              min={1}
                              max={50}
                              value={selectedSeason}
                              onChange={(e) => setSelectedSeason(Math.max(1, Number(e.target.value) || 1))}
                            />
                          </label>
                          <label>
                            E
                            <input
                              type='number'
                              min={1}
                              max={100}
                              value={selectedEpisode}
                              onChange={(e) => setSelectedEpisode(Math.max(1, Number(e.target.value) || 1))}
                            />
                          </label>
                        </div>
                      )}
                    </div>
                    <button
                      type='button'
                      className='wt-selected-media__clear'
                      onClick={() => setSelectedMedia(null)}
                    >
                      <MdClose />
                    </button>
                  </div>
                )}
              </div>

              {formError && <div className='wt-error'>{formError}</div>}

              <button type='submit' className='button button--primary wt-submit' disabled={submitting}>
                <MdPlayArrow />
                <span>{submitting ? t('wt.creating') : t('wt.createRoomBtn')}</span>
              </button>
            </form>
          ) : (
            <form className='wt-form' onSubmit={handleJoinByCode}>
              <label className='wt-field'>
                <span>{t('wt.enterCode')}</span>
                <input
                  type='text'
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder={t('wt.enterCodePlaceholder')}
                  maxLength={16}
                  required
                />
              </label>

              <label className='wt-field'>
                <span>{t('wt.nickname')}</span>
                <input
                  type='text'
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  placeholder={t('wt.nicknamePlaceholder')}
                  maxLength={50}
                />
              </label>

              <label className='wt-field'>
                <span>{t('wt.enterPasswordOptional')}</span>
                <input
                  type='password'
                  value={joinPassword}
                  onChange={(e) => setJoinPassword(e.target.value)}
                  placeholder={t('wt.roomPasswordPlaceholder')}
                />
              </label>

              {formError && <div className='wt-error'>{formError}</div>}

              <button type='submit' className='button button--primary wt-submit' disabled={submitting}>
                <MdGroups />
                <span>{submitting ? t('wt.joining') : t('wt.joinRoomBtn')}</span>
              </button>
            </form>
          )}
        </div>

        {/* Right: Active Public Lobbies */}
        <div className='wt-card wt-card--lobbies'>
          <div className='wt-lobbies__head'>
            <h2>{t('wt.activeLobbies')}</h2>
            <button type='button' className='wt-icon-pill' onClick={refreshLobbies}>
              <MdRefresh />
              <span>{t('wt.refresh')}</span>
            </button>
          </div>

          {loadingRooms ? (
            <div className='wt-lobbies__grid'>
              {[0, 1, 2].map((idx) => (
                <div key={idx} className='wt-lobby-skeleton dzm-skeleton' />
              ))}
            </div>
          ) : publicRooms.length === 0 ? (
            <div className='wt-lobbies__empty'>
              <MdGroups />
              <p>{t('wt.noActiveLobbies')}</p>
            </div>
          ) : (
            <div className='wt-lobbies__grid'>
              {publicRooms.map((item) => {
                const poster = buildTmdbImageUrl(item.posterPath, TMDB_IMG_SIZES.card)
                return (
                  <div key={item.code} className='wt-lobby-item'>
                    <div
                      className='wt-lobby-item__poster'
                      style={{ backgroundImage: poster ? `url(${poster})` : undefined }}
                    />
                    <div className='wt-lobby-item__info'>
                      <div className='wt-lobby-item__badges'>
                        <span className={`wt-tag ${item.hasPassword ? 'wt-tag--lock' : 'wt-tag--open'}`}>
                          {item.hasPassword ? <MdLock /> : <MdLockOpen />}
                          {item.hasPassword ? t('wt.locked') : t('wt.open')}
                        </span>
                        <span className='wt-tag wt-tag--code'>{item.code}</span>
                      </div>
                      <h3>{item.name}</h3>
                      <p className='wt-lobby-item__media'>{item.title}</p>
                      <div className='wt-lobby-item__footer'>
                        <span>
                          <MdPeople /> {t('wt.viewers', { count: Math.max(1, item.participantCount) })}
                        </span>
                        <button
                          type='button'
                          className='wt-lobby-item__join'
                          onClick={() => {
                            if (item.hasPassword) {
                              setPasswordModalRoom(item)
                              setModalPassword('')
                              setModalError('')
                            } else {
                              navigate(`${WATCH_TOGETHER}/${item.code}`)
                            }
                          }}
                        >
                          {t('wt.join')}
                        </button>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>

      {/* Password Prompt Modal for Protected Rooms */}
      {passwordModalRoom && (
        <div className='wt-modal' onClick={() => setPasswordModalRoom(null)}>
          <form
            className='wt-modal__panel'
            onClick={(e) => e.stopPropagation()}
            onSubmit={handlePasswordModalSubmit}
          >
            <div className='wt-modal__header'>
              <h3>
                <MdLock /> {t('wt.passwordPromptTitle')}
              </h3>
              <button type='button' onClick={() => setPasswordModalRoom(null)}>
                <MdClose />
              </button>
            </div>
            <p className='wt-modal__desc'>
              {t('wt.passwordPromptDesc', { name: passwordModalRoom.name })}
            </p>
            <input
              type='password'
              className='wt-password-input'
              value={modalPassword}
              onChange={(e) => setModalPassword(e.target.value)}
              placeholder={t('wt.roomPasswordPlaceholder')}
              autoFocus
              required
            />
            {modalError && <div className='wt-error'>{modalError}</div>}
            <div className='wt-modal__actions'>
              <button
                type='button'
                className='button button--ghost'
                onClick={() => setPasswordModalRoom(null)}
              >
                {t('wt.cancel')}
              </button>
              <button type='submit' className='button button--primary'>
                {t('wt.join')}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}

export default WatchTogether
