import { useEffect } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { openSearch, openAuth } from '../../redux/slices/uiSlice'
import { clearAuthSession } from '../../redux/slices/authSlice'

import './navbar.css'
import { HOME } from '../../constants/path'
import { Link } from 'react-router-dom'
import { MdSearch } from 'react-icons/md'
import UserMenu from '../userMenu/UserMenu'
// Modals moved to App.jsx

const Navbar = () => {
  const dispatch = useDispatch()
  const { user } = useSelector((store) => store.auth)

  // Toggle a class on the navbar when user scrolls, to add a subtle background
  useEffect(() => {
    const onScroll = () => {
      const el = document.querySelector('.top-nav')
      if (!el) return
      if (window.scrollY > 50) {
        el.classList.add('top-nav--scrolled')
      } else {
        el.classList.remove('top-nav--scrolled')
      }
    }

    // run once to set initial state
    onScroll()
    window.addEventListener('scroll', onScroll)
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  const handleLogout = () => {
    dispatch(clearAuthSession())
  }

  return (
    <header className='top-nav'>
      <div className='top-nav__brand'>
        <div className='top-nav__logo'>
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
            <path d="M21.89 10.21c-1.31-.66-2.18.26-3.28 1.09a4 4 0 0 0-1.32-1.57A5 5 0 1 0 10 9H8.44a4 4 0 1 0-6.06 1C.57 11.58 1 13.08 1 19a4 4 0 0 0 4 4h10a4 4 0 0 0 3.61-2.3l1.19.9A2 2 0 0 0 23 20v-8a2 2 0 0 0-1.11-1.79zM11 6a3 3 0 1 1 3 3 3 3 0 0 1-3-3zM3 7a2 2 0 1 1 2 2 2 2 0 0 1-2-2zm12 14H5a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2zm6-1-2-1.5v-5l2-1.5z" data-name="Camera roll" />
          </svg>
        </div>
        <Link to={HOME} className='top-nav__title'>Dizimey</Link>
      </div>

      <div className='top-nav__actions'>
        {/* Search Modal Trigger */}
        <button
          className='top-nav__search-btn'
          onClick={() => dispatch(openSearch())}
          aria-label='Search'
        >
          <MdSearch />
        </button>


        {user ? (
          <UserMenu user={user} onLogout={handleLogout} />
        ) : (
          <button
            className='top-nav__avatar'
            type='button'
            onClick={() => dispatch(openAuth())}
            aria-label='Kullanıcı profili'
          />

        )}
      </div>

      {/* Modals moved to App.jsx */}

    </header>
  )
}

export default Navbar
