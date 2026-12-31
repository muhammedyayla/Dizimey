import React, { useEffect, useMemo, useState } from 'react'
import './MovieDetail.css'
import { useNavigate, useParams } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { MdPlayArrow, MdAdd, MdCheck, MdGroups } from 'react-icons/md'
import { getMovieById } from '../../redux/slices/movieDetailSlice'
import { buildTmdbImageUrl, TMDB_IMG_SIZES } from '../../constants/api'
import { WATCH_TOGETHER } from '../../constants/path'
import { addToFavorite, removeFromFavorite } from '../../redux/slices/favoritesSlice'
import { setPlayerConfig } from '../../redux/slices/playerSlice'
import { pushToast } from '../../redux/slices/uiSlice'
import RecommendCard from '../../components/recommendCard/RecommendCard'
import useTranslation from '../../hooks/useTranslation'

const MovieDetail = () => {
  const { id } = useParams()
  const navigate = useNavigate()
  const dispatch = useDispatch()
  const { lang, t } = useTranslation()
  const { movieDetail, status: detailStatus, error: detailError } = useSelector((store) => store.movieDetail)
  const { movies } = useSelector((store) => store.favorite)
  const [isFavorite, setIsFavorite] = useState(false)
  const [trailerKey, setTrailerKey] = useState(null)
  const [logoPath, setLogoPath] = useState(null)

  useEffect(() => {
    setTrailerKey(null)
    setLogoPath(null)
    dispatch(getMovieById({ id, lang }))
  }, [dispatch, id, lang])

  useEffect(() => {
    if (String(movieDetail?.id) !== String(id)) {
      setTrailerKey(null)
      setLogoPath(null)
      return
    }

    const videos = movieDetail?.videos?.results || []
    const trailer =
      videos.find((video) => video.type === 'Trailer' && video.site === 'YouTube' && video.iso_639_1 === 'en') ||
      videos.find((video) => video.type === 'Trailer' && video.site === 'YouTube') ||
      null
    setTrailerKey(trailer?.key || null)

    const logos = movieDetail?.images?.logos || []
    const logo = logos.find((item) => item.iso_639_1 === 'en') || logos[0] || null
    setLogoPath(logo?.file_path || null)
  }, [movieDetail, id])

  useEffect(() => {
    const exists = movies?.some(
      (movie) => String(movie.id) === String(id) && (!movie.media_type || movie.media_type === 'movie')
    )
    setIsFavorite(Boolean(exists))
  }, [movies, id])

  const releaseYear = movieDetail?.release_date
    ? new Date(movieDetail.release_date).getFullYear()
    : movieDetail?.first_air_date
      ? new Date(movieDetail.first_air_date).getFullYear()
      : null
  const runtime = movieDetail?.runtime
    ? `${Math.floor(movieDetail.runtime / 60)} ${t('detail.hoursShort')} ${movieDetail.runtime % 60} ${t('detail.minsShort')}`
    : null

  const director = movieDetail?.credits?.crew?.find((person) => person.job === 'Director')
  const writer = movieDetail?.credits?.crew?.find((person) =>
    ['Writer', 'Screenplay', 'Story'].includes(person.job)
  )
  const cast = movieDetail?.credits?.cast?.slice(0, 6) || []
  const similar = movieDetail?.similar?.results?.slice(0, 14) || []

  const displayTitle =
    movieDetail?.title ||
    movieDetail?.original_title ||
    t('detail.loading')

  const handleFavorite = () => {
    if (!movieDetail?.id) return

    if (isFavorite) {
      dispatch(removeFromFavorite({ id: movieDetail.id, media_type: 'movie' }))
      dispatch(pushToast({ message: t('toast.removedWatchlist', { title: displayTitle }), tone: 'info' }))
    } else {
      dispatch(
        addToFavorite({
          id: movieDetail.id,
          media_type: 'movie',
          title: movieDetail.title,
          vote_average: movieDetail.vote_average,
          poster_path: movieDetail.poster_path,
          original_language: movieDetail.original_language,
        })
      )
      dispatch(pushToast({ message: t('toast.addedWatchlist', { title: displayTitle }), tone: 'success' }))
    }
  }

  const handleWatchTogether = () => {
    if (!movieDetail?.id) return
    navigate(WATCH_TOGETHER, {
      state: {
        presetMedia: {
          id: movieDetail.id,
          tmdbId: movieDetail.id,
          mediaType: 'movie',
          title: displayTitle,
          posterPath: movieDetail.poster_path,
          backdropPath: movieDetail.backdrop_path,
          originalLanguage: movieDetail.original_language,
        },
      },
    })
  }

  const detailMeta = useMemo(() => {
    const list = []
    if (movieDetail?.genres?.length) {
      list.push(movieDetail.genres.map((genre) => genre.name).join(', '))
    }
    if (releaseYear) list.push(releaseYear)
    if (movieDetail?.adult !== undefined) list.push(movieDetail.adult ? '18+' : '13+')
    if (runtime) list.push(runtime)
    return list
  }, [movieDetail, releaseYear, runtime])

  const rating = movieDetail?.vote_average ? movieDetail.vote_average.toFixed(1) : null

  const heroImage = movieDetail?.backdrop_path || movieDetail?.poster_path
  const heroBackgroundUrl = buildTmdbImageUrl(heroImage, TMDB_IMG_SIZES.backdrop)
  const heroLogoUrl = buildTmdbImageUrl(logoPath, TMDB_IMG_SIZES.logo)

  if (detailStatus === 'failed' && !movieDetail?.id) {
    return (
      <div className='detail-page' style={{ padding: '140px 24px 80px', textAlign: 'center', color: '#fff' }}>
        <h2 style={{ marginBottom: '12px' }}>{t('detail.movieLoadError')}</h2>
        <p style={{ marginBottom: '20px', opacity: 0.8 }}>{detailError || t('detail.checkConnection')}</p>
        <button type='button' className='button button--primary' onClick={() => dispatch(getMovieById({ id, lang }))}>
          {t('home.retry')}
        </button>
      </div>
    )
  }

  return (
    <div className='detail-page'>
      <section className='detail-hero'>
        {trailerKey ? (
          <div className='detail-hero__video'>
            <iframe
              title={`${displayTitle} trailer`}
              src={`https://www.youtube.com/embed/${trailerKey}?autoplay=1&mute=1&loop=1&playlist=${trailerKey}&controls=0&showinfo=0&rel=0&iv_load_policy=3&modestbranding=1&playsinline=1`}
              frameBorder='0'
              allow='autoplay; encrypted-media'
              allowFullScreen
              className='detail-hero__video-iframe'
            />
          </div>
        ) : (
          <div
            className='detail-hero__background'
            style={{ backgroundImage: heroBackgroundUrl ? `url(${heroBackgroundUrl})` : undefined }}
          />
        )}
        <div className='detail-hero__overlay' />
        <div className='detail-hero__content'>
          <p className='eyebrow'>{t('detail.movieEyebrow')}</p>
          {heroLogoUrl ? (
            <img src={heroLogoUrl} alt={displayTitle} className='detail-hero__logo' />
          ) : (
            <h1>{displayTitle}</h1>
          )}
          <p className='detail-hero__description'>{movieDetail?.overview}</p>
          {detailMeta.length > 0 && (
            <div className='detail-hero__meta'>
              {detailMeta.map((item, index) => (
                <React.Fragment key={item}>
                  <span>{item}</span>
                  {index < detailMeta.length - 1 && <span className='dot' />}
                </React.Fragment>
              ))}
            </div>
          )}
          <div className='detail-hero__actions'>
            <button
              className='button button--primary'
              type='button'
              onClick={() =>
                dispatch(
                  setPlayerConfig({
                    mediaType: 'movie',
                    tmdbId: movieDetail?.id,
                    title: displayTitle,
                    posterPath: movieDetail?.poster_path,
                  })
                )
              }
            >
              <MdPlayArrow aria-hidden='true' />
              {t('detail.play')}
            </button>
            <button type='button' className='button button--secondary' onClick={handleFavorite}>
              {isFavorite ? <MdCheck aria-hidden='true' /> : <MdAdd aria-hidden='true' />}
              {isFavorite ? t('detail.inMyList') : t('detail.addToList')}
            </button>
            <button type='button' className='button button--ghost' onClick={handleWatchTogether}>
              <MdGroups aria-hidden='true' />
              {t('detail.watchTogether')}
            </button>
          </div>
        </div>
      </section>

      <section className='detail-content'>
        <div className='detail-body'>
          <div className='detail-body__main'>
            <h3>{t('detail.overview')}</h3>
            <p className='detail-body__text'>{movieDetail?.overview}</p>

            <div className='detail-body__section'>
              <h3>{t('detail.cast')}</h3>
              <div className='cast-grid'>
                {cast.length ? (
                  cast.map((person) => {
                    const avatarUrl = buildTmdbImageUrl(person.profile_path, TMDB_IMG_SIZES.avatar)
                    return (
                      <div key={person.cast_id || person.id} className='cast-card'>
                        <div
                          className='cast-card__avatar'
                          style={{
                            backgroundImage: avatarUrl ? `url(${avatarUrl})` : undefined,
                          }}
                        />
                        <p className='cast-card__name'>{person.name}</p>
                        <p className='cast-card__role'>{person.character}</p>
                      </div>
                    )
                  })
                ) : (
                  <p className='detail-body__text'>{t('detail.noCast')}</p>
                )}
              </div>
            </div>
          </div>

          <aside className='detail-body__side'>
            <div>
              <h4>{t('detail.director')}</h4>
              <p>{director?.name || t('detail.unknown')}</p>
            </div>
            <div>
              <h4>{t('detail.writer')}</h4>
              <p>{writer?.name || t('detail.unknown')}</p>
            </div>
            <div>
              <h4>{t('detail.languages')}</h4>
              <p>{movieDetail?.spoken_languages?.map((l) => l.english_name).join(', ') || '—'}</p>
            </div>
            <div>
              <h4>{t('detail.rating')}</h4>
              <p className='rating-pill'>{rating ? `${rating} / 10` : '—'}</p>
            </div>
          </aside>
        </div>
      </section>

      <section className='detail-recommendations'>
        <h3>{t('detail.similar')}</h3>
        <div className='recommendations-grid'>
          {similar.length ? (
            similar.map((item) => (
              <RecommendCard key={item.id} item={{ ...item, media_type: item.media_type || 'movie' }} />
            ))
          ) : (
            <p className='detail-body__text'>{t('detail.noSimilar')}</p>
          )}
        </div>
      </section>
    </div>
  )
}

export default MovieDetail
