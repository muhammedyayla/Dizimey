import { useCallback, useEffect, useState } from 'react'
import { Swiper, SwiperSlide } from 'swiper/react'
import { Navigation, FreeMode } from 'swiper/modules'
import { MdChevronLeft, MdChevronRight } from 'react-icons/md'
import axios from 'axios'
import {
  API_WATCH_PROVIDERS_URL,
  API_DISCOVER_MOVIE_URL,
  API_DISCOVER_TV_URL,
  API_KEY,
} from '../../constants/api'
import { fetchTmdbListWithOriginalPosters } from '../../services/tmdbService'
import useTranslation from '../../hooks/useTranslation'
import 'swiper/css'
import 'swiper/css/navigation'
import 'swiper/css/free-mode'
import './WatchProviders.css'
import ProviderContentCard from '../providerContentCard/ProviderContentCard'

const ALLOWED_PROVIDERS = [
  'Netflix',
  'Amazon Prime Video',
  'Disney Plus',
  'Google Play Movies',
  'HBO',
]

const WatchProviders = () => {
  const { tmdbLang, currentLanguage, t } = useTranslation()
  const [providers, setProviders] = useState([])
  const [selectedProvider, setSelectedProvider] = useState(null)
  const [content, setContent] = useState([])
  const [loadingProviders, setLoadingProviders] = useState(true)
  const [loadingContent, setLoadingContent] = useState(false)
  const [swiper, setSwiper] = useState(null)
  const [prevEl, setPrevEl] = useState(null)
  const [nextEl, setNextEl] = useState(null)

  const watchRegion = currentLanguage.region || 'TR'

  useEffect(() => {
    let cancelled = false
    const fetchProviders = async () => {
      try {
        const res = await axios.get(
          `${API_WATCH_PROVIDERS_URL}?api_key=${API_KEY}&watch_region=${watchRegion}&language=${tmdbLang}`
        )
        if (cancelled) return
        const sorted = (res.data.results || [])
          .filter(
            (p) =>
              p.logo_path &&
              p.provider_name &&
              ALLOWED_PROVIDERS.some(
                (allowed) => allowed.toLowerCase() === p.provider_name.toLowerCase()
              )
          )
          .sort((a, b) => (a.display_priority ?? 999) - (b.display_priority ?? 999))

        setProviders(sorted)
        const netflix = sorted.find((p) => p.provider_name?.toLowerCase() === 'netflix') || sorted[0]
        if (netflix) setSelectedProvider(netflix)
      } catch (error) {
        console.error('Watch providers fetch error:', error)
      } finally {
        if (!cancelled) setLoadingProviders(false)
      }
    }
    fetchProviders()
    return () => {
      cancelled = true
    }
  }, [tmdbLang, watchRegion])

  const fetchContent = useCallback(
    async (providerId) => {
      if (!providerId) return
      setLoadingContent(true)
      try {
        const [moviesData, tvData] = await Promise.all([
          fetchTmdbListWithOriginalPosters(API_DISCOVER_MOVIE_URL, {
            tmdbLang,
            defaultMediaType: 'movie',
            params: {
              watch_region: watchRegion,
              with_watch_providers: providerId,
              sort_by: 'popularity.desc',
              page: 1,
            },
          }),
          fetchTmdbListWithOriginalPosters(API_DISCOVER_TV_URL, {
            tmdbLang,
            defaultMediaType: 'tv',
            params: {
              watch_region: watchRegion,
              with_watch_providers: providerId,
              sort_by: 'popularity.desc',
              page: 1,
            },
          }),
        ])

        const movies = (moviesData.results || []).filter((m) => m.poster_path)
        const tv = (tvData.results || []).filter((item) => item.poster_path)

        const combined = [...movies, ...tv]
          .sort((a, b) => (b.popularity || 0) - (a.popularity || 0))
          .slice(0, 20)

        setContent(combined)
      } catch (error) {
        console.error('Provider content fetch error:', error)
        setContent([])
      } finally {
        setLoadingContent(false)
      }
    },
    [tmdbLang, watchRegion]
  )

  useEffect(() => {
    if (selectedProvider) {
      fetchContent(selectedProvider.provider_id)
    }
  }, [selectedProvider, fetchContent])

  useEffect(() => {
    if (swiper) {
      swiper.slideTo(0)
    }
  }, [content, swiper])

  if (loadingProviders || providers.length === 0) return null

  return (
    <section className='swiper-section watch-providers dzm-reveal'>
      <div className='watch-providers__bar'>
        <div className='watch-providers__pills'>
          {providers.map((provider) => (
            <button
              type='button'
              key={provider.provider_id}
              className={`watch-providers__pill${selectedProvider?.provider_id === provider.provider_id ? ' is-active' : ''}`}
              onClick={() => setSelectedProvider(provider)}
            >
              {provider.provider_name}
            </button>
          ))}
        </div>
      </div>

      <div className='swiper-section__header watch-providers__header'>
        <h2>
          {selectedProvider
            ? t('providers.trendingNow', { name: selectedProvider.provider_name })
            : t('providers.title')}
        </h2>
      </div>

      {loadingContent ? (
        <div className='watch-providers__loading'>
          <span>{t('providers.loading')}</span>
        </div>
      ) : (
        <div className='swiper-section__container'>
          <button
            type='button'
            ref={(node) => setPrevEl(node)}
            className='swiper-section__nav-btn swiper-section__nav-btn--prev'
            aria-label={t('hero.prev')}
          >
            <MdChevronLeft />
          </button>
          <Swiper
            modules={[Navigation, FreeMode]}
            freeMode={{ enabled: true, momentumRatio: 0.72, momentumBounce: false }}
            grabCursor
            threshold={8}
            touchAngle={35}
            navigation={{ prevEl, nextEl }}
            spaceBetween={12}
            breakpoints={{
              769: {
                spaceBetween: 18,
              },
            }}
            slidesPerView='auto'
            onSwiper={setSwiper}
            className='swiper-section__swiper'
          >
            {content.map((item) => (
              <SwiperSlide key={`${item.media_type}-${item.id}`} className='swiper-section__slide'>
                <ProviderContentCard item={item} />
              </SwiperSlide>
            ))}
          </Swiper>
          <button
            type='button'
            ref={(node) => setNextEl(node)}
            className='swiper-section__nav-btn swiper-section__nav-btn--next'
            aria-label={t('hero.next')}
          >
            <MdChevronRight />
          </button>
        </div>
      )}
    </section>
  )
}

export default WatchProviders
