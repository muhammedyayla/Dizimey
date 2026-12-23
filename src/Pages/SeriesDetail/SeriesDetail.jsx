import { useEffect, useMemo, useState } from 'react'
import './SeriesDetail.css'
import { useParams } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { getTvById } from '../../redux/slices/tvDetailSlice'
import { buildTmdbImageUrl, TMDB_IMG_SIZES, API_TV_FIND_URL, API_KEY } from '../../constants/api'
import { addToFavorite, removeFromFavorite } from '../../redux/slices/favoritesSlice'
import { MdPlayArrow, MdAdd, MdCheck, MdSearch } from 'react-icons/md'
import RecommendCard from '../../components/recommendCard/RecommendCard'
import { buildContinueKey } from '../../constants/playerProgress'
import { setPlayerConfig, setAutoNext } from '../../redux/slices/playerSlice'
import axios from 'axios'

const SeriesDetail = () => {
  const { id } = useParams()
  const dispatch = useDispatch()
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
    dispatch(getTvById(id))
  }, [dispatch, id])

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

  useEffect(() => {
    if (String(tvDetail?.id) === String(id) && tvDetail?.seasons?.length > 0) {
      const firstSeason = tvDetail.seasons.find((s) => s.season_number >= 1) || tvDetail.seasons[0]
      setSelectedSeason(firstSeason?.season_number || 1)
    }
  }, [tvDetail, id])

  useEffect(() => {
    if (!id || selectedSeason === null || selectedSeason === undefined) return undefined
    let cancelled = false
    const fetchEpisodes = async () => {
      setLoadingEpisodes(true)
      try {
        const res = await axios.get(`${API_TV_FIND_URL}/${id}/season/${selectedSeason}?api_key=${API_KEY}&language=tr-TR`)
        if (!cancelled) {
          setSeasonEpisodes(res.data.episodes || [])
        }
      } catch (error) {
        console.error('Bölümler yüklenirken hata:', error)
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
  }, [id, selectedSeason])

  useEffect(() => {
    if (player.mediaType === 'tv' && String(player.tmdbId) === String(id)) {
      setSelectedEpisode({ season: player.season, episode: player.episode })
    }
  }, [player.mediaType, player.tmdbId, player.season, player.episode, id])

  const displayTitle = tvDetail?.name || tvDetail?.original_name || 'Yükleniyor...'

  const handleFavorite = () => {
    if (!tvDetail?.id) return

    if (isFavorite) {
      dispatch(removeFromFavorite({ id: tvDetail.id, media_type: 'tv' }))
    } else {
      dispatch(
        addToFavorite({
          id: tvDetail.id,
          media_type: 'tv',
          name: tvDetail.name,
          title: tvDetail.name,
          vote_average: tvDetail.vote_average,
          poster_path: tvDetail.poster_path,
        })
      )
    }
  }

  const seasons = tvDetail?.seasons || []

  const episodes = useMemo(() => {
    if (seasonEpisodes.length > 0) {
      return seasonEpisodes.map((ep) => ({
        season_number: selectedSeason,
        episode_number: ep.episode_number,
        name: ep.name || `Bölüm ${ep.episode_number}`,
        overview: ep.overview || '',
        still_path: ep.still_path || tvDetail?.poster_path,
      }))
    }
    return []
  }, [seasonEpisodes, selectedSeason, tvDetail])

  const handlePlayEpisode = (seasonNum, episodeNum) => {
    setSelectedEpisode({ season: seasonNum, episode: episodeNum })
    dispatch(setPlayerConfig({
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
    }))
  }

  const filteredEpisodes = useMemo(() => {
    if (!episodeSearch.trim()) return episodes
    return episodes.filter((ep) =>
      ep.name?.toLowerCase().includes(episodeSearch.toLowerCase()) ||
      ep.overview?.toLowerCase().includes(episodeSearch.toLowerCase())
    )
  }, [episodes, episodeSearch])

  const pickerEpisodes = useMemo(() => {
    if (!episodeSearch.trim()) return episodes
    return episodes.filter((ep) =>
      ep.name?.toLowerCase().includes(episodeSearch.toLowerCase()) ||
      String(ep.episode_number).includes(episodeSearch) ||
      ep.overview?.toLowerCase().includes(episodeSearch.toLowerCase())
    )
  }, [episodes, episodeSearch])

  const episodeProgress = useMemo(() => {
    const entriesByKey = new Map(
      (watchProgressEntries || []).map((entry) => [entry.key, entry])
    )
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
        <h2 style={{ marginBottom: '12px' }}>Dizi bilgileri yüklenemedi</h2>
        <p style={{ marginBottom: '20px', opacity: 0.8 }}>{detailError || 'Lütfen bağlantınızı kontrol edip tekrar deneyin.'}</p>
        <button type='button' className='button button--primary' onClick={() => dispatch(getTvById(id))}>
          Tekrar Dene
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
          <p className='eyebrow'>Dizi Detayı</p>
          {heroLogoUrl ? (
            <img src={heroLogoUrl} alt={displayTitle} className='series-detail-hero__logo' />
          ) : (
            <h1>{displayTitle}</h1>
          )}
          <p className='series-detail-hero__description'>{tvDetail?.overview}</p>
          {tvDetail?.genres && tvDetail.genres.length > 0 && (
            <div className='series-detail-hero__genres'>
              {tvDetail.genres.map((genre) => (
                <button key={genre.id} className='genre-chip'>
                  {genre.name}
                </button>
              ))}
            </div>
          )}
          <div className='series-detail-hero__actions'>
            <button
              className='button button--primary'
              type='button'
              onClick={() => handlePlayEpisode(1, 1)}
            >
              <MdPlayArrow aria-hidden='true' />
              Oynat
            </button>
            <button className='button button--secondary' onClick={handleFavorite}>
              {isFavorite ? <MdCheck aria-hidden='true' /> : <MdAdd aria-hidden='true' />}
              {isFavorite ? 'Listemde' : 'Listeme Ekle'}
            </button>
          </div>
        </div>
      </section>

      <section className='series-detail-content'>
        <div className='episodes-section'>
          <h2 className='section-title'>
            <span className='section-title__bar' />
            Bölümler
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
                    Sezon {season.season_number}
                  </option>
                ))}
              </select>
            </div>
            <div className='episode-search'>
              <MdSearch className='episode-search__icon' />
              <input
                type='text'
                placeholder='Bölüm ara...'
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
              Episodes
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
                      className='episode-card__play-btn'
                      onClick={() => handlePlayEpisode(episode.season_number, episode.episode_number)}
                      aria-label={`${episode.name} oynat`}
                    >
                      <MdPlayArrow />
                    </button>
                  </div>
                </div>
                <div className='episode-card__info'>
                  <h3 className='episode-card__title'>
                    {episode.episode_number}. Bölüm: {episode.name}
                  </h3>
                  <p className='episode-card__description'>
                    {episode.overview || 'Açıklama mevcut değil.'}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className='cast-section'>
          <h2 className='section-title'>
            <span className='section-title__bar' />
            Oyuncular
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
              <p className='empty-state'>Oyuncu bilgisi bulunamadı.</p>
            )}
          </div>
        </div>

        <div className='recommendations-section'>
          <h2 className='section-title'>
            <span className='section-title__bar' />
            Bunları da Beğenebilirsiniz
          </h2>
          <div className='recommendations-grid'>
            {similar.length ? (
              similar.map((item) => (
                <RecommendCard key={item.id} item={{ ...item, media_type: item.media_type || 'tv' }} />
              ))
            ) : (
              <p className='empty-state'>Benzer içerik bulunamadı.</p>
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
                  placeholder='Bölüm adı ya da no ara...'
                  value={episodeSearch}
                  onChange={(e) => setEpisodeSearch(e.target.value)}
                  className='episode-search__input'
                />
              </div>
              <div className='episode-picker__actions'>
                <button type='button' className='episode-picker__season-btn' onClick={() => setShowSeasonList((prev) => !prev)}>
                  Sezon {selectedSeason}
                </button>
                <label className='episode-picker__toggle'>
                  <input
                    type='checkbox'
                    checked={autoNext}
                    onChange={(e) => dispatch(setAutoNext(e.target.checked))}
                  />
                  <span>Auto Next</span>
                </label>
                <button type='button' className='episode-picker__close' onClick={() => setIsEpisodePickerOpen(false)}>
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
                    Sezon {season.season_number}
                  </button>
                ))}
              </div>
            ) : (
              <div className='episode-picker__list'>
                {loadingEpisodes && <p className='empty-state'>Bölümler yükleniyor...</p>}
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
                          {showWatching && <span className='episode-picker__watching'>WATCHING</span>}
                        </div>
                        <div className='episode-picker__meta'>
                          <h3>{episode.episode_number}. Bölüm: {episode.name}</h3>
                          <p>{minutesLeft > 0 ? `${minutesLeft} dk kaldı` : `${minutesTotal} dk`}</p>
                          <p className='episode-picker__overview'>
                            {episode.overview || 'Açıklama mevcut değil.'}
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

