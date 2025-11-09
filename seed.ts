import { PrismaClient } from '@prisma/client'
import { faker } from '@faker-js/faker'

const prisma = new PrismaClient()

// Set deterministic seed for reproducible data
faker.seed(2025)

// Carta Q2 2025 benchmarks
const BENCHMARKS = {
  2017: { tvpi: 1.9, irr: 0.13, dryPowderPercent: 0.05 },
  2018: { tvpi: 1.8, irr: 0.12, dryPowderPercent: 0.08 },
  2019: { tvpi: 1.6, irr: 0.11, dryPowderPercent: 0.12 },
  2020: { tvpi: 1.4, irr: 0.1, dryPowderPercent: 0.15 },
  2021: { tvpi: 1.2, irr: 0.08, dryPowderPercent: 0.25 },
  2022: { tvpi: 1.1, irr: 0.05, dryPowderPercent: 0.35 },
  2023: { tvpi: 1.0, irr: 0.02, dryPowderPercent: 0.45 },
} as const

const SECTORS = [
  'SaaS',
  'Fintech',
  'Healthcare',
  'Enterprise Software',
  'Consumer',
  'AI/ML',
  'Cybersecurity',
  'DevTools',
] as const

const STAGES = [
  'Seed',
  'Series A',
  'Series B',
  'Series C',
  'Series D+',
] as const

function getQuarterString(year: number, quarter: number): string {
  return `${year}-Q${quarter}`
}

function calculateMetricsForVintage(
  vintage: number,
  quartersSinceInception: number,
  commitments: bigint,
) {
  const benchmark =
    BENCHMARKS[vintage as keyof typeof BENCHMARKS] || BENCHMARKS[2023]

  // Deployed capital increases over time, but slower for newer vintages
  const deploymentRate = vintage <= 2019 ? 0.85 : 0.6 + (2023 - vintage) * 0.05
  const deployedCapital = BigInt(
    Math.floor(Number(commitments) * deploymentRate),
  )
  const dryPowder = commitments - deployedCapital

  // TVPI improves over time for older vintages
  const tvpiProgression = Math.min(quartersSinceInception / 32, 1) // Max at 8 years
  const tvpi = benchmark.tvpi * (0.7 + tvpiProgression * 0.3)

  // IRR compounds over time
  const irr = benchmark.irr * (1 + quartersSinceInception * 0.01)

  // DPI lags TVPI (realized vs unrealized)
  const dpi = tvpi * (vintage <= 2019 ? 0.4 : 0.1)
  const rvpi = tvpi - dpi

  const nav = BigInt(Math.floor(Number(deployedCapital) * tvpi))

  return {
    deployedCapital,
    dryPowder,
    nav,
    tvpi,
    irr,
    dpi,
    rvpi,
    deploymentPercent: deploymentRate * 100,
  }
}

async function generateQuarterlyMetrics(
  fundId: string,
  vintage: number,
  commitments: bigint,
  tx?: typeof prisma,
) {
  const client = tx || prisma
  const currentYear = new Date().getFullYear()
  const currentQuarter = Math.floor(new Date().getMonth() / 3) + 1
  const startYear = vintage
  const quarters: Array<{ year: number; quarter: number }> = []

  // Generate quarters from fund inception to current
  for (let year = startYear; year <= currentYear; year++) {
    const startQ = year === startYear ? 1 : 1
    const endQ = year === currentYear ? currentQuarter : 4
    for (let q = startQ; q <= endQ; q++) {
      quarters.push({ year, quarter: q })
    }
  }

  // Prepare all metrics data for batch insert
  const metricsData = quarters.map(({ year, quarter }) => {
    const quartersSinceInception = (year - vintage) * 4 + quarter - 1
    const calculated = calculateMetricsForVintage(
      vintage,
      quartersSinceInception,
      commitments,
    )

    return {
      fundId,
      quarter: getQuarterString(year, quarter),
      year,
      quarterNumber: quarter,
      nav: calculated.nav,
      deployedCapital: calculated.deployedCapital,
      dryPowder: calculated.dryPowder,
      irr: calculated.irr,
      tvpi: calculated.tvpi,
      dpi: calculated.dpi,
      rvpi: calculated.rvpi,
      deploymentPercent: calculated.deploymentPercent,
    }
  })

  // Batch insert all metrics at once
  await client.quarterlyMetric.createMany({
    data: metricsData,
  })

  return metricsData
}

async function generatePortfolioCompany(
  fundId: string,
  stage: string,
  sector: string,
  companyIndex: number,
  tx?: typeof prisma,
) {
  const client = tx || prisma
  const company = await client.portfolioCompany.create({
    data: {
      fundId,
      name: faker.company.name(),
      sector,
      stage,
      ownershipPercent: faker.number.float({
        min: 5,
        max: 25,
        fractionDigits: 2,
      }),
    },
  })

  // Generate investment rounds - prepare for batch insert
  const roundTypes = ['Seed', 'Series A', 'Series B', 'Series C']
  const stageIndex = STAGES.indexOf(stage as (typeof STAGES)[number])
  const roundsToCreate = Math.min(stageIndex + 1, roundTypes.length)

  const roundsData = []
  for (let i = 0; i < roundsToCreate; i++) {
    const roundType = roundTypes[i]
    const baseValuation = 5_000_000 * Math.pow(3, i) // Seed: 5M, A: 15M, B: 45M, etc.
    const valuation = BigInt(
      Math.floor(baseValuation * (0.8 + Math.random() * 0.4)),
    )
    const amount = BigInt(Math.floor(Number(valuation) * 0.2)) // 20% ownership

    roundsData.push({
      companyId: company.id,
      roundType,
      amount,
      valuation,
      date: faker.date.between({
        from: new Date(2017, 0, 1),
        to: new Date(),
      }),
    })
  }

  // Batch insert investment rounds
  if (roundsData.length > 0) {
    await client.investmentRound.createMany({
      data: roundsData,
    })
  }

  // Generate quarterly metrics for company - prepare for batch insert
  const currentYear = new Date().getFullYear()
  const currentQuarter = Math.floor(new Date().getMonth() / 3) + 1
  const startYear = 2020 + (companyIndex % 4) // Stagger start dates

  const companyMetricsData = []
  for (let year = startYear; year <= currentYear; year++) {
    const startQ = year === startYear ? 1 : 1
    const endQ = year === currentYear ? currentQuarter : 4
    for (let q = startQ; q <= endQ; q++) {
      const quartersSinceStart = (year - startYear) * 4 + q - 1

      // ARR growth simulation
      const baseARR = 100_000 * Math.pow(1.15, quartersSinceStart)
      const arr = BigInt(Math.floor(baseARR * (0.8 + Math.random() * 0.4)))

      // QoQ growth decreases over time
      const qoqGrowth = Math.max(0.05, 0.25 - quartersSinceStart * 0.01)

      // Net retention typically 90-120%
      const netRetention = faker.number.float({
        min: 90,
        max: 120,
        fractionDigits: 1,
      })

      // MOIC improves over time
      const moic = 1.0 + quartersSinceStart * 0.1 + Math.random() * 0.5

      // Runway decreases as company matures
      const runwayMonths = Math.max(6, 24 - quartersSinceStart)

      // Burn rate increases with ARR
      const burnRate = BigInt(Math.floor(Number(arr) * 0.15)) // 15% of ARR

      // Risk flag
      const riskFlag =
        runwayMonths < 9 || qoqGrowth < 0.1
          ? 'High'
          : runwayMonths < 12
            ? 'Medium'
            : 'Low'

      companyMetricsData.push({
        companyId: company.id,
        quarter: getQuarterString(year, q),
        year,
        quarterNumber: q,
        arr,
        qoqGrowth,
        netRetention,
        moic,
        runwayMonths,
        burnRate,
        riskFlag,
      })
    }
  }

  // Batch insert company quarterly metrics
  if (companyMetricsData.length > 0) {
    await client.quarterlyMetric.createMany({
      data: companyMetricsData,
    })
  }

  // Generate exit events for some companies (older vintages)
  const fund = await client.fund.findUnique({ where: { id: fundId } })
  if (fund && fund.vintage <= 2020 && Math.random() > 0.7) {
    const exitTypes = ['Acquisition', 'IPO', 'Secondary']
    const exitType = faker.helpers.arrayElement(exitTypes)
    const exitDate = faker.date.between({
      from: new Date(2021, 0, 1),
      to: new Date(),
    })

    const rounds = await client.investmentRound.findMany({
      where: { companyId: company.id },
    })
    const totalInvested = rounds.reduce(
      (sum, round) => sum + Number(round.amount),
      0,
    )
    const exitValuation = BigInt(
      Math.floor(totalInvested * (2 + Math.random() * 3)),
    )
    const proceeds = BigInt(Math.floor(Number(exitValuation) * 0.2)) // 20% ownership
    const moic = Number(proceeds) / totalInvested

    await client.exitEvent.create({
      data: {
        companyId: company.id,
        exitType,
        exitDate,
        exitValuation,
        proceeds,
        moic,
        irr: faker.number.float({ min: 0.15, max: 0.35, fractionDigits: 3 }),
        status: Math.random() > 0.3 ? 'Completed' : 'Pending',
      },
    })
  }

  // Generate documents for company
  const documentsPerCompany = Number.parseInt(
    process.env.SEED_DOCUMENTS_PER_COMPANY || '2',
    10,
  )

  if (documentsPerCompany > 0) {
    // Get company's quarters for matching document quarters
    const companyQuarters = await client.quarterlyMetric.findMany({
      where: { companyId: company.id },
      select: { quarter: true },
      distinct: ['quarter'],
      orderBy: { quarter: 'desc' },
      take: 8, // Use last 8 quarters
    })

    const quarters =
      companyQuarters.length > 0
        ? companyQuarters.map((q) => q.quarter)
        : [getQuarterString(currentYear, currentQuarter)]

    // Use deterministic seed based on companyId for reproducibility
    const companySeed = company.id
      .split('')
      .reduce((acc, char) => acc + char.charCodeAt(0), 0)
    const originalSeed = faker.seed()
    faker.seed(companySeed)

    const categories = [
      'BOARD_DECK',
      'FINANCIAL_STATEMENT',
      'COMPLIANCE',
      'LEGAL',
      'CAP_TABLE',
      'OTHER',
    ] as const

    const statuses = ['REQUESTED', 'UPLOADED', 'NEEDS_REVIEW'] as const

    const mimeTypes = [
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-excel',
      'text/csv',
    ]

    const documentTitles = [
      'Board Deck',
      'Financial Statement',
      'Compliance Certificate',
      'Legal Agreement',
      'Cap Table',
      'Quarterly Report',
      'Annual Report',
      'Audit Report',
    ]

    const documentsData = []
    for (let i = 0; i < documentsPerCompany; i++) {
      const category = faker.helpers.arrayElement(categories)
      const quarter = faker.helpers.arrayElement(quarters)
      const status = faker.helpers.arrayElement(statuses)
      const title = `${quarter} ${faker.helpers.arrayElement(documentTitles)}`
      const fileName = `${title.replace(/\s+/g, '-').toLowerCase()}.${category === 'BOARD_DECK' ? 'pdf' : category === 'FINANCIAL_STATEMENT' ? 'xlsx' : 'docx'}`
      const storageKey = `companies/${company.id}/docs/${fileName}`
      const sizeBytes = BigInt(
        faker.number.int({ min: 1024, max: 5 * 1024 * 1024 }),
      ) // 1KB to 5MB
      const mimeType = faker.helpers.arrayElement(mimeTypes)

      documentsData.push({
        companyId: company.id,
        fundId: fundId,
        title,
        category,
        quarter,
        status,
        storageKey,
        sizeBytes,
        mimeType,
        uploadedBy: null,
      })
    }

    if (documentsData.length > 0) {
      await client.document.createMany({
        data: documentsData,
      })
    }

    // Restore original seed
    faker.seed(originalSeed)
  }

  return company
}

async function seedFund({
  vintage,
  commitments,
}: {
  vintage: number
  commitments: bigint
}) {
  // Note: Removed transaction wrapper due to Supabase connection pooler limitations
  // Create fund first
  const fund = await prisma.fund.create({
    data: {
      name: `Fund ${vintage} - ${faker.company.name()}`,
      vintage,
      commitments,
    },
  })

  // Generate portfolio companies (8-15 per fund)
  const numCompanies = faker.number.int({ min: 8, max: 15 })
  const sectors = faker.helpers.arrayElements(SECTORS, {
    min: 4,
    max: Math.min(6, SECTORS.length),
  })

  // Generate all companies sequentially to avoid connection pooler issues
  for (let i = 0; i < numCompanies; i++) {
    const sector = faker.helpers.arrayElement(sectors)
    const stage = faker.helpers.arrayElement(STAGES)
    await generatePortfolioCompany(fund.id, stage, sector, i)
  }

  // Generate quarterly metrics
  await generateQuarterlyMetrics(fund.id, vintage, commitments)

  return fund
}

async function main() {
  console.log('🌱 Seeding VC fund database...')

  // Clear existing data
  await prisma.exitEvent.deleteMany()
  await prisma.investmentRound.deleteMany()
  await prisma.quarterlyMetric.deleteMany()
  await prisma.portfolioCompany.deleteMany()
  await prisma.fund.deleteMany()
  await prisma.todo.deleteMany()

  // Seed funds based on Carta benchmarks
  // Allow env-based control for local dev vs staging/prod
  const fundCount = Number.parseInt(process.env.SEED_FUND_COUNT || '7', 10)
  const companiesPerFundMin = Number.parseInt(
    process.env.SEED_COMPANIES_PER_FUND_MIN || '8',
    10,
  )
  const companiesPerFundMax = Number.parseInt(
    process.env.SEED_COMPANIES_PER_FUND_MAX || '15',
    10,
  )

  const allFunds = [
    { vintage: 2017, commitments: 150_000_000n },
    { vintage: 2018, commitments: 200_000_000n },
    { vintage: 2019, commitments: 175_000_000n },
    { vintage: 2020, commitments: 250_000_000n },
    { vintage: 2021, commitments: 300_000_000n },
    { vintage: 2022, commitments: 400_000_000n },
    { vintage: 2023, commitments: 500_000_000n },
  ]

  // Limit to requested fund count
  const funds = allFunds.slice(0, fundCount)

  // Note: SEED_COMPANIES_PER_FUND_MIN and SEED_COMPANIES_PER_FUND_MAX env vars
  // are available for future use to control company count per fund

  for (const fundConfig of funds) {
    const fund = await seedFund(fundConfig)
    console.log(
      `✅ Created ${fund.name} (${fund.vintage}) with ${fundConfig.commitments.toLocaleString()} commitments`,
    )
  }

  // Create some example todos
  await prisma.todo.createMany({
    data: [
      { title: 'Review Q2 portfolio performance' },
      { title: 'Prepare LP quarterly report' },
      { title: 'Schedule board meetings' },
    ],
  })

  // Seed market heatmap data
  await seedMarketHeatmap()

  console.log('✅ Seeding complete!')
}

async function seedMarketHeatmap() {
  console.log('🌱 Seeding market heatmap data...')

  // Clear existing heatmap data
  await prisma.marketHeatmapCell.deleteMany()

  const GRID_SIZE = 100
  const SEED_HASH = '2025-market-breadth-v1'

  // Use deterministic seed for reproducible data
  const originalSeed = faker.seed()
  faker.seed(2025)

  // Generate 100×100 matrix with normal distribution clusters
  const cellsData = []

  // Create clusters of activity (simulating market sectors/regions)
  const clusterCount = 8
  const clusters: Array<{
    centerRow: number
    centerCol: number
    intensity: number
  }> = []

  for (let i = 0; i < clusterCount; i++) {
    clusters.push({
      centerRow: faker.number.int({ min: 0, max: GRID_SIZE - 1 }),
      centerCol: faker.number.int({ min: 0, max: GRID_SIZE - 1 }),
      intensity: faker.number.float({ min: 0.3, max: 0.9 }),
    })
  }

  // Generate cells with distance-based intensity from clusters
  for (let row = 0; row < GRID_SIZE; row++) {
    for (let col = 0; col < GRID_SIZE; col++) {
      let value = 0.1 // Base value

      // Calculate influence from each cluster
      for (const cluster of clusters) {
        const distance = Math.sqrt(
          Math.pow(row - cluster.centerRow, 2) +
            Math.pow(col - cluster.centerCol, 2),
        )
        const influence = cluster.intensity * Math.exp(-distance / 20) // Exponential decay
        value = Math.max(value, influence)
      }

      // Add some noise
      const noise = faker.number.float({ min: -0.1, max: 0.1 })
      value = Math.max(0, Math.min(1, value + noise))

      cellsData.push({
        row_index: row,
        col_index: col,
        value,
        seed_hash: SEED_HASH,
      })
    }
  }

  // Batch insert in chunks to avoid memory issues
  const CHUNK_SIZE = 1000
  for (let i = 0; i < cellsData.length; i += CHUNK_SIZE) {
    const chunk = cellsData.slice(i, i + CHUNK_SIZE)
    await prisma.marketHeatmapCell.createMany({
      data: chunk,
    })
  }

  // Restore original seed
  faker.seed(originalSeed)

  console.log(`✅ Created ${cellsData.length} heatmap cells`)
}

main()
  .catch((e) => {
    console.error('❌ Error seeding database:', e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
