import { useState, useEffect, useRef } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { Link } from 'react-router-dom'
import { FaStar } from 'react-icons/fa6'
import { MdPlayArrow, MdAdd, MdCheck, MdDragIndicator } from 'react-icons/md'
import useTrailerHover from '../../hooks/useTrailerHover'
import useOriginalPoster from '../../hooks/useOriginalPoster'
import useTranslation from '../../hooks/useTranslation'
import { useCardDrag } from '../../context/dragDropStore'
import { buildTmdbImageUrl, TMDB_IMG_SIZES } from '../../constants/api'
import { addToFavorite, removeFromFavorite } from '../../redux/slices/favoritesSlice'
import { setPlayerConfig } from '../../redux/slices/playerSlice'
import { pushToast } from '../../redux/slices/uiSlice'
import CardTrailerOverlay from '../common/CardTrailerOverlay'
import './movieCard.css'

const MovieCard = ({ movie }) => {
  const cardRef = useRef(null)
  const dispatch = useDispatch()
  const { t } = useTranslation()
  const { startCardDrag, endCardDrag } = useCardDrag()
  const favoriteMovies = useSelector((state) => state.favorite.movies)

  const { id, vote_average, backdrop_path, media_type } = movie
  const resolvedType = media_type === 'tv' || (!media_type && movie?.first_air_date) ? 'tv' : 'movie'
  const originalPosterPath = useOriginalPoster({ ...movie, media_type: resolvedType }, cardRef)

  const rating = vote_average ? Number(vote_average).toFixed(1) : '—'
  const displayTitle =
    movie?.title || movie?.name || movie?.original_title || movie?.original_name || t('home.untitled')
  const year = (movie?.release_date || movie?.first_air_date || '').slice(0, 4)

  const imageSrc =
    buildTmdbImageUrl(originalPosterPath, TMDB_IMG_SIZES.poster) ||
    buildTmdbImageUrl(backdrop_path, TMDB_IMG_SIZES.backdrop) ||
    ''

  const mediaTypeLabel = resolvedType === 'tv' ? t('card.series') : t('card.movie')
  const detailPath = resolvedType === 'tv' ? `/tv/${id}` : `/movie/${id}`

  const isFavorite = favoriteMovies?.some(
    (fav) => String(fav.id) === String(id) && (!fav.media_type || fav.media_type === resolvedType)
  )

  const { isHovered, showVideo, trailerUrl, handleMouseEnter, handleMouseLeave } =
    useTrailerHover(id, resolvedType)

  const [isTitleVisible, setIsTitleVisible] = useState(false)
  const [isDraggingCard, setIsDraggingCard] = useState(false)

  useEffect(() => {
    let timeoutId
    if (showVideo) {
      timeoutId = setTimeout(() => setIsTitleVisible(true), 700)
    } else {
      setIsTitleVisible(false)
    }
    return () => clearTimeout(timeoutId)
  }, [showVideo])

  const handleQuickPlay = (e) => {
    e.preventDefault()
    e.stopPropagation()
    dispatch(
      setPlayerConfig({
        mediaType: resolvedType,
        tmdbId: id,
        title: displayTitle,
        season: 1,
        episode: 1,
        posterPath: originalPosterPath || movie.poster_path || '',
      })
    )
  }

  const handleToggleFavorite = (e) => {
    e.preventDefault()
    e.stopPropagation()
    if (isFavorite) {
      dispatch(removeFromFavorite({ id, media_type: resolvedType }))
      dispatch(pushToast({ message: t('toast.removedWatchlist', { title: displayTitle }), tone: 'info' }))
    } else {
      dispatch(
        addToFavorite({
          id,
          media_type: resolvedType,
          title: displayTitle,
          name: displayTitle,
          vote_average,
          poster_path: originalPosterPath || movie.poster_path || '',
          original_language: movie.original_language || '',
        })
      )
      dispatch(pushToast({ message: t('toast.addedWatchlist', { title: displayTitle }), tone: 'success' }))
    }
  }

  const handleDragStart = (e) => {
    setIsDraggingCard(true)
    const payload = {
      ...movie,
      media_type: resolvedType,
      title: displayTitle,
      poster_path: originalPosterPath || movie.poster_path || '',
    }
    try {
      e.dataTransfer.setData('application/json', JSON.stringify(payload))
      e.dataTransfer.effectAllowed = 'copyMove'
    } catch {
      // Ignore drag payload error
    }
    startCardDrag(payload)
  }

  const handleDragEnd = () => {
    setIsDraggingCard(false)
    endCardDrag()
  }

  return (
    <Link
      ref={cardRef}
      to={detailPath}
      draggable
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      className={`movie-card ${isHovered ? 'is-hovered' : ''} ${isDraggingCard ? 'is-dragging' : ''}`}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      <div className='movie-card__media'>
        {imageSrc ? (
          <img
            src={imageSrc}
            alt={displayTitle}
            loading='lazy'
            decoding='async'
            className={showVideo ? 'hidden' : ''}
          />
        ) : (
          <div className='movie-card__placeholder' aria-hidden='true'>
            {displayTitle.charAt(0)}
          </div>
        )}

        <CardTrailerOverlay show={showVideo} trailerUrl={trailerUrl} title={displayTitle} />

        <div className={`card__title ${isTitleVisible ? 'card__title--visible' : ''}`}>
          {displayTitle}
        </div>

        <div className='movie-card__badge movie-card__badge--type'>{mediaTypeLabel}</div>
        <div className='movie-card__badge movie-card__badge--rating'>
          <FaStar aria-hidden='true' />
          <span>{rating}</span>
        </div>

        <div className='movie-card__scrim' />

        <div className='movie-card__hover-bar'>
          <div className='movie-card__hover-meta'>
            <span className='movie-card__hover-title'>{displayTitle}</span>
            {year && <span className='movie-card__hover-year'>{year}</span>}
          </div>
          <div className='movie-card__quick-actions'>
            <button
              type='button'
              className='movie-card__action-btn movie-card__action-btn--play'
              onClick={handleQuickPlay}
              aria-label={t('hero.play')}
              title={t('hero.play')}
            >
              <MdPlayArrow />
            </button>
            <button
              type='button'
              className={`movie-card__action-btn ${isFavorite ? 'is-saved' : ''}`}
              onClick={handleToggleFavorite}
              aria-label={isFavorite ? t('card.inList') : t('card.addList')}
              title={isFavorite ? t('card.inList') : t('card.addList')}
            >
              {isFavorite ? <MdCheck /> : <MdAdd />}
            </button>
            <span className='movie-card__drag-cue' title={t('card.dragHint')} aria-hidden='true'>
              <MdDragIndicator />
            </span>
          </div>
        </div>
      </div>
    </Link>
  )
}

export default MovieCard