import axios from 'axios'
import { API_BASE_URL, getStoredToken } from './backendApi'

const CLIENT_ID_KEY = 'dzm_wt_client_id'
const LOCAL_ROOMS_KEY = 'dzm_wt_local_rooms_v1'
const ROOM_TOKEN_PREFIX = 'dzm_wt_token_'
const CHANNEL_NAME = 'dizimey_watch_together_v1'
const AVATAR_PALETTE = ['#e50914', '#f59e0b', '#10b981', '#0ea5e9', '#f97316', '#ec4899', '#14b8a6']

export const getOrCreateClientId = () => {
  try {
    let existing = localStorage.getItem(CLIENT_ID_KEY)
    if (!existing) {
      existing = `guest-${Math.random().toString(36).slice(2, 10)}-${Date.now().toString(36)}`
      localStorage.setItem(CLIENT_ID_KEY, existing)
    }
    return existing
  } catch {
    return `guest-${Date.now()}`
  }
}

export const getSavedRoomToken = (code) => {
  try {
    return sessionStorage.getItem(`${ROOM_TOKEN_PREFIX}${String(code || '').toUpperCase()}`) || null
  } catch {
    return null
  }
}

export const saveRoomToken = (code, token) => {
  try {
    if (code && token) {
      sessionStorage.setItem(`${ROOM_TOKEN_PREFIX}${String(code).toUpperCase()}`, token)
    }
  } catch {
    // Ignore
  }
}

export const clearRoomToken = (code) => {
  try {
    if (code) {
      sessionStorage.removeItem(`${ROOM_TOKEN_PREFIX}${String(code).toUpperCase()}`)
    }
  } catch {
    // Ignore
  }
}

const buildHeaders = (roomToken = null) => {
  const headers = {}
  const authToken = getStoredToken()
  if (authToken) headers.Authorization = `Bearer ${authToken}`
  if (roomToken) headers['X-Room-Token'] = roomToken
  return headers
}

const pickColor = (seed = '') => {
  let hash = 0
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0
  }
  return AVATAR_PALETTE[hash % AVATAR_PALETTE.length]
}

// ============================================================================
// LOCAL MULTI-TAB FALLBACK ENGINE (BroadcastChannel + localStorage)
// Allows instant multi-tab Watch Together testing even when backend/DB is offline
// ============================================================================
const readLocalStore = () => {
  try {
    const raw = localStorage.getItem(LOCAL_ROOMS_KEY)
    const parsed = raw ? JSON.parse(raw) : {}
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

const writeLocalStore = (store) => {
  try {
    localStorage.setItem(LOCAL_ROOMS_KEY, JSON.stringify(store))
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(CHANNEL_NAME)
      ch.postMessage({ type: 'SYNC_TICK', ts: Date.now() })
      ch.close()
    }
  } catch {
    // Ignore storage errors
  }
}

const makeLocalCode = () => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let out = ''
  for (let i = 0; i < 4; i += 1) {
    out += chars[Math.floor(Math.random() * chars.length)]
  }
  return `DZM-${out}`
}

const isBackendUnavailableError = (err) => {
  if (!err?.response) return true
  const status = err.response.status
  return status === 502 || status === 503 || status === 504 || status === 404
}

export const subscribeLocalRoomChannel = (onTick) => {
  if (typeof BroadcastChannel === 'undefined') return () => {}
  const ch = new BroadcastChannel(CHANNEL_NAME)
  ch.onmessage = () => {
    if (typeof onTick === 'function') onTick()
  }
  return () => ch.close()
}

export const listRooms = async () => {
  try {
    const res = await axios.get(`${API_BASE_URL}/rooms`, {
      headers: buildHeaders(),
      timeout: 5000,
    })
    return { mode: 'cloud', rooms: res.data?.rooms || [] }
  } catch (err) {
    if (!isBackendUnavailableError(err)) throw err
    const store = readLocalStore()
    const now = Date.now()
    const rooms = Object.values(store)
      .filter((entry) => entry?.room?.isActive && !entry?.room?.isPrivate)
      .map((entry) => {
        const activeParticipants = (entry.participants || []).filter(
          (p) => now - (p.lastSeenMs || 0) < 60000
        )
        return {
          ...entry.room,
          participantCount: Math.max(1, activeParticipants.length),
        }
      })
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    return { mode: 'local', rooms }
  }
}

export const createRoom = async (payload) => {
  const clientId = getOrCreateClientId()
  try {
    const res = await axios.post(
      `${API_BASE_URL}/rooms`,
      { ...payload, clientId },
      { headers: buildHeaders(), timeout: 7000 }
    )
    saveRoomToken(res.data.room.code, res.data.roomToken)
    return { mode: 'cloud', ...res.data }
  } catch (err) {
    if (!isBackendUnavailableError(err)) throw err

    const store = readLocalStore()
    const code = makeLocalCode()
    const nowIso = new Date().toISOString()
    const username = (payload.username || 'Host').trim() || 'Host'
    const avatarColor = pickColor(username)
    const room = {
      id: Date.now(),
      code,
      name: payload.name.trim(),
      hostUsername: username,
      hostKey: clientId,
      hasPassword: Boolean(payload.password && payload.password.trim()),
      _localPassword: payload.password ? payload.password.trim() : '',
      isPrivate: Boolean(payload.isPrivate),
      tmdbId: Number(payload.tmdbId),
      mediaType: payload.mediaType === 'tv' ? 'tv' : 'movie',
      title: payload.title,
      posterPath: payload.posterPath || null,
      backdropPath: payload.backdropPath || null,
      originalLanguage: payload.originalLanguage || null,
      seasonNumber: Number(payload.seasonNumber) || 1,
      episodeNumber: Number(payload.episodeNumber) || 1,
      playbackState: 'playing',
      playbackTime: 0,
      playbackUpdatedAt: nowIso,
      queue: Array.isArray(payload.queue) ? payload.queue : [],
      isActive: true,
      participantCount: 1,
      createdAt: nowIso,
      updatedAt: nowIso,
    }

    const participant = {
      participantKey: clientId,
      username,
      avatarColor,
      isHost: true,
      joinedAt: nowIso,
      lastSeenMs: Date.now(),
    }

    store[code] = {
      room,
      participants: [participant],
      messages: [
        {
          id: 1,
          senderKey: clientId,
          senderName: username,
          avatarColor,
          type: 'system',
          content: `${username} • ${room.title}`,
          meta: {},
          createdAt: nowIso,
        },
      ],
      nextMsgId: 2,
    }
    writeLocalStore(store)

    const token = `local:${code}:${clientId}:host`
    saveRoomToken(code, token)
    return { mode: 'local', success: true, room, roomToken: token, participant, serverNow: nowIso }
  }
}

export const joinRoom = async (code, { password = '', username = '' } = {}) => {
  const normalizedCode = String(code || '').trim().toUpperCase()
  const clientId = getOrCreateClientId()

  try {
    const res = await axios.post(
      `${API_BASE_URL}/rooms/${encodeURIComponent(normalizedCode)}/join`,
      { password, username, clientId },
      { headers: buildHeaders(), timeout: 7000 }
    )
    saveRoomToken(res.data.room.code, res.data.roomToken)
    return { mode: 'cloud', ...res.data }
  } catch (err) {
    if (!isBackendUnavailableError(err)) throw err

    const store = readLocalStore()
    const entry = store[normalizedCode]
    if (!entry || !entry.room?.isActive) {
      const notFoundErr = new Error('Room not found')
      notFoundErr.response = { status: 404, data: { message: 'Lobi bulunamadı' } }
      throw notFoundErr
    }

    const isHost = entry.room.hostKey === clientId
    if (entry.room.hasPassword && !isHost) {
      if (!password || password.trim() !== entry.room._localPassword) {
        const pwErr = new Error('Wrong password')
        pwErr.response = {
          status: 401,
          data: { passwordRequired: true, roomName: entry.room.name, message: 'Lobi şifresi hatalı' },
        }
        throw pwErr
      }
    }

    const nowIso = new Date().toISOString()
    const displayName = username.trim() || `Guest-${clientId.slice(-4).toUpperCase()}`
    const avatarColor = pickColor(displayName)
    const participant = {
      participantKey: clientId,
      username: displayName,
      avatarColor,
      isHost,
      joinedAt: nowIso,
      lastSeenMs: Date.now(),
    }

    entry.participants = [
      ...(entry.participants || []).filter((p) => p.participantKey !== clientId),
      participant,
    ]
    if (!isHost) {
      entry.messages.push({
        id: entry.nextMsgId++,
        senderKey: clientId,
        senderName: displayName,
        avatarColor,
        type: 'system',
        content: `${displayName} +`,
        meta: {},
        createdAt: nowIso,
      })
    }
    entry.room.updatedAt = nowIso
    writeLocalStore(store)

    const token = `local:${normalizedCode}:${clientId}:${isHost ? 'host' : 'guest'}`
    saveRoomToken(normalizedCode, token)
    return { mode: 'local', success: true, room: entry.room, roomToken: token, participant, serverNow: nowIso }
  }
}

export const fetchRoomState = async (code, { afterMessageId = 0, roomToken = null, modeHint = null } = {}) => {
  const normalizedCode = String(code || '').trim().toUpperCase()
  const token = roomToken || getSavedRoomToken(normalizedCode)
  const clientId = getOrCreateClientId()

  if (modeHint !== 'local' && !String(token || '').startsWith('local:')) {
    try {
      const res = await axios.get(`${API_BASE_URL}/rooms/${encodeURIComponent(normalizedCode)}/state`, {
        headers: buildHeaders(token),
        params: { afterMessageId },
        timeout: 6000,
      })
      return { mode: 'cloud', ...res.data }
    } catch (err) {
      if (!isBackendUnavailableError(err)) throw err
    }
  }

  const store = readLocalStore()
  const entry = store[normalizedCode]
  if (!entry) {
    const notFoundErr = new Error('Room not found')
    notFoundErr.response = { status: 404, data: { message: 'Lobi bulunamadı' } }
    throw notFoundErr
  }

  if (entry.room.hasPassword && !token) {
    const authErr = new Error('Password required')
    authErr.response = {
      status: 401,
      data: { passwordRequired: true, roomName: entry.room.name },
    }
    throw authErr
  }

  const now = Date.now()
  entry.participants = (entry.participants || []).map((p) =>
    p.participantKey === clientId ? { ...p, lastSeenMs: now } : p
  )
  writeLocalStore(store)

  const activeParticipants = entry.participants.filter((p) => now - (p.lastSeenMs || 0) < 60000)
  const messages = (entry.messages || []).filter((m) => m.id > afterMessageId)
  const polls = (entry.messages || []).filter((m) => m.type === 'poll').slice(-8)

  return {
    mode: 'local',
    success: true,
    room: { ...entry.room, participantCount: activeParticipants.length },
    participants: activeParticipants,
    messages,
    polls,
    serverNow: new Date().toISOString(),
  }
}

export const updateRoomPlayback = async (code, payload, { roomToken = null, modeHint = null } = {}) => {
  const normalizedCode = String(code || '').trim().toUpperCase()
  const token = roomToken || getSavedRoomToken(normalizedCode)

  if (modeHint !== 'local' && !String(token || '').startsWith('local:')) {
    const res = await axios.patch(
      `${API_BASE_URL}/rooms/${encodeURIComponent(normalizedCode)}/playback`,
      payload,
      { headers: buildHeaders(token), timeout: 6000 }
    )
    return { mode: 'cloud', ...res.data }
  }

  const store = readLocalStore()
  const entry = store[normalizedCode]
  if (!entry) return null

  const nowIso = new Date().toISOString()
  entry.room = {
    ...entry.room,
    ...(payload.playbackState !== undefined ? { playbackState: payload.playbackState } : {}),
    ...(payload.playbackTime !== undefined ? { playbackTime: Number(payload.playbackTime) || 0 } : {}),
    ...(payload.tmdbId !== undefined ? { tmdbId: Number(payload.tmdbId) } : {}),
    ...(payload.mediaType !== undefined ? { mediaType: payload.mediaType } : {}),
    ...(payload.title !== undefined ? { title: payload.title } : {}),
    ...(payload.posterPath !== undefined ? { posterPath: payload.posterPath } : {}),
    ...(payload.backdropPath !== undefined ? { backdropPath: payload.backdropPath } : {}),
    ...(payload.originalLanguage !== undefined ? { originalLanguage: payload.originalLanguage } : {}),
    ...(payload.seasonNumber !== undefined ? { seasonNumber: Number(payload.seasonNumber) || 1 } : {}),
    ...(payload.episodeNumber !== undefined ? { episodeNumber: Number(payload.episodeNumber) || 1 } : {}),
    ...(payload.queue !== undefined ? { queue: payload.queue } : {}),
    playbackUpdatedAt: nowIso,
    updatedAt: nowIso,
  }

  if (payload.announce) {
    entry.messages.push({
      id: entry.nextMsgId++,
      senderKey: entry.room.hostKey,
      senderName: entry.room.hostUsername,
      avatarColor: pickColor(entry.room.hostUsername),
      type: 'system',
      content: payload.announce,
      meta: {},
      createdAt: nowIso,
    })
  }

  writeLocalStore(store)
  return { mode: 'local', success: true, room: entry.room, serverNow: nowIso }
}

export const sendRoomMessage = async (code, payload, { roomToken = null, modeHint = null, participant = null } = {}) => {
  const normalizedCode = String(code || '').trim().toUpperCase()
  const token = roomToken || getSavedRoomToken(normalizedCode)

  if (modeHint !== 'local' && !String(token || '').startsWith('local:')) {
    const res = await axios.post(
      `${API_BASE_URL}/rooms/${encodeURIComponent(normalizedCode)}/messages`,
      payload,
      { headers: buildHeaders(token), timeout: 6000 }
    )
    return { mode: 'cloud', ...res.data }
  }

  const store = readLocalStore()
  const entry = store[normalizedCode]
  if (!entry) return null

  const clientId = participant?.participantKey || getOrCreateClientId()
  const senderName = participant?.username || 'Guest'
  const avatarColor = participant?.avatarColor || pickColor(senderName)
  const nowIso = new Date().toISOString()

  if (payload.type === 'poll_vote') {
    const target = (entry.messages || []).find((m) => m.id === payload.pollId && m.type === 'poll')
    if (target) {
      target.meta = {
        ...target.meta,
        votes: { ...(target.meta?.votes || {}), [clientId]: payload.optionIndex },
      }
      writeLocalStore(store)
      return { mode: 'local', success: true, message: target }
    }
    return null
  }

  const msg =
    payload.type === 'poll'
      ? {
          id: entry.nextMsgId++,
          senderKey: clientId,
          senderName,
          avatarColor,
          type: 'poll',
          content: payload.pollQuestion,
          meta: { options: payload.pollOptions, votes: {} },
          createdAt: nowIso,
        }
      : {
          id: entry.nextMsgId++,
          senderKey: clientId,
          senderName,
          avatarColor,
          type: payload.type === 'reaction' ? 'reaction' : 'chat',
          content: payload.content,
          meta: {},
          createdAt: nowIso,
        }

  entry.messages.push(msg)
  entry.room.updatedAt = nowIso
  writeLocalStore(store)
  return { mode: 'local', success: true, message: msg }
}

export const leaveRoomApi = async (code, { roomToken = null, modeHint = null } = {}) => {
  const normalizedCode = String(code || '').trim().toUpperCase()
  const token = roomToken || getSavedRoomToken(normalizedCode)
  clearRoomToken(normalizedCode)

  if (modeHint !== 'local' && !String(token || '').startsWith('local:')) {
    try {
      await axios.post(
        `${API_BASE_URL}/rooms/${encodeURIComponent(normalizedCode)}/leave`,
        {},
        { headers: buildHeaders(token), timeout: 4000 }
      )
    } catch {
      // Best-effort leave
    }
    return
  }

  const store = readLocalStore()
  const entry = store[normalizedCode]
  if (entry) {
    const clientId = getOrCreateClientId()
    entry.participants = (entry.participants || []).filter((p) => p.participantKey !== clientId)
    writeLocalStore(store)
  }
}

export const closeRoomApi = async (code, { roomToken = null, modeHint = null } = {}) => {
  const normalizedCode = String(code || '').trim().toUpperCase()
  const token = roomToken || getSavedRoomToken(normalizedCode)
  clearRoomToken(normalizedCode)

  if (modeHint !== 'local' && !String(token || '').startsWith('local:')) {
    await axios.delete(`${API_BASE_URL}/rooms/${encodeURIComponent(normalizedCode)}`, {
      headers: buildHeaders(token),
      timeout: 5000,
    })
    return
  }

  const store = readLocalStore()
  if (store[normalizedCode]) {
    store[normalizedCode].room.isActive = false
    writeLocalStore(store)
  }
}
