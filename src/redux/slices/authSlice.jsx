import { createAsyncThunk, createSlice } from '@reduxjs/toolkit'
import axios from 'axios'
import {
  API_BASE_URL,
  clearAuthStorage,
  createAuthConfig,
  getStoredToken,
  getStoredUser,
  saveAuthStorage,
} from '../../services/backendApi'

const initialToken = getStoredToken()
const initialUser = initialToken ? getStoredUser() : null

const initialState = {
  user: initialUser,
  token: initialToken,
  isAuthenticated: Boolean(initialToken && initialUser),
  status: initialToken ? 'loading' : 'guest',
}

export const checkAuthSession = createAsyncThunk('auth/checkSession', async () => {
  const token = getStoredToken()
  if (!token) {
    return { isAuthenticated: false, user: null, token: null }
  }

  try {
    const res = await axios.get(`${API_BASE_URL}/auth/me`, createAuthConfig(token))
    if (res.data?.success && res.data?.user) {
      saveAuthStorage(res.data.user, token)
      return {
        isAuthenticated: true,
        user: res.data.user,
        token,
      }
    }

    clearAuthStorage()
    return { isAuthenticated: false, user: null, token: null }
  } catch (error) {
    const statusCode = error?.response?.status
    if (statusCode === 401 || statusCode === 403 || statusCode === 404) {
      clearAuthStorage()
      return { isAuthenticated: false, user: null, token: null }
    }

    // Transient backend/network error: keep existing stored session if valid
    const storedUser = getStoredUser()
    if (storedUser) {
      return {
        isAuthenticated: true,
        user: storedUser,
        token,
        transientError: true,
      }
    }

    return { isAuthenticated: false, user: null, token: null }
  }
})

export const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    setAuthSession: (state, action) => {
      const { user, token } = action.payload || {}
      if (!user || !token) return
      saveAuthStorage(user, token)
      state.user = user
      state.token = token
      state.isAuthenticated = true
      state.status = 'authenticated'
    },
    clearAuthSession: (state) => {
      clearAuthStorage()
      state.user = null
      state.token = null
      state.isAuthenticated = false
      state.status = 'guest'
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(checkAuthSession.pending, (state) => {
        if (state.token) {
          state.status = 'loading'
        }
      })
      .addCase(checkAuthSession.fulfilled, (state, action) => {
        const { isAuthenticated, user, token } = action.payload || {}
        state.isAuthenticated = Boolean(isAuthenticated)
        state.user = isAuthenticated ? user : null
        state.token = isAuthenticated ? token : null
        state.status = isAuthenticated ? 'authenticated' : 'guest'
      })
      .addCase(checkAuthSession.rejected, (state) => {
        state.status = state.isAuthenticated ? 'authenticated' : 'guest'
      })
  },
})

export const { setAuthSession, clearAuthSession } = authSlice.actions
export default authSlice.reducer
