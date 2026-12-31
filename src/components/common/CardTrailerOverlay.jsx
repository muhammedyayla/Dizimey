import { useState, useRef, useEffect } from 'react'
import { MdVolumeOff, MdVolumeUp } from 'react-icons/md'
import useTranslation from '../../hooks/useTranslation'
import './CardTrailerOverlay.css'

const YOUTUBE_ORIGIN = 'https://www.youtube.com'

const CardTrailerOverlay = ({ show, trailerUrl, title }) => {
  const [isMuted, setIsMuted] = useState(true)
  const iframeRef = useRef(null)
  const { t } = useTranslation()

  const videoSrc = trailerUrl ? `${trailerUrl}${trailerUrl.includes('?') ? '&' : '?'}enablejsapi=1` : ''

  const toggleMute = (e) => {
    e.preventDefault()
    e.stopPropagation()

    if (!iframeRef.current) return

    try {
      const newMuted = !isMuted
      const command = newMuted ? 'mute' : 'unMute'

      iframeRef.current.contentWindow.postMessage(
        JSON.stringify({ event: 'command', func: command, args: '' }),
        YOUTUBE_ORIGIN
      )
      setIsMuted(newMuted)
    } catch {
      // Ignore cross-origin messaging errors
    }
  }

  useEffect(() => {
    return () => setIsMuted(true)
  }, [])

  if (!show || !trailerUrl) return null

  return (
    <div className='card-trailer-overlay'>
      <iframe
        ref={iframeRef}
        src={videoSrc}
        title={title}
        frameBorder='0'
        allow='autoplay; encrypted-media; picture-in-picture'
        allowFullScreen
      />
      <button
        type='button'
        className='card-trailer__volume'
        onClick={toggleMute}
        onMouseEnter={(e) => e.stopPropagation()}
        title={isMuted ? t('card.unmute') : t('card.mute')}
        aria-label={isMuted ? t('card.unmute') : t('card.mute')}
      >
        {isMuted ? <MdVolumeOff /> : <MdVolumeUp />}
      </button>
    </div>
  )
}

export default CardTrailerOverlay
