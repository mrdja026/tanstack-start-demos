import React, { useEffect } from 'react'
import { Await, createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { createServerFn } from '@tanstack/react-start'
import type { HeatmapMatrix } from '@/lib/financial-simulator-store'
import {
  appendMatrixRows,
  initializeMatrix,
  setSelectedRow,
} from '@/lib/financial-simulator-store'
import { prisma } from '@/db'
import {
  startTickScheduler,
  stopTickScheduler,
} from '@/lib/financial-simulator-tick'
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

// Helper function to transform cells to matrix format
function cellsToMatrix(
  cells: Array<{ row_index: number; col_index: number; value: number }>,
): HeatmapMatrix {
  if (cells.length === 0) {
    return []
  }

  // Find max row and column indices to determine matrix dimensions
  const maxRow = Math.max(...cells.map((c) => c.row_index))
  const maxCol = Math.max(...cells.map((c) => c.col_index))

  // Initialize matrix
  const matrix: HeatmapMatrix = Array(maxRow + 1)
    .fill(null)
    .map(() => Array(maxCol + 1).fill(0))

  // Fill matrix with values
  for (const cell of cells) {
    matrix[cell.row_index][cell.col_index] = cell.value
  }

  return matrix
}

// Fetch first 50-100 rows synchronously and transform to matrix
const getHeatmapSnapshot = createServerFn({
  method: 'GET',
}).handler(async () => {
  const SNAPSHOT_ROWS = 75 // Middle of 50-100 range

  // Parallelize all three Prisma queries for faster snapshot
  const [cells, totalRows, maxColResult] = await Promise.all([
    // Fetch first N rows
    prisma.marketHeatmapCell.findMany({
      where: {
        row_index: {
          lte: SNAPSHOT_ROWS - 1,
        },
      },
      orderBy: [{ row_index: 'asc' }, { col_index: 'asc' }],
    }),
    // Get total row count for metadata
    prisma.marketHeatmapCell.findMany({
      select: { row_index: true },
      distinct: ['row_index'],
    }),
    // Get max column for metadata
    prisma.marketHeatmapCell.findFirst({
      orderBy: { col_index: 'desc' },
      select: { col_index: true },
    }),
  ])

  const matrix = cellsToMatrix(cells)
  const metadata = {
    totalRows: totalRows.length,
    maxColumns: maxColResult?.col_index ?? 0,
    snapshotRows: SNAPSHOT_ROWS,
  }

  return {
    matrix: structuredClone(matrix),
    metadata,
  }
})

// Fetch remaining rows as deferred promise and transform to matrix
const getHeatmapRemainingRows = createServerFn({
  method: 'GET',
}).handler(async () => {
  const SNAPSHOT_ROWS = 75

  // Fetch remaining rows
  const cells = await prisma.marketHeatmapCell.findMany({
    where: {
      row_index: {
        gt: SNAPSHOT_ROWS - 1,
      },
    },
    orderBy: [{ row_index: 'asc' }, { col_index: 'asc' }],
  })

  if (cells.length === 0) {
    return []
  }

  // Find min/max row indices to create compact matrix
  const minRow = Math.min(...cells.map((c) => c.row_index))
  const maxRow = Math.max(...cells.map((c) => c.row_index))
  const maxCol = Math.max(...cells.map((c) => c.col_index))

  // Create compact matrix (rows start at index 0, but represent row_index minRow to maxRow)
  const matrix: HeatmapMatrix = Array(maxRow - minRow + 1)
    .fill(null)
    .map(() => Array(maxCol + 1).fill(0))

  // Fill matrix with values (adjust row index to be 0-based in the compact matrix)
  for (const cell of cells) {
    matrix[cell.row_index - minRow][cell.col_index] = cell.value
  }

  return structuredClone(matrix)
})

export const Route = createFileRoute('/financial-simulator')({
  validateSearch: z.object({
    tickInterval: z.string().optional(),
    mutationSize: z.string().optional(),
  }),
  loader: () => {
    // Return promises directly without awaiting - allows route to render immediately
    const snapshot = getHeatmapSnapshot()
    const deferredRows = getHeatmapRemainingRows()
    return {
      snapshot,
      deferredRows,
    }
  },
  component: FinancialSimulatorComponent,
})

function DeferredHeatmapContent({
  snapshotData,
  deferredRows,
  onRowClick,
  onCellClick,
  onCellHover,
}: {
  snapshotData: {
    matrix: HeatmapMatrix
    metadata: { totalRows: number; maxColumns: number; snapshotRows: number }
  }
  deferredRows: Promise<HeatmapMatrix>
  onRowClick: (rowIndex: number) => void
  onCellClick: (cell: { row: number; col: number; value: number }) => void
  onCellHover: (
    cell: { row: number; col: number; value: number } | null,
  ) => void
}) {
  'use memo'
  const [schedulerStarted, setSchedulerStarted] = React.useState(false)

  // Initialize store with snapshot data when it resolves
  useEffect(() => {
    if (snapshotData.matrix.length > 0) {
      initializeMatrix(snapshotData.matrix)
    }
  }, [snapshotData.matrix])

  // Start tick scheduler once after snapshot is initialized
  useEffect(() => {
    if (snapshotData.matrix.length > 0 && !schedulerStarted) {
      startTickScheduler()
      setSchedulerStarted(true)
    }
  }, [snapshotData.matrix, schedulerStarted])

  // Append deferred rows to store when promise resolves
  useEffect(() => {
    let cancelled = false
    
    deferredRows.then((remainingMatrix) => {
      // Only mutate store if component is still mounted
      if (!cancelled && remainingMatrix.length > 0) {
        appendMatrixRows(remainingMatrix)
      }
    }).catch((error) => {
      // Handle promise rejection gracefully
      if (!cancelled) {
        console.error('Failed to load deferred rows:', error)
      }
    })
    
    // Cleanup: cancel pending promise on unmount
    return () => {
      cancelled = true
    }
  }, [deferredRows])

  return (
    <>
      {/* Show heatmap immediately with snapshot data */}
      <HeatmapCanvas
        onRowClick={onRowClick}
        onCellClick={onCellClick}
        onCellHover={onCellHover}
      />
      {/* Show loading indicator for deferred data */}
      <Await
        promise={deferredRows}
        fallback={
          <div className="absolute bottom-4 left-1/2 transform -translate-x-1/2 bg-background/80 backdrop-blur-sm px-4 py-2 rounded-lg border">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <div className="flex gap-1">
                {[...Array(3)].map((_, i) => (
                  <div
                    key={i}
                    className="w-1.5 h-1.5 bg-primary rounded-full animate-pulse"
                    style={{ animationDelay: `${i * 0.2}s` }}
                  />
                ))}
              </div>
              <span>Loading remaining rows...</span>
            </div>
          </div>
        }
      >
        {() => null}
      </Await>
    </>
  )
}

function FinancialSimulatorComponent() {
  'use memo'
  const { snapshot, deferredRows } = Route.useLoaderData()

  // Cleanup: stop scheduler on unmount
  useEffect(() => {
    return () => {
      stopTickScheduler()
    }
  }, [])

  const [hoveredCell, setHoveredCell] = React.useState<{
    row: number
    col: number
    value: number
  } | null>(null)

  const [clickedCell, setClickedCell] = React.useState<{
    row: number
    col: number
    value: number
  } | null>(null)

  const handleRowClick = (rowIndex: number) => {
    setSelectedRow(rowIndex)
  }

  const handleCellClick = (cell: {
    row: number
    col: number
    value: number
  }) => {
    setSelectedRow(cell.row)
    setClickedCell(cell)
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

      {/* Controls - render immediately */}
      <div className="max-w-2xl">
        <SimulatorControls />
      </div>

      {/* Main Layout: Heatmap + Document Panel */}
      <div className="flex gap-6">
        {/* Heatmap - wrapped in Await for snapshot */}
        <div className="flex-1 min-h-[600px] bg-background rounded-lg border p-4 relative">
          <Await
            promise={snapshot}
            fallback={
              <div className="flex items-center justify-center h-full">
                <div className="text-center space-y-2">
                  <p className="text-muted-foreground">
                    Loading heatmap snapshot...
                  </p>
                  <div className="flex gap-1 justify-center">
                    {[...Array(3)].map((_, i) => (
                      <div
                        key={i}
                        className="w-2 h-2 bg-primary rounded-full animate-pulse"
                        style={{ animationDelay: `${i * 0.2}s` }}
                      />
                    ))}
                  </div>
                </div>
              </div>
            }
          >
            {(snapshotData) => (
              <DeferredHeatmapContent
                snapshotData={snapshotData}
                deferredRows={deferredRows}
                onRowClick={handleRowClick}
                onCellClick={handleCellClick}
                onCellHover={handleCellHover}
              />
            )}
          </Await>
        </div>

        {/* Document Panel */}
        <DocumentPanel hoveredCell={hoveredCell} clickedCell={clickedCell} />
      </div>
    </div>
  )
}
