import { useEffect, useMemo, useState } from 'react'
import './Search.css'
import { useSearchParams } from 'react-router-dom'
import MovieCard from '../../components/movieCard/movieCard'
import Loading from '../../components/Loading/Loading'
import { fetchTmdbListWithOriginalPosters } from '../../services/tmdbService'
import useTranslation from '../../hooks/useTranslation'

const MAX_RESULTS_PER_PAGE = 20

const Search = () => {
  const [searchParams, setSearchParams] = useSearchParams()
  const { tmdbLang, t } = useTranslation()
  const query = searchParams.get('q')?.trim() || ''
  const currentPage = Math.max(1, Number(searchParams.get('page') || 1))

  const [results, setResults] = useState([])
  const [totalPages, setTotalPages] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    let cancelled = false
    const fetchResults = async () => {
      if (!query) {
        setResults([])
        setTotalPages(0)
        return
      }

      setLoading(true)
      setError(null)
      try {
        const data = await fetchTmdbListWithOriginalPosters('https://api.themoviedb.org/3/search/multi', {
          tmdbLang,
          params: {
            query,
            include_adult: false,
            page: currentPage,
          },
        })

        if (cancelled) return
        const filtered = (data.results || []).filter((item) =>
          ['movie', 'tv'].includes(item.media_type)
        )

        setResults(filtered)
        setTotalPages(Math.min(Number(data.total_pages) || 1, 50))
      } catch (err) {
        if (!cancelled) {
          setError(t('search.error'))
          console.error(err)
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    fetchResults()
    return () => {
      cancelled = true
    }
  }, [query, currentPage, tmdbLang, t])

  const handlePageChange = (page) => {
    const safePage = Math.min(Math.max(page, 1), totalPages || 1)
    const nextParams = new URLSearchParams(searchParams)
    nextParams.set('page', String(safePage))
    setSearchParams(nextParams)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const paginatedResults = useMemo(() => results.slice(0, MAX_RESULTS_PER_PAGE), [results])

  return (
    <div className='search-page'>
      <div className='search-page__header'>
        {query ? <h1>{t('search.pageTitle', { query })}</h1> : <h1>{t('search.pageEmpty')}</h1>}
        <p>{t('search.pageSubtitle')}</p>
      </div>

      {loading && (
        <div className='search-page__state'>
          <Loading />
        </div>
      )}

      {!loading && error && <div className='search-page__state'>{error}</div>}

      {!loading && !error && query && paginatedResults.length === 0 && (
        <div className='search-page__state'>{t('search.noResults', { query })}</div>
      )}

      {!loading && paginatedResults.length > 0 && (
        <>
          <div className='search-grid'>
            {paginatedResults.map((item) => (
              <MovieCard key={`${item.media_type}-${item.id}`} movie={item} />
            ))}
          </div>
          <div className='search-pagination'>
            <button
              type='button'
              onClick={() => handlePageChange(currentPage - 1)}
              disabled={currentPage <= 1}
            >
              {t('genrePage.prevPage')}
            </button>
            <span>{t('search.pageIndicator', { page: currentPage, total: totalPages || 1 })}</span>
            <button
              type='button'
              onClick={() => handlePageChange(currentPage + 1)}
              disabled={totalPages === 0 || currentPage >= totalPages}
            >
              {t('genrePage.nextPage')}
            </button>
          </div>
        </>
      )}
    </div>
  )
}

export default Search
