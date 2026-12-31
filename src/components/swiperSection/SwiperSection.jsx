import React, { useRef, useEffect, useState } from 'react'
import { Swiper, SwiperSlide } from 'swiper/react'
import { Navigation, FreeMode } from 'swiper/modules'
import { MdChevronLeft, MdChevronRight } from 'react-icons/md'
import useTranslation from '../../hooks/useTranslation'
import 'swiper/css'
import 'swiper/css/navigation'
import 'swiper/css/free-mode'
import './SwiperSection.css'

const SwiperSection = ({
  id,
  title,
  subtitle,
  titleBig,
  titleSmall,
  children,
  headerRight,
  slidesPerView = 'auto',
  spaceBetween = 18,
}) => {
  const [swiper, setSwiper] = useState(null)
  const prevRef = useRef(null)
  const nextRef = useRef(null)
  const { t } = useTranslation()

  useEffect(() => {
    if (swiper && prevRef.current && nextRef.current) {
      swiper.params.navigation.prevEl = prevRef.current
      swiper.params.navigation.nextEl = nextRef.current
      swiper.navigation.init()
      swiper.navigation.update()
    }
  }, [swiper])

  return (
    <section id={id} className='swiper-section dzm-reveal'>
      <div className={`swiper-section__header ${titleBig && titleSmall ? 'swiper-section__header--top10' : ''}`}>
        <div className='swiper-section__header-content'>
          {titleBig && titleSmall ? (
            <div className='swiper-section__titles-group'>
              <span className='swiper-section__title-big'>{titleBig}</span>
              <h2 className='swiper-section__title-small'>{titleSmall}</h2>
            </div>
          ) : (
            <div className='swiper-section__title-wrap'>
              <h2>{title}</h2>
              {subtitle && <p className='swiper-section__subtitle'>{subtitle}</p>}
            </div>
          )}
          {headerRight && <div className='swiper-section__header-right'>{headerRight}</div>}
        </div>
      </div>

      <div className='swiper-section__container'>
        <button
          type='button'
          ref={prevRef}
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
          spaceBetween={12}
          breakpoints={{
            769: {
              spaceBetween,
            },
          }}
          slidesPerView={slidesPerView}
          onSwiper={setSwiper}
          className='swiper-section__swiper'
        >
          {React.Children.map(children, (child, index) => {
            if (!child) return null
            return (
              <SwiperSlide key={child.key ?? index} className='swiper-section__slide'>
                {child}
              </SwiperSlide>
            )
          })}
        </Swiper>

        <button
          type='button'
          ref={nextRef}
          className='swiper-section__nav-btn swiper-section__nav-btn--next'
          aria-label={t('hero.next')}
        >
          <MdChevronRight />
        </button>
      </div>
    </section>
  )
}

export default SwiperSection
