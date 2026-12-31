import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import axios from 'axios'
import { MdArrowForward, MdDragIndicator, MdGroups, MdPlayArrow, MdClose } from 'react-icons/md'
import HeroSwiper from '../../components/heroSwiper/HeroSwiper'
import SwiperSection from '../../components/swiperSection/SwiperSection'
import TopRankCard from '../../components/topRankCard/TopRankCard'
import MovieCard from '../../components/movieCard/movieCard'
import WatchProviders from '../../components/watchProviders/WatchProviders'
import Tabs from '../../components/tabs/Tabs'
import GenreSliderRow from '../../components/genreSliderRow/GenreSliderRow'
import Loading from '../../components/Loading/Loading'
import {
  getMovieList,
  getTopRatedMovies,
  getTopRatedTv,
  getTrending,
} from '../../redux/slices/movieListSlice'
import { getGenres } from '../../redux/slices/genreSlice'
import { removeFromFavorite, reorderFavorites } from '../../redux/slices/favoritesSlice'
import { removeWatchProgress } from '../../redux/slices/watchProgressSlice'
import { setPlayerConfig } from '../../redux/slices/playerSlice'
import { pushToast } from '../../redux/slices/uiSlice'
import { buildTmdbImageUrl, TMDB_IMG_SIZES } from '../../constants/api'
import { MY_LIST, WATCH_TOGETHER } from '../../constants/path'
import { API_BASE_URL } from '../../services/backendApi'
import useTranslation from '../../hooks/useTranslation'
import './Home.css'

const Home = () => {
  const dispatch = useDispatch()
  const { lang, t } = useTranslation()

  const {
    movieList,
    topRatedMovies,
    topRatedTv,
    trending,
    loadedLang,
    error: movieListError,
  } = useSelector((store) => store.movieList)
  const { genres, loadedLang: genresLang } = useSelector((store) => store.genre)
  const { movies: favoriteMovies } = useSelector((store) => store.favorite)
  const { entries: continueEntries } = useSelector((store) => store.watchProgress)

  const [topRatedTab, setTopRatedTab] = useState('movies')
  const [activeRoomCount, setActiveRoomCount] = useState(0)
  const [dragIndex, setDragIndex] = useState(null)
  const [dragOverIndex, setDragOverIndex] = useState(null)

  // Fetch core lists & genres on mount and whenever site language changes
  useEffect(() => {
    if (loadedLang !== lang || movieList.length === 0) {
      dispatch(getMovieList(lang))
      dispatch(getTopRatedMovies(lang))
      dispatch(getTopRatedTv(lang))
      dispatch(getTrending(lang))
    }
  }, [dispatch, lang, loadedLang, movieList.length])

  useEffect(() => {
    if (genresLang !== lang || genres.length === 0) {
      dispatch(getGenres(lang))
    }
  }, [dispatch, lang, genresLang, genres.length])

  // Silently fetch live Watch Together room count if backend is online
  useEffect(() => {
    let cancelled = false
    axios
      .get(`${API_BASE_URL}/rooms`, { timeout: 3500 })
      .then((res) => {
        if (!cancelled && Array.isArray(res.data?.rooms)) {
          setActiveRoomCount(res.data.rooms.length)
        }
      })
      .catch(() => {
        // Backend offline or schema not applied yet
      })
    return () => {
      cancelled = true
    }
  }, [])

  const getGenreName = (genreIds) => {
    if (!genreIds || genreIds.length === 0) return ''
    const found = genres.find((g) => g.id === genreIds[0])
    return found ? found.name : ''
  }

  const featuredMovies = useMemo(() => trending.slice(0, 10), [trending])
  const topTen = useMemo(() => movieList.slice(0, 10), [movieList])
  const trendingNow = useMemo(() => trending.slice(0, 20), [trending])
  const topRatedList = useMemo(
    () => (topRatedTab === 'movies' ? topRatedMovies : topRatedTv),
    [topRatedTab, topRatedMovies, topRatedTv]
  )

  const handleRemoveContinue = (event, entry) => {
    event.preventDefault()
    event.stopPropagation()
    dispatch(removeWatchProgress(entry))
  }

  const handleRemoveFavorite = (event, movie) => {
    event.preventDefault()
    event.stopPropagation()
    dispatch(removeFromFavorite(movie))
    dispatch(
      pushToast({
        message: t('toast.removedWatchlist', { title: movie.title || movie.name }),
        tone: 'info',
      })
    )
  }

  const handleContinueClick = (entry) => {
    dispatch(
      setPlayerConfig({
        mediaType: entry.type === 'movie' ? 'movie' : 'tv',
        tmdbId: entry.id,
        title: entry.title,
        season: entry.season || 1,
        episode: entry.episode || 1,
        posterPath: entry.poster_path,
      })
    )
  }

  const handlePlay = (movie) => {
    dispatch(
      setPlayerConfig({
        mediaType: movie.media_type || (movie.first_air_date ? 'tv' : 'movie'),
        tmdbId: movie.id,
        title: movie.title || movie.name,
        season: 1,
        episode: 1,
        posterPath: movie.poster_path,
      })
    )
  }

  const scrollToGenreRow = (genreId) => {
    const el = document.getElementById(`genre-row-${genreId}`)
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }

  const handleWatchlistDrop = (targetIdx) => {
    if (dragIndex !== null && dragIndex !== targetIdx) {
      dispatch(reorderFavorites({ fromIndex: dragIndex, toIndex: targetIdx }))
      dispatch(pushToast({ message: t('toast.reorderedWatchlist'), tone: 'success' }))
    }
    setDragIndex(null)
    setDragOverIndex(null)
  }

  return (
    <div className='home'>
      {movieListError && movieList.length === 0 && trending.length === 0 && (
        <div role='alert' className='home__error-banner'>
          <p>
            {t('home.errorLoad')}: {movieListError}
          </p>
          <button
            type='button'
            className='button button--primary'
            onClick={() => {
              dispatch(getMovieList(lang))
              dispatch(getTopRatedMovies(lang))
              dispatch(getTopRatedTv(lang))
              dispatch(getTrending(lang))
            }}
          >
            {t('home.retry')}
          </button>
        </div>
      )}

      <HeroSwiper movies={featuredMovies} genres={genres} onPlay={handlePlay} />

      {/* Quick Genre Jump Navigator */}
      {genres.length > 0 && (
        <section className='home-genre-bar' aria-label={t('home.genreExplore')}>
          <div className='home-genre-bar__inner'>
            {genres.map((genre) => (
              <button
                key={genre.id}
                type='button'
                className='home-genre-bar__chip'
                onClick={() => scrollToGenreRow(genre.id)}
              >
                {genre.name}
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Continue Watching */}
      {continueEntries.length > 0 && (
        <SwiperSection title={t('home.continueWatching')} slidesPerView='auto' spaceBetween={18}>
          {continueEntries.map((entry) => {
            const progress = Math.min(100, Math.max(0, ((entry.time || 0) / (entry.duration || 1)) * 100))
            const posterUrl = buildTmdbImageUrl(entry.poster_path, TMDB_IMG_SIZES.poster)

            return (
              <div
                key={entry.key}
                className='continue-card'
                onClick={() => handleContinueClick(entry)}
              >
                <div
                  className='continue-card__media'
                  style={{ backgroundImage: posterUrl ? `url(${posterUrl})` : undefined }}
                >
                  {!posterUrl && (
                    <div className='continue-card__placeholder'>
                      <span>{entry.title?.charAt(0) || '?'}</span>
                    </div>
                  )}
                  <div className='continue-card__play-badge' aria-hidden='true'>
                    <MdPlayArrow />
                  </div>
                  <button
                    type='button'
                    className='continue-card__remove'
                    aria-label={t('home.removeContinue')}
                    onClick={(event) => handleRemoveContinue(event, entry)}
                  >
                    <MdClose />
                  </button>
                  <div className='continue-card__progress'>
                    <div className='continue-card__progress-bar' style={{ width: `${progress}%` }} />
                  </div>
                </div>
                <p title={entry.title}>{entry.title || t('home.untitled')}</p>
              </div>
            )
          })}
        </SwiperSection>
      )}

      {/* Drag-to-Reorder Watchlist */}
      {favoriteMovies && favoriteMovies.length > 0 && (
        <SwiperSection
          title={t('home.watchlist')}
          subtitle={t('home.watchlistHint')}
          slidesPerView='auto'
          spaceBetween={18}
          headerRight={
            <Link to={MY_LIST} className='swiper-section__see-all'>
              <span>{t('home.seeAll')}</span>
              <MdArrowForward aria-hidden='true' />
            </Link>
          }
        >
          {favoriteMovies.map((movie, idx) => {
            const posterUrl = buildTmdbImageUrl(movie.poster_path, TMDB_IMG_SIZES.poster)
            const label = movie.title || movie.name || t('home.untitled')

            return (
              <div
                key={`${movie.media_type || 'movie'}-${movie.id}`}
                draggable
                onDragStart={() => setDragIndex(idx)}
                onDragOver={(e) => {
                  e.preventDefault()
                  if (dragOverIndex !== idx) setDragOverIndex(idx)
                }}
                onDragLeave={() => {
                  if (dragOverIndex === idx) setDragOverIndex(null)
                }}
                onDrop={(e) => {
                  e.preventDefault()
                  handleWatchlistDrop(idx)
                }}
                onDragEnd={() => {
                  setDragIndex(null)
                  setDragOverIndex(null)
                }}
                className={`continue-card continue-card--draggable ${dragIndex === idx ? 'is-dragging' : ''} ${dragOverIndex === idx ? 'is-drop-target' : ''}`}
                onClick={() => handlePlay(movie)}
              >
                <div
                  className='continue-card__media'
                  style={{ backgroundImage: posterUrl ? `url(${posterUrl})` : undefined }}
                >
                  {!posterUrl && (
                    <div className='continue-card__placeholder'>
                      <span>{label.charAt(0)}</span>
                    </div>
                  )}
                  <span className='continue-card__drag-pill' aria-hidden='true'>
                    <MdDragIndicator />
                  </span>
                  <button
                    type='button'
                    className='continue-card__remove'
                    aria-label={t('home.removeWatchlist')}
                    onClick={(event) => handleRemoveFavorite(event, movie)}
                  >
                    <MdClose />
                  </button>
                </div>
                <p title={label}>{label}</p>
              </div>
            )
          })}
        </SwiperSection>
      )}

      {/* Watch Together Spotlight */}
      <section className='home-wt-banner dzm-reveal'>
        <div className='home-wt-banner__card'>
          <div className='home-wt-banner__copy'>
            <span className='home-wt-banner__eyebrow'>
              <span className='home-wt-banner__pulse' />
              {t('home.wtSpotlightEyebrow')}
              {activeRoomCount > 0 && ` • ${t('home.wtActiveRooms', { count: activeRoomCount })}`}
            </span>
            <h2>{t('home.wtSpotlightTitle')}</h2>
            <p>{t('home.wtSpotlightDesc')}</p>
          </div>
          <div className='home-wt-banner__action'>
            <Link to={WATCH_TOGETHER} className='button button--primary'>
              <MdGroups aria-hidden='true' />
              <span>{t('home.wtSpotlightCta')}</span>
              <MdArrowForward aria-hidden='true' />
            </Link>
          </div>
        </div>
      </section>

      {/* TOP 10 */}
      <SwiperSection
        titleBig={t('home.top10Big')}
        titleSmall={t('home.top10Small')}
        slidesPerView='auto'
        spaceBetween={18}
      >
        {topTen.map((movie, index) => (
          <TopRankCard
            key={movie.id}
            movie={movie}
            index={index}
            genre={getGenreName(movie.genre_ids)}
          />
        ))}
      </SwiperSection>

      {/* Trending This Week */}
      <SwiperSection title={t('home.trendingWeek')} slidesPerView='auto' spaceBetween={18}>
        {trendingNow.map((movie) => (
          <MovieCard
            key={`${movie.media_type || 'movie'}-${movie.id}`}
            movie={{ ...movie, media_type: movie.media_type || 'movie' }}
          />
        ))}
      </SwiperSection>

      {/* Top Rated */}
      <SwiperSection
        title={t('home.topRated')}
        slidesPerView='auto'
        spaceBetween={18}
        headerRight={
          <Tabs
            value={topRatedTab}
            onChange={setTopRatedTab}
            tabs={[
              { value: 'movies', label: t('home.movies') },
              { value: 'tv', label: t('home.series') },
            ]}
          />
        }
      >
        {topRatedList.length > 0 ? (
          topRatedList.slice(0, 20).map((item) => (
            <MovieCard
              key={`${topRatedTab}-${item.id}`}
              movie={{ ...item, media_type: topRatedTab === 'movies' ? 'movie' : 'tv' }}
            />
          ))
        ) : (
          <div className='state'>
            <Loading />
          </div>
        )}
      </SwiperSection>

      {/* Streaming Platforms */}
      <WatchProviders />

      {/* Dedicated 20-Movie Slider for EVERY SINGLE TMDB Genre + Show More -> /genre/:genreId */}
      <div className='home-genres-stack'>
        {genres.map((genre, index) => (
          <GenreSliderRow key={genre.id} genre={genre} eager={index < 2} />
        ))}
      </div>
    </div>
  )
}

export default Home
