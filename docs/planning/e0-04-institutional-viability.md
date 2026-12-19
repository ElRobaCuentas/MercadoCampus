# E0-04 — Viabilidad institucional

Registro técnico de la validación local de la autenticación institucional de MercadoCampus.

Fecha de evidencias: 19/12/2026.

## Estado

- Viabilidad técnica: validada localmente.
- Implementación funcional: pendiente.
- E0-04 no se declara integrado ni cerrado definitivamente.

Este documento registra la evidencia de que los mecanismos de identidad institucional seleccionados son viables en el entorno local. No constituye la integración funcional de la autenticación en la aplicación ni el cierre definitivo de E0-04.

## Alcance validado

La validación abarcó Google OAuth, la restricción de creación de usuarios al dominio institucional, la autenticación mediante OTP por correo con Mailpit y Resend, y la conservación de una identidad única en ambos sentidos entre Google y OTP.

El procedimiento operativo y las precauciones de configuración se documentan en la [guía de configuración local](../engineering/local-setup.md). Este registro no duplica esos procedimientos.

## Evidencias

- Google OAuth funcional con una cuenta institucional real de la UNMSM.
- Cancelación del flujo OAuth sin creación de una sesión adicional.
- Rechazo de dominios ajenos mediante Google y mediante OTP utilizando el hook Before User Created.
- 39/39 pruebas pgTAP aprobadas.
- Registro y autenticación mediante OTP con Mailpit.
- Entrega real de OTP mediante Resend al correo institucional.
- Verificación satisfactoria del código recibido mediante Resend.
- Identidad única validada en ambos sentidos: Google → OTP y OTP → Google, conservando el UUID correspondiente.
- Resultado final del recorrido inverso: un usuario, dos identidades y dos sesiones.
- Mailpit restaurado como transporte predeterminado.
- Supabase Auth operativo después de restaurar la configuración local.

No se incorporan correos, UUID, tokens, códigos OTP, credenciales ni secretos en este registro.

## Commits

- `8638c63` — `feat(auth): configure local Google OAuth`
- `dfa4a08` — `feat(auth): restrict signup to institutional email`
- `b9daa26` — `chore(git): ignore local Supabase SQL snippets`
- `eabc917` — `feat(auth): configure Resend SMTP and email OTP`

La existencia de estos commits no implica integración a `main`, despliegue ni cierre definitivo de E0-04.

## Limitaciones

- La validación con Google Workspace se realizó con una cuenta institucional real de la UNMSM. No se observaron restricciones para dicha cuenta; este resultado no se generaliza a toda la UNMSM.
- El cliente OAuth de Google está configurado en modo Testing.
- Resend utiliza un remitente de prueba con restricciones de destinatarios. El dominio de envío definitivo está pendiente.
- No existe infraestructura remota de Supabase configurada.
- El hook restringe la creación de usuarios, pero no constituye por sí solo un sistema completo de autorización institucional.
- La integración funcional con Next.js, las sesiones de aplicación, los perfiles, la revocación y los permisos corresponden a tareas posteriores.
- El registro con correo y contraseña sigue habilitado para direcciones institucionales y requiere confirmación del buzón. No se implementaron políticas de contraseña ni interfaces de alta, recuperación o verificación.

## Pendientes

- Integrar Supabase Auth con Next.js y las sesiones de aplicación.
- Implementar perfiles, revocación y permisos.
- Definir el dominio de envío definitivo de Resend.
- Configurar la infraestructura remota de Supabase cuando corresponda.
- Evaluar y completar el sistema de autorización institucional requerido por el producto.
- Determinar el cierre definitivo e integración de E0-04 conforme al proceso del equipo.

## Referencias

- [Arquitectura general](../architecture/overview.md)
- [Configuración del entorno local](../engineering/local-setup.md)
- [Documentación de Supabase](../../supabase/README.md)
- [Instrucciones para agentes](../../AGENTS.md)
