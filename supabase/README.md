# MercadoCampus — Supabase

Configuración y recursos de la infraestructura de datos de MercadoCampus.

Supabase proporciona PostgreSQL, autenticación, almacenamiento y servicios asociados.

PostgreSQL constituye la fuente de verdad de los datos del sistema.

## Estructura actual

```text
supabase/
├── migrations/
│   ├── .gitkeep
│   ├── 20261219000000_restrict_signup_to_institutional_email.sql
│   ├── 20261220020000_create_accounts.sql
│   └── 20261220030000_allow_account_status_read.sql
├── templates/
│   └── email-otp.html
├── tests/
│   ├── accounts_rls_test.sql
│   ├── accounts_test.sql
│   ├── bootstrap_test.sql
│   └── institutional_signup_hook_test.sql
├── .env.example
├── .gitignore
├── config.jsonc
├── seed.sql
└── README.md
```

`migrations/` contiene el hook institucional y el modelo y permisos mínimos de cuentas descritos más adelante. `seed.sql` está codificado en UTF-8 y no incluye datos funcionales. En `config.jsonc`, tanto las migraciones como el seed están habilitados, y `db.seed.sql_paths` apunta a `./seed.sql`. Los demás módulos se incorporarán progresivamente.

`tests/` reúne pruebas pgTAP de infraestructura, hook institucional, integridad de cuentas y RLS. `templates/email-otp.html` es la plantilla HTML de los códigos OTP.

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
| `npm run test:integration` | Comprobar Storage y acceso con sesiones OTP reales en el stack local. |

En Windows puede utilizarse `npx.cmd` y `npm.cmd`.

### Reconstrucción local

`npx.cmd supabase db reset` elimina la base de datos local y la reconstruye aplicando las migraciones y el seed. Es una operación destructiva sobre los datos locales.

No ejecutarla contra entornos remotos sin autorización expresa.

El procedimiento y sus precauciones se detallan en la [guía de configuración local](../docs/engineering/local-setup.md#6-preparar-supabase-local).

### Google OAuth local

El proveedor `google` está declarado en `supabase/config.jsonc` con `enabled: false` y `skip_nonce_check: false`. No se versionan credenciales: cada desarrollador copia `supabase/.env.example` a `supabase/.env.local`, completa `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID` y `SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET`, y cambia `SUPABASE_AUTH_EXTERNAL_GOOGLE_ENABLED` a `true`. La CLI 3.7.0 aplica esos nombres como overrides de `auth.external.google`.

Las redirecciones locales usan HTTP: `site_url` es `http://127.0.0.1:3000` y `additional_redirect_urls` incluye `http://127.0.0.1:3000/auth/callback`. En Google Cloud, el origen JavaScript debe ser `http://127.0.0.1:3000` y la Redirect URI `http://127.0.0.1:54321/auth/v1/callback`. Mantener Google como único proveedor OAuth habilitado mientras la autorización identifique `amr=oauth` con esta configuración.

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

### Cuentas y permisos mínimos

`public.accounts` tiene UUID propio y `auth_user_id` obligatorio, único y referenciado a `auth.users` con `ON DELETE RESTRICT`. `participation_status` admite `active`, `restricted` y `suspended`; `onboarding_completed_at` y `deactivated_at` son condiciones independientes y pueden ser nulas. `active` por defecto no significa que el registro esté completo ni habilita por sí solo el marketplace.

La tabla tiene RLS habilitada. La política `accounts_select_own` permite a `authenticated` leer solo la fila cuyo `auth_user_id` coincide con `auth.uid()`. Los privilegios SQL limitan esa lectura a `onboarding_completed_at`, `participation_status` y `deactivated_at`; no conceden lectura de identificadores ni escrituras. `anon` y `service_role` no tienen acceso directo concedido a la tabla. Las operaciones futuras requerirán permisos y políticas propios.

### Correo local, OTP y Resend

Mailpit es el transporte de correo predeterminado (`local_smtp.enabled: true`, interfaz en `http://127.0.0.1:54324`). La configuración versionada mantiene `auth.email.smtp.enabled` en `false`, con Resend declarado como SMTP externo en `smtp.resend.com:465`; solo se activa explícitamente mediante variables privadas. La configuración de credenciales y el procedimiento de prueba se describen en la [guía de configuración local](../docs/engineering/local-setup.md#enviar-otp-con-mailpit-o-resend).

Las plantillas `magic_link` y `confirmation` usan `templates/email-otp.html`, que muestra `{{ .Token }}` y no incluye enlaces de autenticación. La confirmación de correo está habilitada. La entrega real con Resend utiliza un remitente de prueba con restricciones de destinatarios; el dominio de envío definitivo está pendiente.

GoTrue aplica seis dígitos, 600 segundos de vigencia y 60 segundos de intervalo mínimo. Las plantillas locales de `recovery` y `email_change` muestran un aviso sin entregar enlaces ni códigos: GoTrue puede etiquetar como `otp` ciertas verificaciones por enlace, por lo que `amr` no basta para distinguirlas. Estos endpoints nativos no se eliminan y sus solicitudes pueden consumir cuota de correo. El botón «Cambiar correo» del formulario OTP solo cambia el destinatario del intento, no el correo de una cuenta.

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

En la validación local de G1-01 se reportaron **69/69 pruebas pgTAP** de los cuatro archivos de `tests/`. La integración con sesiones reales y evidencia ficticia controlada se describe en la [guía local](../docs/engineering/local-setup.md#integración-local-de-g1-01).

La viabilidad técnica de E0-04 está validada localmente: Google OAuth con una cuenta institucional, restricción de alta al dominio institucional, OTP con Mailpit y Resend, e identidad única entre Google y OTP. El detalle de evidencias, limitaciones y pendientes está en el [registro E0-04](../docs/planning/e0-04-institutional-viability.md).

La reconstrucción local mediante `npx.cmd supabase db reset` se validó el 17/12/2026 con las cuatro pruebas iniciales de `tests/bootstrap_test.sql`. Supabase puede mostrar una advertencia esperada al ignorar `.gitkeep` porque no es una migración aplicable.

Solo existe el modelo mínimo de cuentas y sus permisos de lectura propia; los demás módulos del marketplace siguen pendientes. `seed.sql` no contiene datos funcionales.

Google OAuth se activa mediante `supabase/.env.local`; Mailpit es el transporte predeterminado y Resend solo se habilita explícitamente. Google OAuth está en modo Testing. G1-03 implementa la integración web local; los perfiles y la revocación quedan fuera de esta entrega.

## Documentación relacionada

- [Repositorio principal](../README.md)
- [Configuración del entorno local](../docs/engineering/local-setup.md)
- [Arquitectura general](../docs/architecture/overview.md)
- [Registro E0-04 — Viabilidad institucional](../docs/planning/e0-04-institutional-viability.md)
- [Instrucciones para agentes](../AGENTS.md)
- [Documentación oficial de Supabase](https://supabase.com/docs)
