import useTranslation from '../../hooks/useTranslation'
import './footer.css'

const Footer = () => {
  const { t } = useTranslation()

  return (
    <footer className='footer'>
      <div className='footer__content'>
        <p className='footer__text'>
          <strong>Dizimey</strong> — {t('footer.disclaimer')}
        </p>
        <a href='mailto:contact@dizimey.com' className='footer__link'>
          contact@dizimey.com
        </a>
      </div>
    </footer>
  )
}

export default Footer
