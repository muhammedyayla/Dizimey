import { useEffect, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { useNavigate } from 'react-router-dom'
import { MdCasino, MdClose, MdGroups, MdInfoOutline, MdPlayArrow, MdAdd, MdCheck } from 'react-icons/md'
import { FaStar } from 'react-icons/fa6'
import { API_MOVIE_LIST_URL, buildTmdbImageUrl, TMDB_IMG_SIZES } from '../../constants/api'
import { WATCH_TOGETHER } from '../../constants/path'
import { fetchTmdbListWithOriginalPosters } from '../../services/tmdbService'
import { getGenres } from '../../redux/slices/genreSlice'
import { setPlayerConfig } from '../../redux/slices/playerSlice'
import { addToFavorite } from '../../redux/slices/favoritesSlice'
import { pushToast } from '../../redux/slices/uiSlice'
import useTranslation from '../../hooks/useTranslation'
import './RouletteModal.css'

const RouletteModal = ({ open, onClose }) => {
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const { lang, tmdbLang, t } = useTranslation()
  const { genres, loadedLang } = useSelector((state) => state.genre)
  const favoriteMovies = useSelector((state) => state.favorite.movies)

  const [selectedGenreId, setSelectedGenreId] = useState('')
  const [spinning, setSpinning] = useState(false)
  const [previewPick, setPreviewPick] = useState(null)
  const [finalPick, setFinalPick] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return
    if (genres.length === 0 || loadedLang !== lang) {
      dispatch(getGenres(lang))
    }
  }, [open, genres.length, loadedLang, lang, dispatch])

  useEffect(() => {
    if (!open) return undefined
    const onEsc = (e) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onEsc)
    return () => window.removeEventListener('keydown', onEsc)
  }, [open, onClose])

  const handleSpin = async () => {
    setSpinning(true)
    setError('')
    setFinalPick(null)

    try {
      const randomPage = Math.floor(Math.random() * 5) + 1
      const params = {
        sort_by: 'vote_average.desc',
        'vote_count.gte': 300,
        'vote_average.gte': 7.0,
        page: randomPage,
      }
      if (selectedGenreId) {
        params.with_genres = selectedGenreId
      }

      const data = await fetchTmdbListWithOriginalPosters(API_MOVIE_LIST_URL, {
        tmdbLang,
        defaultMediaType: 'movie',
        params,
      })

      const pool = (data.results || []).filter((item) => item.poster_path)
      if (pool.length === 0) {
        setError(t('roulette.pickError'))
        setSpinning(false)
        return
      }

      // Tactile spin animation cycling through candidates before landing
      let step = 0
      const totalSteps = 10
      const winner = pool[Math.floor(Math.random() * pool.length)]

      const interval = setInterval(() => {
        step += 1
        if (step >= totalSteps) {
          clearInterval(interval)
          setPreviewPick(winner)
          setFinalPick(winner)
          setSpinning(false)
        } else {
          setPreviewPick(pool[step % pool.length])
        }
      }, 95)
    } catch {
      setError(t('roulette.pickError'))
      setSpinning(false)
    }
  }

  if (!open) return null

  const activeItem = finalPick || previewPick
  const isSaved =
    activeItem &&
    favoriteMovies?.some(
      (fav) => String(fav.id) === String(activeItem.id) && (!fav.media_type || fav.media_type === 'movie')
    )

  return (
    <div className='roulette-modal' onClick={onClose}>
      <div className='roulette-modal__panel' onClick={(e) => e.stopPropagation()}>
        <button
          type='button'
          className='roulette-modal__close'
          onClick={onClose}
          aria-label={t('player.close')}
        >
          <MdClose />
        </button>

        <div className='roulette-modal__header'>
          <p className='eyebrow'>{t('roulette.eyebrow')}</p>
          <h2>{t('roulette.title')}</h2>
          <p className='roulette-modal__sub'>{t('roulette.subtitle')}</p>
        </div>

        <div className='roulette-modal__controls'>
          <select
            value={selectedGenreId}
            onChange={(e) => setSelectedGenreId(e.target.value)}
            className='roulette-modal__select'
          >
            <option value=''>{t('roulette.allGenres')}</option>
            {genres.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>

          <button
            type='button'
            className='button button--primary'
            onClick={handleSpin}
            disabled={spinning}
          >
            <MdCasino className={spinning ? 'is-spinning' : ''} />
            <span>
              {spinning ? t('roulette.spinning') : finalPick ? t('roulette.spinAgain') : t('roulette.spin')}
            </span>
          </button>
        </div>

        {error && <p className='roulette-modal__error'>{error}</p>}

        {activeItem && (
          <div className={`roulette-modal__result ${spinning ? 'is-rolling' : 'is-landed'}`}>
            <img
              src={buildTmdbImageUrl(activeItem.poster_path, TMDB_IMG_SIZES.poster)}
              alt={activeItem.title}
              className='roulette-modal__poster'
            />
            <div className='roulette-modal__info'>
              <div className='roulette-modal__meta'>
                <span className='roulette-modal__rating'>
                  <FaStar /> {Number(activeItem.vote_average || 0).toFixed(1)}
                </span>
                {activeItem.release_date && <span>{activeItem.release_date.slice(0, 4)}</span>}
              </div>
              <h3>{activeItem.title || activeItem.original_title}</h3>
              <p>{activeItem.overview || t('detail.noDescription')}</p>

              {!spinning && finalPick && (
                <div className='roulette-modal__actions'>
                  <button
                    type='button'
                    className='button button--primary'
                    onClick={() => {
                      dispatch(
                        setPlayerConfig({
                          mediaType: 'movie',
                          tmdbId: finalPick.id,
                          title: finalPick.title,
                          posterPath: finalPick.poster_path,
                        })
                      )
                      onClose()
                    }}
                  >
                    <MdPlayArrow /> {t('hero.play')}
                  </button>

                  <button
                    type='button'
                    className='button button--secondary'
                    onClick={() => {
                      navigate(`/movie/${finalPick.id}`)
                      onClose()
                    }}
                  >
                    <MdInfoOutline /> {t('hero.moreInfo')}
                  </button>

                  <button
                    type='button'
                    className='button button--ghost'
                    onClick={() => {
                      if (!isSaved) {
                        dispatch(
                          addToFavorite({
                            id: finalPick.id,
                            media_type: 'movie',
                            title: finalPick.title,
                            vote_average: finalPick.vote_average,
                            poster_path: finalPick.poster_path,
                            original_language: finalPick.original_language,
                          })
                        )
                        dispatch(
                          pushToast({
                            message: t('toast.addedWatchlist', { title: finalPick.title }),
                            tone: 'success',
                          })
                        )
                      }
                    }}
                  >
                    {isSaved ? <MdCheck /> : <MdAdd />}
                    {isSaved ? t('detail.inMyList') : t('detail.addToList')}
                  </button>

                  <button
                    type='button'
                    className='button button--ghost'
                    onClick={() => {
                      navigate(WATCH_TOGETHER, {
                        state: {
                          presetMedia: {
                            id: finalPick.id,
                            tmdbId: finalPick.id,
                            mediaType: 'movie',
                            title: finalPick.title,
                            posterPath: finalPick.poster_path,
                            backdropPath: finalPick.backdrop_path,
                            originalLanguage: finalPick.original_language,
                          },
                        },
                      })
                      onClose()
                    }}
                  >
                    <MdGroups /> {t('hero.watchTogether')}
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export default RouletteModal
