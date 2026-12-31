import { createSlice } from '@reduxjs/toolkit'

let toastSeq = 0

const uiSlice = createSlice({
  name: 'ui',
  initialState: {
    isSearchOpen: false,
    isAuthOpen: false,
    isMenuOpen: false,
    isRouletteOpen: false,
    toasts: [],
  },
  reducers: {
    openSearch: (state) => {
      state.isSearchOpen = true
    },
    closeSearch: (state) => {
      state.isSearchOpen = false
    },
    openAuth: (state) => {
      state.isAuthOpen = true
    },
    closeAuth: (state) => {
      state.isAuthOpen = false
    },
    openMenu: (state) => {
      state.isMenuOpen = true
    },
    closeMenu: (state) => {
      state.isMenuOpen = false
    },
    openRoulette: (state) => {
      state.isRouletteOpen = true
    },
    closeRoulette: (state) => {
      state.isRouletteOpen = false
    },
    pushToast: (state, action) => {
      const payload = typeof action.payload === 'string' ? { message: action.payload } : action.payload || {}
      if (!payload.message) return
      toastSeq += 1
      state.toasts = [
        ...state.toasts.slice(-3),
        {
          id: `toast-${toastSeq}-${Date.now()}`,
          message: payload.message,
          tone: payload.tone || 'info',
        },
      ]
    },
    dismissToast: (state, action) => {
      state.toasts = state.toasts.filter((toast) => toast.id !== action.payload)
    },
  },
})

export const {
  openSearch,
  closeSearch,
  openAuth,
  closeAuth,
  openMenu,
  closeMenu,
  openRoulette,
  closeRoulette,
  pushToast,
  dismissToast,
} = uiSlice.actions

export default uiSlice.reducer
