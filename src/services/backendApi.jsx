export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3001/api'

export const getStoredToken = () => {
  try {
    const token = localStorage.getItem('token')
    return typeof token === 'string' && token.trim() ? token.trim() : null
  } catch {
    return null
  }
}

export const getStoredUser = () => {
  try {
    const raw = localStorage.getItem('user')
    if (!raw) return null
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? parsed : null
  } catch {
    return null
  }
}

export const saveAuthStorage = (user, token) => {
  try {
    if (token) localStorage.setItem('token', token)
    if (user) localStorage.setItem('user', JSON.stringify(user))
  } catch {
    // Storage quota or private mode error
  }
}

export const clearAuthStorage = () => {
  try {
    localStorage.removeItem('token')
    localStorage.removeItem('user')
    sessionStorage.clear()
  } catch {
    // Storage access error
  }
}

export const createAuthConfig = (token) => ({
  headers: {
    Authorization: `Bearer ${token}`,
  },
})
