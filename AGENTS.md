# MercadoCampus — AGENTS.md

## 1. Contexto y propósito

MercadoCampus es un marketplace universitario desarrollado inicialmente
para la comunidad de la UNMSM.

El objetivo actual es construir un MVP funcional conforme a las
decisiones aprobadas durante las fases de planificación del proyecto.

Los asistentes de IA deben contribuir a un desarrollo comprensible,
seguro, mantenible y verificable, bajo supervisión humana.

No introducir funcionalidades fuera del alcance aprobado.

## 2. Fuentes de autoridad

- Notion: Constitución, negocio, especificación, arquitectura y planificación.
- docs/design/v37.excalidraw: diseño vigente del producto.
- GitHub Issues: tareas concretas y criterios de aceptación.
- Código y migraciones: implementación vigente.
- docs/: documentación técnica y decisiones arquitectónicas.
- Engram: memoria auxiliar, no fuente oficial de decisiones.

Consultar las fuentes pertinentes antes de implementar.
Para interfaces, navegación, recorridos de usuario o comportamientos
visuales, consultar docs/design/v37.excalidraw y contrastarlo con las
decisiones funcionales vigentes de Notion.

Si existen contradicciones importantes, comunicarlas y resolverlas
con el desarrollador antes de modificar las decisiones afectadas.

Verificar las afirmaciones técnicas contra el código actual y la
documentación oficial correspondiente a las versiones instaladas.

## 3. Arquitectura y tecnologías

MercadoCampus utiliza un monorepo con npm workspaces y una aplicación
web de arquitectura monolítica modular.

Stack aprobado:

- Next.js App Router, React, TypeScript y Tailwind CSS.
- Node.js y npm.
- Supabase Auth, PostgreSQL y Storage.
- Supabase Realtime según los requisitos y pruebas correspondientes.
- Resend para correo y PostHog para analítica cuando corresponda.
- Vercel para el despliegue.

Estructura principal:

- apps/web/: aplicación web y administración.
- supabase/: configuración, migraciones y pruebas de base de datos.
- docs/: documentación técnica.
- tests/: pruebas transversales.
- scripts/: automatizaciones necesarias.
- .github/workflows/: integración continua.

Crear archivos y directorios cuando exista una necesidad real.
Algunos componentes de esta estructura se incorporarán progresivamente.

Consultar package.json y package-lock.json para conocer las versiones
efectivas. Mantener un único lockfile raíz.

## 4. Alcance y autonomía

Antes de implementar, comprender el objetivo, los requisitos,
las dependencias, los riesgos y los criterios de aceptación.

- Respetar el alcance autorizado.
- Reutilizar componentes y mecanismos existentes cuando corresponda.
- Evitar refactorizaciones, abstracciones y dependencias innecesarias.
- No modificar trabajo ajeno ni descartar cambios de otros desarrolladores.
- Comunicar impedimentos y contradicciones relevantes.
- Proponer mejoras ajenas a la tarea por separado.

Los agentes pueden resolver detalles de implementación y corregir
sus propios errores dentro del alcance autorizado.

Los cambios de arquitectura, reglas de negocio, contratos compartidos,
nuevas dependencias y operaciones destructivas requieren autorización
cuando no formen parte del alcance aprobado.

## 5. Flujo de trabajo con IA

1. Comprender la tarea y consultar sus fuentes.
2. Analizar la solución y los riesgos mediante Plan.
3. Obtener autorización para implementar.
4. Implementar mediante Build o una herramienta autorizada.
5. Revisar los cambios y ejecutar las pruebas pertinentes.
6. Corregir errores dentro del alcance.
7. Actualizar la documentación afectada.
8. Preparar evidencias para la revisión humana.

Plan se limita al análisis. Build implementa el alcance aprobado.

La configuración de OpenCode aplica a Plan una lista de herramientas permitidas para análisis. Los perfiles y plugins externos no están bajo control del repositorio; comprobar sus permisos efectivos antes de delegar tareas.

La profundidad del análisis y la validación debe ser proporcional
a la complejidad y al riesgo de la tarea.

OpenCode, Gentle AI y Engram forman parte del flujo común.
Codex puede utilizarse cuando esté disponible.

La delegación a subagentes debe tener un propósito justificado.
No ejecutar agentes simultáneamente sobre los mismos archivos
sin coordinación.

## 6. Convenciones de ingeniería

- Código e identificadores técnicos: inglés.
- Interfaz, documentación y comentarios explicativos: español.
- Commits: Conventional Commits.
- Mantener TypeScript y evitar desactivar comprobaciones para ocultar errores.
- Preservar los contratos, convenciones y componentes existentes.
- Favorecer soluciones simples y comprensibles.
- Evitar duplicar reglas de negocio.

Utilizar npm ci para reproducir dependencias.
Actualizar dependencias y lockfile únicamente cuando corresponda
a un cambio intencional y revisado.

## 7. Seguridad y datos

- Diferenciar autenticación de autorización.
- PostgreSQL es la fuente de verdad de los datos del producto.
- Aplicar RLS, privilegios mínimos y validación del lado confiable.
- No confiar exclusivamente en restricciones de la interfaz.
- Proteger recursos pertenecientes a otros usuarios.
- Respetar la privacidad y minimizar los datos recopilados.
- No utilizar claves privilegiadas para eludir controles de acceso.
- No exponer secretos, credenciales ni datos privados en código,
  registros, documentación, prompts o memorias.
- No versionar archivos de entorno con credenciales.

Los cambios estructurales de base de datos deben realizarse
mediante migraciones SQL versionadas, revisadas y probadas.

No modificar retroactivamente migraciones compartidas o aplicadas
sin coordinación.

Validar restricciones, integridad, concurrencia, permisos y
transiciones de estado cuando la operación lo requiera.

El desarrollo y las pruebas ordinarias se realizan en entornos
locales independientes con datos ficticios.

No utilizar producción como entorno de desarrollo.
Las operaciones remotas y de producción requieren autorización.

## 8. Pruebas y validación

Ejecutar las comprobaciones correspondientes al alcance de la tarea.

Herramientas aprobadas:

- ESLint y TypeScript.
- Vitest y React Testing Library.
- pgTAP para base de datos y permisos.
- Playwright para flujos completos.
- Next.js Build y GitHub Actions.
- Pruebas manuales cuando corresponda.

Comprobar qué scripts y herramientas están realmente configurados.

No interpretar una compilación exitosa como validación funcional.
En cambios de seguridad, comprobar accesos permitidos y denegados.

No ocultar errores, advertencias ni pruebas no realizadas.
Comunicar los resultados reales y las limitaciones pendientes.

## 9. Git y colaboración

- Trabajar en ramas específicas por tarea.
- No desarrollar directamente en main.
- Mantener cambios relacionados y revisables.
- Coordinar cambios sobre contratos y archivos compartidos.
- Utilizar pull requests para revisión e integración.
- Juan es responsable de la integración a `main` y de los despliegues durante el desarrollo del MVP.
- José desarrolla y presenta sus cambios mediante pull requests.

La autorización para implementar no implica autorización para
realizar commits, push, merge, despliegues u operaciones remotas.

Estas operaciones requieren autorización expresa del desarrollador.

No utilizar reset destructivo, force-push ni alteraciones del
historial compartido por iniciativa propia.

## 10. Documentación y cierre

Mantener actualizada la documentación relevante al cambio.

- README.md: instalación, ejecución y comprobaciones.
- AGENTS.md: reglas comunes de trabajo con IA.
- docs/architecture/: arquitectura implementada.
- docs/adr/: decisiones arquitectónicas relevantes.
- docs/engineering/: procedimientos de desarrollo.
- docs/planning/: seguimiento técnico cuando corresponda.
- docs/diagnostics/: problemas y diagnósticos útiles.

No duplicar innecesariamente la documentación de Notion.

Las decisiones importantes deben quedar registradas en fuentes
compartidas, no exclusivamente en memorias personales de IA.

Al finalizar una intervención, informar:

- Qué se modificó.
- Por qué se modificó.
- Qué comprobaciones se realizaron y sus resultados.
- Qué riesgos, limitaciones o asuntos permanecen pendientes.

Una tarea implementada y lista para revisión no equivale a una
tarea integrada y completada.

Estas instrucciones podrán evolucionar mediante decisiones
revisadas y acordadas por el equipo.
