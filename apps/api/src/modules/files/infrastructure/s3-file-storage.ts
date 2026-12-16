import {
  CopyObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  type S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import type { FileStorage } from "../application/ports/file-storage.port";

/** `attachment` con el nombre en UTF-8 (sin saltos de línea ni comillas que rompan la cabecera). */
const attachmentDisposition = (fileName: string) =>
  `attachment; filename*=UTF-8''${encodeURIComponent(fileName.replace(/[\r\n"]/g, ""))}`;

const isNotFound = (e: unknown) =>
  e instanceof Error && (e.name === "NotFound" || e.name === "NoSuchKey" || e.name === "NotFoundError");

/** Bucket privado: todo acceso es con URL firmada de corta duración. */
export class S3FileStorage implements FileStorage {
  constructor(
    private readonly s3: S3Client,
    private readonly bucket: string,
    /** Reescribe el origen de las URL firmadas para el navegador (ver S3_PUBLIC_URL). */
    private readonly publicUrl?: { internal: string; public: string },
  ) {}

  private forBrowser(url: string): string {
    const p = this.publicUrl;
    if (!p?.public) return url;
    const trim = (s: string) => (s.endsWith("/") ? s.slice(0, -1) : s);
    const internal = trim(p.internal);
    return url.startsWith(internal) ? trim(p.public) + url.slice(internal.length) : url;
  }

  async presignUpload(
    key: string,
    meta: { contentType: string; fileName: string; sizeBytes: number },
    expiresIn: number,
  ) {
    const disposition = attachmentDisposition(meta.fileName);
    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: key,
      ContentType: meta.contentType,
      ContentLength: meta.sizeBytes,
      ContentDisposition: disposition,
    });
    // Tipo, tamaño y `attachment` firmados: el objeto nace como descarga (lo único que SeaweedFS respeta siempre)
    // y el almacenamiento rechaza un PUT con otro tamaño o sin esas cabeceras.
    const url = await getSignedUrl(this.s3, command, {
      expiresIn,
      signableHeaders: new Set(["content-type", "content-length", "content-disposition"]),
    });
    return {
      url: this.forBrowser(url),
      headers: { "Content-Type": meta.contentType, "Content-Disposition": disposition },
    };
  }

  async size(key: string) {
    try {
      const head = await this.s3.send(new HeadObjectCommand({ Bucket: this.bucket, Key: key }));
      return head.ContentLength ?? 0;
    } catch (e) {
      if (isNotFound(e)) return null;
      throw e;
    }
  }

  async readHead(key: string, bytes: number) {
    const res = await this.s3.send(
      new GetObjectCommand({ Bucket: this.bucket, Key: key, Range: `bytes=0-${bytes - 1}` }),
    );
    return res.Body ? await res.Body.transformToByteArray() : new Uint8Array();
  }

  /**
   * Copia a la llave definitiva guardando en el propio objeto el tipo decidido por el servidor y `attachment`: así la
   * descarga es segura aunque el almacenamiento ignore los parámetros `response-*` de la URL firmada (SeaweedFS los
   * ignora). La llave temporal se borra, de modo que la URL de subida ya no puede reemplazar el contenido.
   */
  async promote(fromKey: string, toKey: string, meta: { contentType: string; fileName: string }) {
    await this.s3.send(
      new CopyObjectCommand({
        Bucket: this.bucket,
        Key: toKey,
        CopySource: `${this.bucket}/${fromKey}`,
        MetadataDirective: "REPLACE",
        ContentType: meta.contentType,
        ContentDisposition: attachmentDisposition(meta.fileName),
      }),
    );
    await this.delete(fromKey);
  }

  async presignDownload(key: string, fileName: string, contentType: string, expiresIn: number) {
    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: key,
      // Doble barrera (S3 real respeta estos parámetros): siempre como descarga y con el tipo del servidor.
      ResponseContentDisposition: attachmentDisposition(fileName),
      ResponseContentType: contentType,
    });
    return this.forBrowser(await getSignedUrl(this.s3, command, { expiresIn }));
  }

  async delete(key: string) {
    await this.s3.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }
}
