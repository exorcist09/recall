'use client';

import {
  Bookmark,
  BookOpen,
  CircleUserRound,
  FolderPlus,
  Folders,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  MessageSquare,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { RecallLogo } from '@/components/RecallLogo';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useCurrentUser, useLogout } from '@/hooks/useAuth';
import { useBookmarks, useDeleteBookmark } from '@/hooks/useBookmarks';
import { useDocuments } from '@/hooks/useDocuments';
import { useCreateFolder, useDeleteFolder, useFolders } from '@/hooks/useFolders';
import { useWorkspaceStore, type WorkspaceTab } from '@/stores/useWorkspaceStore';
import { AiAssistantPanel } from '../ai/AiAssistantPanel';
import { DashboardOverview } from '../dashboard/DashboardOverview';
import { DocumentList } from '../documents/DocumentList';
import { UploadDialog } from '../documents/UploadDialog';
import { SearchPanel } from '../search/SearchPanel';

const NAV_ITEMS: Array<{ id: WorkspaceTab; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'dashboard', label: 'Overview', icon: LayoutDashboard },
  { id: 'search', label: 'Search', icon: Search },
  { id: 'assistant', label: 'AI Assistant', icon: MessageSquare },
  { id: 'bookmarks', label: 'Bookmarks', icon: Bookmark },
];

export function WorkspaceShell() {
  const router = useRouter();
  const { data: user, isLoading: userLoading } = useCurrentUser();
  const logout = useLogout();
  const {
    activeTab,
    setActiveTab,
    selectedFolderId,
    setSelectedFolderId,
    uploadModalOpen,
    setUploadModalOpen,
    mobileNavOpen,
    setMobileNavOpen,
  } = useWorkspaceStore();

  const folders = useFolders();
  const createFolder = useCreateFolder();
  const deleteFolder = useDeleteFolder();
  const documents = useDocuments({ folderId: selectedFolderId });
  const bookmarks = useBookmarks();
  const deleteBookmark = useDeleteBookmark();

  const [newFolderName, setNewFolderName] = useState('');
  const [signOutModalOpen, setSignOutModalOpen] = useState(false);

  if (userLoading) {
    return (
      <div
        className="flex min-h-screen bg-canvas"
        role="status"
        aria-busy="true"
        aria-label="Loading workspace"
      >
        <aside className="hidden w-64 shrink-0 flex-col justify-between border-r border-border bg-surface p-4 md:flex">
          <div className="space-y-6">
            <Skeleton className="h-9 w-32 rounded-lg" />
            <div className="space-y-2">
              <Skeleton className="h-9 w-full rounded-md" />
              <Skeleton className="h-9 w-full rounded-md" />
              <Skeleton className="h-9 w-full rounded-md" />
              <Skeleton className="h-9 w-full rounded-md" />
            </div>
            <div className="space-y-2 border-t border-border pt-4">
              <Skeleton className="h-4 w-20" />
              <Skeleton className="h-7 w-full rounded-md" />
              <Skeleton className="h-7 w-full rounded-md" />
              <Skeleton className="h-8 w-full rounded-md" />
            </div>
          </div>
          <div className="space-y-2.5 border-t border-border pt-3">
            <Skeleton className="h-12 w-full rounded-md" />
            <Skeleton className="h-8 w-full rounded-md" />
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex items-center justify-between border-b border-border bg-surface px-4 py-3 sm:px-6">
            <Skeleton className="h-5 w-28" />
            <Skeleton className="h-8 w-28 rounded-md" />
          </header>
          <main className="flex-1 space-y-6 p-4 sm:p-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Skeleton className="h-24 rounded-lg" />
              <Skeleton className="h-24 rounded-lg" />
              <Skeleton className="h-24 rounded-lg" />
              <Skeleton className="h-24 rounded-lg" />
            </div>
            <Skeleton className="h-64 w-full rounded-lg" />
          </main>
        </div>
      </div>
    );
  }

  if (!user) {
    router.replace('/login');
    return null;
  }

  const handleCreateFolder = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newFolderName.trim();
    if (!trimmed || createFolder.isPending) return;
    setNewFolderName('');
    try {
      await createFolder.mutateAsync({ name: trimmed });
    } catch {
      setNewFolderName(trimmed);
    }
  };

  const handleSignOut = async () => {
    await logout.mutateAsync();
    router.replace('/login');
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between p-4">
      <div className="space-y-6">
        <div className="flex items-center justify-between px-1">
          <RecallLogo />
        </div>

        <nav aria-label="Workspace sections" className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                  active ? 'bg-accent text-accent-foreground' : 'text-ink hover:bg-subtle'
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="space-y-2 border-t border-border pt-4">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted">
              <Folders className="h-3.5 w-3.5" /> Folders
            </span>
          </div>

          <button
            onClick={() => {
              setSelectedFolderId(null);
              setActiveTab('library');
            }}
            className={`flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-xs ${
              activeTab === 'library' && selectedFolderId === null
                ? 'bg-accent font-semibold text-accent-foreground'
                : 'text-muted hover:bg-subtle hover:text-ink'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>Library</span>
          </button>

          <ul className="space-y-1">
            {(folders.data ?? []).map((folder) => (
              <li key={folder.id} className="flex items-center justify-between gap-1">
                <button
                  onClick={() => {
                    setSelectedFolderId(folder.id);
                    setActiveTab('library');
                  }}
                  className={`flex flex-1 items-center justify-between truncate rounded-md px-2.5 py-1.5 text-xs ${
                    activeTab === 'library' && selectedFolderId === folder.id
                      ? 'bg-accent font-semibold text-accent-foreground'
                      : 'text-muted hover:bg-subtle hover:text-ink'
                  }`}
                >
                  <span className="truncate">{folder.name}</span>
                  <span className="text-[11px]">{folder.documentCount ?? 0}</span>
                </button>
                <button
                  onClick={() => {
                    if (selectedFolderId === folder.id) setSelectedFolderId(null);
                    deleteFolder.mutate(folder.id);
                  }}
                  disabled={deleteFolder.isPending && deleteFolder.variables === folder.id}
                  aria-label={`Delete folder ${folder.name}`}
                  className="p-1 text-muted hover:text-danger disabled:opacity-50"
                >
                  {deleteFolder.isPending && deleteFolder.variables === folder.id ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Trash2 className="h-3 w-3" />
                  )}
                </button>
              </li>
            ))}
          </ul>

          <form onSubmit={handleCreateFolder} className="flex gap-1.5 pt-1">
            <Input
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder="New folder"
              aria-label="New folder name"
              className="h-8 text-xs"
              disabled={createFolder.isPending}
            />
            <Button
              type="submit"
              size="icon"
              variant="outline"
              className="h-8 w-8 shrink-0"
              aria-label={createFolder.isPending ? 'Creating folder' : 'Create folder'}
              disabled={createFolder.isPending || !newFolderName.trim()}
            >
              {createFolder.isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FolderPlus className="h-3.5 w-3.5" />
              )}
            </Button>
          </form>
        </div>
      </div>

      <div className="space-y-2.5 border-t border-border pt-3">
        <div className="flex items-center gap-2.5 rounded-md bg-subtle/60 px-2.5 py-2">
          <span
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent ring-1 ring-accent/25"
            aria-hidden="true"
          >
            <CircleUserRound className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-ink">{user.name}</p>
            <p className="truncate text-[11px] text-muted">{user.email}</p>
          </div>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={() => setSignOutModalOpen(true)}
          className="w-full justify-start"
        >
          <LogOut className="h-4 w-4" /> Sign out
        </Button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-canvas">
      <aside className="hidden w-64 shrink-0 border-r border-border bg-surface md:block">
        {sidebarContent}
      </aside>

      {mobileNavOpen && (
        <div className="fixed inset-0 z-40 flex md:hidden">
          <div className="w-64 border-r border-border bg-surface">{sidebarContent}</div>
          <button
            aria-label="Close navigation"
            className="flex-1 bg-stone-950/30"
            onClick={() => setMobileNavOpen(false)}
          />
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-3 border-b border-border bg-surface px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              className="md:hidden"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </Button>
            <h1 className="text-base font-semibold capitalize text-ink">
              {activeTab === 'library'
                ? (folders.data?.find((f) => f.id === selectedFolderId)?.name ?? 'Library')
                : activeTab}
            </h1>
          </div>

          <Button size="sm" onClick={() => setUploadModalOpen(true)}>
            <Upload className="h-4 w-4" /> Upload PDF
          </Button>
        </header>

        <main className="flex-1 p-4 sm:p-6">
          {activeTab === 'dashboard' && (
            <DashboardOverview onUploadClick={() => setUploadModalOpen(true)} />
          )}

          {activeTab === 'library' && (
            <DocumentList
              documents={documents.data ?? []}
              isLoading={documents.isLoading}
              onUploadClick={() => setUploadModalOpen(true)}
            />
          )}

          {activeTab === 'search' && <SearchPanel folderId={selectedFolderId} />}

          {activeTab === 'assistant' && <AiAssistantPanel />}

          {activeTab === 'bookmarks' && (
            <ul className="divide-y divide-border rounded-lg border border-border bg-surface">
              {(bookmarks.data ?? []).map((b) => (
                <li key={b.id} className="flex items-center justify-between gap-3 p-4">
                  <Link
                    href={`/documents/${b.documentId}${b.pageNumber ? `?page=${b.pageNumber}` : ''}`}
                    className="text-sm font-medium text-ink hover:text-accent hover:underline"
                  >
                    {b.label || b.documentTitle || 'Bookmarked document'}
                    {b.pageNumber ? ` (Page ${b.pageNumber})` : ''}
                  </Link>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Remove bookmark"
                    disabled={deleteBookmark.isPending && deleteBookmark.variables === b.id}
                    onClick={() => deleteBookmark.mutate(b.id)}
                  >
                    {deleteBookmark.isPending && deleteBookmark.variables === b.id ? (
                      <Loader2 className="h-4 w-4 animate-spin text-muted" />
                    ) : (
                      <Trash2 className="h-4 w-4 text-muted hover:text-danger" />
                    )}
                  </Button>
                </li>
              ))}
              {bookmarks.data?.length === 0 && (
                <li className="p-8 text-center text-sm text-muted">No bookmarks saved yet.</li>
              )}
            </ul>
          )}
        </main>
      </div>

      <UploadDialog
        open={uploadModalOpen}
        onOpenChange={setUploadModalOpen}
        folders={folders.data ?? []}
        defaultFolderId={selectedFolderId}
      />

      <Dialog open={signOutModalOpen} onOpenChange={setSignOutModalOpen}>
        <DialogContent>
          <DialogTitle>Sign out</DialogTitle>
          <DialogDescription>Are you sure you want to sign out?</DialogDescription>
          <div className="mt-5 flex justify-end gap-2">
            <Button
              variant="outline"
              onClick={() => setSignOutModalOpen(false)}
              disabled={logout.isPending}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => void handleSignOut()}
              disabled={logout.isPending}
            >
              {logout.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Signing out...
                </>
              ) : (
                'Sign out'
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
