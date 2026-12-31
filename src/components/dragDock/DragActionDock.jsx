import { useState } from 'react'
import { useDispatch } from 'react-redux'
import { useNavigate } from 'react-router-dom'
import { MdBookmarkAdd, MdGroups, MdDragIndicator } from 'react-icons/md'
import { useCardDrag } from '../../context/dragDropStore'
import { addToFavorite } from '../../redux/slices/favoritesSlice'
import { pushToast } from '../../redux/slices/uiSlice'
import { WATCH_TOGETHER } from '../../constants/path'
import useTranslation from '../../hooks/useTranslation'
import './DragActionDock.css'

const DragActionDock = () => {
  const { draggedItem, isDragging, endCardDrag } = useCardDrag()
  const [activeZone, setActiveZone] = useState(null)
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const { t } = useTranslation()

  if (!isDragging || !draggedItem) return null

  const handleDragOver = (zone) => (e) => {
    e.preventDefault()
    e.dataTransfer.dropEffect = 'copy'
    if (activeZone !== zone) setActiveZone(zone)
  }

  const handleDragLeave = () => {
    setActiveZone(null)
  }

  const handleDropWatchlist = (e) => {
    e.preventDefault()
    setActiveZone(null)
    const item = draggedItem
    endCardDrag()
    if (!item?.id) return
    dispatch(addToFavorite(item))
    dispatch(
      pushToast({
        message: t('toast.addedWatchlist', { title: item.title || item.name }),
        tone: 'success',
      })
    )
  }

  const handleDropWatchTogether = (e) => {
    e.preventDefault()
    setActiveZone(null)
    const item = draggedItem
    endCardDrag()
    if (!item?.id) return
    navigate(WATCH_TOGETHER, {
      state: {
        presetMedia: {
          id: item.id,
          tmdbId: item.id,
          mediaType: item.media_type === 'tv' ? 'tv' : 'movie',
          title: item.title || item.name,
          posterPath: item.poster_path,
          backdropPath: item.backdrop_path,
          originalLanguage: item.original_language,
        },
      },
    })
  }

  return (
    <div className='drag-dock' role='region' aria-label='Quick drop actions'>
      <div className='drag-dock__pill'>
        <MdDragIndicator />
        <span>{t('dock.dragging', { title: draggedItem.title || draggedItem.name })}</span>
      </div>
      <div className='drag-dock__zones'>
        <div
          className={`drag-dock__zone ${activeZone === 'watchlist' ? 'is-over' : ''}`}
          onDragOver={handleDragOver('watchlist')}
          onDragLeave={handleDragLeave}
          onDrop={handleDropWatchlist}
        >
          <div className='drag-dock__icon'>
            <MdBookmarkAdd />
          </div>
          <div className='drag-dock__copy'>
            <strong>{t('dock.watchlistTitle')}</strong>
            <span>{t('dock.watchlistSub')}</span>
          </div>
        </div>

        <div
          className={`drag-dock__zone drag-dock__zone--party ${activeZone === 'party' ? 'is-over' : ''}`}
          onDragOver={handleDragOver('party')}
          onDragLeave={handleDragLeave}
          onDrop={handleDropWatchTogether}
        >
          <div className='drag-dock__icon'>
            <MdGroups />
          </div>
          <div className='drag-dock__copy'>
            <strong>{t('dock.watchTogetherTitle')}</strong>
            <span>{t('dock.watchTogetherSub')}</span>
          </div>
        </div>
      </div>
    </div>
  )
}

export default DragActionDock
