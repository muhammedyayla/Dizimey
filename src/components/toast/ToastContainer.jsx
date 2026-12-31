import { useEffect } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { MdCheckCircle, MdInfo, MdWarning, MdClose } from 'react-icons/md'
import { dismissToast } from '../../redux/slices/uiSlice'
import './ToastContainer.css'

const ToastItem = ({ toast, onDismiss }) => {
  useEffect(() => {
    const timer = setTimeout(() => onDismiss(toast.id), 3400)
    return () => clearTimeout(timer)
  }, [toast.id, onDismiss])

  const icon =
    toast.tone === 'success' ? (
      <MdCheckCircle />
    ) : toast.tone === 'error' ? (
      <MdWarning />
    ) : (
      <MdInfo />
    )

  return (
    <div className={`dzm-toast dzm-toast--${toast.tone || 'info'}`} role='status'>
      <span className='dzm-toast__icon'>{icon}</span>
      <span className='dzm-toast__text'>{toast.message}</span>
      <button
        type='button'
        className='dzm-toast__close'
        onClick={() => onDismiss(toast.id)}
        aria-label='Dismiss'
      >
        <MdClose />
      </button>
    </div>
  )
}

const ToastContainer = () => {
  const dispatch = useDispatch()
  const toasts = useSelector((state) => state.ui.toasts || [])

  if (toasts.length === 0) return null

  return (
    <div className='dzm-toast-stack' aria-live='polite'>
      {toasts.map((toast) => (
        <ToastItem
          key={toast.id}
          toast={toast}
          onDismiss={(id) => dispatch(dismissToast(id))}
        />
      ))}
    </div>
  )
}

export default ToastContainer
