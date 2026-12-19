# Arquitectura general de MercadoCampus

## 1. Propósito

Este documento describe la arquitectura técnica de MercadoCampus, sus componentes, responsabilidades, relaciones y restricciones fundamentales.

La arquitectura debe responder a las necesidades del producto definido y evolucionar conforme exista evidencia que justifique cambios.

## 2. Modelo arquitectónico

MercadoCampus adopta un monolito modular organizado dentro de un monorepo administrado mediante npm workspaces.

La aplicación web y el back-office administrativo formarán parte del mismo sistema, manteniendo responsabilidades y permisos diferenciados.

No se contempla una arquitectura de microservicios para el MVP.

## 3. Componentes principales

| Componente | Tecnología | Responsabilidad |
|---|---|---|
| Aplicación web | Next.js y React | Interfaz, navegación y ejecución de lógica de aplicación. |
| Lenguaje | TypeScript | Tipado y desarrollo de la aplicación. |
| Estilos | Tailwind CSS | Presentación visual. |
| Base de datos | PostgreSQL | Persistencia, integridad y reglas de acceso a datos. |
| Autenticación | Supabase Auth | Gestión de identidades y sesiones. |
| Almacenamiento | Supabase Storage | Gestión de archivos e imágenes. |
| Infraestructura local | Docker y Supabase CLI | Entorno independiente de desarrollo. |
| Despliegue previsto | Vercel | Ejecución y distribución de la aplicación web. |
| Integración continua | GitHub Actions | Validaciones automatizadas del repositorio. |

## 4. Comunicación entre componentes

```mermaid
flowchart TD
    U[Navegador del usuario]
    N[Next.js]
    B[Cliente Supabase Browser]
    S[Cliente Supabase Server]
    A[API de Supabase]
    AUTH[Supabase Auth]
    DB[PostgreSQL]
    ST[Supabase Storage]

    U <--> N
    U <--> B
    N <--> S
    B <--> A
    S <--> A
    A <--> AUTH
    A <--> DB
    A <--> ST
```

Next.js constituye la aplicación principal.

Los clientes de Supabase permiten acceder a los servicios correspondientes desde el navegador y el servidor, según las responsabilidades y restricciones de cada operación.

Las operaciones sensibles deben protegerse mediante mecanismos de autorización efectivos, independientemente de las restricciones visuales de la interfaz.

## 5. Organización del código

La aplicación web se encuentra en apps/web.

La organización prevista del código incluye:

- src/app: rutas, layouts y puntos de entrada de Next.js.
- src/features: módulos funcionales del producto.
- src/components: componentes compartidos.
- src/lib: integraciones y utilidades de infraestructura.

Los directorios funcionales se incorporarán conforme sean necesarios.

La infraestructura de datos se mantiene en supabase, incluyendo configuración, migraciones, datos iniciales y pruebas de base de datos.

## 6. Datos e integridad

PostgreSQL constituye la fuente de verdad de los datos persistentes del sistema.

Las reglas de integridad deben protegerse mediante mecanismos adecuados de base de datos, incluyendo restricciones, transacciones y políticas de acceso.

Las modificaciones del esquema deben registrarse mediante migraciones SQL versionadas.

No se deben introducir modificaciones manuales en producción que no puedan reproducirse y mantenerse mediante el repositorio.

## 7. Identidad y seguridad

La autenticación y la autorización son responsabilidades diferentes.

Supabase Auth será la infraestructura de identidad y sesiones de la aplicación. En el entorno local se validó técnicamente la viabilidad de Google OAuth, la autenticación mediante OTP por correo, la entrega con Mailpit y Resend, y la restricción de alta al dominio institucional. Esta validación se registra en [E0-04 — Viabilidad institucional](../planning/e0-04-institutional-viability.md).

La viabilidad técnica no equivale a la implementación funcional. La integración con Next.js, las sesiones de aplicación, los perfiles, la revocación y los permisos permanecen pendientes. El hook de alta restringe la creación de usuarios, pero no constituye por sí solo un sistema completo de autorización institucional.

El acceso a datos deberá protegerse mediante RLS, permisos de mínimo privilegio y validaciones del lado del servidor cuando corresponda.

Las credenciales privilegiadas nunca deben exponerse al navegador.

Las restricciones de interfaz no constituyen mecanismos suficientes de seguridad.

## 8. Entornos

### Desarrollo local

Cada desarrollador dispone de una instancia independiente de Supabase ejecutada mediante Docker.

El entorno local utiliza datos ficticios y credenciales independientes.

### Integración continua

GitHub Actions ejecutará validaciones de código, compilación, pruebas de aplicación y pruebas de base de datos.

La integración continua no implica autorización automática de integración o despliegue.

### Producción

La arquitectura prevista utiliza Vercel para la aplicación web y Supabase administrado para los servicios de datos.

Los entornos remotos todavía no se encuentran configurados.

Juan es responsable de la integración a `main` y de los despliegues durante el desarrollo del MVP.

## 9. Estrategia de validación

| Herramienta | Responsabilidad |
|---|---|
| ESLint | Análisis estático del código. |
| TypeScript | Comprobación de tipos. |
| Vitest | Pruebas unitarias. |
| React Testing Library | Pruebas de componentes. |
| pgTAP | Pruebas de base de datos. |
| Playwright | Pruebas de extremo a extremo. |
| Next.js Build | Validación de la compilación de producción. |
| GitHub Actions | Ejecución automatizada de validaciones. |

Las pruebas automatizadas complementan, pero no sustituyen, la revisión humana y la validación funcional del producto.

## 10. Restricciones arquitectónicas

Para el MVP no se contempla incorporar:

- Microservicios.
- Backend independiente de la aplicación principal.
- Bases de datos adicionales.
- Redis.
- Elasticsearch.
- Kubernetes.
- Servidores VPS administrados por el equipo.
- Infraestructura propia de WebSockets.
- Herramientas adicionales de gestión de monorepos.

Cualquier incorporación futura deberá responder a una necesidad demostrada y quedar documentada.

## 11. Estado de implementación

Estado documentado al 19/12/2026:

| Elemento | Estado |
|---|---|
| Monorepo y aplicación Next.js | Implementado y validado localmente. |
| Supabase local | Implementado y validado localmente. |
| Clientes Supabase Browser y Server | Configurados con validación de URL y clave publicable. Manejo completo de sesiones y refresco pendiente de la etapa de autenticación. |
| Conectividad Next.js y Supabase | Validada localmente: `test:integration` lee la lista de buckets de Storage desde el servidor y Chromium, con una aplicación de prueba separada y sin credenciales privilegiadas. |
| Infraestructura de pruebas | Implementada y validada localmente. |
| GitHub Actions | Configurado, pendiente de ejecución remota. |
| Esquema de datos del marketplace | Pendiente. |
| Autenticación institucional — viabilidad técnica | Validada localmente el 19/12/2026: Google OAuth, OTP con Mailpit y Resend, restricción de alta e identidad única. Ver [registro E0-04](../planning/e0-04-institutional-viability.md). |
| Autenticación institucional — implementación funcional | Pendiente: integración con Next.js, sesiones de aplicación, perfiles, revocación y permisos. |
| Módulos funcionales | Pendientes. |
| Back-office administrativo | Pendiente. |
| Infraestructura de producción | Pendiente. |

La viabilidad técnica validada de E0-04 no implica que la autenticación institucional esté funcionalmente implementada en la aplicación. La existencia de una infraestructura operativa tampoco implica que las funcionalidades del producto estén implementadas o validadas.

## 12. Evolución de la arquitectura

Las decisiones técnicas relevantes deben registrarse mediante ADR.

Los cambios arquitectónicos deben mantener trazabilidad con la constitución, la especificación, el diseño y las necesidades reales del producto.

No se debe introducir complejidad técnica sin una justificación concreta.

## Documentación relacionada

- [README principal](../../README.md)
- [Aplicación web](../../apps/web/README.md)
- [Supabase](../../supabase/README.md)
- [Configuración del entorno local](../engineering/local-setup.md)
- [Registro E0-04 — Viabilidad institucional](../planning/e0-04-institutional-viability.md)
- [Instrucciones para agentes](../../AGENTS.md)
