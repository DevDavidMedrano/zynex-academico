# 0001 — Clean Architecture en un monolito modular

- **Estado:** aceptado
- **Fecha:** 2026-12-15

## Contexto
ZYNEX Académico pasa de una beta en el navegador (sin servidor) a una aplicación multiusuario con datos de alumnos, muchos menores
de edad, archivos privados y exámenes que deben ser confiables. El estándar Full Stack v1.1 pide Clean Architecture y monolito
modular. El equipo es pequeño y el producto cambia rápido según el cliente.

## Opciones consideradas
1. **Monolito por capas técnicas** (controllers/services/models globales) — simple al inicio; mezcla funcionalidades y tiende a
   colocar reglas de negocio en servicios y rutas.
2. **Microservicios por módulo** — independencia de despliegue; demasiada infraestructura y coordinación para el tamaño actual.
3. **Monolito modular con Clean Architecture** — módulos por funcionalidad, cada uno con dominio, aplicación, infraestructura y
   presentación; un solo despliegue.

## Decisión
Opción 3. Módulos de `AGENTS.md` §14.1, capas y regla de dependencias de §3. La regla se verifica en CI con `dependency-cruiser`.
El tiempo (`Clock`), los IDs, el almacenamiento, las colas y los repositorios se acceden por puertos.

## Consecuencias
- Positivas: reglas de negocio (calificación, entregas, exámenes) probadas sin base de datos; cambiar PostgreSQL, almacenamiento o
  proveedor de correo no toca el dominio; un módulo podría separarse en el futuro si hiciera falta.
- Negativas y riesgos: más archivos y mapeadores; riesgo de abstracciones innecesarias. Mitigación: no crear puertos sin un
  segundo uso o una necesidad de prueba real.
- Cómo se verifica: `pnpm depcruise` en CI, revisión con el subagente `arquitecto-clean`, pruebas unitarias del dominio.
