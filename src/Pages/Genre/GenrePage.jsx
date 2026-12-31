import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { MdArrowBack, MdChevronLeft, MdChevronRight, MdFilterList } from 'react-icons/md'
import { API_MOVIE_LIST_URL, buildTmdbImageUrl, TMDB_IMG_SIZES } from '../../constants/api'
import { HOME } from '../../constants/path'
import { getGenres } from '../../redux/slices/genreSlice'
import { fetchTmdbListWithOriginalPosters } from '../../services/tmdbService'
import useTranslation from '../../hooks/useTranslation'
import MovieCard from '../../components/movieCard/movieCard'
import './GenrePage.css'

const CURRENT_YEAR = new Date().getFullYear()
const YEAR_OPTIONS = Array.from({ length: 42 }, (_, idx) => CURRENT_YEAR - idx)
const SKELETON_COUNT = 15

const GenrePage = () => {
  const { genreId } = useParams()
  const navigate = useNavigate()
  const dispatch = useDispatch()
  const [searchParams, setSearchParams] = useSearchParams()
  const { lang, tmdbLang, t } = useTranslation()

  const { genres, loadedLang: genresLang } = useSelector((state) => state.genre)

  const page = Math.max(1, Number(searchParams.get('page') || 1))
  const sortBy = searchParams.get('sort') || 'popularity.desc'
  const year = searchParams.get('year') || ''

  const [movies, setMovies] = useState([])
  const [totalPages, setTotalPages] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    if (genresLang !== lang || genres.length === 0) {
      dispatch(getGenres(lang))
    }
  }, [dispatch, lang, genresLang, genres.length])

  const activeGenre = useMemo(
    () => genres.find((g) => String(g.id) === String(genreId)),
    [genres, genreId]
  )

  useEffect(() => {
    let cancelled = false
    const fetchGenreMovies = async () => {
      setLoading(true)
      setError(null)
      try {
        const params = {
          with_genres: genreId,
          sort_by: sortBy,
          page,
        }
        if (sortBy === 'vote_average.desc') {
          params['vote_count.gte'] = 250
        }
        if (year) {
          params.primary_release_year = year
        }

        const data = await fetchTmdbListWithOriginalPosters(API_MOVIE_LIST_URL, {
          tmdbLang,
          defaultMediaType: 'movie',
          params,
        })

        if (!cancelled) {
          setMovies(data.results || [])
          setTotalPages(Math.min(50, Math.max(1, Number(data.total_pages) || 1)))
        }
      } catch {
        if (!cancelled) {
          setError(t('home.errorLoad'))
          setMovies([])
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    fetchGenreMovies()
    return () => {
      cancelled = true
    }
  }, [genreId, page, sortBy, year, tmdbLang, t])

  const updateFilter = (updates) => {
    const next = new URLSearchParams(searchParams)
    Object.entries(updates).forEach(([k, v]) => {
      if (!v) next.delete(k)
      else next.set(k, String(v))
    })
    setSearchParams(next)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const heroBackdrop = buildTmdbImageUrl(
    movies[0]?.backdrop_path || movies[0]?.poster_path,
    TMDB_IMG_SIZES.backdrop
  )
  const genreTitle = activeGenre?.name || `#${genreId}`

  const pageNumbers = useMemo(() => {
    const pages = []
    const start = Math.max(1, page - 2)
    const end = Math.min(totalPages, start + 4)
    for (let i = Math.max(1, end - 4); i <= end; i += 1) {
      pages.push(i)
    }
    return pages
  }, [page, totalPages])

  return (
    <div className='genre-page'>
      <section className='genre-page__hero'>
        <div
          className='genre-page__hero-bg'
          style={{ backgroundImage: heroBackdrop ? `url(${heroBackdrop})` : undefined }}
        />
        <div className='genre-page__hero-overlay' />
        <div className='genre-page__hero-content'>
          <Link to={HOME} className='genre-page__back'>
            <MdArrowBack />
            <span>{t('genrePage.backHome')}</span>
          </Link>
          <p className='eyebrow'>{t('genrePage.eyebrow')}</p>
          <h1>{genreTitle}</h1>
          <p className='genre-page__subtitle'>
            {t('genrePage.subtitle', { genre: genreTitle })}
          </p>
        </div>
      </section>

      {/* Genre Switcher Pills */}
      {genres.length > 0 && (
        <div className='genre-page__switcher'>
          {genres.map((g) => (
            <button
              key={g.id}
              type='button'
              className={`genre-page__pill ${String(g.id) === String(genreId) ? 'is-active' : ''}`}
              onClick={() => navigate(`/genre/${g.id}`)}
            >
              {g.name}
            </button>
          ))}
        </div>
      )}

      {/* Filter & Sort Controls */}
      <div className='genre-page__toolbar'>
        <div className='genre-page__filters'>
          <span className='genre-page__filter-icon' aria-hidden='true'>
            <MdFilterList />
          </span>

          <select
            value={sortBy}
            onChange={(e) => updateFilter({ sort: e.target.value, page: 1 })}
            className='genre-page__select'
            aria-label='Sort'
          >
            <option value='popularity.desc'>{t('genrePage.sortPopular')}</option>
            <option value='vote_average.desc'>{t('genrePage.sortTopRated')}</option>
            <option value='primary_release_date.desc'>{t('genrePage.sortNewest')}</option>
            <option value='vote_count.desc'>{t('genrePage.sortMostVoted')}</option>
          </select>

          <select
            value={year}
            onChange={(e) => updateFilter({ year: e.target.value, page: 1 })}
            className='genre-page__select'
            aria-label='Year'
          >
            <option value=''>{t('genrePage.allYears')}</option>
            {YEAR_OPTIONS.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>

        <span className='genre-page__page-meta'>
          {t('genrePage.resultsCount', { page, total: totalPages })}
        </span>
      </div>

      {/* Movie Grid */}
      <div className='genre-page__body'>
        {error ? (
          <div className='genre-page__state'>
            <p>{error}</p>
            <button
              type='button'
              className='button button--primary'
              onClick={() => updateFilter({ page })}
            >
              {t('home.retry')}
            </button>
          </div>
        ) : loading ? (
          <div className='genre-page__grid'>
            {Array.from({ length: SKELETON_COUNT }, (_, idx) => (
              <div key={idx} className='genre-page__skeleton dzm-skeleton' />
            ))}
          </div>
        ) : movies.length === 0 ? (
          <div className='genre-page__state'>
            <p>{t('genrePage.noResults')}</p>
          </div>
        ) : (
          <>
            <div className='genre-page__grid'>
              {movies.map((movie) => (
                <div key={movie.id} className='genre-page__card-slot dzm-reveal'>
                  <MovieCard movie={{ ...movie, media_type: 'movie' }} />
                </div>
              ))}
            </div>

            <div className='genre-page__pagination'>
              <button
                type='button'
                className='genre-page__page-btn'
                disabled={page <= 1}
                onClick={() => updateFilter({ page: page - 1 })}
              >
                <MdChevronLeft />
                <span>{t('genrePage.prevPage')}</span>
              </button>

              <div className='genre-page__page-numbers'>
                {pageNumbers.map((num) => (
                  <button
                    key={num}
                    type='button'
                    className={`genre-page__page-num ${num === page ? 'is-active' : ''}`}
                    onClick={() => updateFilter({ page: num })}
                  >
                    {num}
                  </button>
                ))}
              </div>

              <button
                type='button'
                className='genre-page__page-btn'
                disabled={page >= totalPages}
                onClick={() => updateFilter({ page: page + 1 })}
              >
                <span>{t('genrePage.nextPage')}</span>
                <MdChevronRight />
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

export default GenrePage
