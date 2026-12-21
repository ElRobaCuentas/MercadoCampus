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

Supabase Auth proporciona la infraestructura de identidad y sesiones. En el entorno local se validó técnicamente la viabilidad de Google OAuth, OTP por correo, la entrega con Mailpit y Resend, y la restricción de alta al dominio institucional. Esta validación se registra en [E0-04 — Viabilidad institucional](../planning/e0-04-institutional-viability.md).

G1-01 incorpora el proxy de Next.js para renovación y propagación de cookies, el cliente de servidor sin caché compartida, el resolvedor de acceso y guardas por operación. El resolvedor verifica la identidad con `getUser()` y consulta las tres columnas permitidas de la cuenta propia bajo RLS. Una sesión válida no acredita elegibilidad institucional: sin lector de evidencia confiable se deniega el acceso al marketplace. El hook de alta tampoco constituye una autorización institucional completa.

G1-03 incorpora el acceso web con Google OAuth y OTP por correo, con callback PKCE y sesiones SSR. El resolvedor exige correo institucional, método admitido y, en Google, identidad vinculada con dominio de Workspace (`hd`) verificado. G1-05 agrega registro transaccional y una vigencia de 90 días por cuenta. OTP actualiza la fecha desde el evento original de Auth y Google la actualiza tras confirmar con userinfo que el token del nuevo intercambio PKCE pertenece a la identidad institucional verificada, mediante un escritor exclusivo del servidor; el callback retira los tokens del proveedor antes de persistir la sesión SSR. La sesión SSR y el estado de participación siguen siendo independientes. El lector ficticio se usa exclusivamente en el arnés de pruebas. La revocación administrativa sigue en G1-07. El aviso mínimo de suspensión puede renderizar HTTP 200 ante indisponibilidad técnica, aunque la guarda distingue el resultado técnico 503.

El escritor actual se conecta exclusivamente a PostgreSQL local en `127.0.0.1` como `mc_institutional_writer`, con credencial privada del servidor y acceso limitado a las funciones de constancia. Las sesiones de identidad distinta se rechazan sin publicar sus cookies y se solicita su revocación individual a Auth. Un fallo de registro de vigencia no convierte una autenticación válida en identidad distinta. El registro usa documentos provisionales solo para pruebas locales y mantiene privada la fecha de nacimiento.

**Bloqueo obligatorio para despliegue remoto:** definir, aprobar y verificar un canal de escritura seguro fuera de loopback antes de desplegar; la conexión local actual no es una solución para Vercel y Supabase administrado.

El [contrato de acceso para José](../../apps/web/README.md#contrato-de-acceso-para-josé) detalla rutas, estados y responsabilidades de integración.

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

Estado de trabajo de G1-01, previo a integración:

| Elemento | Estado |
|---|---|
| Monorepo y aplicación Next.js | Implementado y validado localmente. |
| Supabase local | Implementado y validado localmente. |
| Clientes Supabase Browser y Server | Configurados con URL y clave publicable; proxy SSR para renovación y propagación de cookies. |
| Conectividad Next.js y Supabase | Validada localmente para Storage y acceso con sesiones OTP reales en una aplicación de prueba separada. |
| Infraestructura de pruebas | Implementada y validada localmente. |
| GitHub Actions | Configurado, pendiente de ejecución remota. |
| Esquema de datos del marketplace | Modelo mínimo de cuentas y RLS de lectura propia implementados; demás módulos pendientes. |
| Autenticación institucional — viabilidad técnica | Validada localmente el 19/12/2026: Google OAuth, OTP con Mailpit y Resend, restricción de alta e identidad única. Ver [registro E0-04](../planning/e0-04-institutional-viability.md). |
| Autenticación institucional — implementación funcional | G1-03 y G1-05 implementan acceso, registro y vigencia local; Google real tras vencimiento y rechazo real de otra identidad siguen pendientes de validación. |
| Módulos funcionales | Pendientes. |
| Back-office administrativo | Pendiente. |
| Infraestructura de producción | Pendiente. |

La viabilidad técnica validada de E0-04 no implica por sí sola que la autenticación institucional esté completamente validada. La existencia de infraestructura operativa tampoco implica que los demás módulos estén implementados o validados.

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
