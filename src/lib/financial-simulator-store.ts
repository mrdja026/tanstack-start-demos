import { Store } from '@tanstack/store'

export type HeatmapMatrix = number[][] // 100×100 array

export type SimulatorConfig = {
  tickInterval: number // milliseconds, default 50
  mutationSize: number // percentage of grid to mutate (0-1), default 0.01 (1%)
}

export type PerformanceMetrics = {
  fps: number // Simulation tick rate (ticks per second)
  renderFps: number // Actual rendering FPS (frames per second)
  mutationsPerSecond: number
  avgTickDuration: number // milliseconds
  lastTickTime: number // timestamp
}

export type SimulatorState = {
  matrix: HeatmapMatrix
  seedMatrix: HeatmapMatrix
  config: SimulatorConfig
  isPaused: boolean
  selectedRow: number | null
  performance: PerformanceMetrics
  changedRowIndices: Set<number>
}

const initialState: SimulatorState = {
  matrix: [],
  seedMatrix: [],
  config: {
    tickInterval: 50,
    mutationSize: 0.01, // 1%
  },
  isPaused: false,
  selectedRow: null,
  performance: {
    fps: 0,
    renderFps: 0,
    mutationsPerSecond: 0,
    avgTickDuration: 0,
    lastTickTime: 0,
  },
  changedRowIndices: new Set<number>(),
}

export const simulatorStore = new Store<SimulatorState>(initialState)

// Selectors
export function getRowData(rowIndex: number): number[] {
  const state = simulatorStore.state
  if (rowIndex < 0 || rowIndex >= state.matrix.length) {
    return []
  }
  return state.matrix[rowIndex] || []
}

export function getMatrixAggregates() {
  const state = simulatorStore.state
  if (state.matrix.length === 0) {
    return {
      min: 0,
      max: 0,
      avg: 0,
      sum: 0,
    }
  }

  let sum = 0
  let count = 0
  let min = Infinity
  let max = -Infinity

  for (const row of state.matrix) {
    for (const value of row) {
      sum += value
      count++
      min = Math.min(min, value)
      max = Math.max(max, value)
    }
  }

  return {
    min,
    max,
    avg: count > 0 ? sum / count : 0,
    sum,
  }
}

// Mutation functions
export function initializeMatrix(seedData: number[][]) {
  simulatorStore.setState((state) => ({
    ...state,
    matrix: structuredClone(seedData),
    seedMatrix: structuredClone(seedData),
    changedRowIndices: new Set<number>(),
  }))
}

export function appendMatrixRows(additionalRows: number[][]) {
  simulatorStore.setState((state) => {
    if (state.matrix.length === 0) {
      // If matrix is empty, initialize with additional rows
      return {
        ...state,
        matrix: structuredClone(additionalRows),
        seedMatrix: structuredClone(additionalRows),
      }
    }

    // Ensure matrices have same column width before appending
    const currentCols = state.matrix[0]?.length || 0
    const additionalCols = additionalRows[0]?.length || 0
    const maxCols = Math.max(currentCols, additionalCols)

    // Pad existing matrix if needed
    const paddedCurrent = state.matrix.map((row) => {
      const padded = [...row]
      while (padded.length < maxCols) {
        padded.push(0)
      }
      return padded
    })

    // Pad additional rows if needed
    const paddedAdditional = additionalRows.map((row) => {
      const padded = [...row]
      while (padded.length < maxCols) {
        padded.push(0)
      }
      return padded
    })

    // Append rows to existing matrix
    const newMatrix = [...paddedCurrent, ...structuredClone(paddedAdditional)]
    const newSeedMatrix = [...state.seedMatrix.map((row) => {
      const padded = [...row]
      while (padded.length < maxCols) {
        padded.push(0)
      }
      return padded
    }), ...structuredClone(paddedAdditional)]
    
    return {
      ...state,
      matrix: newMatrix,
      seedMatrix: newSeedMatrix,
    }
  })
}

export function mutateRandomCells() {
  const state = simulatorStore.state
  if (state.isPaused || state.matrix.length === 0) {
    return
  }

  const startTime = performance.now()
  const newMatrix = structuredClone(state.matrix)
  const rows = state.matrix.length
  const cols = state.matrix[0]?.length || 0
  const totalCells = rows * cols
  const cellsToMutate = Math.max(1, Math.floor(totalCells * state.config.mutationSize))
  const changedRows = new Set<number>()

  // Mutate random cells
  for (let i = 0; i < cellsToMutate; i++) {
    const row = Math.floor(Math.random() * rows)
    const col = Math.floor(Math.random() * cols)
    // Mutate value by ±10% with some randomness
    const currentValue = newMatrix[row][col]
    const change = (Math.random() - 0.5) * 0.2 // -10% to +10%
    newMatrix[row][col] = Math.max(0, Math.min(1, currentValue + change))
    changedRows.add(row)
  }

  const tickDuration = performance.now() - startTime
  const timeSinceLastTick = state.performance.lastTickTime > 0
    ? startTime - state.performance.lastTickTime
    : state.config.tickInterval

  // Update performance metrics
  const newFps = timeSinceLastTick > 0 ? 1000 / timeSinceLastTick : 0
  const mutationsPerSecond = (cellsToMutate / timeSinceLastTick) * 1000

  // Exponential moving average for smooth FPS
  const alpha = 0.1
  const smoothedFps = state.performance.fps > 0
    ? state.performance.fps * (1 - alpha) + newFps * alpha
    : newFps

  const smoothedAvgTickDuration = state.performance.avgTickDuration > 0
    ? state.performance.avgTickDuration * (1 - alpha) + tickDuration * alpha
    : tickDuration

  simulatorStore.setState((state) => ({
    ...state,
    matrix: newMatrix,
    changedRowIndices: changedRows,
    performance: {
      ...state.performance,
      fps: smoothedFps,
      mutationsPerSecond,
      avgTickDuration: smoothedAvgTickDuration,
      lastTickTime: startTime,
    },
  }))
}

export function resetToSeed() {
  const state = simulatorStore.state
  simulatorStore.setState((state) => ({
    ...state,
    matrix: structuredClone(state.seedMatrix),
    changedRowIndices: new Set<number>(),
    performance: {
      fps: 0,
      renderFps: 0,
      mutationsPerSecond: 0,
      avgTickDuration: 0,
      lastTickTime: 0,
    },
  }))
}

export function updateConfig(config: Partial<SimulatorConfig>) {
  simulatorStore.setState((state) => ({
    ...state,
    config: {
      ...state.config,
      ...config,
    },
  }))
}

export function setPaused(isPaused: boolean) {
  simulatorStore.setState((state) => ({
    ...state,
    isPaused,
  }))
}

export function setSelectedRow(rowIndex: number | null) {
  simulatorStore.setState((state) => ({
    ...state,
    selectedRow: rowIndex,
  }))
}

export function updateRenderFps(renderFps: number) {
  simulatorStore.setState((state) => ({
    ...state,
    performance: {
      ...state.performance,
      renderFps,
    },
  }))
}

// Tick scheduler control
let tickIntervalId: ReturnType<typeof setTimeout> | null = null

function scheduleNextTick() {
  const state = simulatorStore.state
  if (tickIntervalId !== null) {
    clearTimeout(tickIntervalId)
  }
  
  if (state.isPaused || state.matrix.length === 0) {
    tickIntervalId = null
    return
  }

  tickIntervalId = setTimeout(() => {
    mutateRandomCells()
    scheduleNextTick()
  }, state.config.tickInterval)
}

export function startTickScheduler() {
  if (tickIntervalId !== null) {
    return // Already running
  }
  
  const state = simulatorStore.state
  if (!state.isPaused && state.matrix.length > 0) {
    scheduleNextTick()
  }
}

export function stopTickScheduler() {
  if (tickIntervalId !== null) {
    clearTimeout(tickIntervalId)
    tickIntervalId = null
  }
}

// Subscribe to store changes to restart tick loop when config or pause state changes
simulatorStore.subscribe(() => {
  const state = simulatorStore.state
  if (tickIntervalId !== null) {
    // Restart with new interval or pause state
    scheduleNextTick()
  }
})

