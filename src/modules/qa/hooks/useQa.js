import { useContext } from 'react'
import { QaContext } from '../context/QaContext'

export function useQa() {
  const ctx = useContext(QaContext)
  if (!ctx) {
    throw new Error('useQa must be used inside QaProvider')
  }
  return ctx
}
