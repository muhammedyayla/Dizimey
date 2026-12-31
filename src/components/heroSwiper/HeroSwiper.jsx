import React, { useRef, useEffect, useState, useMemo } from 'react'
import { Swiper, SwiperSlide } from 'swiper/react'
import { Autoplay, Navigation, EffectFade } from 'swiper/modules'
import { MdChevronLeft, MdChevronRight, MdInfoOutline, MdPlayArrow, MdGroups } from 'react-icons/md'
import { useNavigate } from 'react-router-dom'
import axios from 'axios'
import {
  buildTmdbImageUrl,
  TMDB_IMG_SIZES,
  API_MOVIE_IMAGES_URL,
  API_TV_IMAGES_URL,
  API_KEY,
} from '../../constants/api'
import { WATCH_TOGETHER } from '../../constants/path'
import useTranslation from '../../hooks/useTranslation'
import { resolveOriginalPoster } from '../../services/originalPoster'
import 'swiper/css'
import 'swiper/css/navigation'
import 'swiper/css/effect-fade'
import './HeroSwiper.css'

const getDisplayTitle = (item) =>
  item?.title || item?.name || item?.original_title || item?.original_name || ''

const HeroSwiper = ({ movies, genres, onPlay }) => {
  const [swiper, setSwiper] = useState(null)
  const [activeIndex, setActiveIndex] = useState(0)
  const prevRef = useRef(null)
  const nextRef = useRef(null)
  const [logos, setLogos] = useState({})
  const [nativePosters, setNativePosters] = useState({})
  const fetchedLogoIdsRef = useRef(new Set())
  const navigate = useNavigate()
  const { t } = useTranslation()

  useEffect(() => {
    if (swiper && prevRef.current && nextRef.current) {
      swiper.params.navigation.prevEl = prevRef.current
      swiper.params.navigation.nextEl = nextRef.current
      swiper.navigation.init()
      swiper.navigation.update()
    }
  }, [swiper])

  const genreMap = useMemo(() => {
    return (genres || []).reduce((acc, genre) => {
      acc[genre.id] = genre.name
      return acc
    }, {})
  }, [genres])

  // Lazily fetch TMDB logos + native original-language posters for active & next slide
  useEffect(() => {
    if (!movies.length) return undefined

    let cancelled = false
    const safeIndex = activeIndex % movies.length
    const nextIndex = (safeIndex + 1) % movies.length
    const candidates = [movies[safeIndex], movies[nextIndex]].filter(
      (item, idx, arr) =>
        item?.id &&
        arr.findIndex((other) => other?.id === item.id) === idx &&
        !fetchedLogoIdsRef.current.has(item.id)
    )

    if (!candidates.length) return undefined

    const fetchVisibleAssets = async () => {
      const results = await Promise.all(
        candidates.map(async (movie) => {
          fetchedLogoIdsRef.current.add(movie.id)
          const mediaType = movie.media_type || (movie.first_air_date ? 'tv' : 'movie')
          try {
            const imagesUrl =
              mediaType === 'tv'
                ? `${API_TV_IMAGES_URL}/${movie.id}/images`
                : `${API_MOVIE_IMAGES_URL}/${movie.id}/images`

            const [logoRes, nativePoster] = await Promise.all([
              axios.get(`${imagesUrl}?api_key=${API_KEY}&include_image_language=en,null`),
              !movie._posterResolved && movie.original_language
                ? resolveOriginalPoster({
                    id: movie.id,
                    mediaType,
                    originalLanguage: movie.original_language,
                    fallbackPosterPath: movie.poster_path,
                  })
                : Promise.resolve(movie.poster_path),
            ])

            const logo =
              logoRes.data.logos?.find((item) => item.iso_639_1 === 'en') || logoRes.data.logos?.[0]
            return {
              id: movie.id,
              logoPath: logo?.file_path || null,
              posterPath: nativePoster || movie.poster_path || null,
            }
          } catch {
            fetchedLogoIdsRef.current.delete(movie.id)
            return null
          }
        })
      )

      if (cancelled) return
      const nextLogos = {}
      const nextPosters = {}
      results.forEach((result) => {
        if (!result) return
        nextLogos[result.id] = result.logoPath
        if (result.posterPath) nextPosters[result.id] = result.posterPath
      })
      if (Object.keys(nextLogos).length > 0) {
        setLogos((prev) => ({ ...prev, ...nextLogos }))
      }
      if (Object.keys(nextPosters).length > 0) {
        setNativePosters((prev) => ({ ...prev, ...nextPosters }))
      }
    }

    fetchVisibleAssets()
    return () => {
      cancelled = true
    }
  }, [movies, activeIndex])

  const renderBackdrop = (movie) => {
    if (!movie) return ''
    const path = movie.backdrop_path || nativePosters[movie.id] || movie.poster_path
    return buildTmdbImageUrl(path, TMDB_IMG_SIZES.backdrop)
  }

  if (!movies.length) {
    return (
      <section className='hero-swiper hero-swiper--skeleton'>
        <div className='dzm-skeleton hero-swiper__skeleton-fill' />
      </section>
    )
  }

  return (
    <section className='hero-swiper'>
      <button
        type='button'
        ref={prevRef}
        className='hero-swiper__nav hero-swiper__nav--prev'
        aria-label={t('hero.prev')}
      >
        <MdChevronLeft />
      </button>
      <button
        type='button'
        ref={nextRef}
        className='hero-swiper__nav hero-swiper__nav--next'
        aria-label={t('hero.next')}
      >
        <MdChevronRight />
      </button>

      <Swiper
        modules={[Autoplay, Navigation, EffectFade]}
        spaceBetween={0}
        slidesPerView={1}
        effect='fade'
        fadeEffect={{ crossFade: true }}
        autoplay={{
          delay: 5500,
          disableOnInteraction: false,
        }}
        loop={movies.length > 1}
        onSwiper={setSwiper}
        onSlideChange={(instance) => setActiveIndex(instance.realIndex ?? instance.activeIndex ?? 0)}
        className='hero-swiper__swiper'
      >
        {movies.map((movie, slideIdx) => {
          const mediaType = movie.media_type || (movie.first_air_date ? 'tv' : 'movie')
          const heroGenres = movie?.genre_ids
            ?.map((id) => genreMap[id])
            .filter(Boolean)
            .slice(0, 3)
            .join(' • ')

          const heroMetaItems = []
          if (heroGenres) heroMetaItems.push(heroGenres)
          const year = (movie?.release_date || movie?.first_air_date || '').slice(0, 4)
          if (year) heroMetaItems.push(year)
          if (movie?.vote_average) heroMetaItems.push(`★ ${Number(movie.vote_average).toFixed(1)}`)

          const posterPath = nativePosters[movie.id] || movie.poster_path
          const title = getDisplayTitle(movie) || 'Dizimey'

          const handlePlayClick = () => {
            if (onPlay) onPlay({ ...movie, poster_path: posterPath })
          }

          const handleInfoClick = () => {
            navigate(mediaType === 'tv' ? `/tv/${movie.id}` : `/movie/${movie.id}`)
          }

          const handleWatchTogether = () => {
            navigate(WATCH_TOGETHER, {
              state: {
                presetMedia: {
                  id: movie.id,
                  tmdbId: movie.id,
                  mediaType,
                  title,
                  posterPath,
                  backdropPath: movie.backdrop_path || '',
                  originalLanguage: movie.original_language || '',
                },
              },
            })
          }

          const HeadingTag = slideIdx === 0 ? 'h1' : 'h2'

          return (
            <SwiperSlide key={`${mediaType}-${movie.id}`} className='hero-swiper__slide'>
              <div
                className='hero-swiper__background'
                style={{ backgroundImage: renderBackdrop(movie) ? `url(${renderBackdrop(movie)})` : undefined }}
              />
              <div className='hero-swiper__overlay' />
              <div className='hero-swiper__inner'>
                <div className='hero-swiper__content'>
                  <span className='hero-swiper__type-pill'>
                    {mediaType === 'tv' ? t('card.series') : t('card.movie')}
                  </span>

                  {logos[movie.id] ? (
                    <img
                      src={buildTmdbImageUrl(logos[movie.id], TMDB_IMG_SIZES.logo)}
                      alt={title}
                      className='hero-swiper__logo'
                    />
                  ) : (
                    <HeadingTag className='hero-swiper__heading'>{title}</HeadingTag>
                  )}

                  {heroMetaItems.length > 0 && (
                    <div className='hero-swiper__meta'>
                      {heroMetaItems.map((item, index) => (
                        <React.Fragment key={item}>
                          <span>{item}</span>
                          {index < heroMetaItems.length - 1 && <span className='dot' />}
                        </React.Fragment>
                      ))}
                    </div>
                  )}

                  <p className='hero-swiper__description'>
                    {movie?.overview || t('hero.fallbackOverview')}
                  </p>

                  <div className='hero-swiper__actions'>
                    <button type='button' className='button button--primary' onClick={handlePlayClick}>
                      <MdPlayArrow aria-hidden='true' />
                      {t('hero.play')}
                    </button>
                    <button type='button' className='button button--secondary' onClick={handleInfoClick}>
                      <MdInfoOutline aria-hidden='true' />
                      {t('hero.moreInfo')}
                    </button>
                    <button
                      type='button'
                      className='button button--ghost hero-swiper__party-btn'
                      onClick={handleWatchTogether}
                    >
                      <MdGroups aria-hidden='true' />
                      {t('hero.watchTogether')}
                    </button>
                  </div>
                </div>

                {posterPath && (
                  <div className='hero-swiper__poster-wrap'>
                    <img
                      src={buildTmdbImageUrl(posterPath, TMDB_IMG_SIZES.poster)}
                      alt={title}
                      className='hero-swiper__poster'
                    />
                  </div>
                )}
              </div>
            </SwiperSlide>
          )
        })}
      </Swiper>

      <div className='hero-swiper__dots' aria-hidden='true'>
        {movies.map((m, idx) => (
          <button
            key={m.id}
            type='button'
            className={`hero-swiper__dot ${idx === activeIndex % movies.length ? 'is-active' : ''}`}
            onClick={() => swiper?.slideToLoop(idx)}
            aria-label={`Slide ${idx + 1}`}
          />
        ))}
      </div>
    </section>
  )
}

export default HeroSwiper
