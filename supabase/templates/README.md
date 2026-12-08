# Correos de autenticación · Muévete.hoy

Plantillas HTML en español (Venezuela), con la marca en negro, punto amarillo y hoy coral. Las plantillas son archivos fuente; GitHub Pages no las activa en Supabase Auth.

## Diseño y remitente

Los botones de acción tienen ancho natural (no ocupan toda la tarjeta), texto de 14 px, altura aproximada de 44 px y esquinas de 8 px. El contenedor es fluido, con un máximo de 480 px y estilos en línea compatibles con clientes de correo. El nombre visible deseado es Muévete.hoy. El dominio .caracas no está delegado en DNS público; no usar hola@muevete.caracas como dirección SMTP. Una alternativa pendiente de creación y verificación es muevete.hoy@onebyonecx.com. No cambiar el remitente operativo hasta verificar el nuevo buzón.

## Activación en Supabase
Proyecto existente: mgnxulbyeicgcivnsksx.
Abrir Authentication > Email Templates y copiar el HTML completo en el tipo de correo correspondiente. Guardar cada cambio. No sustituir las variables de autenticación.

| Tipo | Archivo | Asunto |
|---|---|---|
| recovery | reset-password.html | Restablece tu contraseña · Muévete.hoy |
| confirmation | confirm-signup.html | Confirma tu correo · Muévete.hoy |
| invite | invite.html | ¡Estás invitado a Muévete.hoy! · Muévete.hoy |
| magic_link | magic-link.html | Tu enlace de acceso · Muévete.hoy |
| email_change | change-email.html | Confirma el cambio de correo · Muévete.hoy |
| reauthentication | reauthentication.html | Tu código de verificación · Muévete.hoy |

En la configuración SMTP existente, cambiar únicamente Sender name a Muévete.hoy. Mantener el remitente autorizado caracas.hoy@onebyonecx.com y sus credenciales mientras no exista un nuevo buzón verificado. No desactivar las confirmaciones ni modificar las URL de redirección.

Pruebas: solicitar recuperación y confirmación con cuentas autorizadas, comprobar asunto, remitente, HTML y destino del enlace. Si el proveedor de correo consume el enlace al escanearlo, revisar la documentación de Supabase sobre email prefetching antes de cambiar el flujo de autenticación.

Documentación: https://supabase.com/docs/guides/auth/auth-email-templates

## Integración en el sitio
- Acceso sin contraseña: el usuario existente solicita un enlace desde el formulario de inicio de sesión; `shouldCreateUser:false` evita altas automáticas.
- Cambio de correo: desde Mi cuenta > Correo electrónico y seguridad; las confirmaciones dependen de la configuración segura de Supabase.
- Reautenticación: código solicitado desde Cambiar contraseña; el servidor valida el nonce si corresponde.
- Invitaciones: enviar exclusivamente desde el panel administrativo de Supabase (Authentication > Users); el enlace de invitación debe redirigir a `https://hernandezfsantos-dotcom.github.io/caracasmiciudad/market/`. No publicar claves de administración en el navegador.
- El envío, la recepción y el remitente real requieren verificación en el proyecto activo; estos archivos no sustituyen la configuración de Auth.
