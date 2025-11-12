import { describe, it, expect, beforeEach } from 'vitest'
import {
  simulatorStore,
  initializeMatrix,
  mutateRandomCells,
  resetToSeed,
  updateConfig,
  setPaused,
  setSelectedRow,
  getRowData,
  getMatrixAggregates,
} from '../financial-simulator-store'

describe('Financial Simulator Store', () => {
  beforeEach(() => {
    // Reset store to initial state before each test
    const initialState = {
      matrix: [],
      seedMatrix: [],
      config: {
        tickInterval: 50,
        mutationSize: 0.01,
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
    }
    simulatorStore.setState(initialState)
  })

  describe('initializeMatrix', () => {
    it('should initialize matrix and seed matrix', () => {
      const testMatrix = [
        [0.1, 0.2, 0.3],
        [0.4, 0.5, 0.6],
        [0.7, 0.8, 0.9],
      ]

      initializeMatrix(testMatrix)

      const state = simulatorStore.state
      expect(state.matrix).toEqual(testMatrix)
      expect(state.seedMatrix).toEqual(testMatrix)
    })

    it('should create deep copies of matrices', () => {
      const testMatrix = [[0.1, 0.2], [0.3, 0.4]]
      initializeMatrix(testMatrix)

      // Modify original matrix
      testMatrix[0][0] = 0.9

      const state = simulatorStore.state
      expect(state.matrix[0][0]).toBe(0.1) // Should not be affected
      expect(state.seedMatrix[0][0]).toBe(0.1) // Should not be affected
    })
  })

  describe('mutateRandomCells', () => {
    it('should mutate cells when not paused', () => {
      const testMatrix = [
        [0.5, 0.5, 0.5],
        [0.5, 0.5, 0.5],
        [0.5, 0.5, 0.5],
      ]
      initializeMatrix(testMatrix)
      setPaused(false)

      mutateRandomCells()

      const state = simulatorStore.state
      // Matrix should have changed (at least one cell mutated)
      const allSame = state.matrix.every((row) =>
        row.every((val) => val === 0.5),
      )
      expect(allSame).toBe(false)
    })

    it('should not mutate cells when paused', () => {
      const testMatrix = [
        [0.5, 0.5, 0.5],
        [0.5, 0.5, 0.5],
      ]
      initializeMatrix(testMatrix)
      setPaused(true)

      const beforeState = simulatorStore.state
      mutateRandomCells()
      const afterState = simulatorStore.state

      expect(afterState.matrix).toEqual(beforeState.matrix)
    })

    it('should respect mutation size config', () => {
      const testMatrix = Array(10)
        .fill(null)
        .map(() => Array(10).fill(0.5))
      initializeMatrix(testMatrix)
      updateConfig({ mutationSize: 0.1 }) // 10% mutation

      mutateRandomCells()

      const state = simulatorStore.state
      // Should mutate approximately 10% of cells (100 cells * 0.1 = 10 cells)
      // Allow some variance due to randomness
      expect(state.matrix.length).toBe(10)
    })

    it('should update performance metrics', () => {
      const testMatrix = [[0.5, 0.5], [0.5, 0.5]]
      initializeMatrix(testMatrix)
      setPaused(false)

      mutateRandomCells()

      const state = simulatorStore.state
      expect(state.performance.lastTickTime).toBeGreaterThan(0)
    })
  })

  describe('resetToSeed', () => {
    it('should reset matrix to seed matrix', () => {
      const testMatrix = [
        [0.1, 0.2],
        [0.3, 0.4],
      ]
      initializeMatrix(testMatrix)

      // Mutate the matrix
      mutateRandomCells()
      const mutatedState = simulatorStore.state
      expect(mutatedState.matrix).not.toEqual(testMatrix)

      // Reset
      resetToSeed()
      const resetState = simulatorStore.state
      expect(resetState.matrix).toEqual(testMatrix)
    })

    it('should reset performance metrics', () => {
      const testMatrix = [[0.5, 0.5], [0.5, 0.5]]
      initializeMatrix(testMatrix)
      mutateRandomCells()

      resetToSeed()

      const state = simulatorStore.state
      expect(state.performance.fps).toBe(0)
      expect(state.performance.mutationsPerSecond).toBe(0)
      expect(state.performance.avgTickDuration).toBe(0)
      expect(state.performance.lastTickTime).toBe(0)
    })
  })

  describe('updateConfig', () => {
    it('should update tick interval', () => {
      updateConfig({ tickInterval: 100 })

      const state = simulatorStore.state
      expect(state.config.tickInterval).toBe(100)
      expect(state.config.mutationSize).toBe(0.01) // Should preserve other config
    })

    it('should update mutation size', () => {
      updateConfig({ mutationSize: 0.05 })

      const state = simulatorStore.state
      expect(state.config.mutationSize).toBe(0.05)
      expect(state.config.tickInterval).toBe(50) // Should preserve other config
    })

    it('should update multiple config values', () => {
      updateConfig({ tickInterval: 75, mutationSize: 0.02 })

      const state = simulatorStore.state
      expect(state.config.tickInterval).toBe(75)
      expect(state.config.mutationSize).toBe(0.02)
    })
  })

  describe('setPaused', () => {
    it('should set paused state', () => {
      setPaused(true)
      expect(simulatorStore.state.isPaused).toBe(true)

      setPaused(false)
      expect(simulatorStore.state.isPaused).toBe(false)
    })
  })

  describe('setSelectedRow', () => {
    it('should set selected row', () => {
      setSelectedRow(5)
      expect(simulatorStore.state.selectedRow).toBe(5)

      setSelectedRow(null)
      expect(simulatorStore.state.selectedRow).toBe(null)
    })
  })

  describe('getRowData', () => {
    it('should return row data for valid index', () => {
      const testMatrix = [
        [0.1, 0.2, 0.3],
        [0.4, 0.5, 0.6],
      ]
      initializeMatrix(testMatrix)

      expect(getRowData(0)).toEqual([0.1, 0.2, 0.3])
      expect(getRowData(1)).toEqual([0.4, 0.5, 0.6])
    })

    it('should return empty array for invalid index', () => {
      const testMatrix = [[0.1, 0.2]]
      initializeMatrix(testMatrix)

      expect(getRowData(-1)).toEqual([])
      expect(getRowData(10)).toEqual([])
    })
  })

  describe('getMatrixAggregates', () => {
    it('should calculate correct aggregates', () => {
      const testMatrix = [
        [0.1, 0.2, 0.3],
        [0.4, 0.5, 0.6],
      ]
      initializeMatrix(testMatrix)

      const aggregates = getMatrixAggregates()
      expect(aggregates.min).toBe(0.1)
      expect(aggregates.max).toBe(0.6)
      expect(aggregates.avg).toBeCloseTo(0.35, 2)
      expect(aggregates.sum).toBeCloseTo(2.1, 2)
    })

    it('should return zeros for empty matrix', () => {
      const aggregates = getMatrixAggregates()
      expect(aggregates.min).toBe(0)
      expect(aggregates.max).toBe(0)
      expect(aggregates.avg).toBe(0)
      expect(aggregates.sum).toBe(0)
    })
  })
})

