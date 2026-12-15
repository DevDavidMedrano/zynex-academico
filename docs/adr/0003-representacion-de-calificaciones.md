# 0003 — Representación exacta de puntos y calificaciones

- **Estado:** aceptado
- **Fecha:** 2026-12-15

## Contexto
AGENTS.md §7 y §16 piden guardar calificaciones con `numeric` (sin coma flotante), convertir de escala solo al mostrar y que
el cambio 0–10 ↔ 0–100 no pierda precisión (§14.5.5). La beta redondeaba a 2 decimales en cada conversión y reescribía notas al
cambiar la escala, lo que acumula errores (65.25 → 6.53 → 65.3). PostgreSQL devuelve `numeric` como texto; JavaScript solo tiene
`number` (IEEE 754). Hay que decidir cómo viajan y se operan los valores entre base de datos, dominio y API.

## Opciones consideradas
1. **`number` en todo** — simple; errores de representación (0.1 + 0.2) y redondeos intermedios difíciles de auditar.
2. **Librería decimal (`decimal.js`, `big.js`)** — exacta; agrega una dependencia y obliga a envolver toda la aritmética.
3. **Enteros en milésimas en el dominio** (`numeric(p,3)` en BD ↔ entero en TS) — exacta para lo que se guarda (sumas, restas,
   comparaciones), sin dependencias; las divisiones (promedios, normalización) siguen siendo `number`.
4. **Texto decimal de punta a punta** — exacto pero incómodo y propenso a errores de parseo.

## Decisión
Opción 3 con estas reglas:

- **Lo que se guarda son los puntos de la actividad**, nunca la nota convertida: `points` y `maxPoints` en `numeric(7,3)`
  (hasta 9999.999). La escala de la institución no reescribe datos: al cambiarla solo cambia cómo se muestra.
- **En el dominio**, los valores guardados se representan como milésimas enteras (`toMilli("9.5") = 9500`), así que sumar
  criterios de una rúbrica o comparar contra el máximo es exacto. El mapeador convierte texto ↔ milésimas en infraestructura.
- **Los valores derivados** (normalizar a la escala, promedio por categoría, ponderación) se calculan en `number` a partir de
  esos enteros exactos, **sin redondeos intermedios**, y no se guardan: se recalculan al consultar.
- **Un solo redondeo, al final y para mostrar**: `roundForDisplay(valor, decimales)` redondea "mitad hacia arriba" con los
  decimales de la institución, corrigiendo el error de representación (`1.005` → `1.01`). La API puede enviar el valor sin
  redondear y la interfaz lo formatea; los reportes usan la misma función.
- Umbrales de la institución (mínimo aprobatorio, seguimiento): `numeric(6,3)` y conversión exacta a 3 decimales
  (`convertThreshold`, ya implementado en la Fase 1).
- `grading.convertScale` deja de redondear a 2 decimales: la conversión entre escalas es solo de presentación.

## Consecuencias
- Positivas: sin dependencias nuevas; los datos guardados nunca pierden precisión; cambiar la escala es instantáneo y reversible;
  todas las reglas se prueban con enteros.
- Negativas y riesgos: hay que recordar no guardar valores derivados ni redondear antes de tiempo; los máximos están limitados a
  3 decimales (suficiente: la beta usa 1–2).
- Cómo se verifica: pruebas unitarias de `toMilli`/`fromMilli`, `roundForDisplay` (casos 1.005, 2.675, 6.525) y de ida y vuelta de
  escala; revisión del arquitecto en cada módulo que toque notas (grading, exams).
