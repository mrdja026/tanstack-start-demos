import React, { useMemo } from 'react'
import { useStore } from '@tanstack/react-store'
import { ResponsiveHeatMapCanvas } from '@nivo/heatmap'
import { simulatorStore } from '@/lib/financial-simulator-store'

type HeatmapRow = {
  id: string
  data: Array<{ x: number; y: number }>
}

export type HeatmapCanvasProps = {
  onRowClick?: (rowIndex: number) => void
}

export function HeatmapCanvas({ onRowClick }: HeatmapCanvasProps) {
  const state = useStore(simulatorStore, (state) => state)

  // Transform matrix to Nivo format
  const heatmapData: HeatmapRow[] = useMemo(() => {
    if (state.matrix.length === 0) {
      return []
    }

    return state.matrix.map((row, rowIndex) => ({
      id: `row-${rowIndex}`,
      data: row.map((value, colIndex) => ({
        x: colIndex,
        y: value,
      })),
    }))
  }, [state.matrix])

  // Memoized color scale - Diverging Red-Blue
  const colors = useMemo(() => {
    // Diverging Red-Blue color scale
    // Red for low values (0), Blue for high values (1)
    return ['#d73027', '#f46d43', '#fdae61', '#fee08b', '#e6f598', '#abdda4', '#66c2a5', '#3288bd', '#5e4fa2']
  }, [])

  if (heatmapData.length === 0) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-muted-foreground">Loading heatmap data...</p>
      </div>
    )
  }

  return (
    <div className="w-full h-full">
      <ResponsiveHeatMapCanvas
        data={heatmapData}
        margin={{ top: 60, right: 90, bottom: 60, left: 90 }}
        valueFormat=".2f"
        axisTop={{
          tickSize: 5,
          tickPadding: 5,
          tickRotation: -90,
          legend: '',
          legendOffset: 46,
        }}
        axisRight={{
          tickSize: 5,
          tickPadding: 5,
          tickRotation: 0,
          legend: '',
          legendPosition: 'middle',
          legendOffset: 70,
        }}
        axisLeft={{
          tickSize: 5,
          tickPadding: 5,
          tickRotation: 0,
          legend: '',
          legendPosition: 'middle',
          legendOffset: -72,
        }}
        axisBottom={{
          tickSize: 5,
          tickPadding: 5,
          tickRotation: 0,
          legend: '',
          legendPosition: 'middle',
          legendOffset: 46,
        }}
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
        cellBorderColor={{
          from: 'color',
          modifiers: [['darker', 0.4]],
        }}
        labelTextColor={{
          from: 'color',
          modifiers: [['darker', 1.8]],
        }}
        tooltip={({ cell }) => (
          <div className="bg-background border rounded p-2 shadow-lg">
            <div className="text-sm font-medium">
              Row {cell.serieId}, Col {cell.data.x}
            </div>
            <div className="text-sm text-muted-foreground">
              Value: {cell.data.y.toFixed(3)}
            </div>
          </div>
        )}
        onClick={(cell) => {
          if (onRowClick) {
            const rowIndex = Number.parseInt(cell.serieId.split('-')[1])
            onRowClick(rowIndex)
          }
        }}
      />
    </div>
  )
}

