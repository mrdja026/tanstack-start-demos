import React, { useEffect } from 'react'
import { useStore } from '@tanstack/react-store'
import { useNavigate } from '@tanstack/react-router'
import { Route } from '@/routes/financial-simulator'
import { simulatorStore, updateConfig, setPaused, resetToSeed } from '@/lib/financial-simulator-store'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Play, Pause, RotateCcw } from 'lucide-react'

export function SimulatorControls() {
  const navigate = useNavigate({ from: '/financial-simulator' })
  const searchParams = Route.useSearch()
  const state = useStore(simulatorStore, (state) => state)

  // Load preferences from URL search params
  useEffect(() => {
    const tickInterval = searchParams.tickInterval
    const mutationSize = searchParams.mutationSize

    if (tickInterval) {
      const interval = Number.parseInt(tickInterval, 10)
      if (!Number.isNaN(interval) && interval >= 10 && interval <= 500) {
        updateConfig({ tickInterval: interval })
      }
    }

    if (mutationSize) {
      const size = Number.parseFloat(mutationSize)
      if (!Number.isNaN(size) && size >= 0.001 && size <= 0.1) {
        updateConfig({ mutationSize: size })
      }
    }
  }, [searchParams])

  const handleTickIntervalChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = Number.parseInt(e.target.value, 10)
    updateConfig({ tickInterval: value })
    navigate({
      search: (prev) => ({
        ...prev,
        tickInterval: value.toString(),
      }),
    })
  }

  const handleMutationSizeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = Number.parseFloat(e.target.value)
    updateConfig({ mutationSize: value })
    navigate({
      search: (prev) => ({
        ...prev,
        mutationSize: value.toString(),
      }),
    })
  }

  const handlePauseResume = () => {
    setPaused(!state.isPaused)
  }

  const handleReset = () => {
    resetToSeed()
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Simulator Controls</CardTitle>
        <CardDescription>Configure tick interval, mutation size, and monitor performance</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Tick Interval Slider */}
        <div className="space-y-2">
          <div className="flex justify-between items-center">
            <label htmlFor="tick-interval" className="text-sm font-medium">
              Tick Interval
            </label>
            <span className="text-sm text-muted-foreground">{state.config.tickInterval}ms</span>
          </div>
          <input
            id="tick-interval"
            type="range"
            min="10"
            max="500"
            step="10"
            value={state.config.tickInterval}
            onChange={handleTickIntervalChange}
            className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-primary"
          />
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>10ms</span>
            <span>500ms</span>
          </div>
        </div>

        {/* Mutation Size Slider */}
        <div className="space-y-2">
          <div className="flex justify-between items-center">
            <label htmlFor="mutation-size" className="text-sm font-medium">
              Mutation Size
            </label>
            <span className="text-sm text-muted-foreground">
              {(state.config.mutationSize * 100).toFixed(1)}%
            </span>
          </div>
          <input
            id="mutation-size"
            type="range"
            min="0.001"
            max="0.1"
            step="0.001"
            value={state.config.mutationSize}
            onChange={handleMutationSizeChange}
            className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-primary"
          />
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>0.1%</span>
            <span>10%</span>
          </div>
        </div>

        {/* Control Buttons */}
        <div className="flex gap-2">
          <Button
            onClick={handlePauseResume}
            variant={state.isPaused ? 'default' : 'outline'}
            className="flex-1"
          >
            {state.isPaused ? (
              <>
                <Play className="mr-2 h-4 w-4" />
                Resume
              </>
            ) : (
              <>
                <Pause className="mr-2 h-4 w-4" />
                Pause
              </>
            )}
          </Button>
          <Button onClick={handleReset} variant="outline" className="flex-1">
            <RotateCcw className="mr-2 h-4 w-4" />
            Reset
          </Button>
        </div>

        {/* Performance Badges */}
        <div className="pt-4 border-t space-y-2">
          <div className="text-sm font-medium mb-2">Performance Metrics</div>
          <div className="flex flex-wrap gap-2">
            <Badge variant="secondary" className="text-xs">
              Render FPS: {state.performance.renderFps.toFixed(1)}
            </Badge>
            <Badge variant="secondary" className="text-xs">
              Tick Rate: {state.performance.fps.toFixed(1)}/s
            </Badge>
            <Badge variant="secondary" className="text-xs">
              Mutations/s: {state.performance.mutationsPerSecond.toFixed(0)}
            </Badge>
            <Badge variant="secondary" className="text-xs">
              Avg Tick: {state.performance.avgTickDuration.toFixed(2)}ms
            </Badge>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

