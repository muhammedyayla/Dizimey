import { createSlice } from '@reduxjs/toolkit'
import { DEFAULT_LANGUAGE, SUPPORTED_LANGUAGES, getLanguageMeta } from '../../i18n/translations'

const STORAGE_KEY = 'dizimey_lang'

const readInitialLanguage = () => {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved && SUPPORTED_LANGUAGES.some((item) => item.code === saved)) {
      return saved
    }
  } catch {
    // Ignore storage read issues
  }
  return DEFAULT_LANGUAGE
}

const applyDocumentLanguage = (code) => {
  if (typeof document === 'undefined') return
  const meta = getLanguageMeta(code)
  document.documentElement.lang = meta.code
  document.documentElement.setAttribute('data-lang', meta.code)
  document.documentElement.setAttribute('data-rtl-text', meta.isRtl ? 'true' : 'false')
}

const initialCode = readInitialLanguage()
applyDocumentLanguage(initialCode)

export const languageSlice = createSlice({
  name: 'language',
  initialState: {
    code: initialCode,
  },
  reducers: {
    setLanguage: (state, action) => {
      const nextCode = action.payload
      if (!SUPPORTED_LANGUAGES.some((item) => item.code === nextCode)) return
      state.code = nextCode
      applyDocumentLanguage(nextCode)
      try {
        localStorage.setItem(STORAGE_KEY, nextCode)
      } catch {
        // Ignore storage quota issues
      }
    },
  },
})

export const { setLanguage } = languageSlice.actions
export default languageSlice.reducer
