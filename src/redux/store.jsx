import { configureStore } from '@reduxjs/toolkit'
import genreSliceReducer from './slices/genreSlice'
import movieListSliceReducer from './slices/movieListSlice'
import movieDetailSliceReducers from './slices/movieDetailSlice'
import tvDetailSliceReducer from './slices/tvDetailSlice'
import favoritesSliceReducers from './slices/favoritesSlice'
import playerSliceReducer from './slices/playerSlice'
import uiSliceReducer from './slices/uiSlice'
import authSliceReducer from './slices/authSlice'
import watchProgressSliceReducer from './slices/watchProgressSlice'
import languageSliceReducer from './slices/languageSlice'

export const store = configureStore({
  reducer: {
    auth: authSliceReducer,
    language: languageSliceReducer,
    genre: genreSliceReducer,
    movieList: movieListSliceReducer,
    movieDetail: movieDetailSliceReducers,
    tvDetail: tvDetailSliceReducer,
    favorite: favoritesSliceReducers,
    watchProgress: watchProgressSliceReducer,
    player: playerSliceReducer,
    ui: uiSliceReducer,
  },
})
