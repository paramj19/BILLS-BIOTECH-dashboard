import { useContext } from 'react'
import { QcContext } from '../context/QcContext'

export function useQc() {
  const context = useContext(QcContext)
  if (!context) {
    throw new Error('useQc must be used within a QcProvider')
  }
  return context
}
