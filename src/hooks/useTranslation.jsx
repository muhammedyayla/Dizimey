import { useCallback, useMemo } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { setLanguage } from '../redux/slices/languageSlice'
import {
  DEFAULT_LANGUAGE,
  SUPPORTED_LANGUAGES,
  TRANSLATIONS,
  getLanguageMeta,
} from '../i18n/translations'

export const useTranslation = () => {
  const dispatch = useDispatch()
  const lang = useSelector((state) => state.language?.code || DEFAULT_LANGUAGE)

  const currentLanguage = useMemo(() => getLanguageMeta(lang), [lang])

  const changeLanguage = useCallback(
    (code) => {
      dispatch(setLanguage(code))
    },
    [dispatch]
  )

  const t = useCallback(
    (key, vars) => {
      const dict = TRANSLATIONS[lang] || TRANSLATIONS[DEFAULT_LANGUAGE]
      const fallbackDict = TRANSLATIONS.en || {}
      let template = dict[key] ?? fallbackDict[key] ?? key
      if (vars && typeof template === 'string') {
        Object.entries(vars).forEach(([varKey, val]) => {
          template = template.replaceAll(`{${varKey}}`, String(val ?? ''))
        })
      }
      return template
    },
    [lang]
  )

  return {
    lang,
    tmdbLang: currentLanguage.tmdbLang,
    langPrefix: currentLanguage.code,
    currentLanguage,
    languages: SUPPORTED_LANGUAGES,
    changeLanguage,
    t,
  }
}

export default useTranslation
