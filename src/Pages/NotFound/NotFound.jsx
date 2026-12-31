import { Link } from 'react-router-dom'
import { MdHome, MdMovieFilter } from 'react-icons/md'
import { HOME } from '../../constants/path'
import useTranslation from '../../hooks/useTranslation'
import './NotFound.css'

const NotFound = () => {
  const { t } = useTranslation()

  return (
    <div className='not-found'>
      <div className='not-found__card'>
        <div className='not-found__code'>404</div>
        <div className='not-found__icon'>
          <MdMovieFilter />
        </div>
        <h1>{t('notFound.title')}</h1>
        <p>{t('notFound.desc')}</p>
        <Link to={HOME} className='button button--primary'>
          <MdHome />
          <span>{t('notFound.cta')}</span>
        </Link>
      </div>
    </div>
  )
}

export default NotFound
