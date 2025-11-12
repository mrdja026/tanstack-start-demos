import React, { useEffect, useMemo } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { createServerFn } from '@tanstack/react-start'
import type { HeatmapMatrix } from '@/lib/financial-simulator-store'
import {
  initializeMatrix,
  setSelectedRow,
} from '@/lib/financial-simulator-store'
import { prisma } from '@/db'
import { useTickScheduler } from '@/lib/financial-simulator-tick'
import { HeatmapCanvas } from '@/components/financial-simulator/HeatmapCanvas'
import { SimulatorControls } from '@/components/financial-simulator/SimulatorControls'
import { DocumentPanel } from '@/components/financial-simulator/DocumentPanel'

export type HeatmapDataPoint = {
  x: number
  y: number
}

export type HeatmapRow = {
  id: string
  data: Array<HeatmapDataPoint>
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

export const Route = createFileRoute('/financial-simulator')({
  validateSearch: z.object({
    tickInterval: z.string().optional(),
    mutationSize: z.string().optional(),
  }),
  loader: async () => {
    const heatmapData = await getHeatmapData()
    return {
      heatmapData,
    }
  },
  component: FinancialSimulatorComponent,
})

function FinancialSimulatorComponent() {
  const { heatmapData } = Route.useLoaderData()

  // Transform HeatmapRow[] to matrix format (number[][])
  const matrix: HeatmapMatrix = useMemo(() => {
    if (heatmapData.length === 0) {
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

  const [hoveredCell, setHoveredCell] = React.useState<{
    row: number
    col: number
    value: number
  } | null>(null)

  const handleRowClick = (rowIndex: number) => {
    setSelectedRow(rowIndex)
  }

  const handleCellHover = (
    cell: { row: number; col: number; value: number } | null,
  ) => {
    setHoveredCell(cell)
  }

  return (
    <div className="container mx-auto px-4 py-8 space-y-6">
      <div className="space-y-2">
        <h1 className="text-4xl font-bold">Financial Simulator</h1>
        <p className="text-muted-foreground">
          Real-time market breadth heatmap with configurable mutation simulation
        </p>
      </div>

      {/* Controls */}
      <div className="max-w-2xl">
        <SimulatorControls />
      </div>

      {/* Main Layout: Heatmap + Document Panel */}
      <div className="flex gap-6">
        {/* Heatmap */}
        <div className="flex-1 min-h-[600px] bg-background rounded-lg border p-4">
          <HeatmapCanvas
            onRowClick={handleRowClick}
            onCellHover={handleCellHover}
          />
        </div>

        {/* Document Panel */}
        <DocumentPanel hoveredCell={hoveredCell} />
      </div>
    </div>
  )
}
