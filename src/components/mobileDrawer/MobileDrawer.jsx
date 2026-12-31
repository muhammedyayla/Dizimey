import { Link } from 'react-router-dom'
import { MdClose, MdHome, MdFavorite, MdGroups, MdCasino } from 'react-icons/md'
import { useDispatch, useSelector } from 'react-redux'
import { closeMenu, openRoulette } from '../../redux/slices/uiSlice'
import { HOME, MY_LIST, WATCH_TOGETHER } from '../../constants/path'
import useTranslation from '../../hooks/useTranslation'
import './MobileDrawer.css'

const MobileDrawer = () => {
  const dispatch = useDispatch()
  const { isMenuOpen } = useSelector((state) => state.ui)
  const { t } = useTranslation()

  if (!isMenuOpen) return null

  return (
    <div className='mobile-drawer'>
      <div
        className='mobile-drawer__backdrop'
        onClick={() => dispatch(closeMenu())}
      />
      <div className='mobile-drawer__content'>
        <button
          type='button'
          className='mobile-drawer__close'
          onClick={() => dispatch(closeMenu())}
          aria-label={t('player.close')}
        >
          <MdClose />
        </button>

        <div className='mobile-drawer__section'>
          <h3>{t('drawer.personal')}</h3>
          <div className='mobile-drawer__list'>
            <Link
              to={HOME}
              className='mobile-drawer__item'
              onClick={() => dispatch(closeMenu())}
            >
              <MdHome />
              <span>{t('nav.home')}</span>
            </Link>

            <Link
              to={MY_LIST}
              className='mobile-drawer__item'
              onClick={() => dispatch(closeMenu())}
            >
              <MdFavorite />
              <span>{t('drawer.watchlist')}</span>
            </Link>

            <Link
              to={WATCH_TOGETHER}
              className='mobile-drawer__item'
              onClick={() => dispatch(closeMenu())}
            >
              <MdGroups />
              <span>{t('drawer.watchTogether')}</span>
              <span className='mobile-drawer__badge'>{t('nav.live')}</span>
            </Link>

            <button
              type='button'
              className='mobile-drawer__item'
              style={{ border: 'none', background: 'transparent', width: '100%', textAlign: 'left', cursor: 'pointer' }}
              onClick={() => {
                dispatch(closeMenu())
                dispatch(openRoulette())
              }}
            >
              <MdCasino />
              <span>{t('nav.roulette')}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

export default MobileDrawer
