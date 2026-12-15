---
name: regla-de-negocio
description: Porta una regla de negocio de la beta (../ZynexCalificacionesBeta/js/app.js) al dominio de la v1.0 en TypeScript puro, con pruebas Vitest que reproducen los casos de la beta. Úsalo para reglas como calificación ponderada, estados de entrega, política de tardías, escala 0-10/0-100, recálculo de rúbricas o calificación automática de exámenes.
---

# Portar una regla de negocio desde la beta

## 1. Localizar la regla
| Regla | Función en la beta (`js/app.js`) |
|---|---|
| Estado de una actividad para el alumno / docente | `estadoAlumno`, `estadoDocente` |
| Puede entregar (plazo, intentos, tardías, cierre, corrección) | `reglaEntrega` |
| Nota normalizada a la escala y penalización | `notaNorm` |
| Celda del concentrado (SC, NE, EX, 0) | `celdaNota` |
| Calificación final ponderada | `finalMateria` |
| Asistencia (% y conteos) | `asistenciaDe` |
| Recalcular notas al editar una rúbrica | `recalcularPorRubrica` |
| Calificación automática de exámenes | `calificarExamen`, `normTxt` |
| Cambio de escala | `cambiarEscala`, `ajustarActividadesAEscala` |
| Validación de exámenes | `validarExamen` |
Consulta también `AGENTS.md` §16 y pide confirmación al subagente `experto-dominio` si algo es ambiguo.

## 2. Escribir primero las pruebas
- Toma los casos de `../ZynexCalificacionesBeta/js/datos.js` y de las pruebas descritas en el README de la beta.
  Ejemplos: selección múltiple con 2 aciertos de 3 correctas vale 2 de 3 puntos; en abierta automática con claves
  «hipotenusa, catetos, cuadrado, suma», «Es la suma de los catetos» vale 1 de 2 puntos; con 10 % de penalización por tardía, 9 → 8.1.
- Usa un `Clock` fijo; nunca la fecha real.

## 3. Implementar en el dominio
- TypeScript puro en `modules/<feature>/domain/` (sin Hono, Drizzle ni Zod HTTP).
- Tipos explícitos con nombres del glosario (§15). Números de calificación con precisión controlada (redondeo explícito; en BD `numeric`).
- No copies la estructura de datos de la beta (objetos sueltos en `localStorage`); modela entidades y value objects.
- No copies las decisiones de seguridad de la beta (todo en el cliente): la regla se ejecuta en el servidor.

## 4. Cerrar
Ejecuta las pruebas y reporta la salida real. Registra en `MEMORY.md` si la regla se interpretó distinto a la beta y por qué.
