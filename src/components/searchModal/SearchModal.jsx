import { useState, useEffect, useCallback, useRef } from 'react'
import { MdSearch, MdClose, MdExpandMore, MdPlayArrow, MdInfo, MdArrowForward } from 'react-icons/md'
import { Link } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { buildTmdbImageUrl, TMDB_IMG_SIZES } from '../../constants/api'
import { SEARCH } from '../../constants/path'
import { fetchTmdbListWithOriginalPosters } from '../../services/tmdbService'
import { setPlayerConfig } from '../../redux/slices/playerSlice'
import useTranslation from '../../hooks/useTranslation'
import './SearchModal.css'

const SEARCH_MODAL_TABS = [
  { id: 'multi', labelKey: 'search.tabAll', endpoint: 'https://api.themoviedb.org/3/search/multi' },
  { id: 'movie', labelKey: 'search.tabMovies', endpoint: 'https://api.themoviedb.org/3/search/movie', defaultMediaType: 'movie' },
  { id: 'tv', labelKey: 'search.tabSeries', endpoint: 'https://api.themoviedb.org/3/search/tv', defaultMediaType: 'tv' },
  { id: 'anime', labelKey: 'search.tabAnimes', endpoint: 'https://api.themoviedb.org/3/search/tv', defaultMediaType: 'tv', genre: 16 },
]

const SearchItem = ({ item, isExpanded, onToggle, onCloseModal }) => {
  const dispatch = useDispatch()
  const { genres } = useSelector((state) => state.genre)
  const { t } = useTranslation()

  const title = item.title || item.name || item.original_title || item.original_name || t('home.untitled')
  const year = (item.release_date || item.first_air_date)?.split('-')[0]
  const rating = item.vote_average ? Number(item.vote_average).toFixed(1) : '—'
  const typeKey = item.media_type === 'tv' ? 'tv' : 'movie'
  const mediaType = typeKey === 'tv' ? t('card.series') : t('card.movie')
  const detailPath = `/${typeKey}/${item.id}`

  const genreNames = item.genre_ids
    ? item.genre_ids
        .map((id) => genres.find((g) => g.id === id)?.name)
        .filter(Boolean)
        .slice(0, 2)
        .join(', ')
    : ''

  const thumbUrl = buildTmdbImageUrl(item.poster_path, TMDB_IMG_SIZES.avatar)

  const handlePlay = (e) => {
    e.stopPropagation()
    dispatch(
      setPlayerConfig({
        mediaType: typeKey,
        tmdbId: item.id,
        title,
        posterPath: item.poster_path,
      })
    )
    onCloseModal()
  }

  return (
    <div className={`search-modal__item ${isExpanded ? 'is-expanded' : ''}`}>
      <div className='search-modal__item-header' onClick={onToggle}>
        <div className='search-modal__item-thumb'>
          {thumbUrl ? (
            <img src={thumbUrl} alt={title} />
          ) : (
            <div className='search-modal__item-thumb-placeholder'>{title.charAt(0)}</div>
          )}
        </div>

        <div className='search-modal__item-info'>
          <h4 className='search-modal__item-title'>{title}</h4>
          <p className='search-modal__item-meta'>
            {mediaType} {year ? `• ${year}` : ''} • ★ {rating} {genreNames && `• ${genreNames}`}
          </p>
        </div>

        <div className='search-modal__item-chevron'>
          <MdExpandMore />
        </div>
      </div>

      {isExpanded && (
        <div className='search-modal__item-details'>
          <p className='search-modal__item-overview'>{item.overview || t('detail.noDescription')}</p>
          <div className='search-modal__item-actions'>
            <button type='button' className='search-modal__btn search-modal__btn--play' onClick={handlePlay}>
              <MdPlayArrow /> {t('search.play')}
            </button>
            <Link to={detailPath} className='search-modal__btn search-modal__btn--more' onClick={onCloseModal}>
              <MdInfo /> {t('search.seeMore')}
            </Link>
          </div>
        </div>
      )}
    </div>
  )
}

const SearchModal = ({ open, onClose }) => {
  const { tmdbLang, t } = useTranslation()
  const [activeTab, setActiveTab] = useState('multi')
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [loading, setLoading] = useState(false)
  const [expandedKey, setExpandedKey] = useState(null)
  const inputRef = useRef(null)
  const requestSeqRef = useRef(0)

  useEffect(() => {
    if (!open) {
      setExpandedKey(null)
      return undefined
    }

    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    if (inputRef.current) {
      inputRef.current.focus({ preventScroll: true })
    }

    return () => {
      document.body.style.overflow = prevOverflow
    }
  }, [open])

  useEffect(() => {
    const handleEsc = (e) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleEsc)
    return () => window.removeEventListener('keydown', handleEsc)
  }, [onClose])

  const performSearch = useCallback(
    async (searchQuery, tabId) => {
      const reqId = ++requestSeqRef.current
      if (!searchQuery.trim()) {
        setResults([])
        setLoading(false)
        return
      }

      setLoading(true)
      const tab = SEARCH_MODAL_TABS.find((item) => item.id === tabId) || SEARCH_MODAL_TABS[0]

      try {
        const resData = await fetchTmdbListWithOriginalPosters(tab.endpoint, {
          tmdbLang,
          defaultMediaType: tab.defaultMediaType,
          params: {
            query: searchQuery.trim(),
            page: 1,
            include_adult: false,
          },
        })

        if (requestSeqRef.current !== reqId) return

        // Filter out TMDB `person` entries so every link resolves to a valid /movie/:id or /tv/:id
        let data = (resData.results || []).filter(
          (item) => item.media_type === 'movie' || item.media_type === 'tv'
        )

        if (tabId === 'anime' && tab.genre) {
          data = data.filter((item) => item.genre_ids?.includes(tab.genre))
        }

        setResults(data)
      } catch (error) {
        if (requestSeqRef.current === reqId) {
          console.error('Search error:', error)
          setResults([])
        }
      } finally {
        if (requestSeqRef.current === reqId) {
          setLoading(false)
        }
      }
    },
    [tmdbLang]
  )

  useEffect(() => {
    if (!open) return undefined
    const timer = setTimeout(() => {
      performSearch(query, activeTab)
    }, 300)
    return () => clearTimeout(timer)
  }, [open, query, activeTab, performSearch])

  if (!open) return null

  return (
    <div className='search-modal' onClick={onClose}>
      <div className='search-modal__container' onClick={(e) => e.stopPropagation()}>
        <div className='search-modal__header'>
          <h2>{t('search.title')}</h2>
          <button
            type='button'
            className='search-modal__close'
            onClick={onClose}
            aria-label={t('player.close')}
          >
            <MdClose />
          </button>
        </div>

        <div className='search-modal__tabs'>
          {SEARCH_MODAL_TABS.map((tab) => (
            <button
              type='button'
              key={tab.id}
              className={`search-modal__tab ${activeTab === tab.id ? 'is-active' : ''}`}
              onClick={() => setActiveTab(tab.id)}
            >
              {t(tab.labelKey)}
            </button>
          ))}
        </div>

        <div className='search-modal__search-box'>
          <MdSearch className='search-modal__search-icon' />
          <input
            ref={inputRef}
            type='text'
            placeholder={t('search.placeholder')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        <div className='search-modal__results'>
          {loading ? (
            <div className='search-modal__state'>{t('search.searching')}</div>
          ) : results.length > 0 ? (
            <>
              <div className='search-modal__list'>
                {results.map((item) => {
                  const mediaType = item.media_type === 'tv' ? 'tv' : 'movie'
                  const rowKey = `${mediaType}-${item.id}`
                  return (
                    <SearchItem
                      key={rowKey}
                      item={{ ...item, media_type: mediaType }}
                      isExpanded={expandedKey === rowKey}
                      onToggle={() => setExpandedKey(expandedKey === rowKey ? null : rowKey)}
                      onCloseModal={onClose}
                    />
                  )
                })}
              </div>
              {query.trim() && (
                <div style={{ padding: '14px 4px 4px', display: 'flex', justifyContent: 'center' }}>
                  <Link
                    to={`${SEARCH}?q=${encodeURIComponent(query.trim())}&page=1`}
                    className='button button--secondary'
                    onClick={onClose}
                  >
                    <span>{t('search.viewAllResults')}</span>
                    <MdArrowForward />
                  </Link>
                </div>
              )}
            </>
          ) : query.trim() ? (
            <div className='search-modal__state'>{t('search.noResults', { query })}</div>
          ) : (
            <div className='search-modal__state'>{t('search.startTyping')}</div>
          )}
        </div>
      </div>
    </div>
  )
}

export default SearchModal
