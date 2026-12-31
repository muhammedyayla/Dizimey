import { Link, useLocation } from 'react-router-dom'
import { MdHome, MdSearch, MdGroups, MdMenu } from 'react-icons/md'
import { useDispatch } from 'react-redux'
import { openSearch, openMenu } from '../../redux/slices/uiSlice'
import { HOME, WATCH_TOGETHER } from '../../constants/path'
import useTranslation from '../../hooks/useTranslation'
import './MobileFooter.css'

const MobileFooter = () => {
  const location = useLocation()
  const dispatch = useDispatch()
  const { t } = useTranslation()
  const isHome = location.pathname === HOME
  const isParty = location.pathname.startsWith(WATCH_TOGETHER)

  return (
    <footer className='mobile-footer'>
      <Link to={HOME} className={`mobile-footer__item ${isHome ? 'is-active' : ''}`}>
        <MdHome />
        <span>{t('nav.home')}</span>
      </Link>

      <button
        type='button'
        className='mobile-footer__item'
        onClick={() => dispatch(openSearch())}
      >
        <MdSearch />
        <span>{t('nav.search')}</span>
      </button>

      <Link to={WATCH_TOGETHER} className={`mobile-footer__item ${isParty ? 'is-active' : ''}`}>
        <MdGroups />
        <span>{t('nav.watchTogether')}</span>
      </Link>

      <button
        type='button'
        className='mobile-footer__item'
        onClick={() => dispatch(openMenu())}
      >
        <MdMenu />
        <span>{t('nav.menu')}</span>
      </button>
    </footer>
  )
}

export default MobileFooter
