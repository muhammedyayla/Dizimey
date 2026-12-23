import React, { useRef, useEffect, useState } from 'react'
import { Swiper, SwiperSlide } from 'swiper/react'
import { Autoplay, Navigation, EffectFade } from 'swiper/modules'
import { MdChevronLeft, MdChevronRight, MdInfoOutline, MdPlayArrow } from 'react-icons/md'
import { useNavigate } from 'react-router-dom'
import { buildTmdbImageUrl, TMDB_IMG_SIZES, API_MOVIE_IMAGES_URL, API_TV_IMAGES_URL, API_KEY } from '../../constants/api'
import axios from 'axios'
import 'swiper/css'
import 'swiper/css/navigation'
import 'swiper/css/effect-fade'
import './HeroSwiper.css'

const getEnglishTitle = (item) =>
  item?.title || item?.name || item?.original_title || item?.original_name || ''

const HeroSwiper = ({ movies, genres, onPlay }) => {
  const [swiper, setSwiper] = useState(null)
  const [activeIndex, setActiveIndex] = useState(0)
  const prevRef = useRef(null)
  const nextRef = useRef(null)
  const [logos, setLogos] = useState({})
  const fetchedLogoIdsRef = useRef(new Set())
  const navigate = useNavigate()

  useEffect(() => {
    if (swiper && prevRef.current && nextRef.current) {
      swiper.params.navigation.prevEl = prevRef.current
      swiper.params.navigation.nextEl = nextRef.current
      swiper.navigation.init()
      swiper.navigation.update()
    }
  }, [swiper])

  const genreMap = React.useMemo(() => {
    return genres.reduce((acc, genre) => {
      acc[genre.id] = genre.name
      return acc
    }, {})
  }, [genres])

  // Yalnızca aktif slide ve bir sonraki slide için logo çek (10 toplu istek yerine lazy prefetch)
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

    const fetchVisibleLogos = async () => {
      const results = await Promise.all(
        candidates.map(async (movie) => {
          fetchedLogoIdsRef.current.add(movie.id)
          try {
            const mediaType = movie.media_type || (movie.first_air_date ? 'tv' : 'movie')
            const imagesUrl =
              mediaType === 'tv'
                ? `${API_TV_IMAGES_URL}/${movie.id}/images`
                : `${API_MOVIE_IMAGES_URL}/${movie.id}/images`
            const res = await axios.get(
              `${imagesUrl}?api_key=${API_KEY}&include_image_language=en,null`
            )
            const logo =
              res.data.logos?.find((item) => item.iso_639_1 === 'en') || res.data.logos?.[0]
            return { id: movie.id, logoPath: logo?.file_path || null }
          } catch (error) {
            fetchedLogoIdsRef.current.delete(movie.id)
            console.error(`Logo yüklenirken hata (${movie.id}):`, error)
            return null
          }
        })
      )

      if (cancelled) return
      const updates = {}
      results.forEach((result) => {
        if (result) updates[result.id] = result.logoPath
      })
      if (Object.keys(updates).length > 0) {
        setLogos((prev) => ({ ...prev, ...updates }))
      }
    }

    fetchVisibleLogos()
    return () => {
      cancelled = true
    }
  }, [movies, activeIndex])

  const renderBackdrop = (movie) => {
    if (!movie) return ''
    const path = movie.backdrop_path || movie.poster_path
    return buildTmdbImageUrl(path, TMDB_IMG_SIZES.backdrop)
  }

  return (
    <section className='hero-swiper'>
      <button ref={prevRef} className='hero-swiper__nav hero-swiper__nav--prev' aria-label='Önceki'>
        <MdChevronLeft />
      </button>
      <button ref={nextRef} className='hero-swiper__nav hero-swiper__nav--next' aria-label='Sonraki'>
        <MdChevronRight />
      </button>
      <Swiper
        modules={[Autoplay, Navigation, EffectFade]}
        spaceBetween={0}
        slidesPerView={1}
        effect='fade'
        autoplay={{
          delay: 4000,
          disableOnInteraction: false,
        }}
        loop={movies.length > 1}
        onSwiper={setSwiper}
        onSlideChange={(instance) => setActiveIndex(instance.realIndex ?? instance.activeIndex ?? 0)}
        className='hero-swiper__swiper'
      >
        {movies.map((movie) => {
          const heroGenres = movie?.genre_ids
            ?.map((id) => genreMap[id])
            .filter(Boolean)
            .slice(0, 3)
            .join(' • ')

          const heroMetaItems = []
          if (heroGenres) heroMetaItems.push(heroGenres)
          const year = movie?.release_date || movie?.first_air_date ? new Date(movie.release_date || movie.first_air_date).getFullYear() : ''
          if (year) heroMetaItems.push(year)
          if (movie?.vote_average) heroMetaItems.push(`${movie.vote_average.toFixed(1)} IMDb`)

          const handlePlayClick = () => {
            if (onPlay) onPlay(movie)
          }

          const handleInfoClick = () => {
            const path = movie.media_type === 'tv' ? `/tv/${movie.id}` : `/movie/${movie.id}`
            navigate(path)
          }

          return (
            <SwiperSlide key={movie.id} className='hero-swiper__slide'>
              <div
                className='hero-swiper__background'
                style={{ backgroundImage: renderBackdrop(movie) ? `url(${renderBackdrop(movie)})` : undefined }}
              />
              <div className='hero-swiper__overlay' />
              <div className='hero-swiper__inner'>
                <div className='hero-swiper__content'>
                  {logos[movie.id] ? (
                    <img
                      src={buildTmdbImageUrl(logos[movie.id], TMDB_IMG_SIZES.logo)}
                      alt={getEnglishTitle(movie)}
                      className='hero-swiper__logo'
                    />
                  ) : (
                    <h1>{getEnglishTitle(movie) || 'Dizimey Originals'}</h1>
                  )}
                  <p className='hero-swiper__description'>
                    {movie?.overview ||
                      'En popüler film ve dizileri izlemek için hazır olun. Keşfetmeye başlamak için aşağı kaydırın.'}
                  </p>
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
                  <div className='hero-swiper__actions'>
                    <button type="button" className='button button--primary' onClick={handlePlayClick}>
                      <MdPlayArrow aria-hidden='true' />
                      Oynat
                    </button>
                    <button type="button" className='button button--secondary' onClick={handleInfoClick}>
                      <MdInfoOutline aria-hidden='true' />
                      Daha Fazla Bilgi
                    </button>
                  </div>
                </div>
                {movie?.poster_path && (
                  <div className='hero-swiper__poster-wrap'>
                    <img
                      src={buildTmdbImageUrl(movie.poster_path, TMDB_IMG_SIZES.poster)}
                      alt={getEnglishTitle(movie)}
                      className='hero-swiper__poster'
                    />
                  </div>
                )}
              </div>
            </SwiperSlide>
          )
        })}
      </Swiper>
    </section>
  )
}

export default HeroSwiper

