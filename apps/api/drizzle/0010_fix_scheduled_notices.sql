-- Corrige 0009: las actividades programadas que todavía no son visibles sí deben anunciarse al llegar su hora.
UPDATE "assignments" SET "announced_at" = NULL
WHERE "publication" = 'scheduled' AND "publish_at" > now();
