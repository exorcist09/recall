import { DocumentWorkspace } from '@/features/documents/DocumentWorkspace';

export default async function DocumentPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const { id } = await params;
  const { page } = await searchParams;
  const parsedPage = page ? Number(page) : 1;
  const initialPage = Number.isFinite(parsedPage) && parsedPage >= 1 ? Math.floor(parsedPage) : 1;

  return <DocumentWorkspace documentId={id} initialPage={initialPage} />;
}
