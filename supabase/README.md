# MercadoCampus — Supabase

Configuración y recursos de la infraestructura de datos de MercadoCampus.

Supabase proporciona PostgreSQL, autenticación, almacenamiento y servicios asociados.

PostgreSQL constituye la fuente de verdad de los datos del sistema.

## Estructura actual

```text
supabase/
├── migrations/
│   ├── .gitkeep
│   └── 20261219000000_restrict_signup_to_institutional_email.sql
├── templates/
│   └── email-otp.html
├── tests/
│   ├── bootstrap_test.sql
│   └── institutional_signup_hook_test.sql
├── .env.example
├── .gitignore
├── config.jsonc
├── seed.sql
└── README.md
```

`migrations/` contiene la migración del hook de restricción del dominio institucional descrita más adelante. `seed.sql` está codificado en UTF-8 y no incluye datos funcionales. En `config.jsonc`, tanto las migraciones como el seed están habilitados, y `db.seed.sql_paths` apunta a `./seed.sql`. El esquema del marketplace se incorporará con sus propias migraciones conforme avance el desarrollo.

`tests/` reúne las pruebas pgTAP de la infraestructura (`bootstrap_test.sql`) y del hook institucional (`institutional_signup_hook_test.sql`). `templates/email-otp.html` es la plantilla HTML de los códigos OTP.

`.env.example` contiene las plantillas de variables para habilitar Google OAuth en desarrollo local y para configurar el SMTP externo de Resend, sin credenciales reales. La copia operativa `supabase/.env.local` es privada, está excluida por `supabase/.gitignore` y no debe incorporarse al índice de Git.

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

### Restricción del dominio institucional

La migración `migrations/20261219000000_restrict_signup_to_institutional_email.sql` crea el esquema privado `auth_hooks` y la función `auth_hooks.restrict_signup_to_institutional_email(jsonb)`. El hook Before User Created está activado en `config.jsonc` y solo permite crear usuarios con correo del dominio `unmsm.edu.pe`; los dominios ajenos se rechazan mediante Google y OTP.

El hook restringe la creación de usuarios, no la autorización ni el inicio de sesión de cuentas existentes. Las pruebas de `tests/institutional_signup_hook_test.sql` validan la regla y los permisos. El procedimiento de aplicación y comprobación se describe en la [guía de configuración local](../docs/engineering/local-setup.md#restringir-el-alta-al-dominio-institucional).

### Correo local, OTP y Resend

Mailpit es el transporte de correo predeterminado (`local_smtp.enabled: true`, interfaz en `http://127.0.0.1:54324`). La configuración versionada mantiene `auth.email.smtp.enabled` en `false`, con Resend declarado como SMTP externo en `smtp.resend.com:465`; solo se activa explícitamente mediante variables privadas. La configuración de credenciales y el procedimiento de prueba se describen en la [guía de configuración local](../docs/engineering/local-setup.md#enviar-otp-con-mailpit-o-resend).

Las plantillas `magic_link` y `confirmation` usan `templates/email-otp.html`, que muestra `{{ .Token }}` y no incluye enlaces de autenticación. La confirmación de correo está habilitada. La entrega real con Resend utiliza un remitente de prueba con restricciones de destinatarios; el dominio de envío definitivo está pendiente.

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

La infraestructura local y las pruebas pgTAP están validadas. El 19/12/2026 se aprobaron 39/39 pruebas: 4 de `tests/bootstrap_test.sql` y 35 de `tests/institutional_signup_hook_test.sql`.

La viabilidad técnica de E0-04 está validada localmente: Google OAuth con una cuenta institucional, restricción de alta al dominio institucional, OTP con Mailpit y Resend, e identidad única entre Google y OTP. El detalle de evidencias, limitaciones y pendientes está en el [registro E0-04](../docs/planning/e0-04-institutional-viability.md).

La reconstrucción local mediante `npx.cmd supabase db reset` se validó el 17/12/2026 con las cuatro pruebas iniciales de `tests/bootstrap_test.sql`. Supabase puede mostrar una advertencia esperada al ignorar `.gitkeep` porque no es una migración aplicable.

El esquema del marketplace y sus políticas RLS aún no existen; la única migración actual pertenece al hook de restricción de alta y no crea tablas del marketplace. `seed.sql` tampoco contiene datos funcionales.

La configuración local de Auth usa `http://127.0.0.1:3000` en `site_url` y `additional_redirect_urls`. Google OAuth se activa mediante `supabase/.env.local`; Mailpit es el transporte de correo predeterminado y Resend solo se habilita de forma explícita. Google OAuth está configurado en modo Testing y no existe infraestructura remota de Supabase configurada. Las interfaces de autenticación, las sesiones SSR, los perfiles, la revocación y los permisos permanecen pendientes.

## Documentación relacionada

- [Repositorio principal](../README.md)
- [Configuración del entorno local](../docs/engineering/local-setup.md)
- [Arquitectura general](../docs/architecture/overview.md)
- [Registro E0-04 — Viabilidad institucional](../docs/planning/e0-04-institutional-viability.md)
- [Instrucciones para agentes](../AGENTS.md)
- [Documentación oficial de Supabase](https://supabase.com/docs)
