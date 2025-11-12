import React from 'react'
import { useStore } from '@tanstack/react-store'
import { simulatorStore } from '@/lib/financial-simulator-store'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

export type DocumentPanelProps = {
  hoveredCell?: { row: number; col: number; value: number } | null
}

export function DocumentPanel({ hoveredCell }: DocumentPanelProps) {
  const selectedRow = useStore(simulatorStore, (state) => state.selectedRow)

  return (
    <div className="w-96 flex-shrink-0">
      <Card className="h-full">
        <CardHeader>
          <CardTitle>Documents</CardTitle>
          <CardDescription>
            {hoveredCell
              ? `Row ${hoveredCell.row}, Col ${hoveredCell.col}`
              : selectedRow !== null
                ? `Row ${selectedRow} - Document management`
                : 'Select a row to view documents'}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {hoveredCell ? (
            <div className="space-y-4">
              <div className="border rounded-lg p-4 bg-muted/50">
                <p className="text-sm font-medium mb-2">Cell Information</p>
                <div className="space-y-1 text-xs">
                  <p className="text-muted-foreground">
                    <span className="font-medium">Row:</span> {hoveredCell.row}
                  </p>
                  <p className="text-muted-foreground">
                    <span className="font-medium">Column:</span> {hoveredCell.col}
                  </p>
                  <p className="text-muted-foreground">
                    <span className="font-medium">Value:</span> {hoveredCell.value.toFixed(3)}
                  </p>
                </div>
              </div>
            </div>
          ) : selectedRow === null ? (
            <p className="text-sm text-muted-foreground text-center py-8">
              Select a row from the heatmap to view and manage documents
            </p>
          ) : (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">
                Document upload and management functionality will be available here for row{' '}
                {selectedRow}.
              </p>
              <div className="border rounded-lg p-4 bg-muted/50">
                <p className="text-sm font-medium mb-2">Placeholder</p>
                <p className="text-xs text-muted-foreground">
                  This panel matches the VC dashboard document panel style and will be integrated
                  with the document management system in a future update.
                </p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

