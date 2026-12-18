# MercadoCampus — Supabase

Configuración y recursos de la infraestructura de datos de MercadoCampus.

Supabase proporciona PostgreSQL, autenticación, almacenamiento y servicios asociados.

PostgreSQL constituye la fuente de verdad de los datos del sistema.

## Estructura actual

```text
supabase/
├── migrations/
│   └── .gitkeep
├── tests/
│   └── bootstrap_test.sql
├── .gitignore
├── config.jsonc
├── seed.sql
└── README.md
```

`migrations/` conserva el directorio versionado mediante `.gitkeep` y todavía no contiene migraciones funcionales. `seed.sql` está codificado en UTF-8 y tampoco incluye datos funcionales. En `config.jsonc`, tanto las migraciones como el seed están habilitados, y `db.seed.sql_paths` apunta a `./seed.sql`.

La estructura inicial de migraciones y seed se incorporará con el esquema del marketplace conforme avance el desarrollo.

## Desarrollo local

Requiere Docker en ejecución y las dependencias del repositorio instaladas.

Ejecutar desde la raíz del repositorio:

| Comando | Propósito |
|---|---|
| `npx supabase start` | Iniciar los servicios locales. |
| `npx supabase status` | Consultar el estado de los servicios. |
| `npx supabase db reset` | Reconstruir la base local desde migraciones y seed (destructivo; no agregar `--remote` para E0). |
| `npx supabase migration list` | Consultar el historial de migraciones local. |
| `npx supabase stop` | Detener los servicios locales. |
| `npm run test:db` | Ejecutar las pruebas de PostgreSQL mediante pgTAP. |
| `npm run test:integration` | Comprobar los clientes Next.js contra Storage local con una clave publicable. |

En Windows puede utilizarse `npx.cmd` y `npm.cmd`.

### Reconstrucción local

`npx.cmd supabase db reset` elimina la base de datos local y la reconstruye aplicando las migraciones y el seed. Es una operación destructiva sobre los datos locales.

No ejecutarla contra entornos remotos sin autorización expresa.

El procedimiento y sus precauciones se detallan en la [guía de configuración local](../docs/engineering/local-setup.md#6-preparar-supabase-local).

## Servicios locales

| Servicio | Dirección |
|---|---|
| Supabase Studio | http://127.0.0.1:54323 |
| API | http://127.0.0.1:54321 |
| PostgreSQL | 127.0.0.1:54322 |
| Mailpit | http://127.0.0.1:54324 |

El entorno local utiliza credenciales independientes de cualquier entorno remoto.

Las direcciones de la tabla son de acceso desde el host, no límites de escucha. En Docker Desktop se observaron los cuatro puertos publicados en todas las interfaces IPv4 e IPv6. Restringir el acceso entrante con el firewall del host y no iniciar el stack en redes no confiables sin esa protección.

## Seguridad y datos

- Mantener las migraciones SQL bajo control de versiones.
- Utilizar datos ficticios durante el desarrollo.
- Aplicar políticas RLS y permisos de mínimo privilegio.
- Validar las reglas de acceso mediante pruebas de base de datos.
- No incorporar secretos ni credenciales privadas al repositorio.
- No ejecutar operaciones sobre entornos remotos sin autorización.
- No exponer los servicios locales a Internet.

## Configuración actual

El servicio local de Analytics permanece desactivado para reducir el consumo de recursos y evitar problemas de compatibilidad con Docker Desktop.

Esta decisión afecta únicamente al entorno local de desarrollo.

## Estado

La infraestructura local y las pruebas iniciales de pgTAP han sido validadas.

La reconstrucción local mediante `npx.cmd supabase db reset` se validó el 17/12/2026. Después del reset se aprobaron las cuatro pruebas de `tests/bootstrap_test.sql` y el historial de migraciones quedó vacío. Supabase puede mostrar una advertencia esperada al ignorar `.gitkeep` porque no es una migración aplicable.

Todavía no existen tablas, migraciones funcionales, datos funcionales ni políticas RLS propias del marketplace.

Durante la implementación de la autenticación institucional queda pendiente revisar las URLs de redirección de Supabase. La configuración local actual usa `http://127.0.0.1:3000` en `site_url` y `https://127.0.0.1:3000` en `additional_redirect_urls`.

## Documentación relacionada

- [Repositorio principal](../README.md)
- [Configuración del entorno local](../docs/engineering/local-setup.md)
- [Instrucciones para agentes](../AGENTS.md)
- [Documentación oficial de Supabase](https://supabase.com/docs)
