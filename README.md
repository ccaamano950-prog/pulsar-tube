# Pulsar Tube

## Pasos para activarlo (una sola vez)

1. **Base de datos:** ya está aplicada (`supabase/migrations/revision_de_videos.sql`).
2. **Tu usuario:** Supabase > Authentication > Users > Add user (tu correo y una contraseña, marcando "Auto Confirm User").
3. **Abrir registros:** Authentication > Sign In / Providers > activar "Allow new users to sign up" y desactivar "Confirm email".
4. **Claves:** Edge Functions > Secrets:
   - `OWNER_EMAIL` (el mismo correo del paso 2)
   - `B2_KEY_ID` y `B2_APP_KEY` (Backblaze > Application Keys, con lectura y escritura en `pulsar-tube-videos-cc`)
   - `OPENROUTER_API_KEY`
   - En Backblaze, en el bucket: Lifecycle Settings > "Keep only the last version" (para que lo borrado no siga ocupando espacio).
5. **Publicar la página:** GitHub > Settings > Pages > Deploy from a branch > `main` / root.
6. **Olvidé mi contraseña:** Authentication > URL Configuration > Site URL y Redirect URLs: `https://ccaamano950-prog.github.io/pulsar-tube/`

Nunca escribas las claves secretas en el código.

## Lo que todavía falta
- La música no se revisa (solo las imágenes).
- Comentarios, reacciones, suscripciones, historial y guardados no se guardan todavía.

## Estado al 27-12-2026 (guardado)

Funciona: subida a Backblaze, revisión de derechos, canales, publicidad por día, país y ciudad privados, contador de reproducciones, Shorts (menos de 1 minuto) y videos de hasta 3 horas, canal del dueño primero.

Falta probar o hacer:
- Campañas de publicidad y pago con tarjeta (falta `MP_ACCESS_TOKEN`).
- Registro de otra persona y aprobación de sus videos (activar registros en Supabase).
- Confirmar la "URL del sitio" en Supabase.
- Ideas pendientes: botón de WhatsApp y sección Tendencias.
- Límite actual de peso: 500 MB.
