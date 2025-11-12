import { useMemo, useRef, useState } from 'react'
import { useStore } from '@tanstack/react-store'
import { ResponsiveHeatMapCanvas } from '@nivo/heatmap'
import { Maximize2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { simulatorStore } from '@/lib/financial-simulator-store'
import { FullscreenHeatmapPortal } from './FullscreenHeatmapPortal'

type HeatmapRow = {
  id: string
  data: Array<{ x: number; y: number }>
}

export type HeatmapCanvasProps = {
  onRowClick?: (rowIndex: number) => void
  onCellClick?: (cell: { row: number; col: number; value: number }) => void
  onCellHover?: (cell: { row: number; col: number; value: number } | null) => void
}

/**
 * Memoized hook that transforms matrix data to Nivo format.
 * Guards expensive work: matrix iteration, row diffing, and object creation.
 * Kept intentionally per React 19 guidance - protects real computation.
 */
function useMemoizedHeatmapData(): Array<HeatmapRow> {
  const matrixLength = useStore(simulatorStore, (state) => state.matrix.length)
  const changedRowIndices = useStore(simulatorStore, (state) => Array.from(state.changedRowIndices).sort((a, b) => a - b))
  const previousDataRef = useRef<Array<HeatmapRow>>([])
  
  return useMemo(() => {
    const state = simulatorStore.state
    if (state.matrix.length === 0) {
      previousDataRef.current = []
      return []
    }

    // If no previous data or length changed, rebuild everything
    if (previousDataRef.current.length === 0 || previousDataRef.current.length !== state.matrix.length) {
      const newData = state.matrix.map((row, rowIndex) => ({
        id: `row-${rowIndex}`,
        data: row.map((value, colIndex) => ({
          x: colIndex,
          y: value,
        })),
      }))
      previousDataRef.current = newData
      return newData
    }

    // Only rebuild changed rows
    const newData = [...previousDataRef.current]
    for (const rowIndex of changedRowIndices) {
      if (rowIndex >= 0 && rowIndex < state.matrix.length) {
        newData[rowIndex] = {
          id: `row-${rowIndex}`,
          data: state.matrix[rowIndex].map((value, colIndex) => ({
            x: colIndex,
            y: value,
          })),
        }
      }
    }
    previousDataRef.current = newData
    return newData
  }, [matrixLength, changedRowIndices.join(',')])
}

export function HeatmapCanvas({
  onRowClick,
  onCellClick,
  onCellHover,
}: HeatmapCanvasProps) {
  const [showFullscreen, setShowFullscreen] = useState(false)

  // Transform matrix to Nivo format (memoized)
  const heatmapData = useMemoizedHeatmapData()

  if (heatmapData.length === 0) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-muted-foreground">Loading heatmap data...</p>
      </div>
    )
  }

  return (
    <div className="w-full h-full relative">
      {showFullscreen && (
        <FullscreenHeatmapPortal onClose={() => setShowFullscreen(false)} />
      )}
      <Button
        variant="outline"
        size="icon"
        className="absolute top-4 right-4 z-10 bg-background/80 backdrop-blur-sm"
        onClick={() => setShowFullscreen(true)}
        title="Open in fullscreen"
      >
        <Maximize2 className="h-4 w-4" />
      </Button>
      <ResponsiveHeatMapCanvas
        data={heatmapData}
        margin={{ top: 0, right: 0, bottom: 0, left: 0 }}
        valueFormat=".2f"
        axisTop={null}
        axisRight={null}
        axisBottom={null}
        axisLeft={null}
        colors={{
          type: 'sequential',
          scheme: 'red_blue',
          minValue: 0,
          maxValue: 1,
        }}
        emptyColor="#555555"
        enableGridX={false}
        enableGridY={false}
        pixelRatio={typeof window !== 'undefined' ? window.devicePixelRatio : 1}
        animate={false}
        cellOpacity={1}
        tooltip={() => null}
        onMouseEnter={(cell) => {
          const rowIndex = Number.parseInt(cell.serieId.split('-')[1])
          const colIndex = cell.data.x
          const value = cell.data.y
          
          if (onCellHover) {
            onCellHover({ row: rowIndex, col: colIndex, value })
          }
        }}
        onMouseLeave={() => {
          if (onCellHover) {
            onCellHover(null)
          }
        }}
        onClick={(cell) => {
          const rowIndex = Number.parseInt(cell.serieId.split('-')[1])
          const colIndex = cell.data.x
          const value = cell.data.y

          if (onCellClick) {
            onCellClick({ row: rowIndex, col: colIndex, value })
          } else if (onRowClick) {
            onRowClick(rowIndex)
          }
        }}
      />
    </div>
  )
}

