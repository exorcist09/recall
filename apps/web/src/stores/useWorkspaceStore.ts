'use client';

import { create } from 'zustand';

export type WorkspaceTab = 'dashboard' | 'library' | 'search' | 'assistant' | 'bookmarks';

interface WorkspaceStore {
  activeTab: WorkspaceTab;
  selectedFolderId: string | null;
  uploadModalOpen: boolean;
  mobileNavOpen: boolean;
  activeConversationId: string | null;
  setActiveTab: (tab: WorkspaceTab) => void;
  setSelectedFolderId: (folderId: string | null) => void;
  setUploadModalOpen: (open: boolean) => void;
  setMobileNavOpen: (open: boolean) => void;
  setActiveConversationId: (id: string | null) => void;
}

export const useWorkspaceStore = create<WorkspaceStore>((set) => ({
  activeTab: 'dashboard',
  selectedFolderId: null,
  uploadModalOpen: false,
  mobileNavOpen: false,
  activeConversationId: null,
  setActiveTab: (activeTab) => set({ activeTab, mobileNavOpen: false }),
  setSelectedFolderId: (selectedFolderId) => set({ selectedFolderId }),
  setUploadModalOpen: (uploadModalOpen) => set({ uploadModalOpen }),
  setMobileNavOpen: (mobileNavOpen) => set({ mobileNavOpen }),
  setActiveConversationId: (activeConversationId) => set({ activeConversationId }),
}));
