import { describe, it, expect, beforeEach, vi } from 'vitest'
import {
  simulatorStore,
  initializeMatrix,
  setPaused,
  mutateRandomCells,
} from '../financial-simulator-store'

describe('Financial Simulator Tick Scheduler', () => {
  beforeEach(() => {
    // Reset store to initial state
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

  describe('mutation count', () => {
    it('should mutate approximately 1% of cells by default', () => {
      const testMatrix = Array(100)
        .fill(null)
        .map(() => Array(100).fill(0.5))
      initializeMatrix(testMatrix)
      setPaused(false)

      const beforeState = simulatorStore.state
      mutateRandomCells()
      const afterState = simulatorStore.state

      // Count changed cells
      let changedCount = 0
      for (let i = 0; i < 100; i++) {
        for (let j = 0; j < 100; j++) {
          if (beforeState.matrix[i][j] !== afterState.matrix[i][j]) {
            changedCount++
          }
        }
      }

      // Should mutate approximately 1% (100 cells out of 10,000)
      // Allow variance due to randomness (±20%)
      expect(changedCount).toBeGreaterThanOrEqual(80)
      expect(changedCount).toBeLessThanOrEqual(120)
    })

    it('should respect mutation size configuration', () => {
      const testMatrix = Array(10)
        .fill(null)
        .map(() => Array(10).fill(0.5))
      initializeMatrix(testMatrix)
      simulatorStore.setState((state) => ({
        ...state,
        config: { ...state.config, mutationSize: 0.1 }, // 10%
      }))
      setPaused(false)

      const beforeState = simulatorStore.state
      mutateRandomCells()
      const afterState = simulatorStore.state

      // Count changed cells
      let changedCount = 0
      for (let i = 0; i < 10; i++) {
        for (let j = 0; j < 10; j++) {
          if (beforeState.matrix[i][j] !== afterState.matrix[i][j]) {
            changedCount++
          }
        }
      }

      // Should mutate approximately 10% (10 cells out of 100)
      // Allow variance due to randomness (±30%)
      expect(changedCount).toBeGreaterThanOrEqual(7)
      expect(changedCount).toBeLessThanOrEqual(13)
    })
  })

  describe('reset functionality', () => {
    it('should reset matrix to original seed values', () => {
      const testMatrix = [
        [0.1, 0.2, 0.3],
        [0.4, 0.5, 0.6],
      ]
      initializeMatrix(testMatrix)

      // Mutate multiple times
      setPaused(false)
      mutateRandomCells()
      mutateRandomCells()
      mutateRandomCells()

      const mutatedState = simulatorStore.state
      expect(mutatedState.matrix).not.toEqual(testMatrix)

      // Reset
      const { resetToSeed } = require('../financial-simulator-store')
      resetToSeed()

      const resetState = simulatorStore.state
      expect(resetState.matrix).toEqual(testMatrix)
    })
  })

  describe('pause/resume behavior', () => {
    it('should not mutate when paused', () => {
      const testMatrix = [
        [0.5, 0.5],
        [0.5, 0.5],
      ]
      initializeMatrix(testMatrix)
      setPaused(true)

      const beforeState = simulatorStore.state
      mutateRandomCells()
      const afterState = simulatorStore.state

      expect(afterState.matrix).toEqual(beforeState.matrix)
    })

    it('should mutate when resumed', () => {
      const testMatrix = [
        [0.5, 0.5],
        [0.5, 0.5],
      ]
      initializeMatrix(testMatrix)
      setPaused(true)

      // Should not mutate when paused
      const pausedState = simulatorStore.state
      mutateRandomCells()
      expect(simulatorStore.state.matrix).toEqual(pausedState.matrix)

      // Should mutate when resumed
      setPaused(false)
      mutateRandomCells()
      expect(simulatorStore.state.matrix).not.toEqual(pausedState.matrix)
    })
  })

  describe('value bounds', () => {
    it('should keep values within 0-1 range', () => {
      const testMatrix = [
        [0.0, 0.5, 1.0],
        [0.0, 0.5, 1.0],
      ]
      initializeMatrix(testMatrix)
      setPaused(false)

      // Mutate multiple times
      for (let i = 0; i < 10; i++) {
        mutateRandomCells()
      }

      const state = simulatorStore.state
      for (const row of state.matrix) {
        for (const value of row) {
          expect(value).toBeGreaterThanOrEqual(0)
          expect(value).toBeLessThanOrEqual(1)
        }
      }
    })
  })
})

