import { useEffect, useSyncExternalStore } from 'react'
import { mutateRandomCells, simulatorStore } from './financial-simulator-store'

let tickIntervalId: ReturnType<typeof setInterval> | null = null
const subscribers = new Set<() => void>()

function subscribe(callback: () => void) {
  subscribers.add(callback)
  return () => {
    subscribers.delete(callback)
  }
}

function getSnapshot(): boolean {
  return simulatorStore.state.isPaused
}

function getServerSnapshot(): boolean {
  // During SSR, return paused state (true) to prevent tick loop from starting
  return true
}

function notifySubscribers() {
  subscribers.forEach((callback) => callback())
}

function startTickLoop() {
  if (tickIntervalId !== null) {
    return // Already running
  }

  const tick = () => {
    const state = simulatorStore.state
    if (!state.isPaused && state.matrix.length > 0) {
      mutateRandomCells()
      notifySubscribers()
    }
  }

  // Start with initial interval from store
  const scheduleNext = () => {
    const state = simulatorStore.state
    if (tickIntervalId !== null) {
      clearTimeout(tickIntervalId)
    }
    tickIntervalId = setTimeout(() => {
      tick()
      scheduleNext()
    }, state.config.tickInterval)
  }

  scheduleNext()
}

function stopTickLoop() {
  if (tickIntervalId !== null) {
    clearTimeout(tickIntervalId)
    tickIntervalId = null
  }
}

// Subscribe to store changes to restart tick loop when config changes
simulatorStore.subscribe(() => {
  const state = simulatorStore.state
  if (tickIntervalId !== null && !state.isPaused) {
    // Restart with new interval
    stopTickLoop()
    startTickLoop()
  }
})

/**
 * Hook to manage the tick scheduler for the financial simulator
 * Returns whether the tick loop is active
 */
export function useTickScheduler() {
  const isPaused = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  )

  // Start/stop tick loop based on pause state
  useEffect(() => {
    if (!isPaused) {
      startTickLoop()
    } else {
      stopTickLoop()
    }

    return () => {
      stopTickLoop()
    }
  }, [isPaused])

  return { isActive: !isPaused }
}
