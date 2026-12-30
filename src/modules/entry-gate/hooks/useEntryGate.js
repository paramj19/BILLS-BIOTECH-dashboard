import { useContext } from 'react'
import { EntryGateContext } from '../context/EntryGateContext'

export function useEntryGate() {
  const context = useContext(EntryGateContext)
  if (!context) {
    throw new Error('useEntryGate must be used within an EntryGateProvider')
  }
  return context
}
