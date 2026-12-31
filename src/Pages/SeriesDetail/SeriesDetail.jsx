import { useEffect, useMemo, useState } from 'react'
import './SeriesDetail.css'
import { useNavigate, useParams } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { MdPlayArrow, MdAdd, MdCheck, MdSearch, MdGroups } from 'react-icons/md'
import axios from 'axios'
import { getTvById } from '../../redux/slices/tvDetailSlice'
import { buildTmdbImageUrl, TMDB_IMG_SIZES, API_TV_FIND_URL, API_KEY } from '../../constants/api'
import { WATCH_TOGETHER } from '../../constants/path'
import { addToFavorite, removeFromFavorite } from '../../redux/slices/favoritesSlice'
import { buildContinueKey } from '../../constants/playerProgress'
import { setPlayerConfig, setAutoNext } from '../../redux/slices/playerSlice'
import { pushToast } from '../../redux/slices/uiSlice'
import RecommendCard from '../../components/recommendCard/RecommendCard'
import useTranslation from '../../hooks/useTranslation'

const SeriesDetail = () => {
  const { id } = useParams()
  const navigate = useNavigate()
  const dispatch = useDispatch()
  const { lang, tmdbLang, t } = useTranslation()

  const { tvDetail, status: detailStatus, error: detailError } = useSelector((store) => store.tvDetail)
  const { movies } = useSelector((store) => store.favorite)
  const { entries: watchProgressEntries } = useSelector((store) => store.watchProgress)
  const player = useSelector((store) => store.player)
  const autoNext = player.autoNext

  const [isFavorite, setIsFavorite] = useState(false)
  const [selectedSeason, setSelectedSeason] = useState(1)
  const [episodeSearch, setEpisodeSearch] = useState('')
  const [selectedEpisode, setSelectedEpisode] = useState({ season: 1, episode: 1 })
  const [seasonEpisodes, setSeasonEpisodes] = useState([])
  const [loadingEpisodes, setLoadingEpisodes] = useState(false)
  const [trailerKey, setTrailerKey] = useState(null)
  const [logoPath, setLogoPath] = useState(null)
  const [isEpisodePickerOpen, setIsEpisodePickerOpen] = useState(false)
  const [showSeasonList, setShowSeasonList] = useState(false)

  useEffect(() => {
    setTrailerKey(null)
    setLogoPath(null)
    setSeasonEpisodes([])
    dispatch(getTvById({ id, lang }))
  }, [dispatch, id, lang])

  useEffect(() => {
    if (String(tvDetail?.id) !== String(id)) {
      setTrailerKey(null)
      setLogoPath(null)
      return
    }

    const videos = tvDetail?.videos?.results || []
    const trailer =
      videos.find((video) => video.type === 'Trailer' && video.site === 'YouTube' && video.iso_639_1 === 'en') ||
      videos.find((video) => video.type === 'Trailer' && video.site === 'YouTube') ||
      null
    setTrailerKey(trailer?.key || null)

    const logos = tvDetail?.images?.logos || []
    const logo = logos.find((item) => item.iso_639_1 === 'en') || logos[0] || null
    setLogoPath(logo?.file_path || null)
  }, [tvDetail, id])

  useEffect(() => {
    const exists = movies?.some(
      (movie) => String(movie.id) === String(id) && (!movie.media_type || movie.media_type === 'tv')
    )
    setIsFavorite(Boolean(exists))
  }, [movies, id])

  // Determine most recently watched episode for smart hero Resume button
  const latestWatchedEpisode = useMemo(() => {
    const matches = (watchProgressEntries || []).filter(
      (entry) =>
        (entry.type === 'episode' || entry.media_type === 'tv') && String(entry.id) === String(id)
    )
    return matches[0] || null
  }, [watchProgressEntries, id])

  useEffect(() => {
    if (String(tvDetail?.id) === String(id) && tvDetail?.seasons?.length > 0) {
      if (latestWatchedEpisode?.season) {
        setSelectedSeason(Number(latestWatchedEpisode.season))
      } else {
        const firstSeason = tvDetail.seasons.find((s) => s.season_number >= 1) || tvDetail.seasons[0]
        setSelectedSeason(firstSeason?.season_number || 1)
      }
    }
  }, [tvDetail, id, latestWatchedEpisode?.season])

  useEffect(() => {
    if (!id || selectedSeason === null || selectedSeason === undefined) return undefined
    let cancelled = false
    const fetchEpisodes = async () => {
      setLoadingEpisodes(true)
      try {
        const res = await axios.get(
          `${API_TV_FIND_URL}/${id}/season/${selectedSeason}?api_key=${API_KEY}&language=${tmdbLang}`
        )
        if (!cancelled) {
          setSeasonEpisodes(res.data.episodes || [])
        }
      } catch (error) {
        console.error('Episodes fetch error:', error)
        if (!cancelled) {
          setSeasonEpisodes([])
        }
      } finally {
        if (!cancelled) {
          setLoadingEpisodes(false)
        }
      }
    }
    fetchEpisodes()
    return () => {
      cancelled = true
    }
  }, [id, selectedSeason, tmdbLang])

  useEffect(() => {
    if (player.mediaType === 'tv' && String(player.tmdbId) === String(id)) {
      setSelectedEpisode({ season: player.season, episode: player.episode })
    }
  }, [player.mediaType, player.tmdbId, player.season, player.episode, id])

  const displayTitle = tvDetail?.name || tvDetail?.original_name || t('detail.loading')

  const handleFavorite = () => {
    if (!tvDetail?.id) return

    if (isFavorite) {
      dispatch(removeFromFavorite({ id: tvDetail.id, media_type: 'tv' }))
      dispatch(pushToast({ message: t('toast.removedWatchlist', { title: displayTitle }), tone: 'info' }))
    } else {
      dispatch(
        addToFavorite({
          id: tvDetail.id,
          media_type: 'tv',
          name: tvDetail.name,
          title: tvDetail.name,
          vote_average: tvDetail.vote_average,
          poster_path: tvDetail.poster_path,
          original_language: tvDetail.original_language,
        })
      )
      dispatch(pushToast({ message: t('toast.addedWatchlist', { title: displayTitle }), tone: 'success' }))
    }
  }

  const seasons = tvDetail?.seasons || []

  const episodes = useMemo(() => {
    if (seasonEpisodes.length > 0) {
      return seasonEpisodes.map((ep) => ({
        season_number: selectedSeason,
        episode_number: ep.episode_number,
        name: ep.name || t('detail.episodeNumber', { n: ep.episode_number }),
        overview: ep.overview || '',
        still_path: ep.still_path || tvDetail?.poster_path,
      }))
    }
    return []
  }, [seasonEpisodes, selectedSeason, tvDetail, t])

  const handlePlayEpisode = (seasonNum, episodeNum) => {
    setSelectedEpisode({ season: seasonNum, episode: episodeNum })
    dispatch(
      setPlayerConfig({
        mediaType: 'tv',
        tmdbId: tvDetail?.id || Number(id),
        title: displayTitle,
        season: seasonNum,
        episode: episodeNum,
        posterPath: tvDetail?.poster_path,
        autoNext,
        episodes: episodes
          .filter((ep) => Number(ep.season_number) === Number(seasonNum))
          .map((ep) => ({
            season_number: ep.season_number,
            episode_number: ep.episode_number,
          })),
      })
    )
  }

  const handleWatchTogether = () => {
    if (!tvDetail?.id) return
    navigate(WATCH_TOGETHER, {
      state: {
        presetMedia: {
          id: tvDetail.id,
          tmdbId: tvDetail.id,
          mediaType: 'tv',
          title: displayTitle,
          posterPath: tvDetail.poster_path,
          backdropPath: tvDetail.backdrop_path,
          originalLanguage: tvDetail.original_language,
        },
      },
    })
  }

  const filteredEpisodes = useMemo(() => {
    if (!episodeSearch.trim()) return episodes
    return episodes.filter(
      (ep) =>
        ep.name?.toLowerCase().includes(episodeSearch.toLowerCase()) ||
        ep.overview?.toLowerCase().includes(episodeSearch.toLowerCase())
    )
  }, [episodes, episodeSearch])

  const pickerEpisodes = useMemo(() => {
    if (!episodeSearch.trim()) return episodes
    return episodes.filter(
      (ep) =>
        ep.name?.toLowerCase().includes(episodeSearch.toLowerCase()) ||
        String(ep.episode_number).includes(episodeSearch) ||
        ep.overview?.toLowerCase().includes(episodeSearch.toLowerCase())
    )
  }, [episodes, episodeSearch])

  const episodeProgress = useMemo(() => {
    const entriesByKey = new Map((watchProgressEntries || []).map((entry) => [entry.key, entry]))
    return episodes.reduce((acc, ep) => {
      const key = buildContinueKey({
        type: 'episode',
        id: Number(id),
        season: ep.season_number,
        episode: ep.episode_number,
      })
      const entry = entriesByKey.get(key)
      if (entry) {
        acc[`${ep.season_number}-${ep.episode_number}`] = entry
      }
      return acc
    }, {})
  }, [episodes, id, watchProgressEntries])

  const selectedEpisodeIndex = useMemo(
    () =>
      pickerEpisodes.findIndex(
        (ep) => ep.season_number === selectedEpisode.season && ep.episode_number === selectedEpisode.episode
      ),
    [pickerEpisodes, selectedEpisode]
  )

  const cast = tvDetail?.credits?.cast?.slice(0, 6) || []
  const similar = tvDetail?.similar?.results?.slice(0, 14) || []

  const heroImage = tvDetail?.backdrop_path || tvDetail?.poster_path
  const heroBackgroundUrl = buildTmdbImageUrl(heroImage, TMDB_IMG_SIZES.backdrop)
  const heroLogoUrl = buildTmdbImageUrl(logoPath, TMDB_IMG_SIZES.logo)

  if (detailStatus === 'failed' && !tvDetail?.id) {
    return (
      <div className='series-detail-page' style={{ padding: '140px 24px 80px', textAlign: 'center', color: '#fff' }}>
        <h2 style={{ marginBottom: '12px' }}>{t('detail.seriesLoadError')}</h2>
        <p style={{ marginBottom: '20px', opacity: 0.8 }}>{detailError || t('detail.checkConnection')}</p>
        <button type='button' className='button button--primary' onClick={() => dispatch(getTvById({ id, lang }))}>
          {t('home.retry')}
        </button>
      </div>
    )
  }

  return (
    <div className='series-detail-page'>
      <section className='series-detail-hero'>
        {trailerKey ? (
          <div className='series-detail-hero__video'>
            <iframe
              title={`${displayTitle} trailer`}
              src={`https://www.youtube.com/embed/${trailerKey}?autoplay=1&mute=1&loop=1&playlist=${trailerKey}&controls=0&showinfo=0&rel=0&iv_load_policy=3&modestbranding=1&playsinline=1`}
              frameBorder='0'
              allow='autoplay; encrypted-media'
              allowFullScreen
              className='series-detail-hero__video-iframe'
            />
          </div>
        ) : (
          <div
            className='series-detail-hero__background'
            style={{ backgroundImage: heroBackgroundUrl ? `url(${heroBackgroundUrl})` : undefined }}
          />
        )}
        <div className='series-detail-hero__overlay' />
        <div className='series-detail-hero__content'>
          <p className='eyebrow'>{t('detail.seriesEyebrow')}</p>
          {heroLogoUrl ? (
            <img src={heroLogoUrl} alt={displayTitle} className='series-detail-hero__logo' />
          ) : (
            <h1>{displayTitle}</h1>
          )}
          <p className='series-detail-hero__description'>{tvDetail?.overview}</p>
          {tvDetail?.genres && tvDetail.genres.length > 0 && (
            <div className='series-detail-hero__genres'>
              {tvDetail.genres.map((genre) => (
                <button
                  key={genre.id}
                  type='button'
                  className='genre-chip'
                  onClick={() => navigate(`/genre/${genre.id}`)}
                >
                  {genre.name}
                </button>
              ))}
            </div>
          )}
          <div className='series-detail-hero__actions'>
            <button
              className='button button--primary'
              type='button'
              onClick={() =>
                handlePlayEpisode(
                  latestWatchedEpisode?.season || selectedSeason || 1,
                  latestWatchedEpisode?.episode || 1
                )
              }
            >
              <MdPlayArrow aria-hidden='true' />
              {latestWatchedEpisode
                ? t('detail.resumeEpisode', {
                    season: latestWatchedEpisode.season || 1,
                    episode: latestWatchedEpisode.episode || 1,
                  })
                : t('detail.play')}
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

      <section className='series-detail-content'>
        <div className='episodes-section'>
          <h2 className='section-title'>
            <span className='section-title__bar' />
            {t('detail.episodes')}
          </h2>
          <div className='episodes-controls'>
            <div className='season-selector'>
              <select
                value={selectedSeason}
                onChange={(e) => setSelectedSeason(Number(e.target.value))}
                className='season-select'
              >
                {seasons.map((season) => (
                  <option key={season.id} value={season.season_number}>
                    {t('detail.season', { n: season.season_number })}
                  </option>
                ))}
              </select>
            </div>
            <div className='episode-search'>
              <MdSearch className='episode-search__icon' />
              <input
                type='text'
                placeholder={t('detail.searchEpisodes')}
                value={episodeSearch}
                onChange={(e) => setEpisodeSearch(e.target.value)}
                className='episode-search__input'
              />
            </div>
            <button
              type='button'
              className='button button--secondary episodes-controls__picker-btn'
              onClick={() => setIsEpisodePickerOpen(true)}
            >
              {t('detail.episodeDrawer')}
            </button>
          </div>
          <div className='episodes-list'>
            {filteredEpisodes.map((episode) => (
              <div key={`s${episode.season_number}e${episode.episode_number}`} className='episode-card'>
                <div className='episode-card__thumbnail'>
                  <img
                    src={buildTmdbImageUrl(episode.still_path || tvDetail?.poster_path, TMDB_IMG_SIZES.still)}
                    alt={`${episode.name} thumbnail`}
                  />
                  <div className='episode-card__play-overlay'>
                    <button
                      type='button'
                      className='episode-card__play-btn'
                      onClick={() => handlePlayEpisode(episode.season_number, episode.episode_number)}
                      aria-label={`${episode.name} ${t('detail.play')}`}
                    >
                      <MdPlayArrow />
                    </button>
                  </div>
                </div>
                <div className='episode-card__info'>
                  <h3 className='episode-card__title'>
                    {t('detail.episodeNumber', { n: episode.episode_number })}: {episode.name}
                  </h3>
                  <p className='episode-card__description'>
                    {episode.overview || t('detail.noDescription')}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className='cast-section'>
          <h2 className='section-title'>
            <span className='section-title__bar' />
            {t('detail.cast')}
          </h2>
          <div className='cast-grid'>
            {cast.length ? (
              cast.map((person) => {
                const avatarUrl = buildTmdbImageUrl(person.profile_path, TMDB_IMG_SIZES.avatar)
                return (
                  <div key={person.cast_id || person.id} className='cast-card-horizontal'>
                    <div
                      className='cast-card-horizontal__avatar'
                      style={{
                        backgroundImage: avatarUrl ? `url(${avatarUrl})` : undefined,
                      }}
                    />
                    <div className='cast-card-horizontal__info'>
                      <p className='cast-card-horizontal__name'>{person.name}</p>
                      <p className='cast-card-horizontal__role'>{person.character}</p>
                    </div>
                  </div>
                )
              })
            ) : (
              <p className='empty-state'>{t('detail.noCast')}</p>
            )}
          </div>
        </div>

        <div className='recommendations-section'>
          <h2 className='section-title'>
            <span className='section-title__bar' />
            {t('detail.youMayLike')}
          </h2>
          <div className='recommendations-grid'>
            {similar.length ? (
              similar.map((item) => (
                <RecommendCard key={item.id} item={{ ...item, media_type: item.media_type || 'tv' }} />
              ))
            ) : (
              <p className='empty-state'>{t('detail.noSimilar')}</p>
            )}
          </div>
        </div>
      </section>

      {isEpisodePickerOpen && (
        <div className='episode-picker'>
          <button type='button' className='episode-picker__backdrop' onClick={() => setIsEpisodePickerOpen(false)} />
          <aside className='episode-picker__panel'>
            <div className='episode-picker__header'>
              <div className='episode-search'>
                <MdSearch className='episode-search__icon' />
                <input
                  type='text'
                  placeholder={t('detail.searchEpisodesShort')}
                  value={episodeSearch}
                  onChange={(e) => setEpisodeSearch(e.target.value)}
                  className='episode-search__input'
                />
              </div>
              <div className='episode-picker__actions'>
                <button
                  type='button'
                  className='episode-picker__season-btn'
                  onClick={() => setShowSeasonList((prev) => !prev)}
                >
                  {t('detail.season', { n: selectedSeason })}
                </button>
                <label className='episode-picker__toggle'>
                  <input
                    type='checkbox'
                    checked={autoNext}
                    onChange={(e) => dispatch(setAutoNext(e.target.checked))}
                  />
                  <span>{t('detail.autoNext')}</span>
                </label>
                <button
                  type='button'
                  className='episode-picker__close'
                  onClick={() => setIsEpisodePickerOpen(false)}
                >
                  ×
                </button>
              </div>
            </div>

            {showSeasonList ? (
              <div className='episode-picker__season-list'>
                {seasons.map((season) => (
                  <button
                    type='button'
                    key={season.id}
                    className={`episode-picker__season-item ${selectedSeason === season.season_number ? 'is-active' : ''}`}
                    onClick={() => {
                      setSelectedSeason(season.season_number)
                      setShowSeasonList(false)
                    }}
                  >
                    {t('detail.season', { n: season.season_number })}
                  </button>
                ))}
              </div>
            ) : (
              <div className='episode-picker__list'>
                {loadingEpisodes && <p className='empty-state'>{t('detail.loadingEpisodes')}</p>}
                {!loadingEpisodes &&
                  pickerEpisodes.map((episode, idx) => {
                    const key = `${episode.season_number}-${episode.episode_number}`
                    const progress = episodeProgress[key]
                    const minutesTotal = Math.max(1, Math.round((progress?.duration || 0) / 60))
                    const minutesLeft = Math.max(0, Math.round(((progress?.duration || 0) - (progress?.time || 0)) / 60))
                    const showWatching = Boolean(progress && progress.time > 0 && progress.time < progress.duration)
                    const isActive =
                      selectedEpisode.season === episode.season_number &&
                      selectedEpisode.episode === episode.episode_number
                    const isNearActive = selectedEpisodeIndex >= 0 && Math.abs(selectedEpisodeIndex - idx) <= 1

                    return (
                      <button
                        type='button'
                        key={`s${episode.season_number}e${episode.episode_number}`}
                        className={`episode-picker__item ${isActive ? 'is-active' : ''} ${isNearActive ? 'is-near' : ''}`}
                        onClick={() => {
                          handlePlayEpisode(episode.season_number, episode.episode_number)
                          setIsEpisodePickerOpen(false)
                        }}
                      >
                        <div className='episode-picker__thumb'>
                          <img
                            src={buildTmdbImageUrl(episode.still_path || tvDetail?.poster_path, TMDB_IMG_SIZES.still)}
                            alt={`${episode.name} thumbnail`}
                          />
                          {showWatching && <span className='episode-picker__watching'>{t('detail.watching')}</span>}
                        </div>
                        <div className='episode-picker__meta'>
                          <h3>
                            {t('detail.episodeNumber', { n: episode.episode_number })}: {episode.name}
                          </h3>
                          <p>
                            {minutesLeft > 0
                              ? t('detail.minLeft', { m: minutesLeft })
                              : t('detail.minTotal', { m: minutesTotal })}
                          </p>
                          <p className='episode-picker__overview'>
                            {episode.overview || t('detail.noDescription')}
                          </p>
                        </div>
                      </button>
                    )
                  })}
              </div>
            )}
          </aside>
        </div>
      )}
    </div>
  )
}

export default SeriesDetail
