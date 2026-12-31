import './App.css'
import './css/reset.css'
import { useEffect } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
import { useSelector, useDispatch } from 'react-redux'

import Navbar from './components/navbar/navbar'
import Footer from './components/footer/footer'
import MobileFooter from './components/mobileFooter/MobileFooter'
import MobileDrawer from './components/mobileDrawer/MobileDrawer'
import PlayerModal from './components/player/PlayerModal'
import SearchModal from './components/searchModal/SearchModal'
import AuthModal from './components/authModal/AuthModal'
import RouletteModal from './components/rouletteModal/RouletteModal'
import DragActionDock from './components/dragDock/DragActionDock'
import ToastContainer from './components/toast/ToastContainer'
import { DragDropProvider } from './context/DragDropContext'

import Home from './Pages/Home/Home'
import MyList from './Pages/MyList/MyList'
import MovieDetail from './Pages/MovieDetail/MovieDetail'
import SeriesDetail from './Pages/SeriesDetail/SeriesDetail'
import Search from './Pages/Search/Search'
import GenrePage from './Pages/Genre/GenrePage'
import WatchTogether from './Pages/WatchTogether/WatchTogether'
import NotFound from './Pages/NotFound/NotFound'

import {
  HOME,
  MY_LIST,
  MOVIE_DETAIL,
  TV_DETAIL,
  SEARCH,
  GENRE_DETAIL,
  WATCH_TOGETHER,
  WATCH_TOGETHER_ROOM,
} from './constants/path'
import { closePlayer, advanceToNextEpisode } from './redux/slices/playerSlice'
import { closeSearch, closeAuth, closeRoulette } from './redux/slices/uiSlice'
import { checkAuthSession } from './redux/slices/authSlice'
import { fetchWatchlist } from './redux/slices/favoritesSlice'
import { fetchWatchProgress } from './redux/slices/watchProgressSlice'

function App() {
  const { pathname } = useLocation()
  const dispatch = useDispatch()
  const player = useSelector((state) => state.player)
  const { isSearchOpen, isAuthOpen, isRouletteOpen } = useSelector((state) => state.ui)
  const { isAuthenticated, token, status: authStatus } = useSelector((state) => state.auth)

  useEffect(() => {
    dispatch(checkAuthSession())
  }, [dispatch])

  useEffect(() => {
    if (isAuthenticated && token && authStatus === 'authenticated') {
      dispatch(fetchWatchlist())
      dispatch(fetchWatchProgress())
    }
  }, [dispatch, isAuthenticated, token, authStatus])

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])

  return (
    <DragDropProvider>
      <div className='app'>
        <Navbar />
        <main className='app__main'>
          <Routes>
            <Route path={HOME} element={<Home />} />
            <Route path={MY_LIST} element={<MyList />} />
            <Route path={MOVIE_DETAIL} element={<MovieDetail />} />
            <Route path={TV_DETAIL} element={<SeriesDetail />} />
            <Route path={SEARCH} element={<Search />} />
            <Route path={GENRE_DETAIL} element={<GenrePage />} />
            <Route path={WATCH_TOGETHER} element={<WatchTogether />} />
            <Route path={WATCH_TOGETHER_ROOM} element={<WatchTogether />} />
            <Route path='*' element={<NotFound />} />
          </Routes>
        </main>
        <Footer />
        <MobileFooter />
        <MobileDrawer />

        <DragActionDock />
        <ToastContainer />

        <SearchModal
          open={isSearchOpen}
          onClose={() => dispatch(closeSearch())}
        />

        <AuthModal
          open={isAuthOpen}
          onClose={() => dispatch(closeAuth())}
        />

        <RouletteModal
          open={isRouletteOpen}
          onClose={() => dispatch(closeRoulette())}
        />

        {/* Standalone PlayerModal remains completely unobstructed */}
        <PlayerModal
          open={player.open}
          onClose={() => dispatch(closePlayer())}
          mediaType={player.mediaType}
          tmdbId={player.tmdbId}
          title={player.title}
          season={player.season}
          episode={player.episode}
          posterPath={player.posterPath}
          autoNext={player.autoNext}
          onEpisodeEnded={() => dispatch(advanceToNextEpisode())}
        />
      </div>
    </DragDropProvider>
  )
}

export default App
