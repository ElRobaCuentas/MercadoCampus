# Configuración del entorno local

Esta guía describe cómo preparar un entorno de desarrollo independiente para MercadoCampus.

## 1. Requisitos

| Herramienta | Versión o requisito |
|---|---|
| Node.js | 24.24.0 |
| npm | 11.21.3 |
| Supabase CLI | 3.7.0, incluida como dependencia del proyecto |
| Git | Instalado y operativo |
| Docker | Motor de contenedores operativo |
| PowerShell | Para los scripts de activación en Windows |

En Windows se recomienda Docker Desktop con backend WSL 2.

No es necesario instalar PostgreSQL, Supabase CLI, Next.js, Vitest o Playwright globalmente.

## 2. Obtener el repositorio

```powershell
git clone https://github.com/ElRobaCuentas/MercadoCampus.git
cd MercadoCampus
```

Cada desarrollador puede elegir la ubicación de su repositorio y herramientas.

## 3. Configurar Node.js y npm

Instalar las versiones indicadas en los requisitos.

Comprobar:

```powershell
node --version
npm.cmd --version
```

Las versiones deben coincidir con `engines.node` y `engines.npm` del [`package.json` raíz](../../package.json), que también declara la versión de npm en `packageManager`.

[`.node-version`](../../.node-version) debe coincidir con `engines.node`: el [workflow de CI](../../.github/workflows/ci.yml) lee ese archivo para configurar Node.js en ambos jobs e instala explícitamente la versión de npm declarada en `package.json`.

Si se utilizan distintas versiones de Node.js para otros proyectos, puede emplearse el script de activación incluido en el repositorio.

## 4. Configurar la activación en Windows

Copiar la plantilla de configuración:

```powershell
Copy-Item scripts/environment.example.ps1 scripts/environment.local.ps1
```

Editar environment.local.ps1 indicando:

- MC_NODE_HOME: directorio que contiene node.exe y npm.cmd.
- MC_PLAYWRIGHT_HOME: directorio destinado a los navegadores de Playwright.

Crear previamente el directorio elegido para los navegadores.

Activar el entorno:

```powershell
.\scripts\activate.ps1
```

El script necesita que `node.exe`, `npm.cmd` y el directorio de navegadores existan. Verifica las versiones, antepone Node.js al `PATH` de la sesión, establece `PLAYWRIGHT_BROWSERS_PATH` y cambia el directorio actual a la raíz del repositorio. No modifica el `PATH` global. Si no se usa este mecanismo, basta con tener las versiones correctas de Node.js y npm en el `PATH`; Playwright puede instalar Chromium en su ubicación predeterminada.

`environment.local.ps1` es **código ejecutable**: la activación lo carga en el contexto del script. Crearlo a partir de la plantilla local y no ejecutar una copia ajena sin revisarla. No incorporarlo al repositorio.

La activación debe realizarse en cada terminal nueva cuando se utilice este mecanismo.

## 5. Instalar las dependencias

Desde la raíz del repositorio:

```powershell
npm.cmd ci --strict-peer-deps
```

El archivo package-lock.json garantiza la instalación de las versiones registradas.

No utilizar --force ni --legacy-peer-deps para resolver incompatibilidades sin investigar su causa.

**ESLint en E0:** el ejecutable del workspace es 10.17.0. El preset de Next.js admite ESLint `>=9`, pero los plugins transitivos Import, JSX A11y y React todavía declaran pares hasta 9; npm conserva una resolución 9.39.5 y avisa que esa rama ya no tiene soporte. La instalación estricta y lint pasan con el lockfile actual. No se cambia el ejecutable a una rama fuera de soporte: revisar la resolución cuando los plugins declaren soporte para 10.

## 6. Preparar Supabase local

Iniciar Docker y comprobar su funcionamiento:

```powershell
docker version
docker compose version
```

Iniciar Supabase:

```powershell
npx.cmd supabase start
```

La primera ejecución descargará las imágenes Docker necesarias.

Consultar los servicios:

```powershell
npx.cmd supabase status
```

No compartir públicamente la salida completa de este comando, ya que contiene credenciales locales.

No es necesario vincular un proyecto remoto.

Para validar la sintaxis y los valores de la configuración sin leer archivos de entorno:

```powershell
npx.cmd supabase config validate
```

Con `--resolve-env`, el comando además lee la terminal y los archivos de entorno disponibles, incluido `supabase/.env.local` si existe, y comprueba que las referencias `env()` puedan resolverse.

### Reconstruir la base de datos local

Para aplicar las migraciones y el seed desde cero:

```powershell
npx.cmd supabase db reset
```

Este comando elimina la base de datos local y la reconstruye aplicando las migraciones y el seed. Es una operación destructiva sobre los datos locales.

En la CLI 3.7.0 el destino es local por defecto. Para E0, no agregar `--remote`; comprobar el contexto de Docker y que el stack seleccionado pertenece al bootstrap antes de borrar sus datos. `npm.cmd exec -- supabase migration list` permite inspeccionar el historial local.

La reconstrucción local se validó el 17/12/2026. El historial de migraciones quedó vacío y las cuatro pruebas pgTAP de `supabase/tests/bootstrap_test.sql` se aprobaron después del reset. Supabase puede mostrar una advertencia esperada al ignorar `migrations/.gitkeep`.

El modelo mínimo `accounts` y sus permisos se incorporaron después de esa reconstrucción histórica; consultar las migraciones vigentes en [Supabase](../../supabase/README.md). Para aplicarlas sin borrar datos, revisar primero el historial y usar `supabase migration up`.

### Habilitar Google OAuth local

El proveedor `google` se declara en `supabase/config.jsonc` con `enabled: false` y `skip_nonce_check: false`. Conservar `skip_nonce_check` en `false`: el flujo web previsto usa redirección OAuth y no requiere omitir la comprobación de nonce.

La configuración versionada usa `http://127.0.0.1:3000` en `auth.site_url` e incluye `http://127.0.0.1:3000/auth/callback` en `auth.additional_redirect_urls`. En Google Cloud, el cliente OAuth debe tener registrados:

- Origen JavaScript: `http://127.0.0.1:3000`.
- Redirect URI: `http://127.0.0.1:54321/auth/v1/callback`.
- Como usuarios de prueba, las cuentas que se usarán localmente si el cliente está en modo de prueba.

La plantilla versionada es `supabase/.env.example` y no contiene secretos. La copia operativa es `supabase/.env.local`, excluida por `supabase/.gitignore`. No compartir sus valores ni incluirla en el índice de Git.

1. Confirmar que la copia local está ignorada y no registrada en Git:

```powershell
git check-ignore -v -- supabase/.env.local
git ls-files -- supabase/.env.local
```

`git check-ignore` debe mostrar la regla de exclusión y `git ls-files` no debe devolver nada. Si `.env.local` ya está registrado en el índice, detenerse: `.gitignore` no deja de rastrear archivos ya registrados.

2. Crear la copia privada si todavía no existe:

```powershell
if (-not (Test-Path -LiteralPath "supabase/.env.local")) {
  Copy-Item supabase/.env.example supabase/.env.local
}
```

3. Editar `supabase/.env.local` y asignar:

- `SUPABASE_AUTH_EXTERNAL_GOOGLE_ENABLED=true`.
- `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID` con el ID del cliente OAuth.
- `SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET` con el secreto del cliente OAuth.

La CLI 3.7.0 reconoce esos nombres como overrides de `auth.external.google`. Las variables ya definidas en la terminal tienen precedencia sobre los archivos locales. No usar variables `NEXT_PUBLIC_*` para estas credenciales.

4. Validar la configuración y los archivos de entorno:

```powershell
npx.cmd supabase config validate --resolve-env
```

Este comando valida la sintaxis de `config.jsonc` y las referencias `env()`; los overrides directos `SUPABASE_AUTH_EXTERNAL_GOOGLE_*` se aplican y validan al resolver la configuración en `supabase start` (o `supabase status`). Pueden aparecer advertencias `env_unset` de otras variables opcionales no configuradas; no invalidan la comprobación si el comando termina con éxito.

5. Reiniciar Supabase local para aplicar la configuración:

```powershell
npx.cmd supabase stop
npx.cmd supabase start
```

`supabase stop` conserva los volúmenes locales. No usar `stop --no-backup`, que los elimina, ni `db reset`, que reconstruye la base de datos. No reiniciar solo el contenedor de Auth: `start` vuelve a crear los servicios con la configuración nueva.

6. Con la aplicación disponible en `http://127.0.0.1:3000` (por ejemplo, mediante `npm.cmd run dev`), comprobar el servicio y abrir el flujo OAuth:

```powershell
curl.exe --fail --silent --show-error http://127.0.0.1:54321/auth/v1/health
Start-Process "http://127.0.0.1:54321/auth/v1/authorize?provider=google"
```

El flujo de comprobación debe abrirse en una ventana privada y probarse por separado con cada cuenta de prueba. El resultado esperado es que Google redirija al callback de Supabase, que Auth registre la identidad en Supabase Studio local y que el navegador vuelva a `http://127.0.0.1:3000` sin error. Probar también la cancelación del consentimiento y verificar que no crea una sesión nueva.

Estas comprobaciones validan Google ↔ Supabase Auth; no prueban por sí solas las sesiones SSR de la aplicación. La URL de retorno directa puede contener tokens: no copiarla, registrarla ni compartir capturas o archivos HAR. Al finalizar, confirmar que `supabase/.env.local` sigue ignorado y fuera del índice de Git.

### Restringir el alta al dominio institucional

El hook Before User Created rechaza cualquier alta cuyo correo no pertenezca exactamente al dominio `unmsm.edu.pe`, sin distinguir mayúsculas. La regla se aplica cuando Supabase Auth intenta crear un usuario por Google OAuth o por un futuro flujo de alta con correo. No impide el inicio de sesión de cuentas existentes.

La función se define en la migración `supabase/migrations/20261219000000_restrict_signup_to_institutional_email.sql`, dentro del esquema privado `auth_hooks`. Supabase Auth la ejecuta con el rol `supabase_auth_admin`; `PUBLIC`, `anon`, `authenticated` y `service_role` no tienen `USAGE` sobre el esquema ni `EXECUTE` sobre la función. El hook se activa en `supabase/config.jsonc`.

El hook controla la creación de cuentas, no la autorización ni cada inicio de sesión. No revalida usuarios existentes al refrescar sesiones o cambiar correo, y no intercepta escrituras SQL directas. La confirmación de correo está activada y el alta por correo queda sujeta al hook y a la confirmación del buzón. La autorización sobre datos del marketplace seguirá dependiendo de permisos y RLS.

Con el stack local en ejecución, aplicar la migración y validarla sin reconstruir la base:

1. Confirmar el contexto de Docker y que la migración pendiente es la esperada:

```powershell
docker context show
npx.cmd supabase config validate
npx.cmd supabase migration list
```

`config validate` comprueba la sintaxis y los valores de la configuración versionada; no valida que Auth pueda ejecutar la función. Revisar todas las migraciones pendientes antes de aplicarlas: `migration up` aplica las pendientes, no solo la del hook.

2. Aplicar las migraciones pendientes sobre la base existente:

```powershell
npx.cmd supabase migration up
npx.cmd supabase migration list
```

No usar `supabase db reset`: elimina los datos locales. Si la migración falla, detenerse antes de reiniciar Supabase.

3. Ejecutar las pruebas pgTAP con la migración aplicada:

```powershell
npm.cmd run test:db
```

`supabase/tests/institutional_signup_hook_test.sql` valida la regla de dominio y los permisos efectivos de la función.

4. Reiniciar Supabase para que Auth cargue la configuración del hook:

```powershell
npx.cmd supabase stop
npx.cmd supabase start
curl.exe --fail --silent --show-error http://127.0.0.1:54321/auth/v1/health
```

`supabase stop` conserva los volúmenes locales. No usar `stop --no-backup`.

5. Validar el rechazo en Google OAuth en una ventana privada. Antes del intento, anotar en Studio local los conteos de `auth.users`, `auth.identities` y `auth.sessions`. Abrir el flujo OAuth:

```powershell
Start-Process "http://127.0.0.1:54321/auth/v1/authorize?provider=google"
```

Completar el consentimiento con la cuenta personal autorizada como usuario de prueba en Google Cloud. El retorno debe mostrar el error de política del hook y los tres conteos deben permanecer iguales: no se crea usuario, identidad ni sesión. No copiar ni compartir correos, URLs de retorno, tokens ni capturas de sesión. Después, iniciar sesión con la cuenta institucional existente y confirmar que obtiene una sesión nueva.

La aceptación de una nueva alta institucional se comprueba en las pruebas pgTAP. Una prueba OAuth de alta institucional nueva requeriría otra cuenta institucional autorizada en Google Cloud; no eliminar ni reemplazar la cuenta existente para realizarla.

### Enviar OTP con Mailpit o Resend

`auth.email.enable_confirmations` está en `true`. Los códigos OTP tienen 6 dígitos, caducan a los 600 segundos y admiten un reenvío cada 60 segundos (`auth.email.max_frequency`). Las plantillas `magic_link` y `confirmation` usan `supabase/templates/email-otp.html`, que muestra `{{ .Token }}` y no incluye enlaces de autenticación. `recovery` y `email_change` usan `supabase/templates/email-action-unavailable.html`, que no entrega códigos ni enlaces porque `amr=otp` puede corresponder a verificaciones por enlace. Los endpoints nativos de esos flujos siguen disponibles y sus solicitudes pueden consumir la cuota de correo.

Mailpit sigue siendo el transporte predeterminado. `auth.email.smtp.enabled` está en `false`; el bloque SMTP apunta a `smtp.resend.com` en el puerto 465 para habilitarlo solo durante una prueba manual. La cuenta de Resend usa el remitente de prueba `onboarding@resend.dev`. Ese remitente solo entrega al correo propietario de la cuenta de Resend: antes de intentar una entrega real, confirmar en privado que coincide con el correo del usuario institucional existente. Si no coincide, Resend rechaza el envío a ese destinatario y la prueba real queda bloqueada; no comprar dominios ni modificar la cuenta de Resend para evitarlo.

Agregar las variables siguientes a `supabase/.env.local`, conservando las de Google y sin versionar el archivo. No copiar la clave en `supabase/.env.example`, en documentación ni en la terminal:

```dotenv
SUPABASE_AUTH_EMAIL_SMTP_ENABLED=false
SUPABASE_AUTH_EMAIL_SMTP_PASS=<clave Sending access de Resend>
```

La terminal tiene precedencia sobre `.env.local`. La variable `SUPABASE_AUTH_EMAIL_SMTP_ENABLED` solo se activa en la sesión de prueba; si se deja en `true` en el archivo privado, Mailpit deja de ser el transporte predeterminado. La clave de Resend es la contraseña SMTP y no debe usarse en variables `NEXT_PUBLIC_*`.

#### Validar con Mailpit

1. Confirmar que el SMTP externo está desactivado, validar la configuración y reiniciar Supabase:

```powershell
$env:SUPABASE_AUTH_EMAIL_SMTP_ENABLED = 'false'
npx.cmd supabase config validate --resolve-env
npx.cmd supabase stop
npx.cmd supabase start
curl.exe --fail --silent --show-error http://127.0.0.1:54321/auth/v1/health
```

`supabase stop` conserva los volúmenes. No usar `stop --no-backup` ni `db reset`.

2. Anotar en Supabase Studio local el UUID y el conteo de `auth.users` de la cuenta institucional existente. Usar solo la clave publicable local y la dirección de esa cuenta:

```powershell
$authUrl = 'http://127.0.0.1:54321/auth/v1'
$headers = @{ apikey = (Read-Host 'Clave publicable de Supabase local') }
$email = Read-Host 'Correo institucional de la cuenta existente'
$expectedUserId = Read-Host 'UUID de esa cuenta'

Invoke-RestMethod -Method Post -Uri "$authUrl/otp" -Headers $headers `
  -ContentType 'application/json' `
  -Body (@{ email = $email; create_user = $false } | ConvertTo-Json -Compress) |
  Out-Null
```

3. Abrir `http://127.0.0.1:54324`, comprobar que el mensaje muestra un código de 6 dígitos y no un enlace de acceso, y verificar el OTP sin imprimirlo:

```powershell
$otp = Read-Host 'Código OTP recibido' -AsSecureString
$token = [pscredential]::new('otp', $otp).GetNetworkCredential().Password
try {
  $result = Invoke-RestMethod -Method Post -Uri "$authUrl/verify" -Headers $headers `
    -ContentType 'application/json' `
    -Body (@{ email = $email; token = $token; type = 'email' } | ConvertTo-Json -Compress)

  [bool]($result.access_token -and $result.user.id -eq $expectedUserId)
} finally {
  Remove-Variable otp, token, result -ErrorAction SilentlyContinue
}
```

El resultado debe ser `True`. En Studio, el conteo de `auth.users` debe seguir igual y la identidad de Google debe apuntar al mismo UUID. La verificación puede añadir una identidad de correo bajo ese UUID: lo exigible es que no cree otro usuario. No eliminar identidades ni sesiones para limpiar la prueba.

Para comprobar que el hook institucional sigue activo, se puede hacer un intento separado con `create_user: true` y un correo ficticio ajeno al dominio. Debe fallar sin crear usuario, identidad ni sesión. No usar un correo real ajeno ni borrar cuentas existentes.

#### Validar el recorrido inverso OTP → Google

Este recorrido comprueba que una cuenta creada primero por OTP conserva su UUID cuando después inicia sesión con Google con el mismo correo. Requiere una cuenta institucional de prueba que todavía no exista en Supabase local y que esté autorizada como usuario de prueba en el cliente OAuth. No eliminar cuentas existentes sin autorización expresa.

1. Con Mailpit como transporte y el stack en ejecución, solicitar el alta por OTP con `create_user: true`:

```powershell
$authUrl = 'http://127.0.0.1:54321/auth/v1'
$headers = @{ apikey = (Read-Host 'Clave publicable de Supabase local') }
$email = Read-Host 'Correo institucional de prueba'

Invoke-RestMethod -Method Post -Uri "$authUrl/otp" -Headers $headers `
  -ContentType 'application/json' `
  -Body (@{ email = $email; create_user = $true } | ConvertTo-Json -Compress) |
  Out-Null
```

2. Abrir `http://127.0.0.1:54324`, verificar el código de 6 dígitos y conservar el UUID sin imprimirlo:

```powershell
$otp = Read-Host 'Código OTP recibido' -AsSecureString
$token = [pscredential]::new('otp', $otp).GetNetworkCredential().Password
try {
  $result = Invoke-RestMethod -Method Post -Uri "$authUrl/verify" -Headers $headers `
    -ContentType 'application/json' `
    -Body (@{ email = $email; token = $token; type = 'email' } | ConvertTo-Json -Compress)

  $otpUserId = $result.user.id
} finally {
  Remove-Variable otp, token, result -ErrorAction SilentlyContinue
}
```

3. Con el mismo correo, abrir el flujo de Google en una ventana privada y completar el consentimiento:

```powershell
Start-Process "http://127.0.0.1:54321/auth/v1/authorize?provider=google"
```

4. En Supabase Studio local, comprobar que existe un único usuario para ese correo, que su UUID coincide con `$otpUserId` y que tiene dos identidades: correo y Google. El inicio de sesión con Google no debe crear otro usuario. No copiar ni compartir correos, UUID, códigos, tokens ni capturas de sesión.

#### Validar con Resend

1. Con la clave `SUPABASE_AUTH_EMAIL_SMTP_PASS` ya cargada en `supabase/.env.local`, activar SMTP externo solo en esa terminal, validar y reiniciar:

```powershell
$env:SUPABASE_AUTH_EMAIL_SMTP_ENABLED = 'true'
npx.cmd supabase config validate --resolve-env
npx.cmd supabase stop
npx.cmd supabase start
curl.exe --fail --silent --show-error http://127.0.0.1:54321/auth/v1/health
```

Si la validación falla, detenerse sin mostrar el valor de las variables privadas. El límite actual de `auth.rate_limit.email_sent` es de 2 correos por hora: no repetir solicitudes ni aumentar el límite para esta prueba.

2. Repetir la solicitud y verificación de OTP de los pasos anteriores contra el mismo correo institucional y el mismo `$expectedUserId`. Confirmar la recepción en el buzón de esa cuenta y el envío en el panel de Resend. La API puede responder correctamente aunque la entrega falle; el criterio de aceptación incluye la recepción real, el mismo UUID y el mismo conteo de `auth.users`.

Si Resend rechaza el remitente o el destinatario, o falla la conexión SMTP, Auth no reintenta automáticamente por Mailpit. No registrar ni compartir códigos, tokens, URL de retorno ni la clave.

3. Restaurar Mailpit y retirar el override de la sesión:

```powershell
$env:SUPABASE_AUTH_EMAIL_SMTP_ENABLED = 'false'
npx.cmd supabase stop
npx.cmd supabase start
Remove-Item Env:SUPABASE_AUTH_EMAIL_SMTP_ENABLED
```

#### Limitaciones de esta configuración

- El registro con correo y contraseña sigue habilitado para direcciones institucionales, pero ahora requiere confirmar el buzón. El hook no reemplaza esa confirmación. No se añadieron políticas de contraseña, interfaces de alta, recuperación ni verificación de correo.
- La confirmación de correo usa la plantilla `confirmation` con un código. Verificar un código de alta desde una interfaz queda fuera de esta tarea; no se implementan pantallas ni flujos adicionales.
- La prueba real con Resend solo cubre el correo propietario de la cuenta de Resend. No demuestra entregas a otros destinatarios ni a dominios verificados.
- El resultado `True` de `/verify` acredita una sesión para el UUID esperado, no la entrega del correo. La entrega debe comprobarse en el buzón y en Resend.

## 7. Configurar la aplicación web

```powershell
Copy-Item apps/web/.env.example apps/web/.env.local
```

Editar apps/web/.env.local con los valores del entorno local:

- NEXT_PUBLIC_SUPABASE_URL: URL de la API local.
- NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: clave publicable del entorno local.
- APP_ORIGIN: origen canónico de la aplicación; la plantilla incluye `http://127.0.0.1:3000`. Se usa para construir el retorno OAuth. En producción es obligatorio y debe ser un origen HTTPS; fuera de producción, si se omite o está vacío, se usa el origen local de loopback.

Obtener estos valores mediante supabase status.

Usar únicamente una clave `sb_publishable_…`: los clientes rechazan otros formatos, incluidas las claves JWT heredadas. No utilizar claves secretas o privilegiadas en variables NEXT_PUBLIC.

### Configurar el canal de vigencia institucional

Con Supabase local activo, aplicar las migraciones pendientes revisadas y el seed local de documentos provisionales. La migración crea `mc_institutional_writer` sin LOGIN; si el rol compatible ya existe en el clúster, conserva su contraseña y LOGIN. El rol no debe ser superusuario, tener membresías ni acceso directo a tablas. Un `supabase db reset` completo puede recrear el clúster y eliminar el rol y su credencial: en ese caso hay que volver a provisionarlo. No usar reset para aplicar la migración de avance.

Para una instalación nueva, habilitar LOGIN y asignar una contraseña local aleatoria y exclusiva mediante un procedimiento privado, por ejemplo `\password mc_institutional_writer` en `psql` interactivo. No reemplazar una contraseña existente que ya funcione ni usar la contraseña de `postgres`. En `apps/web/.env.local`, archivo privado ignorado por Git, agregar `MC_INSTITUTIONAL_WRITER_URL` con la URL PostgreSQL del rol y host `127.0.0.1:54322`; el formato es `postgresql://mc_institutional_writer:<contraseña-local>@127.0.0.1:54322/postgres`. No imprimir ni compartir el valor, ni usar el prefijo `NEXT_PUBLIC_`. Reiniciar Next.js después de configurar la variable.

Sin ese canal, Google y OTP pueden autenticar pero no registrar la vigencia institucional. Antes de cualquier despliegue remoto debe aprobarse y validarse un canal seguro fuera de loopback: el escritor actual solo admite el host local.

#### Actualizar G1-05 ya aplicado

La migración `20261221000000_registration_email_forward.sql` reemplaza las funciones existentes conservando sus permisos y propietarios. Compara sin distinguir mayúsculas los correos institucionales válidos de Auth, JWT, identidad Google y constancia; no modifica filas ni credenciales. Para actualizar una base local existente, desde la raíz y con el stack local correcto seleccionado:

1. Consultar el historial con `npx.cmd supabase migration list` y revisar **todas** las migraciones pendientes. Continuar solo si son las esperadas y existe un respaldo apropiado.
2. Ejecutar `npx.cmd supabase migration up`. La CLI 3.7.0 apunta al entorno local por defecto; no agregar `--remote`. El comando aplica todas las migraciones pendientes, no únicamente esta.
3. Verificar el historial y ejecutar las pruebas focalizadas correspondientes. No se requiere `db reset`, recrear el rol ni cambiar su contraseña. La aplicación actualizada también debe estar desplegada para normalizar los correos en TypeScript.

## 8. Instalar Chromium

```powershell
npm.cmd exec --workspace=web -- playwright install chromium
```

Si se ha activado el entorno mediante el script, Playwright utilizará el directorio configurado por el desarrollador.

## 9. Iniciar la aplicación

```powershell
npm.cmd run dev
```

Abrir http://127.0.0.1:3000. El servidor web de desarrollo escucha solo en loopback.

Detener el servidor con Ctrl+C cuando sea necesario.

## 10. Ejecutar las validaciones

Con las dependencias instaladas, Supabase local en ejecución y Chromium instalado según los pasos anteriores, ejecutar desde la raíz del repositorio en este orden:

```powershell
npm.cmd run lint
npm.cmd run typecheck
npm.cmd run test
npm.cmd run test:db
npm.cmd run build
npm.cmd run test:e2e
npm.cmd run test:integration
npm.cmd run test:auth:revocation
npm.cmd run test:auth
```

- `typecheck` genera los tipos de Next.js antes de ejecutar TypeScript; no requiere una compilación previa.
- `test:db` requiere Supabase local en ejecución.
- `test:e2e` requiere Chromium y la compilación de `build`; Playwright inicia su propio servidor en el puerto 3100 y comprueba la portada y el CSS computado de Tailwind.
- `test:integration` requiere Chromium, Docker y Supabase local activos, migraciones aplicadas, Mailpit local y el puerto 3101 libre. No requiere `.env.local` de la aplicación ni una compilación previa. Consulta la CLI sin imprimir credenciales y exige la API `http://127.0.0.1:54321`; la aplicación de prueba separada escucha en `127.0.0.1:3101` y no incorpora sus rutas al build de producción. Excluye la suite de autenticación.
- `test:auth:revocation` requiere Docker, Supabase local y Mailpit sin relay. Crea identidades ficticias únicas y elimina sus sesiones y mensajes; no necesita Chromium ni el canal escritor. CI lo ejecuta en el job de base de datos.
- `test:auth` requiere Chromium, Docker, Supabase local activo, Mailpit local, migraciones y seed aplicados, el rol escritor provisionado y `MC_INSTITUTIONAL_WRITER_URL` disponible para el servidor de prueba. Puede cargarse desde el entorno del proceso o desde `apps/web/.env.local`; no requiere compilación previa. Playwright inicia la aplicación real en `127.0.0.1:3102` con `APP_ORIGIN` explícito y respeta el intervalo real de reenvío de 60 segundos.

### Integración local de G1-01

El arnés en `apps/web/tests/integration/` reutiliza el proxy, los clientes, el resolvedor y el aviso de suspensión reales. Además del smoke de Storage, crea dos identidades ficticias únicas por corrida y obtiene sesiones reales mediante OTP capturados por Mailpit (`127.0.0.1:54324`). Antes de enviar, comprueba que Auth usa el SMTP de Mailpit local y que este no tiene relay ni reenvío configurados; no usar SMTP externo ni identidades institucionales reales.

Las cuentas ficticias se preparan con SQL privilegiado solo para los fixtures; las consultas que verifican la autorización usan las sesiones ordinarias y la clave publicable. El lector institucional controlado vive exclusivamente en el arnés: un archivo temporal asocia los UUID y correos de prueba. No es una fuente de elegibilidad para la aplicación ni un bypass de sus reglas.

Se comprueban estados de cuenta, acceso cruzado bajo RLS, aviso por URL directa y navegación pública. Para provocar una renovación real sin cambiar la configuración global, se envejece el vencimiento almacenado en una copia de la cookie de prueba; se verifica que el proxy propaga la sesión renovada al servidor y al cliente. Al finalizar, el arnés elimina solo las cuentas, identidades y mensajes de la corrida y el archivo temporal, y comprueba la limpieza. Si una ejecución se interrumpe o falla la limpieza, revisar sus fixtures antes de repetir; no ejecutar un reset ni borrar datos ajenos.

En 05/06 se reportaron 12/12 escenarios funcionales, 2/2 pruebas de integración, 35/35 unitarias y 69/69 pgTAP, además de lint y typecheck aprobados. Es evidencia de esa ejecución local, no de CI ni de una nueva ejecución al leer esta guía. G1-03 incorporó después el acceso web y G1-05 implementa el registro y la vigencia institucional local; sus validaciones pendientes y el canal remoto se describen en la documentación de la aplicación.

### Integración local de G1-03

`npm.cmd run test:auth` recorre `/acceso` y `/acceso/verificar` contra la aplicación real en el puerto 3102, captura los OTP desde Mailpit y comprueba el rechazo de dominio, el código inválido, el reenvío, la sesión SSR renovada y la navegación del callback. Usa correos ficticios con el dominio institucional y elimina únicamente sus propios fixtures. Puede ejecutarse después de `test:integration`: cada suite usa un puerto y correos distintos.

**Evidencia del cierre local de E0:** en Windows con Node 24.24.0, npm 11.21.3 y Docker Desktop pasaron la instalación estricta, lint, typecheck, las seis pruebas Vitest, el build y ambos smoke de Playwright. El reset local aplicó el seed, dejó cero migraciones y pasó las cuatro aserciones de pgTAP. `npm audit` no reportó avisos para el lockfile en esa ejecución. La reproducción independiente y la primera ejecución de CI en Ubuntu siguen pendientes.

## 11. Herramientas de desarrollo asistido por IA

El repositorio incluye configuración compartida para OpenCode y Engram.

Las herramientas deben instalarse y configurarse individualmente en cada computadora.

Antes de utilizar agentes:

- Leer AGENTS.md.
- Verificar que OpenCode reconoce la configuración del repositorio.
- Comprobar que Engram resuelve `mercadocampus` como identificador efectivo. La [configuración de Engram](../../.engram/config.json) declara `MercadoCampus`; esa diferencia de mayúsculas ya se comprobó en el bootstrap E0.
- Inicializar el índice local de CodeGraph cuando se utilice esta herramienta.
- Mantener las credenciales y memorias personales fuera del repositorio.

Plan deniega las herramientas por defecto y habilita solo herramientas de análisis concretas. La configuración resuelta se comprobó con OpenCode 1.19.6 mediante `opencode --pure debug agent plan`: las herramientas mutantes de MCP no listadas quedan denegadas. Este control no es un aislamiento del sistema operativo: configuraciones externas, plugins y sus procesos pueden alterar el comportamiento. Revisar los permisos efectivos tras cambiar de perfil o versión. Reiniciar OpenCode después de editar la configuración para aplicarla.

### Registro de skills

El registro de skills (`.atl/skill-registry.md` y su caché `.atl/.skill-registry.cache.json`) es un archivo generado, no versionado e independiente en cada computadora. Contiene rutas absolutas locales, por lo que el directorio `.atl/` completo está excluido mediante `.gitignore`.

- Versión validada localmente: Gentle AI 4.4.0.
- Regeneración automática: al iniciar OpenCode en el repositorio, el plugin correspondiente de Gentle AI ejecuta la actualización del registro.
- Regeneración manual:

```powershell
gentle-ai skill-registry refresh --cwd . --force
```

El registro solo indexa skills ya presentes en el entorno; no instala ni distribuye skills. Que una skill figure en el registro no garantiza que esté instalada en otra computadora: cada desarrollador debe instalar las skills acordadas. Cuando se incorporen skills específicas del proyecto, estas deberán versionarse como archivos del repositorio en una ubicación escaneada por el registro, por ejemplo `skills/` o `.opencode/skills/`, para que ambos desarrolladores dispongan de las mismas.

La memoria local de un agente no sustituye la documentación compartida.

## 12. Finalizar una sesión de trabajo

Detener el servidor de desarrollo con Ctrl+C.

Si no se necesita continuar utilizando Supabase:

```powershell
npx.cmd supabase stop
```

No es necesario eliminar contenedores, imágenes o volúmenes.

## 13. Seguridad

- No utilizar datos reales de estudiantes durante el desarrollo local.
- No incorporar archivos .env.local, secretos o configuraciones personales a Git.
- Mantener `supabase/.env.local` fuera del índice de Git y verificar su exclusión antes de completarlo; `supabase/.env.example` es la única plantilla versionable y debe conservar valores vacíos o de ejemplo.
- No vincular ni modificar entornos remotos sin autorización.
- No exponer los servicios locales a Internet.
- En Docker Desktop se observó que la API, PostgreSQL, Studio y el correo de prueba se publican en todas las interfaces IPv4 e IPv6 del host (`54321` a `54324`). Las URLs de loopback de la guía no restringen Docker. Usar una red de confianza, restringir conexiones entrantes con el firewall y detener el stack cuando no se utilice.
- No ejecutar operaciones destructivas sin comprender su alcance.

Antes de publicar, revisar la lista final de archivos y los commits que se enviarán. Confirmar que `.env.example` contiene solo valores de ejemplo y que los archivos locales, secretos, rutas personales y artefactos generados no forman parte del contenido destinado a GitHub. Las reglas de exclusión no retiran archivos que ya estén en el índice o historial.

## 14. Criterios de reproducción

El entorno se considera reproducido cuando el desarrollador puede:

- Activar las versiones correctas de Node.js y npm.
- Instalar las dependencias desde el lockfile.
- Iniciar y detener Supabase local.
- Configurar e iniciar la aplicación web.
- Ejecutar correctamente las validaciones disponibles.
- Utilizar las herramientas de desarrollo acordadas.
- Trabajar sin depender de rutas, credenciales o configuraciones de otro desarrollador.

La reproducción debe comprobarse de manera independiente en cada computadora.
