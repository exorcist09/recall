'use client';

import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useDashboardStats } from '@/hooks/useSearch';
import { DocumentList } from '../documents/DocumentList';

export function DashboardOverview({ onUploadClick }: { onUploadClick: () => void }) {
  const { data: stats, isLoading } = useDashboardStats();

  if (isLoading || !stats) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24 w-full" />
          ))}
        </div>
        <Skeleton className="h-56 w-full" />
      </div>
    );
  }

  const metrics = [
    { label: 'Total PDFs', value: stats.totalDocuments },
    { label: 'Indexed', value: stats.completedDocuments },
    { label: 'Pages Extracted', value: stats.totalPages },
    { label: 'Bookmarks', value: stats.totalBookmarks },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {metrics.map((m) => (
          <Card key={m.label}>
            <CardContent>
              <p className="text-xs font-medium text-muted">{m.label}</p>
              <p className="mt-1 text-2xl font-semibold tracking-tight text-ink">{m.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="space-y-3">
        <h2 className="text-sm font-semibold text-ink">Recent documents</h2>
        <DocumentList
          documents={stats.recentDocuments}
          isLoading={false}
          onUploadClick={onUploadClick}
        />
      </div>
    </div>
  );
}
