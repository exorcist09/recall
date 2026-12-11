import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { getEnv } from '../config/env.js';

export interface StorageService {
  originalPdfKey(userId: string, documentId: string): string;
  pagePreviewKey(userId: string, documentId: string, pageNumber: number): string;
  uploadBuffer(key: string, buffer: Buffer, contentType: string): Promise<void>;
  downloadBuffer(key: string): Promise<Buffer>;
  createSignedUrl(key: string, expiresInSeconds?: number): Promise<string>;
  deleteObject(key: string): Promise<void>;
  deleteDocumentFolder(userId: string, documentId: string): Promise<void>;
}

const SAFE_SEGMENT = /^[a-zA-Z0-9_-]+$/;

function assertSafeSegment(value: string, label: string): void {
  if (!SAFE_SEGMENT.test(value)) {
    throw new Error(`Unsafe ${label} for storage key`);
  }
}

export class SupabaseStorageService implements StorageService {
  private client: SupabaseClient | null = null;

  private getClient(): { client: SupabaseClient; bucket: string } {
    const env = getEnv();
    if (!this.client) {
      this.client = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
    }
    return { client: this.client, bucket: env.SUPABASE_STORAGE_BUCKET };
  }

  originalPdfKey(userId: string, documentId: string): string {
    assertSafeSegment(userId, 'userId');
    assertSafeSegment(documentId, 'documentId');
    return `${userId}/${documentId}/original.pdf`;
  }

  pagePreviewKey(userId: string, documentId: string, pageNumber: number): string {
    assertSafeSegment(userId, 'userId');
    assertSafeSegment(documentId, 'documentId');
    if (!Number.isInteger(pageNumber) || pageNumber < 1) {
      throw new Error('Invalid pageNumber for storage key');
    }
    return `${userId}/${documentId}/pages/page-${pageNumber}.webp`;
  }

  async uploadBuffer(key: string, buffer: Buffer, contentType: string): Promise<void> {
    const { client, bucket } = this.getClient();
    const { error } = await client.storage.from(bucket).upload(key, buffer, {
      contentType,
      upsert: true,
    });
    if (error) {
      throw new Error(`Storage upload failed: ${error.message}`);
    }
  }

  async downloadBuffer(key: string): Promise<Buffer> {
    const { client, bucket } = this.getClient();
    const { data, error } = await client.storage.from(bucket).download(key);
    if (error || !data) {
      throw new Error(`Storage download failed: ${error?.message ?? 'empty payload'}`);
    }
    const arrayBuffer = await data.arrayBuffer();
    return Buffer.from(arrayBuffer);
  }

  async createSignedUrl(key: string, expiresInSeconds = 900): Promise<string> {
    const { client, bucket } = this.getClient();
    const { data, error } = await client.storage
      .from(bucket)
      .createSignedUrl(key, expiresInSeconds);
    if (error || !data?.signedUrl) {
      throw new Error(`Signed URL generation failed: ${error?.message ?? 'missing URL'}`);
    }
    return data.signedUrl;
  }

  async deleteObject(key: string): Promise<void> {
    const { client, bucket } = this.getClient();
    const { error } = await client.storage.from(bucket).remove([key]);
    if (error) {
      throw new Error(`Storage delete failed: ${error.message}`);
    }
  }

  async deleteDocumentFolder(userId: string, documentId: string): Promise<void> {
    assertSafeSegment(userId, 'userId');
    assertSafeSegment(documentId, 'documentId');
    const { client, bucket } = this.getClient();

    const docPrefix = `${userId}/${documentId}`;
    const pagesPrefix = `${docPrefix}/pages`;
    const keysToDelete: string[] = [];

    for (const prefix of [docPrefix, pagesPrefix]) {
      const { data, error } = await client.storage.from(bucket).list(prefix, { limit: 1000 });
      if (error || !data) continue;
      for (const item of data) {
        // Supabase list returns folders with null id
        if (item.id !== null) {
          keysToDelete.push(`${prefix}/${item.name}`);
        }
      }
    }

    if (keysToDelete.length > 0) {
      const { error } = await client.storage.from(bucket).remove(keysToDelete);
      if (error) {
        throw new Error(`Storage cleanup failed: ${error.message}`);
      }
    }
  }
}

export const storageService = new SupabaseStorageService();
