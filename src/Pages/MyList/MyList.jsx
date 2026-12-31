import { useEffect, useState } from 'react'
import { useSelector, useDispatch } from 'react-redux'
import { Link } from 'react-router-dom'
import ReactPaginate from 'react-paginate'
import { GrPrevious, GrNext } from 'react-icons/gr'
import { MdClose, MdDragIndicator, MdBookmarkBorder } from 'react-icons/md'
import MovieCard from '../../components/movieCard/movieCard'
import { removeFromFavorite, reorderFavorites } from '../../redux/slices/favoritesSlice'
import { pushToast } from '../../redux/slices/uiSlice'
import { HOME } from '../../constants/path'
import useTranslation from '../../hooks/useTranslation'
import './MyList.css'

const ITEMS_PER_PAGE = 15

const MyList = () => {
  const { movies } = useSelector((store) => store.favorite)
  const dispatch = useDispatch()
  const { t } = useTranslation()

  const [itemOffset, setItemOffset] = useState(0)
  const [dragIdx, setDragIdx] = useState(null)
  const [overIdx, setOverIdx] = useState(null)

  const totalCount = movies?.length || 0
  const pageCount = Math.ceil(totalCount / ITEMS_PER_PAGE)

  // Clamp pagination offset cleanly whenever items are removed
  useEffect(() => {
    if (totalCount === 0 && itemOffset !== 0) {
      setItemOffset(0)
    } else if (itemOffset >= totalCount && totalCount > 0) {
      const lastPageOffset = Math.max(0, (Math.ceil(totalCount / ITEMS_PER_PAGE) - 1) * ITEMS_PER_PAGE)
      setItemOffset(lastPageOffset)
    }
  }, [totalCount, itemOffset])

  const endOffset = itemOffset + ITEMS_PER_PAGE
  const currentItems = (movies || []).slice(itemOffset, endOffset)

  const handlePageClick = (event) => {
    if (totalCount === 0) {
      setItemOffset(0)
      return
    }
    const newOffset = (event.selected * ITEMS_PER_PAGE) % totalCount
    setItemOffset(newOffset)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const handleDrop = (targetGlobalIndex) => {
    if (dragIdx !== null && dragIdx !== targetGlobalIndex) {
      dispatch(reorderFavorites({ fromIndex: dragIdx, toIndex: targetGlobalIndex }))
      dispatch(pushToast({ message: t('toast.reorderedWatchlist'), tone: 'success' }))
    }
    setDragIdx(null)
    setOverIdx(null)
  }

  return (
    <div className='my-list'>
      <div className='my-list__header'>
        <div>
          <p className='eyebrow'>{t('myList.itemCount', { count: totalCount })}</p>
          <h1>{t('myList.title')}</h1>
          <p className='my-list__subtitle'>{t('myList.subtitle')}</p>
        </div>
      </div>

      {totalCount === 0 ? (
        <div className='my-list__empty'>
          <div className='my-list__empty-icon'>
            <MdBookmarkBorder />
          </div>
          <h2>{t('myList.emptyTitle')}</h2>
          <p>{t('myList.emptyDesc')}</p>
          <Link to={HOME} className='button button--primary'>
            {t('myList.exploreBtn')}
          </Link>
        </div>
      ) : (
        <>
          <ul className='my-list__grid'>
            {currentItems.map((movie, localIdx) => {
              const globalIdx = itemOffset + localIdx
              const key = `${movie.media_type || 'movie'}-${movie.id}`

              return (
                <li
                  key={key}
                  draggable
                  onDragStart={() => setDragIdx(globalIdx)}
                  onDragOver={(e) => {
                    e.preventDefault()
                    if (overIdx !== globalIdx) setOverIdx(globalIdx)
                  }}
                  onDragLeave={() => {
                    if (overIdx === globalIdx) setOverIdx(null)
                  }}
                  onDrop={(e) => {
                    e.preventDefault()
                    handleDrop(globalIdx)
                  }}
                  onDragEnd={() => {
                    setDragIdx(null)
                    setOverIdx(null)
                  }}
                  className={`my-list__item-wrapper ${dragIdx === globalIdx ? 'is-dragging' : ''} ${overIdx === globalIdx ? 'is-drop-target' : ''}`}
                >
                  <span className='my-list__rank-chip'>
                    <MdDragIndicator /> #{globalIdx + 1}
                  </span>
                  <MovieCard movie={movie} />
                  <button
                    type='button'
                    className='my-list__remove-btn'
                    onClick={() => {
                      dispatch(removeFromFavorite(movie))
                      dispatch(
                        pushToast({
                          message: t('toast.removedWatchlist', { title: movie.title || movie.name }),
                          tone: 'info',
                        })
                      )
                    }}
                    aria-label={t('myList.remove')}
                  >
                    <MdClose />
                  </button>
                </li>
              )
            })}
          </ul>

          {pageCount > 1 && (
            <div className='pagination-component'>
              <ReactPaginate
                className='pagination'
                breakLabel='...'
                nextLabel={<GrNext />}
                onPageChange={handlePageClick}
                pageRangeDisplayed={5}
                pageCount={pageCount}
                forcePage={Math.floor(itemOffset / ITEMS_PER_PAGE)}
                previousLabel={<GrPrevious />}
                renderOnZeroPageCount={null}
              />
            </div>
          )}
        </>
      )}
    </div>
  )
}

export default MyList