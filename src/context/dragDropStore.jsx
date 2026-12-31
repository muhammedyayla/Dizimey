import { createContext, useContext } from 'react'

export const dragDropContext = createContext({
  draggedItem: null,
  isDragging: false,
  startCardDrag: () => {},
  endCardDrag: () => {},
})

export const useCardDrag = () => useContext(dragDropContext)
