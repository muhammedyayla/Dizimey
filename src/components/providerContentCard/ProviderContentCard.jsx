import { useState, useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { FaStar } from 'react-icons/fa6'
import useTrailerHover from '../../hooks/useTrailerHover'
import useOriginalPoster from '../../hooks/useOriginalPoster'
import useTranslation from '../../hooks/useTranslation'
import { useCardDrag } from '../../context/dragDropStore'
import { buildTmdbImageUrl, TMDB_IMG_SIZES } from '../../constants/api'
import CardTrailerOverlay from '../common/CardTrailerOverlay'
import './ProviderContentCard.css'

const ProviderContentCard = ({ item }) => {
  const cardRef = useRef(null)
  const { t } = useTranslation()
  const { startCardDrag, endCardDrag } = useCardDrag()
  const { id, media_type, backdrop_path, vote_average } = item
  const resolvedType = media_type === 'tv' || (!media_type && item?.first_air_date) ? 'tv' : 'movie'
  const originalPosterPath = useOriginalPoster({ ...item, media_type: resolvedType }, cardRef)

  const title = item.title || item.name || item.original_title || item.original_name || t('home.untitled')
  const rating = vote_average ? Number(vote_average).toFixed(1) : '—'
  const to = resolvedType === 'tv' ? `/tv/${id}` : `/movie/${id}`
  const mediaTypeLabel = resolvedType === 'tv' ? t('card.series') : t('card.movie')

  const imageSrc =
    buildTmdbImageUrl(originalPosterPath, TMDB_IMG_SIZES.poster) ||
    buildTmdbImageUrl(backdrop_path, TMDB_IMG_SIZES.backdrop) ||
    ''

  const { isHovered, showVideo, trailerUrl, handleMouseEnter, handleMouseLeave } =
    useTrailerHover(id, resolvedType)

  const [isTitleVisible, setIsTitleVisible] = useState(false)

  useEffect(() => {
    let timeoutId
    if (showVideo) {
      timeoutId = setTimeout(() => setIsTitleVisible(true), 750)
    } else {
      setIsTitleVisible(false)
    }
    return () => clearTimeout(timeoutId)
  }, [showVideo])

  const handleDragStart = (e) => {
    const payload = {
      ...item,
      media_type: resolvedType,
      title,
      poster_path: originalPosterPath || item.poster_path || '',
    }
    try {
      e.dataTransfer.setData('application/json', JSON.stringify(payload))
    } catch {
      // Ignore
    }
    startCardDrag(payload)
  }

  return (
    <Link
      ref={cardRef}
      to={to}
      draggable
      onDragStart={handleDragStart}
      onDragEnd={endCardDrag}
      className={`provider-content-card ${isHovered ? 'is-hovered' : ''}`}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      <div className='provider-content-card__poster-wrapper'>
        <div
          className='provider-content-card__poster'
          style={{ backgroundImage: imageSrc ? `url(${imageSrc})` : undefined }}
        >
          <CardTrailerOverlay show={showVideo} trailerUrl={trailerUrl} title={title} />

          <div className={`card__title ${isTitleVisible ? 'card__title--visible' : ''}`}>
            {title}
          </div>

          <div className='provider-content-card__badge provider-content-card__badge--type'>
            {mediaTypeLabel}
          </div>
          <div className='provider-content-card__badge provider-content-card__badge--rating'>
            <FaStar aria-hidden='true' />
            <span>{rating}</span>
          </div>

          <div className='provider-content-card__overlay' />
        </div>
      </div>
    </Link>
  )
}

export default ProviderContentCard
