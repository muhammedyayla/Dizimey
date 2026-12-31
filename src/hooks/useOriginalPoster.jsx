import { useEffect, useState } from 'react'
import { getCachedOriginalPoster, resolveOriginalPoster } from '../services/originalPoster'

/**
 * Returns the original-language poster path for a movie/TV item.
 * - If item already has `_posterResolved` (e.g. English original fetched via en-US,
 *   or Turkish original fetched via tr-TR), zero extra network calls are made.
 * - For non-English foreign titles (e.g. Korean, Japanese, French), lazily resolves
 *   the true original-language poster once the card nears the viewport.
 */
export const useOriginalPoster = (item, ref) => {
  const id = item?.id
  const mediaType = item?.media_type === 'tv' || (!item?.media_type && item?.first_air_date) ? 'tv' : 'movie'
  const originalLanguage = item?.original_language
  const basePosterPath = item?.poster_path || ''
  const alreadyResolved = Boolean(item?._posterResolved)

  const [resolvedPath, setResolvedPath] = useState(() => {
    if (!id) return basePosterPath
    const cached = getCachedOriginalPoster(id, mediaType)
    return cached || basePosterPath
  })

  useEffect(() => {
    if (!id) {
      setResolvedPath(basePosterPath)
      return undefined
    }

    const cached = getCachedOriginalPoster(id, mediaType)
    if (cached) {
      setResolvedPath(cached)
      return undefined
    }

    setResolvedPath(basePosterPath)

    // Skip extra call if already guaranteed original language or original language unknown
    if (alreadyResolved || !originalLanguage) {
      return undefined
    }

    let cancelled = false
    let observer = null

    const triggerResolve = async () => {
      const nextPath = await resolveOriginalPoster({
        id,
        mediaType,
        originalLanguage,
        fallbackPosterPath: basePosterPath,
      })
      if (!cancelled && nextPath) {
        setResolvedPath(nextPath)
      }
    }

    const node = ref?.current
    if (node && typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            observer?.disconnect()
            triggerResolve()
          }
        },
        { rootMargin: '280px' }
      )
      observer.observe(node)
    } else {
      triggerResolve()
    }

    return () => {
      cancelled = true
      observer?.disconnect()
    }
  }, [id, mediaType, originalLanguage, basePosterPath, alreadyResolved, ref])

  return resolvedPath || basePosterPath
}

export default useOriginalPoster
