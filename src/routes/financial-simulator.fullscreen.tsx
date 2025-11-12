import { useEffect, useMemo, useRef } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { ResponsiveHeatMapCanvas } from '@nivo/heatmap'
import { useStore } from '@tanstack/react-store'

import type { HeatmapMatrix } from '@/lib/financial-simulator-store'
import {
  initializeMatrix,
  simulatorStore,
} from '@/lib/financial-simulator-store'
import { useTickScheduler } from '@/lib/financial-simulator-tick'

import { prisma } from '@/db'

export type HeatmapDataPoint = {
  x: number
  y: number
}

export type HeatmapRow = {
  id: string
  data: Array<HeatmapDataPoint>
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

const getHeatmapData = createServerFn({
  method: 'GET',
}).handler(async () => {
  // Fetch all heatmap cells from database
  const cells = await prisma.marketHeatmapCell.findMany({
    orderBy: [{ row_index: 'asc' }, { col_index: 'asc' }],
  })

  // Transform into Nivo format: { id: row, data: [{ x: col, y: value }] }
  const rowsMap = new Map<number, Array<HeatmapDataPoint>>()

  for (const cell of cells) {
    if (!rowsMap.has(cell.row_index)) {
      rowsMap.set(cell.row_index, [])
    }
    rowsMap.get(cell.row_index)!.push({
      x: cell.col_index,
      y: cell.value,
    })
  }

  // Convert map to array format
  const heatmapData: Array<HeatmapRow> = Array.from(rowsMap.entries())
    .map(([rowIndex, data]) => ({
      id: `row-${rowIndex}`,
      data: data.sort((a, b) => a.x - b.x), // Ensure columns are sorted
    }))
    .sort((a, b) => {
      // Sort rows by extracting row number from id
      const rowA = Number.parseInt(a.id.split('-')[1])
      const rowB = Number.parseInt(b.id.split('-')[1])
      return rowA - rowB
    })

  // Use structuredClone for immutability
  return structuredClone(heatmapData)
})

export const Route = createFileRoute('/financial-simulator/fullscreen')({
  loader: async () => {
    const heatmapData = await getHeatmapData()
    return {
      heatmapData,
    }
  },
  component: FullscreenHeatmapComponent,
})

function FullscreenHeatmapComponent() {
  const { heatmapData } = Route.useLoaderData()
  const containerRef = useRef<HTMLDivElement>(null)
  const performance = useStore(simulatorStore, (state) => state.performance)

  // Transform HeatmapRow[] to matrix format (number[][])
  // Guards expensive work: flatMap, Math.max, array allocation, nested iteration
  // Kept intentionally per React 19 guidance - protects real computation
  const matrix: HeatmapMatrix = useMemo(() => {
    if (!heatmapData || heatmapData.length === 0) {
      return []
    }

    // Find max column index to determine matrix width
    const maxCol = Math.max(
      ...heatmapData.flatMap((row) => row.data.map((point) => point.x)),
    )

    // Initialize matrix
    const result: HeatmapMatrix = Array(heatmapData.length)
      .fill(null)
      .map(() => Array(maxCol + 1).fill(0))

    // Fill matrix with values
    heatmapData.forEach((row, rowIndex) => {
      row.data.forEach((point) => {
        result[rowIndex][point.x] = point.y
      })
    })

    return result
  }, [heatmapData])

  // Initialize store with matrix data
  useEffect(() => {
    if (matrix.length > 0) {
      initializeMatrix(matrix)
    }
  }, [matrix])

  // Start tick scheduler
  useTickScheduler()

  // Transform matrix to Nivo format (memoized)
  const nivoHeatmapData = useMemoizedHeatmapData()

  // Request fullscreen on mount
  useEffect(() => {
    const requestFullscreen = () => {
      const container = containerRef.current
      if (!container) return

      if (typeof container.requestFullscreen === 'function') {
        container.requestFullscreen().catch((err) => {
          console.error('Failed to enter fullscreen:', err)
        })
      } else if ((container as any).webkitRequestFullscreen) {
        ;(container as any).webkitRequestFullscreen()
      } else if ((container as any).mozRequestFullScreen) {
        ;(container as any).mozRequestFullScreen()
      } else if ((container as any).msRequestFullscreen) {
        ;(container as any).msRequestFullscreen()
      }
    }

    // Small delay to ensure DOM is ready
    const timeout = setTimeout(requestFullscreen, 100)
    return () => clearTimeout(timeout)
  }, [])

  if (nivoHeatmapData.length === 0) {
    return (
      <div className="flex items-center justify-center h-screen w-screen">
        <p className="text-muted-foreground">Loading heatmap data...</p>
      </div>
    )
  }

  return (
    <div
      ref={containerRef}
      className="w-screen h-screen relative fixed inset-0"
      style={{ width: '100vw', height: '100vh', margin: 0, padding: 0 }}
    >
      <ResponsiveHeatMapCanvas
        data={nivoHeatmapData}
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
        isInteractive={false}
      />
      <div
        style={{
          position: 'absolute',
          top: '20px',
          right: '20px',
          background: 'rgba(0, 0, 0, 0.7)',
          color: 'white',
          padding: '8px 16px',
          borderRadius: '4px',
          fontFamily: 'monospace',
          fontSize: '14px',
          zIndex: 1000,
          pointerEvents: 'none',
        }}
      >
        FPS: {performance.fps.toFixed(1)}
      </div>
    </div>
  )
}
