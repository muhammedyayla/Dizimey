import { useEffect, useMemo, useState } from 'react'
import './Home.css'
import Genres from '../../components/genres/genres'
import MovieCard from '../../components/movieCard/movieCard'
import SwiperSection from '../../components/swiperSection/SwiperSection'
import HeroSwiper from '../../components/heroSwiper/HeroSwiper'
import WatchProviders from '../../components/watchProviders/WatchProviders'
import Tabs from '../../components/tabs/Tabs'
import { useDispatch, useSelector } from 'react-redux'
import { removeFromFavorite } from '../../redux/slices/favoritesSlice'
import { removeWatchProgress } from '../../redux/slices/watchProgressSlice'
import { getMovieList, getMovieListByGenre, getTopRatedMovies, getTopRatedTv, getTrending } from '../../redux/slices/movieListSlice'
import { buildTmdbImageUrl, TMDB_IMG_SIZES } from '../../constants/api'
import Loading from '../../components/Loading/Loading'
import { setPlayerConfig } from '../../redux/slices/playerSlice'
import TopRankCard from '../../components/topRankCard/TopRankCard'

const Home = () => {
  const dispatch = useDispatch()
  const { movieList, genreMovieList, topRatedMovies, topRatedTv, trending, error: movieListError } = useSelector((store) => store.movieList)
  const { genres } = useSelector((store) => store.genre)
  const { movies: favoriteMovies } = useSelector((store) => store.favorite)
  const { entries: continueEntries } = useSelector((store) => store.watchProgress)
  const [selectedGenre, setSelectedGenre] = useState(null)
  const [isFetching, setIsFetching] = useState(false)
  const [topRatedTab, setTopRatedTab] = useState('movies')

  useEffect(() => {
    if (movieList.length === 0) dispatch(getMovieList())
    if (topRatedMovies.length === 0) dispatch(getTopRatedMovies())
    if (topRatedTv.length === 0) dispatch(getTopRatedTv())
    if (trending.length === 0) dispatch(getTrending())
  }, [dispatch, movieList.length, topRatedMovies.length, topRatedTv.length, trending.length])

  useEffect(() => {
    if (!selectedGenre?.id) return undefined
    let isMounted = true
    const fetchGenreMovies = async () => {
      setIsFetching(true)
      try {
        await dispatch(getMovieListByGenre(selectedGenre.id)).unwrap()
      } catch (error) {
        console.error('Tür film listesi alınırken hata oluştu', error)
      } finally {
        if (isMounted) {
          setIsFetching(false)
        }
      }
    }
    fetchGenreMovies()
    return () => {
      isMounted = false
    }
  }, [dispatch, selectedGenre])

  // Genre ID'den isim bulma yardımcısı
  const getGenreName = (genreIds) => {
    if (!genreIds || genreIds.length === 0) return ''
    const genre = genres.find(g => g.id === genreIds[0])
    return genre ? genre.name : ''
  }

  const featuredMovies = useMemo(() => trending.slice(0, 10), [trending])
  const topTen = useMemo(() => movieList.slice(0, 10), [movieList])
  const trendingNow = useMemo(() => movieList.slice(10, 16), [movieList])
  const topRatedList = useMemo(() => topRatedTab === 'movies' ? topRatedMovies : topRatedTv, [topRatedTab, topRatedMovies, topRatedTv])

  const handleRemoveContinue = (event, entry) => {
    event.preventDefault()
    event.stopPropagation()
    dispatch(removeWatchProgress(entry))
  }

  const handleRemoveFavorite = (event, movie) => {
    event.preventDefault()
    event.stopPropagation()
    dispatch(removeFromFavorite(movie))
  }

  const handleContinueClick = (entry) => {
    dispatch(setPlayerConfig({
      mediaType: entry.type === 'movie' ? 'movie' : 'tv',
      tmdbId: entry.id,
      title: entry.title,
      season: entry.season || 1,
      episode: entry.episode || 1,
      posterPath: entry.poster_path
    }))
  }

  const handlePlay = (movie) => {
    dispatch(setPlayerConfig({
      mediaType: movie.media_type || (movie.first_air_date ? 'tv' : 'movie'),
      tmdbId: movie.id,
      title: movie.title || movie.name,
      season: 1,
      episode: 1,
      posterPath: movie.poster_path
    }))
  }

  return (
    <div className='home'>
      {movieListError && movieList.length === 0 && trending.length === 0 && (
        <div
          role='alert'
          style={{
            margin: '96px auto 16px',
            maxWidth: '640px',
            padding: '16px 20px',
            borderRadius: '12px',
            background: 'rgba(234, 42, 51, 0.12)',
            border: '1px solid rgba(234, 42, 51, 0.35)',
            color: '#fff',
            textAlign: 'center',
          }}
        >
          <p style={{ marginBottom: '12px' }}>İçerikler yüklenirken bir hata oluştu: {movieListError}</p>
          <button
            type='button'
            className='button button--primary'
            onClick={() => {
              dispatch(getMovieList())
              dispatch(getTopRatedMovies())
              dispatch(getTopRatedTv())
              dispatch(getTrending())
            }}
          >
            Tekrar Dene
          </button>
        </div>
      )}

      <HeroSwiper movies={featuredMovies} genres={genres} onPlay={handlePlay} />

      {continueEntries.length > 0 && (
        <SwiperSection title="Continue Watching" slidesPerView="auto" spaceBetween={20}>
          {continueEntries.map((entry) => {
            const progress = Math.min(100, Math.max(0, ((entry.time || 0) / (entry.duration || 1)) * 100))
            const posterUrl = buildTmdbImageUrl(entry.poster_path, TMDB_IMG_SIZES.card)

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
                    <div className="continue-card__placeholder">
                      <span>{entry.title?.charAt(0) || '?'}</span>
                    </div>
                  )}
                  <button
                    type='button'
                    className='continue-card__remove'
                    aria-label='Devam kaydını sil'
                    onClick={(event) => handleRemoveContinue(event, entry)}
                  >
                    ×
                  </button>
                  <div className='continue-card__progress'>
                    <div className='continue-card__progress-bar' style={{ width: `${progress}%` }} />
                  </div>
                </div>
                <p title={entry.title}>{entry.title || 'Adsız İçerik'}</p>
              </div>
            )
          })}
        </SwiperSection>
      )}


      {favoriteMovies && favoriteMovies.length > 0 && (
        <SwiperSection title="Watchlist" slidesPerView="auto" spaceBetween={20}>
          {favoriteMovies.map((movie) => {
            const posterUrl = buildTmdbImageUrl(movie.poster_path, TMDB_IMG_SIZES.card)

            return (
              <div
                key={`${movie.media_type || 'movie'}-${movie.id}`}
                className='continue-card'
                onClick={() => handlePlay(movie)}
              >
                <div
                  className='continue-card__media'
                  style={{ backgroundImage: posterUrl ? `url(${posterUrl})` : undefined }}
                >
                  {!posterUrl && (
                    <div className="continue-card__placeholder">
                      <span>{(movie.title || movie.name || '?').charAt(0)}</span>
                    </div>
                  )}
                  <button
                    type='button'
                    className='continue-card__remove'
                    aria-label='Listeden çıkar'
                    onClick={(event) => handleRemoveFavorite(event, movie)}
                  >
                    ×
                  </button>
                </div>
                <p title={movie.title || movie.name}>{movie.title || movie.name}</p>
              </div>
            )
          })}
        </SwiperSection>
      )}

      <SwiperSection titleBig="TOP 10" titleSmall="CONTENT TODAY" slidesPerView="auto" spaceBetween={16}>
        {topTen.map((movie, index) => (
          <TopRankCard
            key={movie.id}
            movie={movie}
            index={index}
            genre={getGenreName(movie.genre_ids)}
          />
        ))}
      </SwiperSection>

      <SwiperSection title="Bu Haftanın Trend Olanları" slidesPerView="auto" spaceBetween={16}>
        {trendingNow.map((movie) => (
          <MovieCard key={movie.id} movie={{ ...movie, media_type: movie.media_type || 'movie' }} />
        ))}
      </SwiperSection>

      <SwiperSection
        title="En Yüksek Puanlılar"
        slidesPerView="auto"
        spaceBetween={16}
        headerRight={
          <Tabs
            value={topRatedTab}
            onChange={setTopRatedTab}
            tabs={[
              { value: 'movies', label: 'Filmler' },
              { value: 'tv', label: 'Diziler' },
            ]}
          />
        }
      >
        {topRatedList.length > 0 ? (
          topRatedList.slice(0, 20).map((item) => (
            <MovieCard key={item.id} movie={{ ...item, media_type: topRatedTab === 'movies' ? 'movie' : 'tv' }} />
          ))
        ) : (
          <div className='state'>
            <Loading />
          </div>
        )}
      </SwiperSection>

      <WatchProviders />

      <Genres setSelectedGenre={setSelectedGenre} />

      {selectedGenre && (
        <SwiperSection title={selectedGenre.name} slidesPerView="auto" spaceBetween={16}>
          {isFetching ? (
            <div className='state'>
              <Loading />
            </div>
          ) : (
            genreMovieList.slice(0, 20).map((movie) => (
              <MovieCard key={movie.id} movie={{ ...movie, media_type: 'movie' }} />
            ))
          )}
        </SwiperSection>
      )}
    </div>
  )
}

export default Home
