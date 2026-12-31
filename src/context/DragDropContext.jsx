import { useCallback, useMemo, useState } from 'react'
import { dragDropContext } from './dragDropStore'

export const DragDropProvider = ({ children }) => {
  const [draggedItem, setDraggedItem] = useState(null)

  const startCardDrag = useCallback((item) => {
    if (!item?.id) return
    setDraggedItem({
      id: Number(item.id) || item.id,
      media_type: item.media_type === 'tv' || (!item.media_type && item.first_air_date) ? 'tv' : 'movie',
      title: item.title || item.name || item.original_title || item.original_name || '',
      name: item.name || item.title || item.original_name || item.original_title || '',
      poster_path: item.poster_path || '',
      backdrop_path: item.backdrop_path || '',
      original_language: item.original_language || '',
      vote_average: item.vote_average ?? null,
    })
  }, [])

  const endCardDrag = useCallback(() => {
    setDraggedItem(null)
  }, [])

  const value = useMemo(
    () => ({
      draggedItem,
      isDragging: Boolean(draggedItem),
      startCardDrag,
      endCardDrag,
    }),
    [draggedItem, startCardDrag, endCardDrag]
  )

  const Provider = dragDropContext.Provider
  return <Provider value={value}>{children}</Provider>
}

export default DragDropProvider
