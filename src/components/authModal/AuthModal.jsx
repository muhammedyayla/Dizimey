import { useState, useEffect } from 'react'
import { useDispatch } from 'react-redux'
import './AuthModal.css'
import { MdClose, MdEmail, MdLock, MdPerson } from 'react-icons/md'
import axios from 'axios'
import { API_BASE_URL } from '../../services/backendApi'
import { setAuthSession } from '../../redux/slices/authSlice'
import useTranslation from '../../hooks/useTranslation'

const AuthModal = ({ open, onClose }) => {
  const dispatch = useDispatch()
  const { t } = useTranslation()
  const [isLogin, setIsLogin] = useState(true)
  const [formData, setFormData] = useState({
    username: '',
    email: '',
    password: '',
  })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!open) return
    setError('')
  }, [open])

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    })
    setError('')
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      if (isLogin) {
        const res = await axios.post(`${API_BASE_URL}/auth/login`, {
          username: formData.username,
          password: formData.password,
        })
        if (res.data.success) {
          dispatch(setAuthSession({ user: res.data.user, token: res.data.token }))
          setFormData({ username: '', email: '', password: '' })
          onClose()
        }
      } else {
        const res = await axios.post(`${API_BASE_URL}/auth/signup`, {
          username: formData.username,
          email: formData.email,
          password: formData.password,
        })
        if (res.data.success) {
          dispatch(setAuthSession({ user: res.data.user, token: res.data.token }))
          setFormData({ username: '', email: '', password: '' })
          onClose()
        }
      }
    } catch (err) {
      setError(err.response?.data?.message || t('auth.genericError'))
    } finally {
      setLoading(false)
    }
  }

  if (!open) return null

  return (
    <div className='auth-modal'>
      <div className='auth-modal__backdrop' onClick={onClose} />
      <div className='auth-modal__content'>
        <button type='button' className='auth-modal__close' onClick={onClose} aria-label={t('player.close')}>
          <MdClose />
        </button>

        <div className='auth-modal__header'>
          <h2>{isLogin ? t('auth.loginTitle') : t('auth.signupTitle')}</h2>
          <p>{isLogin ? t('auth.loginSub') : t('auth.signupSub')}</p>
        </div>

        <form className='auth-modal__form' onSubmit={handleSubmit}>
          <div className='auth-modal__field'>
            <MdPerson className='auth-modal__icon' />
            <input
              type='text'
              name='username'
              placeholder={t('auth.username')}
              value={formData.username}
              onChange={handleChange}
              required
            />
          </div>

          {!isLogin && (
            <div className='auth-modal__field'>
              <MdEmail className='auth-modal__icon' />
              <input
                type='email'
                name='email'
                placeholder={t('auth.email')}
                value={formData.email}
                onChange={handleChange}
                required
              />
            </div>
          )}

          <div className='auth-modal__field'>
            <MdLock className='auth-modal__icon' />
            <input
              type='password'
              name='password'
              placeholder={t('auth.password')}
              value={formData.password}
              onChange={handleChange}
              required
              minLength={6}
            />
          </div>

          {error && <div className='auth-modal__error'>{error}</div>}

          <button type='submit' className='auth-modal__submit' disabled={loading}>
            {loading ? t('auth.loading') : isLogin ? t('auth.loginTitle') : t('auth.signupBtn')}
          </button>
        </form>
        <div className='auth-modal__footer'>
          <button
            type='button'
            className='auth-modal__toggle'
            onClick={() => {
              setIsLogin(!isLogin)
              setError('')
              setFormData({ username: '', email: '', password: '' })
            }}
          >
            {isLogin ? t('auth.toSignup') : t('auth.toLogin')}
          </button>
        </div>
      </div>
    </div>
  )
}

export default AuthModal
