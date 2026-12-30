import { useCallback, useEffect, useMemo, useState } from 'react'
import { readStorage, writeStorage } from '../storage/storageService'
import { NotificationContext } from './NotificationContext'

const STORAGE_SCOPE = 'core'
const NOTIFICATIONS_KEY = 'notifications'

const INITIAL_NOTIFICATIONS = [
  {
    id: 'notif-seed-1',
    title: 'Modular Architecture Ready',
    message:
      'Bills Biotech Management System initialized with Entry Gate as the first active module. Demonstration persistence uses browser localStorage.',
    sourceModule: 'System',
    targetDepartment: 'All',
    severity: 'info',
    createdAt: new Date(Date.now() - 45 * 60 * 1000).toISOString(),
    read: false,
  },
  {
    id: 'notif-seed-2',
    title: 'Incoming Material Registered (Demo)',
    message:
      'PO-DEMO-2026-884 from Nova Excipients Pvt. Ltd. (12 drums) logged at Main Gate for Warehouse receipt.',
    sourceModule: 'Entry Gate',
    targetDepartment: 'Warehouse',
    severity: 'info',
    createdAt: new Date(Date.now() - 18 * 60 * 1000).toISOString(),
    read: false,
  },
  {
    id: 'notif-seed-3',
    title: 'QA Verification Required (Demo)',
    message:
      'Outgoing finished-goods dispatch DSP-DEMO-2026-109 (Batch DEMO-B-412) is awaiting QA approval before gate clearance.',
    sourceModule: 'Entry Gate',
    targetDepartment: 'QA',
    severity: 'warning',
    createdAt: new Date(Date.now() - 10 * 60 * 1000).toISOString(),
    read: false,
  },
]

function loadNotifications() {
  const saved = readStorage(STORAGE_SCOPE, NOTIFICATIONS_KEY, null)
  return Array.isArray(saved) && saved.length > 0 ? saved : INITIAL_NOTIFICATIONS
}

/**
 * Shared cross-module notification bus.
 * Enables independent modules (like Entry Gate) to notify other departments
 * (like Warehouse or QA) without importing those modules directly.
 */
export function NotificationProvider({ children }) {
  const [notifications, setNotifications] = useState(() => loadNotifications())
  const [toasts, setToasts] = useState([])

  useEffect(() => {
    writeStorage(STORAGE_SCOPE, NOTIFICATIONS_KEY, notifications)
  }, [notifications])

  const dismissToast = useCallback((toastId) => {
    setToasts((prev) => prev.filter((item) => item.id !== toastId))
  }, [])

  const pushToast = useCallback((toast) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
    const entry = {
      id,
      title: toast.title,
      message: toast.message,
      severity: toast.severity || 'info',
    }
    setToasts((prev) => [...prev.slice(-3), entry])
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id))
    }, 4500)
  }, [])

  const addNotification = useCallback(
    ({ title, message, sourceModule = 'System', targetDepartment = 'All', severity = 'info', showToast = true }) => {
      const record = {
        id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title,
        message,
        sourceModule,
        targetDepartment,
        severity,
        createdAt: new Date().toISOString(),
        read: false,
      }
      setNotifications((prev) => [record, ...prev].slice(0, 60))
      if (showToast) {
        pushToast({ title, message, severity })
      }
      return record
    },
    [pushToast]
  )

  const markAsRead = useCallback((id) => {
    setNotifications((prev) =>
      prev.map((item) => (item.id === id ? { ...item, read: true } : item))
    )
  }, [])

  const markAllAsRead = useCallback(() => {
    setNotifications((prev) => prev.map((item) => ({ ...item, read: true })))
  }, [])

  const resetNotifications = useCallback(() => {
    setNotifications(INITIAL_NOTIFICATIONS)
  }, [])

  const value = useMemo(() => {
    const unreadCount = notifications.filter((item) => !item.read).length
    return {
      notifications,
      unreadCount,
      toasts,
      addNotification,
      pushToast,
      dismissToast,
      markAsRead,
      markAllAsRead,
      resetNotifications,
    }
  }, [
    notifications,
    toasts,
    addNotification,
    pushToast,
    dismissToast,
    markAsRead,
    markAllAsRead,
    resetNotifications,
  ])

  return (
    <NotificationContext.Provider value={value}>
      {children}
    </NotificationContext.Provider>
  )
}
