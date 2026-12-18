# MercadoCampus

Marketplace universitario de compra y venta de productos físicos para la comunidad de la Universidad Nacional Mayor de San Marcos (UNMSM).

Desarrollado por Juan y José.

## Estado del proyecto

En desarrollo — preparación de la infraestructura inicial.

## Arquitectura

MercadoCampus se desarrolla como un monolito modular dentro de un monorepo administrado mediante npm workspaces.

| Componente | Tecnología |
|---|---|
| Aplicación web | Next.js, React y TypeScript |
| Estilos | Tailwind CSS |
| Base de datos | PostgreSQL |
| Autenticación y almacenamiento | Supabase |
| Desarrollo local | Docker y Supabase CLI |
| Despliegue previsto | Vercel |
| Control de versiones | Git y GitHub |
| Integración continua | GitHub Actions |

## Organización del repositorio

```text
MercadoCampus/
├── .github/       # Integración continua
├── .engram/       # Identidad compartida del proyecto
├── apps/
│   └── web/       # Aplicación web
├── supabase/      # Infraestructura de datos
├── scripts/       # Herramientas de desarrollo
├── docs/          # Documentación técnica
├── .node-version  # Versión de Node.js que utiliza CI
├── AGENTS.md      # Instrucciones para agentes
├── opencode.json  # Configuración de OpenCode
├── package.json
└── package-lock.json
```

## Entorno de desarrollo

- Node.js 24.24.0.
- npm 11.21.3.
- Git.
- Docker.
- PowerShell para los scripts de activación en Windows.

Consultar la [guía de configuración local](docs/engineering/local-setup.md) antes de comenzar.

## Validaciones

Seguir la [secuencia completa de validaciones](docs/engineering/local-setup.md#10-ejecutar-las-validaciones) desde la raíz del repositorio. `npm run typecheck` genera sus propios tipos de Next.js. `npm run test:integration` comprueba los clientes de Supabase contra el stack local.

## Documentación

| Recurso | Contenido |
|---|---|
| Notion | Investigación, negocio, constitución, especificación y planificación. |
| Excalidraw | Diseño del producto. |
| GitHub | Código, documentación técnica, decisiones de arquitectura y validaciones. |

### Documentación técnica

- [Configuración del entorno local](docs/engineering/local-setup.md)
- [Arquitectura general](docs/architecture/overview.md)
- [Índice de decisiones de arquitectura (ADR)](docs/adr/README.md)
- [Aplicación web](apps/web/README.md)
- [Supabase](supabase/README.md)
- [Instrucciones para agentes](AGENTS.md)

## Colaboración

El desarrollo utiliza ramas de trabajo, Conventional Commits y Pull Requests.

Los cambios deben revisarse y validarse antes de integrarse a main.

Juan es responsable de la integración a `main` y de los despliegues durante el desarrollo del MVP.

## Seguridad

No incorporar secretos, credenciales privadas, datos personales ni configuraciones particulares al repositorio.

Los entornos locales deben permanecer independientes de los entornos remotos.
