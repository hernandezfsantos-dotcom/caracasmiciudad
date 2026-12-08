# Correos de autenticación · Muévete.caracas

Plantillas HTML en español (Venezuela), con la marca en negro, punto amarillo y caracas coral. Las plantillas son archivos fuente; GitHub Pages no las activa en Supabase Auth.

## Diseño y remitente

Los botones de acción tienen ancho natural (no ocupan toda la tarjeta), texto de 14 px, altura aproximada de 44 px y esquinas de 8 px. El contenedor es fluido, con un máximo de 480 px y estilos en línea compatibles con clientes de correo. El nombre visible deseado es Muévete.caracas. El dominio .caracas no está delegado en DNS público; no usar hola@muevete.caracas como dirección SMTP. Una alternativa pendiente de creación y verificación es muevete.caracas@onebyonecx.com. No cambiar el remitente operativo hasta verificar el nuevo buzón.

## Activación en Supabase
Proyecto existente: mgnxulbyeicgcivnsksx.
Abrir Authentication > Email Templates y copiar el HTML completo en el tipo de correo correspondiente. Guardar cada cambio. No sustituir las variables de autenticación.

| Tipo | Archivo | Asunto |
|---|---|---|
| recovery | reset-password.html | Restablece tu contraseña · Muévete.caracas |
| confirmation | confirm-signup.html | Confirma tu correo · Muévete.caracas |
| invite | invite.html | ¡Estás invitado a Muévete.caracas! · Muévete.caracas |
| magic_link | magic-link.html | Tu enlace de acceso · Muévete.caracas |
| email_change | change-email.html | Confirma el cambio de correo · Muévete.caracas |
| reauthentication | reauthentication.html | Tu código de verificación · Muévete.caracas |

En la configuración SMTP existente, cambiar únicamente Sender name a Muévete.caracas. Mantener el remitente autorizado caracas.hoy@onebyonecx.com y sus credenciales mientras no exista un nuevo buzón verificado. No desactivar las confirmaciones ni modificar las URL de redirección.

Pruebas: solicitar recuperación y confirmación con cuentas autorizadas, comprobar asunto, remitente, HTML y destino del enlace. Si el proveedor de correo consume el enlace al escanearlo, revisar la documentación de Supabase sobre email prefetching antes de cambiar el flujo de autenticación.

Documentación: https://supabase.com/docs/guides/auth/auth-email-templates
