# 0002 — Almacenamiento compatible con S3 en desarrollo: SeaweedFS

- **Estado:** aceptado
- **Fecha:** 2026-12-15

## Contexto
El estándar (AGENTS.md §2 y §14.4) prevé MinIO en desarrollo y S3 o compatible en producción. Al preparar la Fase 0,
las imágenes oficiales de MinIO ya no se pueden descargar: `minio/minio` y `minio/mc` no existen en Docker Hub
y `quay.io/minio/minio` responde 401. Los alumnos suben archivos, así que el almacenamiento es obligatorio.

## Opciones consideradas
1. **Imágenes antiguas o de terceros de MinIO** — no disponibles o sin mantenimiento confiable.
2. **SeaweedFS** (`chrislusf/seaweedfs`, Apache 2.0) con su pasarela S3 — se descarga, es ligero, acepta credenciales por
   configuración y es compatible con la API S3 que usará el código.
3. **Usar directamente un servicio en la nube** (S3, R2) en desarrollo — requiere cuenta y costo, y saca los datos de prueba
   de la computadora local.

## Decisión
Opción 2 para desarrollo local (`docker-compose.yml`, servicio `storage`, puerto 8333 solo en 127.0.0.1). Las credenciales se
generan desde `.env` mediante `configs.content` de Docker Compose; no hay credenciales escritas en el repositorio.
El código usa únicamente la API S3 a través del puerto `FileStorage` (Fase 2), por lo que en producción se puede usar S3,
Cloudflare R2 u otro compatible sin cambiar el dominio ni la aplicación.

## Consecuencias
- Positivas: desarrollo local sin cuentas externas; el mismo cliente S3 en todos los entornos.
- Negativas y riesgos: diferencias menores entre implementaciones S3 (URLs prefirmadas, políticas de bucket). Mitigación:
  usar solo operaciones estándar (PutObject, GetObject, HeadObject, DeleteObject, URLs prefirmadas) y probarlas contra el
  proveedor de producción antes del despliegue.
- Cómo se verifica: `GET /api/v1/ready` comprueba el servicio; en la Fase 2 una prueba de integración sube y descarga un archivo.
