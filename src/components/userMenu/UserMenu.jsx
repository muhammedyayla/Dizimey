import { useState, useEffect, useRef } from 'react'
import { useDispatch } from 'react-redux'
import { useNavigate } from 'react-router-dom'
import { MdBookmarkBorder, MdGroups, MdLogout } from 'react-icons/md'
import { HOME, MY_LIST, WATCH_TOGETHER } from '../../constants/path'
import { clearAuthSession } from '../../redux/slices/authSlice'
import useTranslation from '../../hooks/useTranslation'
import './UserMenu.css'

const UserMenu = ({ user, onLogout }) => {
  const [isOpen, setIsOpen] = useState(false)
  const menuRef = useRef(null)
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const { t } = useTranslation()

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setIsOpen(false)
      }
    }

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside)
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [isOpen])

  const handleLogout = () => {
    setIsOpen(false)
    if (onLogout) {
      onLogout()
    } else {
      dispatch(clearAuthSession())
    }
    navigate(HOME, { replace: true })
  }

  if (!user) return null

  return (
    <div className='user-menu' ref={menuRef}>
      <button
        type='button'
        className='user-menu__trigger'
        onClick={() => setIsOpen(!isOpen)}
        aria-label={t('nav.menu')}
      >
        {user.photo ? (
          <img src={user.photo} alt={user.username} className='user-menu__avatar' />
        ) : (
          <div className='user-menu__avatar-placeholder'>
            {user.username?.charAt(0).toUpperCase() || 'U'}
          </div>
        )}
        <span className='user-menu__username'>{user.username}</span>
      </button>

      {isOpen && (
        <div className='user-menu__dropdown'>
          <div className='user-menu__header'>
            {user.photo ? (
              <img src={user.photo} alt={user.username} className='user-menu__header-avatar' />
            ) : (
              <div className='user-menu__header-avatar-placeholder'>
                {user.username?.charAt(0).toUpperCase() || 'U'}
              </div>
            )}
            <div className='user-menu__header-info'>
              <p className='user-menu__header-username'>{user.username}</p>
              {user.email && <p className='user-menu__header-email'>{user.email}</p>}
            </div>
          </div>

          <div className='user-menu__divider' />

          <button
            type='button'
            className='user-menu__item'
            onClick={() => {
              setIsOpen(false)
              navigate(MY_LIST)
            }}
          >
            <MdBookmarkBorder />
            <span>{t('nav.myList')}</span>
          </button>

          <button
            type='button'
            className='user-menu__item'
            onClick={() => {
              setIsOpen(false)
              navigate(WATCH_TOGETHER)
            }}
          >
            <MdGroups />
            <span>{t('nav.watchTogether')}</span>
          </button>

          <div className='user-menu__divider' />

          <button type='button' className='user-menu__item user-menu__item--danger' onClick={handleLogout}>
            <MdLogout />
            <span>{t('auth.logout')}</span>
          </button>
        </div>
      )}
    </div>
  )
}

export default UserMenu
