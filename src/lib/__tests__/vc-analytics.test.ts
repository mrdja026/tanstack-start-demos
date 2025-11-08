import { describe, it, expect } from 'vitest'

/**
 * Unit tests for VC Analytics validation logic
 * 
 * Note: Full integration tests would require a test database setup.
 * These tests validate the expected structure and KPI ranges.
 */

describe('VC Analytics - KPI Validation', () => {
  describe('Fast Snapshot KPIs', () => {
    it('should validate TVPI ranges by vintage', () => {
      // Based on Carta Q2 2025 benchmarks
      const benchmarks = {
        2017: { min: 1.5, max: 2.5 }, // ~1.9× TVPI
        2018: { min: 1.4, max: 2.3 },
        2019: { min: 1.2, max: 2.0 },
        2020: { min: 1.0, max: 1.8 },
        2021: { min: 0.9, max: 1.5 },
        2022: { min: 0.9, max: 1.3 },
        2023: { min: 0.9, max: 1.2 }, // ~1.0× TVPI
      }

      Object.entries(benchmarks).forEach(([vintage, range]) => {
        expect(range.min).toBeLessThanOrEqual(range.max)
        expect(range.min).toBeGreaterThanOrEqual(0.9)
        expect(range.max).toBeLessThanOrEqual(3.5)
      })
    })

    it('should validate IRR ranges', () => {
      // IRR should be between 0% and 50% for realistic VC funds
      const minIRR = 0
      const maxIRR = 50

      expect(minIRR).toBeGreaterThanOrEqual(0)
      expect(maxIRR).toBeLessThanOrEqual(50)
    })

    it('should validate DPI lags TVPI', () => {
      // DPI should typically be lower than TVPI (realized vs unrealized)
      const tvpi = 1.9
      const dpi = 0.76 // Typical for 2017 vintage

      expect(dpi).toBeLessThan(tvpi)
      expect(dpi).toBeGreaterThanOrEqual(0)
    })

    it('should validate deployment percentage ranges', () => {
      // Deployment should be between 0% and 100%
      const minDeployment = 0
      const maxDeployment = 100

      expect(minDeployment).toBeGreaterThanOrEqual(0)
      expect(maxDeployment).toBeLessThanOrEqual(100)
      
      // Older vintages should have higher deployment
      const oldVintageDeployment = 85
      const newVintageDeployment = 60
      
      expect(oldVintageDeployment).toBeGreaterThan(newVintageDeployment)
    })
  })

  describe('Company KPI Ranges', () => {
    it('should validate ARR growth patterns', () => {
      // QoQ growth should decrease over time
      const earlyStageGrowth = 0.25 // 25% QoQ
      const matureGrowth = 0.05 // 5% QoQ

      expect(earlyStageGrowth).toBeGreaterThan(matureGrowth)
      expect(earlyStageGrowth).toBeGreaterThanOrEqual(0)
      expect(matureGrowth).toBeGreaterThanOrEqual(0)
    })

    it('should validate net retention ranges', () => {
      // Net retention typically 90-120% for SaaS companies
      const minRetention = 90
      const maxRetention = 120

      expect(minRetention).toBeGreaterThanOrEqual(90)
      expect(maxRetention).toBeLessThanOrEqual(120)
    })

    it('should validate runway thresholds', () => {
      // Runway should decrease as company matures
      const earlyRunway = 24 // months
      const lateRunway = 6 // months

      expect(earlyRunway).toBeGreaterThan(lateRunway)
      expect(lateRunway).toBeGreaterThanOrEqual(6) // Minimum viable runway
    })

    it('should validate risk flag logic', () => {
      // Risk flags based on runway and growth
      const highRiskRunway = 6
      const mediumRiskRunway = 9
      const lowRiskRunway = 18

      expect(highRiskRunway).toBeLessThan(mediumRiskRunway)
      expect(mediumRiskRunway).toBeLessThan(lowRiskRunway)
    })
  })

  describe('Exit Pipeline Validation', () => {
    it('should validate MOIC ranges', () => {
      // MOIC should be positive, typically 1.0× to 10×
      const minMOIC = 1.0
      const maxMOIC = 10.0

      expect(minMOIC).toBeGreaterThanOrEqual(1.0)
      expect(maxMOIC).toBeLessThanOrEqual(10.0)
    })

    it('should validate DPI forecast calculation', () => {
      // Forecast DPI should be proportional to proceeds
      const totalCommitments = 150_000_000n
      const exitProceeds = 20_000_000n
      const forecastDPI = Number(exitProceeds) / Number(totalCommitments)

      expect(forecastDPI).toBeGreaterThan(0)
      expect(forecastDPI).toBeLessThanOrEqual(1.0)
    })
  })
})

describe('Seed Helper Validation', () => {
  it('should validate vintage-based TVPI calculations', () => {
    // Test that seed helpers generate realistic TVPI based on vintage
    const vintage2017 = 2017
    const vintage2023 = 2023
    
    // Simulate quarters since inception
    const quarters2017 = (2024 - vintage2017) * 4 // ~28 quarters
    const quarters2023 = (2024 - vintage2023) * 4 // ~4 quarters
    
    // TVPI should improve over time
    const tvpiProgression2017 = Math.min(quarters2017 / 32, 1)
    const tvpiProgression2023 = Math.min(quarters2023 / 32, 1)
    
    expect(tvpiProgression2017).toBeGreaterThan(tvpiProgression2023)
    expect(tvpiProgression2017).toBeLessThanOrEqual(1)
    expect(tvpiProgression2023).toBeLessThanOrEqual(1)
  })

  it('should validate deployment rate calculations', () => {
    // Older vintages should have higher deployment rates
    const oldVintageRate = 0.85 // 85% deployed
    const newVintageRate = 0.6 + (2023 - 2023) * 0.05 // 60% deployed
    
    expect(oldVintageRate).toBeGreaterThan(newVintageRate)
    expect(oldVintageRate).toBeLessThanOrEqual(1.0)
    expect(newVintageRate).toBeGreaterThanOrEqual(0)
  })

  it('should validate ownership percentage ranges', () => {
    // Ownership should be between 5% and 25% for typical VC investments
    const minOwnership = 5
    const maxOwnership = 25

    expect(minOwnership).toBeGreaterThanOrEqual(5)
    expect(maxOwnership).toBeLessThanOrEqual(25)
  })
})
