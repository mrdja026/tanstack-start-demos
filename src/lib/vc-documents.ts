import { prisma } from '@/db'
import type { DocumentCategory, DocumentStatus } from '@prisma/client'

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

export interface Document {
  id: string
  companyId: string
  fundId: string | null
  title: string
  category: DocumentCategory
  quarter: string
  status: DocumentStatus
  storageKey: string
  sizeBytes: bigint
  mimeType: string
  uploadedBy: string | null
  createdAt: Date
  updatedAt: Date
}

export interface DocumentUploadUrl {
  uploadUrl: string
  storageKey: string
  expiresAt: Date
}

export interface DocumentUpdate {
  id: string
  title?: string
  category?: DocumentCategory
  quarter?: string
  status?: DocumentStatus
}

/**
 * Creates a fake signed upload URL for document uploads.
 * 
 * For now, this generates a deterministic fake URL based on companyId and fileName.
 * In production, this would use Supabase Storage SDK to generate a real signed URL:
 * 
 * ```typescript
 * const { data, error } = await supabase.storage
 *   .from('portfolio-docs')
 *   .createSignedUploadUrl(storageKey, { upsert: false })
 * ```
 * 
 * @param companyId - The portfolio company ID
 * @param fileName - The name of the file to upload
 * @param mimeType - The MIME type of the file
 * @returns A fake signed URL and metadata stub
 */
export async function createDocumentUploadUrl(
  companyId: string,
  fileName: string,
  mimeType: string,
): Promise<DocumentUploadUrl> {
  await delay(300)

  // Validate company exists
  const company = await prisma.portfolioCompany.findUnique({
    where: { id: companyId },
  })

  if (!company) {
    throw new Error(`Company with id ${companyId} not found`)
  }

  // Generate deterministic storage key
  const sanitizedFileName = fileName.replace(/[^a-zA-Z0-9.-]/g, '-')
  const storageKey = `companies/${companyId}/docs/${Date.now()}-${sanitizedFileName}`

  // Generate fake signed URL (deterministic based on storageKey)
  // In production, this would be a real Supabase Storage signed URL
  const fakeUploadUrl = `https://fake-storage.supabase.co/storage/v1/object/sign/portfolio-docs/${storageKey}?token=fake-token-${Buffer.from(storageKey).toString('base64')}`

  // Expires in 1 hour (fake)
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000)

  return {
    uploadUrl: fakeUploadUrl,
    storageKey,
    expiresAt,
  }
}

/**
 * Updates multiple documents with new field values.
 * Only updates fields that are provided in the update objects.
 * 
 * @param updates - Array of document updates with id and optional fields to update
 * @returns Array of updated documents
 */
export async function updateCompanyDocuments(
  updates: DocumentUpdate[],
): Promise<Document[]> {
  await delay(400)

  if (updates.length === 0) {
    throw new Error('At least one document update is required')
  }

  // Validate all document IDs exist
  const documentIds = updates.map((u) => u.id)
  const existingDocuments = await prisma.document.findMany({
    where: { id: { in: documentIds } },
    select: { id: true },
  })

  if (existingDocuments.length !== documentIds.length) {
    const foundIds = new Set(existingDocuments.map((d) => d.id))
    const missingIds = documentIds.filter((id) => !foundIds.has(id))
    throw new Error(`Documents not found: ${missingIds.join(', ')}`)
  }

  // Update each document
  const updatedDocuments: Document[] = []
  for (const update of updates) {
    const { id, ...updateData } = update

    // Filter out undefined values
    const cleanUpdateData = Object.fromEntries(
      Object.entries(updateData).filter(([_, value]) => value !== undefined),
    )

    if (Object.keys(cleanUpdateData).length === 0) {
      // No fields to update, fetch existing document
      const doc = await prisma.document.findUnique({
        where: { id },
      })
      if (doc) {
        updatedDocuments.push(doc as Document)
      }
      continue
    }

    const updated = await prisma.document.update({
      where: { id },
      data: cleanUpdateData,
    })

    updatedDocuments.push(updated as Document)
  }

  return updatedDocuments
}

/**
 * Fetches all documents for a specific company, ordered by creation date (newest first).
 * 
 * @param companyId - The portfolio company ID
 * @returns Array of documents for the company
 */
export async function getCompanyDocuments(
  companyId: string,
): Promise<Document[]> {
  await delay(500)

  // Validate company exists
  const company = await prisma.portfolioCompany.findUnique({
    where: { id: companyId },
    select: { id: true },
  })

  if (!company) {
    throw new Error(`Company with id ${companyId} not found`)
  }

  const documents = await prisma.document.findMany({
    where: { companyId },
    orderBy: { createdAt: 'desc' },
  })

  return documents as Document[]
}

/**
 * Creates a new document record in the database.
 * Used after a file has been uploaded to storage.
 * 
 * @param data - Document data
 * @returns Created document
 */
export async function createDocument(
  data: {
    companyId: string
    fundId?: string | null
    title: string
    category: DocumentCategory
    quarter: string
    status: DocumentStatus
    storageKey: string
    sizeBytes: bigint
    mimeType: string
    uploadedBy?: string | null
  },
): Promise<Document> {
  await delay(300)

  // Validate company exists
  const company = await prisma.portfolioCompany.findUnique({
    where: { id: data.companyId },
    select: { id: true },
  })

  if (!company) {
    throw new Error(`Company with id ${data.companyId} not found`)
  }

  const document = await prisma.document.create({
    data: {
      companyId: data.companyId,
      fundId: data.fundId ?? null,
      title: data.title,
      category: data.category,
      quarter: data.quarter,
      status: data.status,
      storageKey: data.storageKey,
      sizeBytes: data.sizeBytes,
      mimeType: data.mimeType,
      uploadedBy: data.uploadedBy ?? null,
    },
  })

  return document as Document
}

