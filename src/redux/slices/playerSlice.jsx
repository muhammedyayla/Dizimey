import { createSlice } from '@reduxjs/toolkit'

const initialState = {
  open: false,
  mediaType: 'movie',
  tmdbId: null,
  title: '',
  season: 1,
  episode: 1,
  posterPath: '',
  autoNext: true,
  episodes: [],
}

export const playerSlice = createSlice({
  name: 'player',
  initialState,
  reducers: {
    setPlayerConfig: (state, action) => {
      const payload = action.payload || {}
      return {
        ...state,
        ...payload,
        episodes: Array.isArray(payload.episodes) ? payload.episodes : [],
        autoNext: payload.autoNext !== undefined ? Boolean(payload.autoNext) : state.autoNext,
        open: true,
      }
    },
    setAutoNext: (state, action) => {
      state.autoNext = Boolean(action.payload)
    },
    advanceToNextEpisode: (state) => {
      if (state.mediaType !== 'tv' || !state.autoNext || !Array.isArray(state.episodes) || state.episodes.length === 0) {
        return
      }
      const currentIndex = state.episodes.findIndex(
        (ep) =>
          Number(ep.season_number) === Number(state.season) &&
          Number(ep.episode_number) === Number(state.episode)
      )
      if (currentIndex < 0 || currentIndex >= state.episodes.length - 1) return

      const nextEpisode = state.episodes[currentIndex + 1]
      state.season = Number(nextEpisode.season_number)
      state.episode = Number(nextEpisode.episode_number)
    },
    closePlayer: (state) => {
      state.open = false
    },
    resetPlayer: () => initialState,
  },
})

export const {
  setPlayerConfig,
  setAutoNext,
  advanceToNextEpisode,
  closePlayer,
  resetPlayer,
} = playerSlice.actions
export default playerSlice.reducer
