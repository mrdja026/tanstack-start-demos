import { useEffect, useRef } from 'react'
import { updateRenderFps } from './financial-simulator-store'

/**
 * Hook that measures actual rendering FPS using requestAnimationFrame.
 * This tracks the real frame rate of the browser, not just simulation ticks.
 * 
 * Uses a rolling average over the last N frames for smooth display.
 */
export function useRenderFps() {
  const frameCountRef = useRef(0)
  const lastTimeRef = useRef<number | null>(null)
  const fpsHistoryRef = useRef<Array<number>>([])
  const rafIdRef = useRef<number | null>(null)

  useEffect(() => {
    const measureFrame = (currentTime: number) => {
      if (lastTimeRef.current === null) {
        lastTimeRef.current = currentTime
        rafIdRef.current = requestAnimationFrame(measureFrame)
        return
      }

      const deltaTime = currentTime - lastTimeRef.current
      lastTimeRef.current = currentTime

      if (deltaTime > 0) {
        const frameFps = 1000 / deltaTime
        frameCountRef.current++

        // Keep last 60 frames for rolling average
        fpsHistoryRef.current.push(frameFps)
        if (fpsHistoryRef.current.length > 60) {
          fpsHistoryRef.current.shift()
        }

        // Calculate rolling average
        const avgFps =
          fpsHistoryRef.current.reduce((sum, fps) => sum + fps, 0) /
          fpsHistoryRef.current.length

        // Update store with smoothed FPS (only update every 10 frames to reduce store updates)
        if (frameCountRef.current % 10 === 0) {
          updateRenderFps(avgFps)
        }
      }

      rafIdRef.current = requestAnimationFrame(measureFrame)
    }

    rafIdRef.current = requestAnimationFrame(measureFrame)

    return () => {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current)
        rafIdRef.current = null
      }
      lastTimeRef.current = null
      frameCountRef.current = 0
      fpsHistoryRef.current = []
    }
  }, [])
}

