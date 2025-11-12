import { useEffect } from 'react'
import { startTickScheduler, stopTickScheduler } from './financial-simulator-store'

// Re-export scheduler control functions from store
// This module is now a thin wrapper for explicit scheduler control
export { startTickScheduler, stopTickScheduler }

/**
 * Hook to automatically start tick scheduler on mount and stop on unmount
 */
export function useTickScheduler() {
  useEffect(() => {
    startTickScheduler()
    return () => {
      stopTickScheduler()
    }
  }, [])
}
