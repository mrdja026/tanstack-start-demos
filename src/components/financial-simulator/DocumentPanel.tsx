import React from 'react'
import { useStore } from '@tanstack/react-store'
import { simulatorStore } from '@/lib/financial-simulator-store'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

export type DocumentPanelProps = {
  hoveredCell?: { row: number; col: number; value: number } | null
  clickedCell?: { row: number; col: number; value: number } | null
}

export function DocumentPanel({
  hoveredCell,
  clickedCell,
}: DocumentPanelProps) {
  const selectedRow = useStore(simulatorStore, (state) => state.selectedRow)

  // Prioritize clicked cell over hovered cell
  const displayCell = clickedCell || hoveredCell

  return (
    <div className="w-96 flex-shrink-0">
      <Card className="h-full">
        <CardHeader>
          <CardTitle>Documents</CardTitle>
          <CardDescription>
            {displayCell
              ? `Row ${displayCell.row}, Col ${displayCell.col}`
              : selectedRow !== null
                ? `Row ${selectedRow} - Document management`
                : 'Select a row from the heatmap to view and manage documents'}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {displayCell ? (
            <div className="space-y-4">
              <div className="border rounded-lg p-4 bg-muted/50">
                <p className="text-sm font-medium mb-2">
                  {clickedCell ? 'Clicked Cell Information' : 'Hovered Cell Information'}
                </p>
                <div className="space-y-1 text-xs">
                  <p className="text-muted-foreground">
                    <span className="font-medium">Row:</span> {displayCell.row}
                  </p>
                  <p className="text-muted-foreground">
                    <span className="font-medium">Column:</span> {displayCell.col}
                  </p>
                  <p className="text-muted-foreground">
                    <span className="font-medium">Value:</span>{' '}
                    {displayCell.value.toFixed(3)}
                  </p>
                </div>
              </div>
              {clickedCell && (
                <div className="space-y-2">
                  <p className="text-sm text-muted-foreground">
                    Document upload and management functionality will be available here for this
                    cell.
                  </p>
                  <div className="border rounded-lg p-4 bg-muted/50">
                    <p className="text-sm font-medium mb-2">Placeholder</p>
                    <p className="text-xs text-muted-foreground">
                      This panel matches the VC dashboard document panel style and will be
                      integrated with the document management system in a future update.
                    </p>
                  </div>
                </div>
              )}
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

