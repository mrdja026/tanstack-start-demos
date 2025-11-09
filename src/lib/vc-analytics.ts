import { Prisma } from '@prisma/client'
import { prisma } from '@/db'

const delay = (ms: number) => {
  const simulatedLatency = Number.parseInt(
    process.env.SIMULATED_LATENCY_MS || '0',
    10,
  )
  if (simulatedLatency > 0) {
    return new Promise((resolve) => setTimeout(resolve, ms))
  }
  return Promise.resolve()
}

export interface FastSnapshot {
  netIRR: number
  tvpi: number
  dpi: number
  rvpi: number
  dryPowder: bigint
  deploymentPercent: number
  totalCommitments: bigint
  totalDeployed: bigint
  totalNAV: bigint
  totalDocuments: number
  averageDocumentsPerCompany: number
}

export interface SectorAllocation {
  sector: string
  nav: bigint
  percentage: number
  companyCount: number
}

export interface CompanyKPITrend {
  id: string
  name: string
  sector: string
  stage: string
  ownershipPercent: number
  arr: bigint | null
  qoqGrowth: number | null
  netRetention: number | null
  moic: number | null
  runwayMonths: number | null
  riskFlag: string | null
  arrTrend: Array<{ quarter: string; value: bigint }>
}

export interface ExitPipelineItem {
  id: string
  companyName: string
  exitType: string
  exitDate: Date
  exitValuation: bigint
  proceeds: bigint
  moic: number
  status: string
  forecastDPI: number
}

/**
 * Fast snapshot - aggregates fund-level KPIs
 */
export async function getFastSnapshot(): Promise<FastSnapshot> {
  await delay(400)

  // Get all funds with their latest metrics
  const funds = await prisma.fund.findMany({
    include: {
      quarterlyMetrics: {
        orderBy: [{ year: 'desc' }, { quarterNumber: 'desc' }],
        take: 1,
      },
    },
  })

  const totalCommitments = funds.reduce(
    (sum: bigint, fund: { commitments: bigint }) => sum + fund.commitments,
    0n,
  )

  // Aggregate metrics (weighted by fund size)
  let totalNAV = 0n
  let totalDeployed = 0n
  let totalDryPowder = 0n
  let weightedIRR = 0
  let weightedTVPI = 0
  let weightedDPI = 0
  let weightedRVPI = 0
  let totalWeight = 0

  for (const fund of funds) {
    const latestMetric = fund.quarterlyMetrics[0]
    if (!latestMetric) continue

    const weight = Number(fund.commitments)
    totalWeight += weight

    if (latestMetric.nav) totalNAV += latestMetric.nav
    if (latestMetric.deployedCapital)
      totalDeployed += latestMetric.deployedCapital
    if (latestMetric.dryPowder) totalDryPowder += latestMetric.dryPowder
    if (latestMetric.irr) weightedIRR += latestMetric.irr * weight
    if (latestMetric.tvpi) weightedTVPI += latestMetric.tvpi * weight
    if (latestMetric.dpi) weightedDPI += latestMetric.dpi * weight
    if (latestMetric.rvpi) weightedRVPI += latestMetric.rvpi * weight
  }

  const netIRR = totalWeight > 0 ? weightedIRR / totalWeight : 0
  const tvpi = totalWeight > 0 ? weightedTVPI / totalWeight : 0
  const dpi = totalWeight > 0 ? weightedDPI / totalWeight : 0
  const rvpi = totalWeight > 0 ? weightedRVPI / totalWeight : 0

  const deploymentPercent =
    totalCommitments > 0n
      ? (Number(totalDeployed) / Number(totalCommitments)) * 100
      : 0

  // Get document counts
  const totalDocuments = await prisma.document.count()
  const totalCompanies = await prisma.portfolioCompany.count()
  const averageDocumentsPerCompany =
    totalCompanies > 0 ? totalDocuments / totalCompanies : 0

  return {
    netIRR: netIRR * 100, // Convert to percentage
    tvpi,
    dpi,
    rvpi,
    dryPowder: totalDryPowder,
    deploymentPercent,
    totalCommitments,
    totalDeployed,
    totalNAV,
    totalDocuments,
    averageDocumentsPerCompany,
  }
}

/**
 * Sector allocations - groups NAV by sector
 * Optimized to push aggregation to database using Prisma groupBy
 */
export async function getSectorAllocations(): Promise<Array<SectorAllocation>> {
  await delay(2500)

  // Get latest quarterly metrics per company with company details
  // Using raw query for efficient aggregation since Prisma groupBy doesn't support joins
  const companyMetrics = await prisma.$queryRaw<
    Array<{
      companyId: string
      sector: string
      ownershipPercent: number
      arr: bigint | null
    }>
  >`
    SELECT DISTINCT ON (qm."companyId")
      qm."companyId",
      pc.sector,
      pc."ownershipPercent",
      qm.arr
    FROM "QuarterlyMetric" qm
    INNER JOIN "PortfolioCompany" pc ON qm."companyId" = pc.id
    WHERE qm."companyId" IS NOT NULL
      AND qm.arr IS NOT NULL
    ORDER BY qm."companyId", qm.year DESC, qm."quarterNumber" DESC
  `

  // Calculate NAV per company (using ownership %) and group by sector
  const sectorMap = new Map<string, { nav: bigint; companies: Set<string> }>()

  for (const row of companyMetrics) {
    if (!row.arr) continue

    // Estimate NAV from ARR (rough 10x ARR multiple)
    const estimatedValue = row.arr * 10n
    const companyNAV = BigInt(
      Math.floor(Number(estimatedValue) * (row.ownershipPercent / 100)),
    )

    const existing = sectorMap.get(row.sector) || {
      nav: 0n,
      companies: new Set<string>(),
    }
    existing.nav += companyNAV
    existing.companies.add(row.companyId)
    sectorMap.set(row.sector, existing)
  }

  const totalNAV = Array.from(sectorMap.values()).reduce(
    (sum, item) => sum + item.nav,
    0n,
  )

  return Array.from(sectorMap.entries())
    .map(([sector, data]) => ({
      sector,
      nav: data.nav,
      percentage:
        totalNAV > 0n ? (Number(data.nav) / Number(totalNAV)) * 100 : 0,
      companyCount: data.companies.size,
    }))
    .sort((a, b) => Number(b.nav - a.nav))
}

/**
 * Company KPI trends - returns per-company metrics with time series
 * Optimized to fetch only latest quarter + ARR trend columns needed for sparkline
 */
export async function getCompanyKPITrends(): Promise<Array<CompanyKPITrend>> {
  await delay(2500)

  // Get companies with only the fields we need
  const companies = await prisma.portfolioCompany.findMany({
    select: {
      id: true,
      name: true,
      sector: true,
      stage: true,
      ownershipPercent: true,
    },
  })

  // Fetch latest metrics and ARR trends in parallel for all companies
  const companyIds = companies.map((c: { id: string }) => c.id)

  // Early return if no companies
  if (companyIds.length === 0) {
    return []
  }

  // Get latest quarter metrics per company using Prisma.sql for safe parameterization
  const latestMetrics = await prisma.$queryRaw<
    Array<{
      companyId: string
      arr: bigint | null
      qoqGrowth: number | null
      netRetention: number | null
      moic: number | null
      runwayMonths: number | null
      riskFlag: string | null
    }>
  >(
    Prisma.sql`
      SELECT DISTINCT ON (qm."companyId")
        qm."companyId",
        qm.arr,
        qm."qoqGrowth",
        qm."netRetention",
        qm.moic,
        qm."runwayMonths",
        qm."riskFlag"
      FROM "QuarterlyMetric" qm
      WHERE qm."companyId" IN (${Prisma.join(companyIds)})
      ORDER BY qm."companyId", qm.year DESC, qm."quarterNumber" DESC
    `,
  )

  // Get ARR trends (last 12 quarters for sparkline)
  const arrTrends = await prisma.quarterlyMetric.findMany({
    where: {
      companyId: { in: companyIds },
      arr: { not: null },
    },
    select: {
      companyId: true,
      quarter: true,
      arr: true,
      year: true,
      quarterNumber: true,
    },
    orderBy: [{ companyId: 'asc' }, { year: 'asc' }, { quarterNumber: 'asc' }],
  })

  // Create lookup maps for efficient access
  const latestMetricsMap = new Map(latestMetrics.map((m) => [m.companyId, m]))

  const arrTrendsMap = new Map<
    string,
    Array<{ quarter: string; value: bigint }>
  >()
  for (const trend of arrTrends) {
    if (!trend.arr) continue
    const existing = arrTrendsMap.get(trend.companyId) || []
    existing.push({ quarter: trend.quarter, value: trend.arr })
    arrTrendsMap.set(trend.companyId, existing)
  }

  // Limit ARR trends to last 12 quarters per company for sparkline
  for (const [companyId, trends] of arrTrendsMap.entries()) {
    if (trends.length > 12) {
      arrTrendsMap.set(companyId, trends.slice(-12))
    }
  }

  return companies.map(
    (company: {
      id: string
      name: string
      sector: string
      stage: string
      ownershipPercent: number
    }) => {
      const latestMetric = latestMetricsMap.get(company.id)
      const arrTrend = arrTrendsMap.get(company.id) || []

      return {
        id: company.id,
        name: company.name,
        sector: company.sector,
        stage: company.stage,
        ownershipPercent: company.ownershipPercent,
        arr: latestMetric?.arr || null,
        qoqGrowth: latestMetric?.qoqGrowth || null,
        netRetention: latestMetric?.netRetention || null,
        moic: latestMetric?.moic || null,
        runwayMonths: latestMetric?.runwayMonths || null,
        riskFlag: latestMetric?.riskFlag || null,
        arrTrend,
      }
    },
  )
}

/**
 * Exit pipeline - lists upcoming/completed liquidity events
 */
export async function getExitPipeline(): Promise<Array<ExitPipelineItem>> {
  await delay(2500)

  const exits = await prisma.exitEvent.findMany({
    include: {
      company: {
        select: {
          name: true,
          fund: {
            select: {
              commitments: true,
            },
          },
        },
      },
    },
    orderBy: {
      exitDate: 'desc',
    },
  })

  // Get total commitments for DPI calculation
  const funds = await prisma.fund.findMany({
    select: {
      commitments: true,
    },
  })
  const totalCommitments = funds.reduce(
    (sum: bigint, fund: { commitments: bigint }) => sum + fund.commitments,
    0n,
  )

  return exits.map(
    (exit: {
      id: string
      company: { name: string }
      exitType: string
      exitDate: Date
      exitValuation: bigint
      proceeds: bigint
      moic: number
      status: string
    }) => {
      // Forecast DPI contribution from this exit
      const forecastDPI =
        totalCommitments > 0n
          ? Number(exit.proceeds) / Number(totalCommitments)
          : 0

      return {
        id: exit.id,
        companyName: exit.company.name,
        exitType: exit.exitType,
        exitDate: exit.exitDate,
        exitValuation: exit.exitValuation,
        proceeds: exit.proceeds,
        moic: exit.moic,
        status: exit.status,
        forecastDPI,
      }
    },
  )
}
