---
name: nuevo-adr
description: Registra una decisión de arquitectura (ADR) en docs/adr con contexto, opciones, decisión y consecuencias. Úsalo cuando se agregue una dependencia, se cambie la arquitectura, se elija entre alternativas técnicas o se acepte una excepción al estándar.
---

# Registrar un ADR

1. Busca el último número en `docs/adr/` y usa el siguiente (`NNNN`, cuatro dígitos).
2. Crea `docs/adr/NNNN-titulo-en-minusculas-con-guiones.md` copiando `docs/adr/0000-plantilla.md`.
3. Llena: estado (propuesto / aceptado / reemplazado por NNNN), fecha, contexto, opciones consideradas con pros y contras,
   decisión, consecuencias (positivas, negativas y riesgos) y cómo se verifica.
4. Si la decisión reemplaza otra, actualiza el estado del ADR anterior.
5. Agrega una línea en la sección «Decisiones» de `MEMORY.md` con la fecha y el enlace al ADR.
6. Si agrega una dependencia, confirma antes que el usuario la aprobó (`AGENTS.md` §12).
