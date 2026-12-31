import { useEffect, useRef, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { Link, NavLink } from 'react-router-dom'
import {
  MdSearch,
  MdLanguage,
  MdCheck,
  MdCasino,
  MdGroups,
  MdBookmarkBorder,
  MdHome,
  MdPerson,
} from 'react-icons/md'
import { openSearch, openAuth, openRoulette, pushToast } from '../../redux/slices/uiSlice'
import { clearAuthSession } from '../../redux/slices/authSlice'
import { HOME, MY_LIST, WATCH_TOGETHER } from '../../constants/path'
import useTranslation from '../../hooks/useTranslation'
import UserMenu from '../userMenu/UserMenu'
import './navbar.css'

const Navbar = () => {
  const dispatch = useDispatch()
  const { user } = useSelector((store) => store.auth)
  const { movies: favoriteMovies } = useSelector((store) => store.favorite)
  const { lang, currentLanguage, languages, changeLanguage, t } = useTranslation()

  const [isScrolled, setIsScrolled] = useState(false)
  const [scrollProgress, setScrollProgress] = useState(0)
  const [langMenuOpen, setLangMenuOpen] = useState(false)
  const langRef = useRef(null)

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY || 0
      setIsScrolled(y > 24)
      const docHeight = document.documentElement.scrollHeight - window.innerHeight
      setScrollProgress(docHeight > 0 ? Math.min(100, Math.max(0, (y / docHeight) * 100)) : 0)
    }

    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        dispatch(openSearch())
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [dispatch])

  useEffect(() => {
    if (!langMenuOpen) return undefined
    const handleOutside = (e) => {
      if (langRef.current && !langRef.current.contains(e.target)) {
        setLangMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    return () => document.removeEventListener('mousedown', handleOutside)
  }, [langMenuOpen])

  const handleLogout = () => {
    dispatch(clearAuthSession())
  }

  const handleSelectLanguage = (item) => {
    setLangMenuOpen(false)
    if (item.code === lang) return
    changeLanguage(item.code)
    dispatch(pushToast({ message: t('toast.langChanged', { lang: item.label }), tone: 'info' }))
  }

  return (
    <header className={`top-nav ${isScrolled ? 'top-nav--scrolled' : ''}`}>
      <div className='top-nav__left'>
        <Link to={HOME} className='top-nav__brand'>
          <div className='top-nav__logo' aria-hidden='true'>
            <svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'>
              <path d='M21.89 10.21c-1.31-.66-2.18.26-3.28 1.09a4 4 0 0 0-1.32-1.57A5 5 0 1 0 10 9H8.44a4 4 0 1 0-6.06 1C.57 11.58 1 13.08 1 19a4 4 0 0 0 4 4h10a4 4 0 0 0 3.61-2.3l1.19.9A2 2 0 0 0 23 20v-8a2 2 0 0 0-1.11-1.79zM11 6a3 3 0 1 1 3 3 3 3 0 0 1-3-3zM3 7a2 2 0 1 1 2 2 2 2 0 0 1-2-2zm12 14H5a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2zm6-1-2-1.5v-5l2-1.5z' />
            </svg>
          </div>
          <span className='top-nav__title'>Dizimey</span>
        </Link>

        <nav className='top-nav__links' aria-label='Main navigation'>
          <NavLink
            to={HOME}
            end
            className={({ isActive }) => `top-nav__link ${isActive ? 'is-active' : ''}`}
          >
            <MdHome />
            <span>{t('nav.home')}</span>
          </NavLink>

          <NavLink
            to={MY_LIST}
            className={({ isActive }) => `top-nav__link ${isActive ? 'is-active' : ''}`}
          >
            <MdBookmarkBorder />
            <span>{t('nav.myList')}</span>
            {favoriteMovies?.length > 0 && (
              <span className='top-nav__badge'>{favoriteMovies.length}</span>
            )}
          </NavLink>

          <NavLink
            to={WATCH_TOGETHER}
            className={({ isActive }) => `top-nav__link top-nav__link--party ${isActive ? 'is-active' : ''}`}
          >
            <MdGroups />
            <span>{t('nav.watchTogether')}</span>
            <span className='top-nav__live-tag'>
              <span className='top-nav__live-dot' />
              {t('nav.live')}
            </span>
          </NavLink>
        </nav>
      </div>

      <div className='top-nav__actions'>
        <button
          type='button'
          className='top-nav__icon-btn top-nav__roulette-btn'
          onClick={() => dispatch(openRoulette())}
          title={t('nav.roulette')}
          aria-label={t('nav.roulette')}
        >
          <MdCasino />
          <span className='top-nav__btn-label'>{t('nav.roulette')}</span>
        </button>

        <button
          type='button'
          className='top-nav__search-btn'
          onClick={() => dispatch(openSearch())}
          aria-label={t('nav.search')}
          title={`${t('nav.search')} (Ctrl+K)`}
        >
          <MdSearch />
          <kbd className='top-nav__kbd'>⌘K</kbd>
        </button>

        <div className='top-nav__lang' ref={langRef}>
          <button
            type='button'
            className={`top-nav__lang-trigger ${langMenuOpen ? 'is-open' : ''}`}
            onClick={() => setLangMenuOpen((prev) => !prev)}
            aria-label={t('nav.language')}
            aria-expanded={langMenuOpen}
          >
            <MdLanguage />
            <span className='top-nav__lang-code'>{currentLanguage.short}</span>
          </button>

          {langMenuOpen && (
            <div className='top-nav__lang-dropdown' role='menu'>
              {languages.map((item) => {
                const isActive = item.code === lang
                return (
                  <button
                    key={item.code}
                    type='button'
                    role='menuitem'
                    className={`top-nav__lang-option ${isActive ? 'is-active' : ''}`}
                    onClick={() => handleSelectLanguage(item)}
                  >
                    <span className='top-nav__lang-badge'>{item.short}</span>
                    <span className='top-nav__lang-name'>{item.label}</span>
                    {isActive && <MdCheck className='top-nav__lang-check' />}
                  </button>
                )
              })}
            </div>
          )}
        </div>

        {user ? (
          <UserMenu user={user} onLogout={handleLogout} />
        ) : (
          <button
            className='top-nav__signin-btn'
            type='button'
            onClick={() => dispatch(openAuth())}
            aria-label={t('nav.signIn')}
          >
            <MdPerson />
            <span>{t('nav.signIn')}</span>
          </button>
        )}
      </div>

      <div className='top-nav__progress-track' aria-hidden='true'>
        <div className='top-nav__progress-fill' style={{ width: `${scrollProgress}%` }} />
      </div>
    </header>
  )
}

export default Navbar
