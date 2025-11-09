import { Await, createFileRoute, useRouter } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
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
  createDocumentUploadUrl,
  updateCompanyDocuments,
  getCompanyDocuments,
  createDocument,
  type Document,
  type DocumentUpdate,
} from '@/lib/vc-documents'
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
import { useState, useMemo, useRef, useCallback, useEffect } from 'react'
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

// Server functions for document operations
const getDocumentsForCompany = createServerFn({
  method: 'POST',
})
  .inputValidator((data: { companyId: string }) => {
    if (!data.companyId) {
      throw new Error('companyId is required')
    }
    return data
  })
  .handler(async ({ data }) => {
    return await getCompanyDocuments(data.companyId)
  })

const createUploadUrl = createServerFn({
  method: 'POST',
})
  .inputValidator((data: { companyId: string; fileName: string; mimeType: string }) => {
    if (!data.companyId || !data.fileName || !data.mimeType) {
      throw new Error('companyId, fileName, and mimeType are required')
    }
    return data
  })
  .handler(async ({ data }) => {
    return await createDocumentUploadUrl(data.companyId, data.fileName, data.mimeType)
  })

const updateDocuments = createServerFn({
  method: 'POST',
})
  .inputValidator((data: { updates: DocumentUpdate[] }) => {
    if (!data.updates || data.updates.length === 0) {
      throw new Error('At least one document update is required')
    }
    return data
  })
  .handler(async ({ data }) => {
    return await updateCompanyDocuments(data.updates)
  })

const createDocumentRecord = createServerFn({
  method: 'POST',
})
  .inputValidator(
    (data: {
      companyId: string
      title: string
      category: string
      quarter: string
      status: string
      storageKey: string
      sizeBytes: bigint
      mimeType: string
    }) => {
      if (!data.companyId || !data.title || !data.storageKey) {
        throw new Error('companyId, title, and storageKey are required')
      }
      return data
    },
  )
  .handler(async ({ data }) => {
    return await createDocument({
      companyId: data.companyId,
      title: data.title,
      category: data.category as Document['category'],
      quarter: data.quarter,
      status: data.status as Document['status'],
      storageKey: data.storageKey,
      sizeBytes: data.sizeBytes,
      mimeType: data.mimeType,
    })
  })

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
  const [selectedCompanyId, setSelectedCompanyId] = useState<string | null>(null)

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

      {/* Company Metrics Table with Side Panel */}
      <div className="flex gap-6">
        <div className="flex-1">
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
              return (
                <CompanyMetricsTable
                  companies={companies}
                  selectedCompanyId={selectedCompanyId}
                  onSelectCompany={setSelectedCompanyId}
                />
              )
        }}
      </Await>
        </div>

        {/* Fixed Side Panel */}
        <DocumentsPanel companyId={selectedCompanyId} />
      </div>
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

function DocumentsPanel({ companyId }: { companyId: string | null }) {
  const router = useRouter()
  const [documents, setDocuments] = useState<Document[]>([])
  const [selectedDocumentIds, setSelectedDocumentIds] = useState<Set<string>>(
    new Set(),
  )
  const [searchQuery, setSearchQuery] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [isUploading, setIsUploading] = useState(false)
  const [isUpdating, setIsUpdating] = useState(false)
  const [editingDocuments, setEditingDocuments] = useState<Document[]>([])
  const [showEditForm, setShowEditForm] = useState(false)

  // Fetch documents when companyId changes
  useEffect(() => {
    if (!companyId) {
      setDocuments([])
      return
    }

    setIsLoading(true)
    getDocumentsForCompany({ data: { companyId } })
      .then((docs) => {
        setDocuments(docs)
        setIsLoading(false)
      })
      .catch((error) => {
        console.error('Failed to load documents:', error)
        setIsLoading(false)
      })
  }, [companyId])

  const filteredDocuments = useMemo(() => {
    if (!searchQuery) return documents
    const query = searchQuery.toLowerCase()
    return documents.filter((doc) =>
      doc.title.toLowerCase().includes(query),
    )
  }, [documents, searchQuery])

  const handleToggleSelect = useCallback((documentId: string) => {
    setSelectedDocumentIds((prev) => {
      const next = new Set(prev)
      if (next.has(documentId)) {
        next.delete(documentId)
      } else {
        next.add(documentId)
      }
      return next
    })
  }, [])

  const handleSelectAll = useCallback(() => {
    if (selectedDocumentIds.size === filteredDocuments.length) {
      setSelectedDocumentIds(new Set())
    } else {
      setSelectedDocumentIds(new Set(filteredDocuments.map((d) => d.id)))
    }
  }, [filteredDocuments, selectedDocumentIds.size])

  const handleUpload = useCallback(async () => {
    if (!companyId) return

    setIsUploading(true)
    try {
      const fileName = `Document-${Date.now()}.pdf`
      const mimeType = 'application/pdf'
      const uploadResult = await createUploadUrl({
        data: { companyId, fileName, mimeType },
      })

      // Simulate upload completion and create document record
      // In production, this would upload to the signed URL first
      const newDocument = await createDocumentRecord({
        data: {
          companyId,
          title: fileName.replace('.pdf', ''),
          category: 'OTHER',
          quarter: '2025-Q2',
          status: 'UPLOADED',
          storageKey: uploadResult.storageKey,
          sizeBytes: BigInt(1024 * 1024), // 1MB fake size
          mimeType,
        },
      })

      setDocuments((prev) => [newDocument, ...prev])
      setIsUploading(false)
      router.invalidate()
    } catch (error) {
      console.error('Failed to upload document:', error)
      setIsUploading(false)
    }
  }, [companyId, router])

  const handleUpdateClick = useCallback(() => {
    const selectedDocs = documents.filter((d) =>
      selectedDocumentIds.has(d.id),
    )
    setEditingDocuments(selectedDocs)
    setShowEditForm(true)
  }, [documents, selectedDocumentIds])

  const handleSaveUpdates = useCallback(async () => {
    if (editingDocuments.length === 0) return

    setIsUpdating(true)
    try {
      const updates: DocumentUpdate[] = editingDocuments.map((doc) => ({
        id: doc.id,
        title: doc.title,
        category: doc.category,
        quarter: doc.quarter,
        status: doc.status,
      }))

      const updated = await updateDocuments({ data: { updates } })
      
      // Update local state
      setDocuments((prev) =>
        prev.map((doc) => {
          const updatedDoc = updated.find((u) => u.id === doc.id)
          return updatedDoc || doc
        }),
      )

      setSelectedDocumentIds(new Set())
      setShowEditForm(false)
      setEditingDocuments([])
      setIsUpdating(false)
      router.invalidate()
    } catch (error) {
      console.error('Failed to update documents:', error)
      setIsUpdating(false)
    }
  }, [editingDocuments, router])

  const getStatusBadgeVariant = (status: string) => {
    switch (status) {
      case 'UPLOADED':
        return 'default'
      case 'REQUESTED':
        return 'secondary'
      case 'NEEDS_REVIEW':
        return 'destructive'
      default:
        return 'outline'
    }
  }

  const getCategoryBadgeVariant = (category: string) => {
    switch (category) {
      case 'BOARD_DECK':
        return 'default'
      case 'FINANCIAL_STATEMENT':
        return 'secondary'
      case 'COMPLIANCE':
        return 'outline'
      default:
        return 'outline'
    }
  }

  return (
    <div className="w-96 flex-shrink-0">
      <Card className="h-full">
        <CardHeader>
          <CardTitle>Documents</CardTitle>
          <CardDescription>
            {companyId
              ? 'Manage company documents'
              : 'Select a company to view documents'}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {!companyId ? (
            <p className="text-sm text-muted-foreground text-center py-8">
              Select a company from the table to view and manage documents
            </p>
          ) : (
            <>
              {/* Search and Actions */}
              <div className="space-y-2">
                <Input
                  placeholder="Search documents..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
                <div className="flex gap-2">
                  <Button
                    onClick={handleUpload}
                    disabled={isUploading}
                    size="sm"
                    className="flex-1"
                  >
                    {isUploading ? 'Uploading...' : 'Upload Document'}
                  </Button>
                  <Button
                    onClick={handleUpdateClick}
                    disabled={
                      selectedDocumentIds.size === 0 || isUpdating
                    }
                    size="sm"
                    variant="outline"
                    className="flex-1"
                  >
                    Update ({selectedDocumentIds.size})
                  </Button>
                </div>
              </div>

              {/* Document List */}
              {isLoading ? (
                <div className="space-y-2">
                  {[1, 2, 3].map((i) => (
                    <Skeleton key={i} className="h-20 w-full" />
                  ))}
                </div>
              ) : filteredDocuments.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-8">
                  {searchQuery
                    ? 'No documents match your search'
                    : 'No documents found'}
                </p>
              ) : (
                <div className="space-y-2 max-h-[600px] overflow-y-auto">
                  {/* Select All */}
                  <div className="flex items-center gap-2 pb-2 border-b">
                    <input
                      type="checkbox"
                      checked={
                        filteredDocuments.length > 0 &&
                        selectedDocumentIds.size === filteredDocuments.length
                      }
                      onChange={handleSelectAll}
                      className="rounded border-gray-300"
                    />
                    <span className="text-sm text-muted-foreground">
                      Select all
                    </span>
                  </div>

                  {/* Documents */}
                  {filteredDocuments.map((doc) => (
                    <div
                      key={doc.id}
                      className="border rounded-lg p-3 space-y-2 hover:bg-muted/50 transition-colors"
                    >
                      <div className="flex items-start gap-2">
                        <input
                          type="checkbox"
                          checked={selectedDocumentIds.has(doc.id)}
                          onChange={() => handleToggleSelect(doc.id)}
                          className="mt-1 rounded border-gray-300"
                        />
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-sm truncate">
                            {doc.title}
                          </p>
                          <div className="flex flex-wrap gap-1 mt-1">
                            <Badge
                              variant={getCategoryBadgeVariant(doc.category)}
                              className="text-xs"
                            >
                              {doc.category.replace('_', ' ')}
                            </Badge>
                            <Badge
                              variant={getStatusBadgeVariant(doc.status)}
                              className="text-xs"
                            >
                              {doc.status.replace('_', ' ')}
                            </Badge>
                            <span className="text-xs text-muted-foreground">
                              {doc.quarter}
                            </span>
                          </div>
                          <p className="text-xs text-muted-foreground mt-1">
                            {(Number(doc.sizeBytes) / 1024).toFixed(0)} KB
                          </p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Edit Form Modal */}
              {showEditForm && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
                  <Card className="w-full max-w-md">
                    <CardHeader>
                      <CardTitle>Edit Documents</CardTitle>
                      <CardDescription>
                        Update {editingDocuments.length} document
                        {editingDocuments.length > 1 ? 's' : ''}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      {editingDocuments.map((doc) => (
                        <div key={doc.id} className="space-y-2 border p-3 rounded">
                          <p className="font-medium text-sm">{doc.title}</p>
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="text-xs text-muted-foreground">
                                Title
                              </label>
                              <Input
                                value={doc.title}
                                onChange={(e) => {
                                  setEditingDocuments((prev) =>
                                    prev.map((d) =>
                                      d.id === doc.id
                                        ? { ...d, title: e.target.value }
                                        : d,
                                    ),
                                  )
                                }}
                                size="sm"
                              />
                            </div>
                            <div>
                              <label className="text-xs text-muted-foreground">
                                Category
                              </label>
                              <select
                                value={doc.category}
                                onChange={(e) => {
                                  setEditingDocuments((prev) =>
                                    prev.map((d) =>
                                      d.id === doc.id
                                        ? {
                                            ...d,
                                            category: e.target
                                              .value as Document['category'],
                                          }
                                        : d,
                                    ),
                                  )
                                }}
                                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                              >
                                <option value="BOARD_DECK">Board Deck</option>
                                <option value="FINANCIAL_STATEMENT">
                                  Financial Statement
                                </option>
                                <option value="COMPLIANCE">Compliance</option>
                                <option value="LEGAL">Legal</option>
                                <option value="CAP_TABLE">Cap Table</option>
                                <option value="OTHER">Other</option>
                              </select>
                            </div>
                            <div>
                              <label className="text-xs text-muted-foreground">
                                Quarter
                              </label>
                              <Input
                                value={doc.quarter}
                                onChange={(e) => {
                                  setEditingDocuments((prev) =>
                                    prev.map((d) =>
                                      d.id === doc.id
                                        ? { ...d, quarter: e.target.value }
                                        : d,
                                    ),
                                  )
                                }}
                                placeholder="2025-Q2"
                                size="sm"
                              />
                            </div>
                            <div>
                              <label className="text-xs text-muted-foreground">
                                Status
                              </label>
                              <select
                                value={doc.status}
                                onChange={(e) => {
                                  setEditingDocuments((prev) =>
                                    prev.map((d) =>
                                      d.id === doc.id
                                        ? {
                                            ...d,
                                            status: e.target
                                              .value as Document['status'],
                                          }
                                        : d,
                                    ),
                                  )
                                }}
                                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                              >
                                <option value="REQUESTED">Requested</option>
                                <option value="UPLOADED">Uploaded</option>
                                <option value="NEEDS_REVIEW">
                                  Needs Review
                                </option>
                              </select>
                            </div>
                          </div>
                        </div>
                      ))}
                      <div className="flex gap-2 pt-2">
                        <Button
                          onClick={handleSaveUpdates}
                          disabled={isUpdating}
                          className="flex-1"
                        >
                          {isUpdating ? 'Saving...' : 'Save Changes'}
                        </Button>
                        <Button
                          onClick={() => {
                            setShowEditForm(false)
                            setEditingDocuments([])
                          }}
                          variant="outline"
                          disabled={isUpdating}
                        >
                          Cancel
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

function CompanyMetricsTable({
  companies,
  selectedCompanyId,
  onSelectCompany,
}: {
  companies: CompanyKPITrend[]
  selectedCompanyId: string | null
  onSelectCompany: (companyId: string | null) => void
}) {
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
        size: 200,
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
        size: 120,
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
        size: 100,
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
        size: 110,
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
        size: 140,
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
        size: 120,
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
        size: 130,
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
        size: 100,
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
        size: 110,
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
        size: 100,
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
    defaultColumn: {
      size: 150,
      minSize: 100,
      maxSize: 500,
    },
    columnResizeMode: 'onChange',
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
              <div className="relative w-full overflow-x-auto">
                <table
                  style={{ tableLayout: 'fixed', width: '100%' }}
                  className="w-full caption-bottom text-sm"
                >
                  <TableHeader className="sticky top-0 z-10 bg-background">
                    {table.getHeaderGroups().map((headerGroup) => (
                      <TableRow key={headerGroup.id}>
                        {headerGroup.headers.map((header) => {
                          const headerWidth = header.getSize()
                          return (
                            <TableHead
                              key={header.id}
                              style={{
                                width: `${headerWidth}px`,
                                minWidth: `${headerWidth}px`,
                                maxWidth: `${headerWidth}px`,
                              }}
                            >
                              {header.isPlaceholder
                                ? null
                                : header.column.getCanSort()
                                  ? header.column.columnDef.header
                                  : header.column.columnDef.header}
                            </TableHead>
                          )
                        })}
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
                          return rows.slice(0, 20).map((row) => {
                            const company = row.original
                            const isSelected = selectedCompanyId === company.id
                            return (
                            <TableRow
                              key={row.id}
                                data-state={isSelected && 'selected'}
                                onClick={() => onSelectCompany(company.id)}
                                className={`cursor-pointer hover:bg-muted/50 ${
                                  isSelected ? 'bg-muted' : ''
                                }`}
                            >
                              {row.getVisibleCells().map((cell) => {
                                const headerWidth = cell.column.getSize()
                                return (
                                  <TableCell
                                    key={cell.id}
                                    style={{
                                      width: `${headerWidth}px`,
                                      minWidth: `${headerWidth}px`,
                                      maxWidth: `${headerWidth}px`,
                                    }}
                                  >
                                    {cell.column.columnDef.cell
                                      ? cell.column.columnDef.cell(
                                          cell.getContext(),
                                        )
                                      : cell.getValue()}
                                  </TableCell>
                                )
                              })}
                            </TableRow>
                            )
                          })
                        }
                        return virtualItems.map((virtualRow) => {
                          const row = rows[virtualRow.index]
                          if (!row) return null
                          const company = row.original
                          const isSelected = selectedCompanyId === company.id
                          return (
                            <TableRow
                              key={row.id}
                              data-state={isSelected && 'selected'}
                              onClick={() => onSelectCompany(company.id)}
                              className={`cursor-pointer hover:bg-muted/50 ${
                                isSelected ? 'bg-muted' : ''
                              }`}
                              style={{
                                position: 'absolute',
                                top: 0,
                                left: 0,
                                width: '100%',
                                height: `${virtualRow.size}px`,
                                transform: `translateY(${virtualRow.start}px)`,
                                display: 'table-row',
                              }}
                            >
                              {row.getVisibleCells().map((cell) => {
                                const headerWidth = cell.column.getSize()
                                return (
                                  <TableCell
                                    key={cell.id}
                                    style={{
                                      width: `${headerWidth}px`,
                                      minWidth: `${headerWidth}px`,
                                      maxWidth: `${headerWidth}px`,
                                    }}
                                  >
                                    {cell.column.columnDef.cell
                                      ? cell.column.columnDef.cell(
                                          cell.getContext(),
                                        )
                                      : cell.getValue()}
                                  </TableCell>
                                )
                              })}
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
                </table>
              </div>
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
