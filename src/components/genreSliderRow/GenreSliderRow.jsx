import { useEffect, useRef, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { Link } from 'react-router-dom'
import { MdArrowForward, MdMovieFilter } from 'react-icons/md'
import { getMovieListByGenre } from '../../redux/slices/movieListSlice'
import { buildTmdbImageUrl, TMDB_IMG_SIZES } from '../../constants/api'
import useTranslation from '../../hooks/useTranslation'
import SwiperSection from '../swiperSection/SwiperSection'
import MovieCard from '../movieCard/movieCard'
import './GenreSliderRow.css'

const SKELETON_ITEMS = Array.from({ length: 8 }, (_, idx) => idx)

const GenreSliderRow = ({ genre, eager = false }) => {
  const rowRef = useRef(null)
  const dispatch = useDispatch()
  const { lang, t } = useTranslation()
  const [shouldLoad, setShouldLoad] = useState(eager)

  const bucket = useSelector((state) => state.movieList.moviesByGenre?.[String(genre.id)])
  const items = bucket?.items || []
  const isLoadedForLang = bucket?.lang === lang && bucket?.status === 'succeeded'
  const isLoading = !isLoadedForLang && (bucket?.status === 'loading' || shouldLoad)

  useEffect(() => {
    if (eager) {
      setShouldLoad(true)
      return undefined
    }

    const node = rowRef.current
    if (!node || typeof IntersectionObserver === 'undefined') {
      setShouldLoad(true)
      return undefined
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setShouldLoad(true)
          observer.disconnect()
        }
      },
      { rootMargin: '520px 0px' }
    )

    observer.observe(node)
    return () => observer.disconnect()
  }, [eager])

  useEffect(() => {
    if (!shouldLoad || !genre?.id) return
    if (bucket?.lang === lang && (bucket?.status === 'succeeded' || bucket?.status === 'loading')) {
      return
    }
    dispatch(getMovieListByGenre({ genreId: genre.id, lang }))
  }, [shouldLoad, genre?.id, lang, bucket?.lang, bucket?.status, dispatch])

  const genrePath = `/genre/${genre.id}`
  const showcaseBackdrop = buildTmdbImageUrl(
    items[0]?.backdrop_path || items[0]?.poster_path,
    TMDB_IMG_SIZES.poster
  )

  return (
    <div ref={rowRef} id={`genre-row-${genre.id}`} className='genre-slider-row'>
      <SwiperSection
        title={genre.name}
        slidesPerView='auto'
        spaceBetween={18}
        headerRight={
          <Link to={genrePath} className='swiper-section__see-all'>
            <span>{t('home.seeAll')}</span>
            <MdArrowForward aria-hidden='true' />
          </Link>
        }
      >
        {isLoading && items.length === 0
          ? SKELETON_ITEMS.map((idx) => (
              <div key={`skel-${genre.id}-${idx}`} className='genre-slider-row__skeleton dzm-skeleton' />
            ))
          : [
              ...items.slice(0, 20).map((movie) => (
                <MovieCard key={`g-${genre.id}-${movie.id}`} movie={{ ...movie, media_type: 'movie' }} />
              )),
              <Link
                key={`more-${genre.id}`}
                to={genrePath}
                className='genre-more-card'
                aria-label={`${genre.name} - ${t('home.showMore')}`}
              >
                <div
                  className='genre-more-card__bg'
                  style={{ backgroundImage: showcaseBackdrop ? `url(${showcaseBackdrop})` : undefined }}
                />
                <div className='genre-more-card__overlay' />
                <div className='genre-more-card__content'>
                  <div className='genre-more-card__orb'>
                    <MdArrowForward />
                  </div>
                  <span className='genre-more-card__eyebrow'>
                    <MdMovieFilter aria-hidden='true' /> 20+
                  </span>
                  <strong className='genre-more-card__title'>{t('home.showMore')}</strong>
                  <span className='genre-more-card__desc'>
                    {t('home.exploreGenreDesc', { genre: genre.name })}
                  </span>
                </div>
              </Link>,
            ]}
      </SwiperSection>
    </div>
  )
}

export default GenreSliderRow
