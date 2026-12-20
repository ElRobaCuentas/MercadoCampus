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
│   │   └── cuenta/suspendida/
│   ├── lib/
│   │   ├── access/
│   │   └── supabase/
│   └── proxy.ts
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

`APP_ORIGIN` identifica el origen canónico que se usa para el retorno OAuth. Debe coincidir con el origen desde el que se abre `/acceso` y con el callback permitido en Supabase. En producción es obligatorio y debe ser un origen HTTPS; fuera de producción, si se omite o está vacío, se usa `http://127.0.0.1:3000`.

## Estado

G1-01 incorpora el modelo mínimo de cuenta, la renovación de sesión, las guardas de acceso y el aviso de suspensión. G1-03 conecta Google institucional y OTP con ese resolvedor. La evidencia se comprueba contra Supabase Auth en cada resolución de acceso; las sesiones por contraseña no habilitan el marketplace. El registro, el catálogo y la reactivación siguen pendientes.

En 05/06 se reportaron 12/12 escenarios funcionales, 2/2 integraciones, 35/35 unitarias y 69/69 pgTAP, además de lint y typecheck aprobados. La [guía local](../../docs/engineering/local-setup.md#integración-local-de-g1-01) describe requisitos, alcance y limpieza del arnés.

## Contrato de acceso para José

Referencia técnica del [contrato aprobado G1-01 en Notion](https://app.notion.com/p/43b0d0572b72814baea3c5e1ab3121c9). Las rutas acordadas son destinos, no evidencia de que sus pantallas ya existan:

| Ruta | Estado actual y entrega |
|---|---|
| `/` | Implementada como portada provisional; landing completa en G1-02. |
| `/acceso`, `/acceso/verificar`, `/auth/callback` | Implementadas en G1-03; callback OAuth como Route Handler. |
| `/registro` | Reservada para G1-05. |
| `/inicio` | Reservada para navegación privada G1-06. |
| `/terminos`, `/privacidad`, `/ayuda` | Destinos públicos reservados para G1-04. |
| `/cuenta/suspendida` | Aviso mínimo implementado en G1-01, fuera del marketplace. |
| `/cuenta/reactivar` | Reservada para Grupo 2. |

`getAccessView()` es una función de servidor que devuelve `{ ok: true, access }` o `{ ok: false }` ante error técnico. `AccessView` contiene `kind` y `entry`:

| `kind` | Destino previsto | Interpretación |
|---|---|---|
| `anonymous` | `/acceso` | Visitante: contenido público, sin catálogo, búsqueda, publicaciones ni perfiles. |
| `registration_required` | `/registro` | Identidad elegible con alta incompleta o sin cuenta; sin marketplace. |
| `institutional_access_unavailable` | `null` | No hay evidencia institucional confiable: denegar participación de forma recuperable. |
| `deactivated` | `/cuenta/reactivar` | Desactivación voluntaria; no se revierte al autenticarse. |
| `suspended` | `/cuenta/suspendida` | Sin marketplace: aviso propio; revisión y cierre de sesión cuando estén disponibles. |
| `marketplace` | `/inicio` | Cuenta habilitada; `canCreateOrPublishNewOffer` distingue activa (`true`) de restringida (`false`). |

La restricción solo bloquea crear o publicar nuevas ofertas, incluidos borradores no publicados; conserva las demás capacidades sujetas a sus propias reglas. La suspensión prevalece sobre elegibilidad no comprobable, desactivación y registro incompleto. La autorización administrativa es independiente de la participación comercial.

Juan mantiene el resolvedor y `authorizeAccess()` del lado servidor: comprueba sesión, cuenta, evidencia y operación; PostgreSQL aplica RLS. José consume la vista mínima para navegación y presentación, sin tratarla como credencial ni confiar en ocultar botones como control de acceso. Ante errores técnicos no se debe inventar un estado. La guarda distingue 401 sin sesión, 403 sin permiso y 503 ante error técnico; el aviso de indisponibilidad de la página de suspensión puede renderizar HTTP 200.

`entry` indica el destino acordado, no garantiza que ya exista. Usar la navegación acordada con Juan y no redirigir a rutas ausentes ni crear bucles o retornos externos. Consultar `docs/design/v37.excalidraw` y las decisiones funcionales vigentes antes de implementar interfaz, navegación o recorridos. La página suspendida no debe cargar el catálogo detrás del aviso.

## Validar autenticación local

- **OTP automatizado:** con Supabase local y Mailpit activos y con cuota de correo disponible, ejecutar `npm exec --workspace=web -- playwright test --config=playwright.auth.config.ts`. La prueba usa la aplicación real en el puerto 3102 y espera el intervalo nativo de reenvío.
- **Google y alternancia manual:** habilitar Google con la [configuración local de Supabase](../../supabase/README.md#google-oauth-local), conservar Mailpit y ejecutar `npm run dev`. Abrir `http://127.0.0.1:3000/acceso` en un contexto sin sesión. Completar Google con una cuenta institucional de prueba y comprobar que la app reconoce la identidad. Usar otro contexto sin sesión para entrar por OTP con el mismo correo; leer el código solo en Mailpit. Confirmar localmente que ambas sesiones corresponden al mismo `auth.users.id` y que los métodos son `oauth` y `otp`. En un contexto limpio, comprobar también la cancelación real y el rechazo de una cuenta ajena al dominio si está autorizada en la audiencia de Testing. No copiar identificadores, correos, códigos ni tokens a la evidencia compartida.

## Documentación relacionada

- [Repositorio principal](../../README.md)
- [Configuración del entorno local](../../docs/engineering/local-setup.md)
- [Supabase](../../supabase/README.md)
- [Instrucciones para agentes](../../AGENTS.md)
