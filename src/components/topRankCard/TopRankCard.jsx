import { useState, useRef } from 'react'
import { Link } from 'react-router-dom'
import { buildTmdbImageUrl, TMDB_IMG_SIZES } from '../../constants/api'
import { FaStar } from 'react-icons/fa6'
import useOriginalPoster from '../../hooks/useOriginalPoster'
import { useCardDrag } from '../../context/dragDropStore'
import './TopRankCard.css'

const TopRankCard = ({ movie, index, genre }) => {
  const cardRef = useRef(null)
  const { startCardDrag, endCardDrag } = useCardDrag()
  const { id, vote_average, media_type } = movie
  const resolvedType = media_type === 'tv' || (!media_type && movie?.first_air_date) ? 'tv' : 'movie'
  const originalPosterPath = useOriginalPoster({ ...movie, media_type: resolvedType }, cardRef)

  const rating = vote_average ? Number(vote_average).toFixed(1) : '—'
  const title = movie.title || movie.name || movie.original_title || movie.original_name
  const year = (movie.release_date || movie.first_air_date || '').slice(0, 4)
  const itemPath = resolvedType === 'tv' ? `/tv/${id}` : `/movie/${id}`

  const [isHovered, setIsHovered] = useState(false)
  const posterUrl = buildTmdbImageUrl(originalPosterPath, TMDB_IMG_SIZES.poster)

  const handleDragStart = (e) => {
    const payload = {
      ...movie,
      media_type: resolvedType,
      title,
      poster_path: originalPosterPath || movie.poster_path || '',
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
      to={itemPath}
      draggable
      onDragStart={handleDragStart}
      onDragEnd={endCardDrag}
      className={`top-rank-card ${isHovered ? 'is-hovered' : ''}`}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <span className='top-rank-card__number'>{index + 1}</span>
      <div className='top-rank-card__poster-wrapper'>
        <div
          className='top-rank-card__poster'
          style={{ backgroundImage: posterUrl ? `url(${posterUrl})` : undefined }}
        >
          <div className='top-rank-card__badge'>
            <FaStar aria-hidden='true' />
            <span>{rating}</span>
          </div>

          <div className='top-rank-card__hover'>
            <div className='top-rank-card__hover-left'>
              <span className='top-rank-card__hover-title'>{title}</span>
              <span className='top-rank-card__hover-genre'>{genre}</span>
            </div>
            <div className='top-rank-card__hover-right'>
              <span className='top-rank-card__hover-year'>{year}</span>
            </div>
          </div>
        </div>
      </div>
    </Link>
  )
}

export default TopRankCard
