/** Almacenamiento de objetos privado (S3 o compatible). */
export interface FileStorage {
  /** URL firmada para subir un objeto con ese tipo, nombre de descarga y tamaño exactos. */
  presignUpload(
    key: string,
    meta: { contentType: string; fileName: string; sizeBytes: number },
    expiresInSeconds: number,
  ): Promise<{ url: string; headers: Record<string, string> }>;
  /** Tamaño real del objeto, o null si no existe. */
  size(key: string): Promise<number | null>;
  /** Primeros `bytes` del objeto (para verificar su tipo real). */
  readHead(key: string, bytes: number): Promise<Uint8Array>;
  /** Copia el objeto a su llave definitiva y borra la temporal (la URL de subida deja de servir para reemplazarlo). */
  promote(fromKey: string, toKey: string, meta: { contentType: string; fileName: string }): Promise<void>;
  presignDownload(key: string, fileName: string, contentType: string, expiresInSeconds: number): Promise<string>;
  delete(key: string): Promise<void>;
}
