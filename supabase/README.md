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
├── .env.example
├── .gitignore
├── config.jsonc
├── seed.sql
└── README.md
```

`migrations/` conserva el directorio versionado mediante `.gitkeep` y todavía no contiene migraciones funcionales. `seed.sql` está codificado en UTF-8 y tampoco incluye datos funcionales. En `config.jsonc`, tanto las migraciones como el seed están habilitados, y `db.seed.sql_paths` apunta a `./seed.sql`.

La estructura inicial de migraciones y seed se incorporará con el esquema del marketplace conforme avance el desarrollo.

`.env.example` contiene la plantilla de variables para habilitar Google OAuth en desarrollo local, sin credenciales reales. La copia operativa `supabase/.env.local` es privada, está excluida por `supabase/.gitignore` y no debe incorporarse al índice de Git.

## Desarrollo local

Requiere Docker en ejecución y las dependencias del repositorio instaladas.

Ejecutar desde la raíz del repositorio:

| Comando | Propósito |
|---|---|
| `npx supabase start` | Iniciar los servicios locales. |
| `npx supabase status` | Consultar el estado de los servicios. |
| `npx supabase db reset` | Reconstruir la base local desde migraciones y seed (destructivo; no agregar `--remote` para E0). |
| `npx supabase config validate` | Validar `config.jsonc` sin cargar archivos de entorno. |
| `npx supabase migration list` | Consultar el historial de migraciones local. |
| `npx supabase stop` | Detener los servicios locales. |
| `npm run test:db` | Ejecutar las pruebas de PostgreSQL mediante pgTAP. |
| `npm run test:integration` | Comprobar los clientes Next.js contra Storage local con una clave publicable. |

En Windows puede utilizarse `npx.cmd` y `npm.cmd`.

### Reconstrucción local

`npx.cmd supabase db reset` elimina la base de datos local y la reconstruye aplicando las migraciones y el seed. Es una operación destructiva sobre los datos locales.

No ejecutarla contra entornos remotos sin autorización expresa.

El procedimiento y sus precauciones se detallan en la [guía de configuración local](../docs/engineering/local-setup.md#6-preparar-supabase-local).

### Google OAuth local

El proveedor `google` está declarado en `supabase/config.jsonc` con `enabled: false` y `skip_nonce_check: false`. No se versionan credenciales: cada desarrollador copia `supabase/.env.example` a `supabase/.env.local`, completa `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID` y `SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET`, y cambia `SUPABASE_AUTH_EXTERNAL_GOOGLE_ENABLED` a `true`. La CLI 3.7.0 aplica esos nombres como overrides de `auth.external.google`.

Las redirecciones locales usan HTTP: `site_url` y `additional_redirect_urls` contienen `http://127.0.0.1:3000`. En Google Cloud, el origen JavaScript debe ser `http://127.0.0.1:3000` y la Redirect URI `http://127.0.0.1:54321/auth/v1/callback`.

Una vez completado `supabase/.env.local`, ejecutar desde la raíz:

```powershell
npx.cmd supabase config validate --resolve-env
npx.cmd supabase stop
npx.cmd supabase start
curl.exe --fail --silent --show-error http://127.0.0.1:54321/auth/v1/health
```

`supabase stop` conserva los volúmenes locales; no usar `--no-backup` ni `db reset`. La prueba OAuth directa, sus precauciones y el flujo de comprobación completo se describen en la [guía de configuración local](../docs/engineering/local-setup.md#habilitar-google-oauth-local).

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

La configuración versionada de Auth usa `http://127.0.0.1:3000` en `site_url` y `additional_redirect_urls`. El proveedor `google` está declarado deshabilitado por defecto y solo se activa mediante `supabase/.env.local`. Las interfaces de autenticación, las sesiones SSR y los perfiles permanecen pendientes.

## Documentación relacionada

- [Repositorio principal](../README.md)
- [Configuración del entorno local](../docs/engineering/local-setup.md)
- [Instrucciones para agentes](../AGENTS.md)
- [Documentación oficial de Supabase](https://supabase.com/docs)
