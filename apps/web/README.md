# MercadoCampus — Web

Aplicación web de MercadoCampus, marketplace universitario de productos físicos para la comunidad de la Universidad Nacional Mayor de San Marcos.

## Tecnologías

- Next.js con App Router.
- React.
- TypeScript.
- Tailwind CSS.
- Supabase JS y Supabase SSR.
- Vitest y React Testing Library.
- Playwright.

Las versiones de las dependencias se mantienen en `package.json` y en el lockfile de la raíz del repositorio.

## Estructura principal

```text
apps/web/
├── src/
│   ├── app/
│   └── lib/
│       └── supabase/
├── tests/
│   ├── e2e/
│   └── integration/
├── .env.example
├── next.config.ts
├── playwright.config.ts
├── playwright.integration.config.ts
├── vitest.config.mts
└── package.json
```

## Desarrollo

Ejecutar estos comandos desde la raíz del repositorio:

| Comando | Propósito |
|---|---|
| `npm run dev` | Iniciar el servidor de desarrollo. |
| `npm run test:watch` | Ejecutar pruebas en modo interactivo. |
| `npm run build` | Generar la compilación de producción. |
| `npm run start` | Iniciar la compilación de producción. |

El servidor de desarrollo escucha en `127.0.0.1:3000`. Playwright inicia la compilación de producción en el puerto 3100 para el smoke web y una aplicación de prueba independiente en el puerto 3101 para la integración con Supabase.

Para lint, comprobación de tipos y pruebas, seguir la [secuencia completa de validaciones](../../docs/engineering/local-setup.md#10-ejecutar-las-validaciones). El script `typecheck` incluye `next typegen`.

## Configuración

La configuración local de Supabase se establece en `.env.local`, utilizando `.env.example` como referencia.

No incorporar credenciales privadas ni archivos de configuración local al repositorio.

## Estado

La aplicación se encuentra en la etapa de preparación de infraestructura.
Las funcionalidades del marketplace todavía no han sido implementadas.

## Documentación relacionada

- [Repositorio principal](../../README.md)
- [Configuración del entorno local](../../docs/engineering/local-setup.md)
- [Supabase](../../supabase/README.md)
- [Instrucciones para agentes](../../AGENTS.md)
