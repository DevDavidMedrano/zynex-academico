export interface StoredFile {
  id: string;
  institutionId: string;
  ownerId: string;
  status: "pending" | "ready";
  storageKey: string;
  originalName: string;
  extension: string;
  contentType: string;
  sizeBytes: number;
  createdAt: Date;
}

export interface FileInfoDto {
  id: string;
  name: string;
  sizeBytes: number;
  contentType: string;
}

export const toFileInfo = (f: StoredFile): FileInfoDto => ({
  id: f.id,
  name: f.originalName,
  sizeBytes: f.sizeBytes,
  contentType: f.contentType,
});
