import { useEffect, useRef } from 'react'

type FullscreenHeatmapPortalProps = {
  onClose?: () => void
}

export function FullscreenHeatmapPortal({
  onClose,
}: FullscreenHeatmapPortalProps) {
  const isInitializedRef = useRef(false)
  const onCloseRef = useRef(onClose)
  const checkClosedIntervalRef = useRef<ReturnType<typeof setInterval> | null>(
    null,
  )

  // Keep onClose ref updated without triggering effect
  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    // Prevent multiple initializations
    if (isInitializedRef.current) {
      return
    }
    isInitializedRef.current = true

    // Get the current origin and build the fullscreen URL
    const fullscreenUrl = `${window.location.origin}/financial-simulator/fullscreen`

    // Open new window with the fullscreen route
    const newWindow = window.open(
      fullscreenUrl,
      '_blank',
      'width=1920,height=1080',
    )
    if (!newWindow) {
      console.error('Failed to open new window')
      isInitializedRef.current = false
      if (onCloseRef.current) {
        onCloseRef.current()
      }
      return
    }

    // Handle window close
    const handleClose = () => {
      if (checkClosedIntervalRef.current) {
        clearInterval(checkClosedIntervalRef.current)
        checkClosedIntervalRef.current = null
      }
      if (onCloseRef.current) {
        onCloseRef.current()
      }
    }

    // Check if window is closed
    checkClosedIntervalRef.current = setInterval(() => {
      if (newWindow.closed) {
        handleClose()
      }
    }, 100)

    return () => {
      if (checkClosedIntervalRef.current) {
        clearInterval(checkClosedIntervalRef.current)
        checkClosedIntervalRef.current = null
      }
    }
  }, []) // Empty dependency array - only run once on mount

  // This component doesn't render anything - it just opens a window
  return null
}
