import { Await, createFileRoute } from '@tanstack/react-router'
import {
  getFastSnapshot,
  getSectorAllocations,
  getCompanyKPITrends,
  getExitPipeline,
  type FastSnapshot,
  type SectorAllocation,
  type CompanyKPITrend,
  type ExitPipelineItem,
} from '@/lib/vc-analytics'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { useState, useMemo, useRef } from 'react'
import { useVirtualizer } from '@tanstack/react-virtual'
import {
  useReactTable,
  getCoreRowModel,
  getFilteredRowModel,
  getSortedRowModel,
  getPaginationRowModel,
  type ColumnDef,
  type SortingState,
  type ColumnFiltersState,
} from '@tanstack/react-table'
import { ArrowUpDown } from 'lucide-react'

export const Route = createFileRoute('/dashboard/vc')({
  loader: async () => {
    // Fast snapshot - awaited immediately
    const fastSnapshot = await getFastSnapshot()

    // Deferred promises - not awaited
    // These will use cached data from beforeLoad if available, otherwise fetch fresh
    const sectorAllocations = getSectorAllocations()
    const companyKPITrends = getCompanyKPITrends()
    const exitPipeline = getExitPipeline()

    return {
      fastSnapshot,
      sectorAllocations,
      companyKPITrends,
      exitPipeline,
    }
  },
  pendingComponent: () => <DashboardSkeleton />,
  pendingMs: 100,
  component: DashboardComponent,
})

function DashboardSkeleton() {
  return (
    <div className="container mx-auto px-4 py-8 space-y-8">
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <Card key={i}>
            <CardHeader>
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-8 w-32 mt-2" />
            </CardHeader>
          </Card>
        ))}
      </div>
      <Card>
        <CardHeader>
          <Skeleton className="h-6 w-48" />
        </CardHeader>
        <CardContent>
          <Skeleton className="h-64 w-full" />
        </CardContent>
      </Card>
    </div>
  )
}

function DashboardComponent() {
  const { fastSnapshot, sectorAllocations, companyKPITrends, exitPipeline } =
    Route.useLoaderData()

  return (
    <div className="container mx-auto px-4 py-8 space-y-8">
      <div className="space-y-2">
        <h1 className="text-4xl font-bold">VC Fund Dashboard</h1>
        <p className="text-muted-foreground">
          Portfolio performance and analytics
        </p>
      </div>

      {/* Fast-loading KPI Cards */}
      <FastKPICards snapshot={fastSnapshot} />

      {/* Deferred Data Sections */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Await
          promise={sectorAllocations}
          fallback={
            <Card>
              <CardHeader>
                <CardTitle>Sector Allocations</CardTitle>
                <CardDescription>NAV distribution by sector</CardDescription>
              </CardHeader>
              <CardContent>
                <SectorAllocationsSkeleton />
              </CardContent>
            </Card>
          }
        >
          {(allocations) => <SectorAllocationsCard allocations={allocations} />}
        </Await>

        <Await
          promise={exitPipeline}
          fallback={
            <Card>
              <CardHeader>
                <CardTitle>Exit Pipeline</CardTitle>
                <CardDescription>
                  Liquidity events and forecasts
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ExitPipelineSkeleton />
              </CardContent>
            </Card>
          }
        >
          {(exits) => <ExitPipelineCard exits={exits} />}
        </Await>
      </div>

      {/* Company Metrics Table */}
      <Await
        promise={companyKPITrends}
        fallback={
          <Card>
            <CardHeader>
              <CardTitle>Portfolio Companies</CardTitle>
              <CardDescription>Company-level KPIs and trends</CardDescription>
            </CardHeader>
            <CardContent>
              <CompanyTableSkeleton />
            </CardContent>
          </Card>
        }
        errorElement={
          <Card>
            <CardHeader>
              <CardTitle>Portfolio Companies</CardTitle>
              <CardDescription>Error loading companies</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-destructive">
                Failed to load portfolio companies data.
              </p>
            </CardContent>
          </Card>
        }
      >
        {(companies) => {
          console.log(
            'Companies data received:',
            companies?.length || 0,
            companies,
          )
          if (!companies || companies.length === 0) {
            return (
              <Card>
                <CardHeader>
                  <CardTitle>Portfolio Companies</CardTitle>
                  <CardDescription>
                    Company-level KPIs and trends
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <p className="text-muted-foreground">No companies found.</p>
                </CardContent>
              </Card>
            )
          }
          return <CompanyMetricsTable companies={companies} />
        }}
      </Await>
    </div>
  )
}

function FastKPICards({ snapshot }: { snapshot: FastSnapshot }) {
  const formatCurrency = (value: bigint) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(Number(value))
  }

  const formatPercent = (value: number) => {
    return `${value.toFixed(1)}%`
  }

  const kpis = [
    {
      title: 'Net IRR',
      value: formatPercent(snapshot.netIRR),
      description: 'Internal Rate of Return',
      color: snapshot.netIRR > 10 ? 'text-green-600' : 'text-gray-600',
    },
    {
      title: 'TVPI',
      value: snapshot.tvpi.toFixed(2) + '×',
      description: 'Total Value to Paid-In',
      color: snapshot.tvpi > 1.5 ? 'text-green-600' : 'text-gray-600',
    },
    {
      title: 'DPI',
      value: snapshot.dpi.toFixed(2) + '×',
      description: 'Distributions to Paid-In',
      color: snapshot.dpi > 0.5 ? 'text-green-600' : 'text-gray-600',
    },
    {
      title: 'Dry Powder',
      value: formatCurrency(snapshot.dryPowder),
      description: `${formatPercent(snapshot.deploymentPercent)} deployed`,
      color: 'text-blue-600',
    },
  ]

  return (
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
      {kpis.map((kpi) => (
        <Card key={kpi.title}>
          <CardHeader>
            <CardDescription>{kpi.title}</CardDescription>
            <CardTitle className={kpi.color}>{kpi.value}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">{kpi.description}</p>
          </CardContent>
        </Card>
      ))}
    </div>
  )
}

function SectorAllocationsCard({
  allocations,
}: {
  allocations: SectorAllocation[]
}) {
  const totalNAV = allocations.reduce((sum, a) => sum + a.nav, 0n)

  return (
    <Card>
      <CardHeader>
        <CardTitle>Sector Allocations</CardTitle>
        <CardDescription>NAV distribution by sector</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {allocations.map((allocation) => (
          <div key={allocation.sector} className="space-y-2">
            <div className="flex justify-between text-sm">
              <span className="font-medium">{allocation.sector}</span>
              <span className="text-muted-foreground">
                {allocation.percentage.toFixed(1)}% ({allocation.companyCount}{' '}
                companies)
              </span>
            </div>
            <Progress value={allocation.percentage} className="h-2" />
          </div>
        ))}
      </CardContent>
    </Card>
  )
}

function ExitPipelineCard({ exits }: { exits: ExitPipelineItem[] }) {
  const formatCurrency = (value: bigint) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(Number(value))
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Exit Pipeline</CardTitle>
        <CardDescription>Liquidity events and forecasts</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          {exits.slice(0, 5).map((exit) => (
            <div
              key={exit.id}
              className="flex items-center justify-between border-b pb-4 last:border-0"
            >
              <div>
                <p className="font-medium">{exit.companyName}</p>
                <p className="text-sm text-muted-foreground">
                  {exit.exitType} • {exit.exitDate.toLocaleDateString()}
                </p>
              </div>
              <div className="text-right">
                <p className="font-medium">{exit.moic.toFixed(2)}× MOIC</p>
                <Badge
                  variant={
                    exit.status === 'Completed' ? 'default' : 'secondary'
                  }
                >
                  {exit.status}
                </Badge>
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}

function CompanyMetricsTable({ companies }: { companies: CompanyKPITrend[] }) {
  const [sorting, setSorting] = useState<SortingState>([])
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([])
  const [globalFilter, setGlobalFilter] = useState('')

  const formatCurrency = (value: bigint | null) => {
    if (!value) return 'N/A'
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(Number(value))
  }

  const formatPercent = (value: number | null) => {
    if (value === null) return 'N/A'
    return `${value.toFixed(1)}%`
  }

  const columns: ColumnDef<CompanyKPITrend>[] = useMemo(
    () => [
      {
        accessorKey: 'name',
        header: ({ column }) => {
          return (
            <Button
              variant="ghost"
              onClick={() =>
                column.toggleSorting(column.getIsSorted() === 'asc')
              }
              className="h-8 px-2 lg:px-3"
            >
              Company
              <ArrowUpDown className="ml-2 h-4 w-4" />
            </Button>
          )
        },
        cell: ({ row }) => (
          <div className="font-medium">{row.getValue('name')}</div>
        ),
      },
      {
        accessorKey: 'sector',
        header: 'Sector',
        cell: ({ row }) => (
          <Badge variant="outline">{row.getValue('sector')}</Badge>
        ),
        filterFn: (row, id, value) => {
          return value.includes(row.getValue(id))
        },
      },
      {
        accessorKey: 'stage',
        header: ({ column }) => {
          return (
            <Button
              variant="ghost"
              onClick={() =>
                column.toggleSorting(column.getIsSorted() === 'asc')
              }
              className="h-8 px-2 lg:px-3"
            >
              Stage
              <ArrowUpDown className="ml-2 h-4 w-4" />
            </Button>
          )
        },
        filterFn: (row, id, value) => {
          return value.includes(row.getValue(id))
        },
      },
      {
        accessorKey: 'ownershipPercent',
        header: ({ column }) => {
          return (
            <Button
              variant="ghost"
              onClick={() =>
                column.toggleSorting(column.getIsSorted() === 'asc')
              }
              className="h-8 px-2 lg:px-3"
            >
              Ownership
              <ArrowUpDown className="ml-2 h-4 w-4" />
            </Button>
          )
        },
        cell: ({ row }) => {
          return `${row.getValue<number>('ownershipPercent').toFixed(1)}%`
        },
      },
      {
        accessorKey: 'arr',
        header: ({ column }) => {
          return (
            <Button
              variant="ghost"
              onClick={() =>
                column.toggleSorting(column.getIsSorted() === 'asc')
              }
              className="h-8 px-2 lg:px-3"
            >
              ARR
              <ArrowUpDown className="ml-2 h-4 w-4" />
            </Button>
          )
        },
        cell: ({ row }) => formatCurrency(row.getValue<bigint | null>('arr')),
      },
      {
        accessorKey: 'qoqGrowth',
        header: ({ column }) => {
          return (
            <Button
              variant="ghost"
              onClick={() =>
                column.toggleSorting(column.getIsSorted() === 'asc')
              }
              className="h-8 px-2 lg:px-3"
            >
              QoQ Growth
              <ArrowUpDown className="ml-2 h-4 w-4" />
            </Button>
          )
        },
        cell: ({ row }) =>
          formatPercent(row.getValue<number | null>('qoqGrowth')),
      },
      {
        accessorKey: 'netRetention',
        header: ({ column }) => {
          return (
            <Button
              variant="ghost"
              onClick={() =>
                column.toggleSorting(column.getIsSorted() === 'asc')
              }
              className="h-8 px-2 lg:px-3"
            >
              Net Retention
              <ArrowUpDown className="ml-2 h-4 w-4" />
            </Button>
          )
        },
        cell: ({ row }) =>
          formatPercent(row.getValue<number | null>('netRetention')),
      },
      {
        accessorKey: 'moic',
        header: ({ column }) => {
          return (
            <Button
              variant="ghost"
              onClick={() =>
                column.toggleSorting(column.getIsSorted() === 'asc')
              }
              className="h-8 px-2 lg:px-3"
            >
              MOIC
              <ArrowUpDown className="ml-2 h-4 w-4" />
            </Button>
          )
        },
        cell: ({ row }) => {
          const moic = row.getValue<number | null>('moic')
          return moic ? `${moic.toFixed(2)}×` : 'N/A'
        },
      },
      {
        accessorKey: 'runwayMonths',
        header: ({ column }) => {
          return (
            <Button
              variant="ghost"
              onClick={() =>
                column.toggleSorting(column.getIsSorted() === 'asc')
              }
              className="h-8 px-2 lg:px-3"
            >
              Runway
              <ArrowUpDown className="ml-2 h-4 w-4" />
            </Button>
          )
        },
        cell: ({ row }) => {
          const runway = row.getValue<number | null>('runwayMonths')
          return runway ? `${runway} months` : 'N/A'
        },
      },
      {
        accessorKey: 'riskFlag',
        header: 'Risk',
        cell: ({ row }) => {
          const risk = row.getValue<string | null>('riskFlag')
          if (!risk) return 'N/A'
          return (
            <Badge
              variant={
                risk === 'High'
                  ? 'destructive'
                  : risk === 'Medium'
                    ? 'default'
                    : 'secondary'
              }
            >
              {risk}
            </Badge>
          )
        },
        filterFn: (row, id, value) => {
          return value.includes(row.getValue(id))
        },
      },
    ],
    [],
  )

  const table = useReactTable({
    data: companies,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
    onSortingChange: setSorting,
    onColumnFiltersChange: setColumnFilters,
    onGlobalFilterChange: setGlobalFilter,
    globalFilterFn: (row, columnId, filterValue) => {
      const search = filterValue.toLowerCase()
      const name = row.getValue<string>('name').toLowerCase()
      const sector = row.getValue<string>('sector').toLowerCase()
      return name.includes(search) || sector.includes(search)
    },
    state: {
      sorting,
      columnFilters,
      globalFilter,
    },
  })

  // Virtualization setup
  const tableContainerRef = useRef<HTMLDivElement>(null)
  const { rows } = table.getRowModel()

  const rowVirtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => tableContainerRef.current,
    estimateSize: () => 53, // Estimated row height in pixels
    overscan: 10, // Render 10 extra rows outside viewport
  })

  const sectors = Array.from(new Set(companies.map((c) => c.sector))).sort()
  const stages = Array.from(new Set(companies.map((c) => c.stage))).sort()
  const riskFlags = Array.from(
    new Set(companies.map((c) => c.riskFlag).filter(Boolean)),
  ).sort() as string[]

  return (
    <Card>
      <CardHeader>
        <CardTitle>Portfolio Companies</CardTitle>
        <CardDescription>Company-level KPIs and trends</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          <div className="flex flex-wrap gap-4">
            <Input
              placeholder="Search companies..."
              value={globalFilter ?? ''}
              onChange={(e) => setGlobalFilter(e.target.value)}
              className="max-w-sm"
            />
            <select
              value={
                (
                  table.getColumn('sector')?.getFilterValue() as
                    | string[]
                    | undefined
                )?.join(',') || 'all'
              }
              onChange={(e) => {
                const value = e.target.value
                table
                  .getColumn('sector')
                  ?.setFilterValue(value === 'all' ? undefined : [value])
              }}
              className="rounded-md border border-input bg-background px-3 py-2 text-sm"
            >
              <option value="all">All Sectors</option>
              {sectors.map((sector) => (
                <option key={sector} value={sector}>
                  {sector}
                </option>
              ))}
            </select>
            <select
              value={
                (
                  table.getColumn('stage')?.getFilterValue() as
                    | string[]
                    | undefined
                )?.join(',') || 'all'
              }
              onChange={(e) => {
                const value = e.target.value
                table
                  .getColumn('stage')
                  ?.setFilterValue(value === 'all' ? undefined : [value])
              }}
              className="rounded-md border border-input bg-background px-3 py-2 text-sm"
            >
              <option value="all">All Stages</option>
              {stages.map((stage) => (
                <option key={stage} value={stage}>
                  {stage}
                </option>
              ))}
            </select>
            <select
              value={
                (
                  table.getColumn('riskFlag')?.getFilterValue() as
                    | string[]
                    | undefined
                )?.join(',') || 'all'
              }
              onChange={(e) => {
                const value = e.target.value
                table
                  .getColumn('riskFlag')
                  ?.setFilterValue(value === 'all' ? undefined : [value])
              }}
              className="rounded-md border border-input bg-background px-3 py-2 text-sm"
            >
              <option value="all">All Risk Levels</option>
              {riskFlags.map((risk) => (
                <option key={risk} value={risk}>
                  {risk}
                </option>
              ))}
            </select>
          </div>

          <div className="rounded-md border">
            <div
              ref={tableContainerRef}
              className="h-[600px] overflow-auto"
              style={{ contain: 'strict' }}
            >
              <Table>
                <TableHeader className="sticky top-0 z-10 bg-background">
                  {table.getHeaderGroups().map((headerGroup) => (
                    <TableRow key={headerGroup.id}>
                      {headerGroup.headers.map((header) => (
                        <TableHead key={header.id}>
                          {header.isPlaceholder
                            ? null
                            : header.column.getCanSort()
                              ? header.column.columnDef.header
                              : header.column.columnDef.header}
                        </TableHead>
                      ))}
                    </TableRow>
                  ))}
                </TableHeader>
                <TableBody
                  style={{
                    height: `${rowVirtualizer.getTotalSize()}px`,
                    position: 'relative',
                  }}
                >
                  {rows.length > 0 ? (
                    (() => {
                      const virtualItems = rowVirtualizer.getVirtualItems()
                      if (virtualItems.length === 0) {
                        // Fallback if virtualizer hasn't initialized yet
                        return rows.slice(0, 20).map((row) => (
                          <TableRow
                            key={row.id}
                            data-state={row.getIsSelected() && 'selected'}
                          >
                            {row.getVisibleCells().map((cell) => (
                              <TableCell key={cell.id}>
                                {cell.column.columnDef.cell
                                  ? cell.column.columnDef.cell(
                                      cell.getContext(),
                                    )
                                  : cell.getValue()}
                              </TableCell>
                            ))}
                          </TableRow>
                        ))
                      }
                      return virtualItems.map((virtualRow) => {
                        const row = rows[virtualRow.index]
                        if (!row) return null
                        return (
                          <TableRow
                            key={row.id}
                            data-state={row.getIsSelected() && 'selected'}
                            style={{
                              position: 'absolute',
                              top: 0,
                              left: 0,
                              width: '100%',
                              height: `${virtualRow.size}px`,
                              transform: `translateY(${virtualRow.start}px)`,
                            }}
                          >
                            {row.getVisibleCells().map((cell) => (
                              <TableCell key={cell.id}>
                                {cell.column.columnDef.cell
                                  ? cell.column.columnDef.cell(
                                      cell.getContext(),
                                    )
                                  : cell.getValue()}
                              </TableCell>
                            ))}
                          </TableRow>
                        )
                      })
                    })()
                  ) : (
                    <TableRow>
                      <TableCell
                        colSpan={columns.length}
                        className="h-24 text-center"
                      >
                        No results.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </div>

          <div className="text-sm text-muted-foreground">
            Showing {rows.length} of {companies.length} companies
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

function SectorAllocationsSkeleton() {
  return (
    <div className="space-y-4">
      {[1, 2, 3, 4, 5].map((i) => (
        <div key={i} className="space-y-2">
          <div className="flex justify-between">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-4 w-32" />
          </div>
          <Skeleton className="h-2 w-full" />
        </div>
      ))}
    </div>
  )
}

function ExitPipelineSkeleton() {
  return (
    <div className="space-y-4">
      {[1, 2, 3, 4, 5].map((i) => (
        <div
          key={i}
          className="flex items-center justify-between border-b pb-4"
        >
          <div className="space-y-2">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-3 w-24" />
          </div>
          <Skeleton className="h-6 w-16" />
        </div>
      ))}
    </div>
  )
}

function CompanyTableSkeleton() {
  return (
    <div className="space-y-4">
      <div className="flex gap-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-10 w-32" />
      </div>
      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => (
                <TableHead key={i}>
                  <Skeleton className="h-4 w-20" />
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {[1, 2, 3, 4, 5].map((i) => (
              <TableRow key={i}>
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((j) => (
                  <TableCell key={j}>
                    <Skeleton className="h-4 w-16" />
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}
