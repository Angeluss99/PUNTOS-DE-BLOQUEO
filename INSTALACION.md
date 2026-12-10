# Activar el modo editor (inicio de sesión, edición y fotos compartidas)

Sin estos pasos el mapa funciona igual, pero solo en modo lectura con `data/bloqueos.json`.
Todo se hace en **dash.cloudflare.com**, en la misma cuenta donde está el proyecto `puntos-de-bloqueo`.

## 1. Crear la base de datos (D1)
1. Menú **Storage & databases → D1 SQL Database → Create**.
2. Nombre: `monitor-eventos` → **Create**.
   (No hace falta crear tablas: la app las crea sola la primera vez.)

## 2. Crear la base para fotos (D1, sin tarjeta)
1. **Storage & databases → D1 SQL Database → Create**.
2. Nombre: `monitor-fotos-db` → **Create**. Es una base aparte: tiene sus propios 500 MB y no usa espacio de tus otros proyectos.

## 3. Conectar ambas bases al proyecto
1. **Workers & Pages → puntos-de-bloqueo → Settings → Bindings (Encuadernaciones) → Add**.
2. **D1 database** → *Variable name*: `DB` → base: `monitor-eventos` → Save.
3. **Add → D1 database** → *Variable name*: `FOTOS` → base: `monitor-fotos-db` → Save.
   (Opcional, más adelante: si activas R2 con tarjeta, conecta un bucket con el nombre `PHOTOS` y las fotos nuevas irán ahí.)

## Espacio de fotos
- Cada foto se comprime en el celular a unos 150–250 KB; 500 MB ≈ 2 500 fotos.
- Al llegar al **80 %** aparece un aviso amarillo para los editores; al 98 % ya no deja subir más.
- **Editar → Evento → Espacio de fotos y depuración** muestra el uso y permite al administrador borrar las fotos de eventos archivados o las de más de N días.

## 4. Crear la clave de instalación (si aún no la creaste)
1. **Settings → Variables and Secrets → Add**.
2. Tipo **Secret**, nombre `SETUP_KEY`, valor: una frase larga que solo tú conozcas. Save.
   Solo sirve para crear la primera cuenta de administrador.

## 5. Volver a publicar
Cada vez que cambies enlaces o variables: **Deployments →** en el último despliegue, menú **⋯ → Retry deployment**. Los enlaces del paso 3 se aplican desde este despliegue.

## 6. Crear tu cuenta de administrador
1. Abre `https://puntos-de-bloqueo.pages.dev`. Aparece **Crear la cuenta de administrador**.
2. Escribe la clave del paso 4, tu usuario, nombre y contraseña (10+ caracteres, con letras y números).
3. Listo: aparece la barra **Editar** arriba del mapa.

## 7. Dar acceso a tu equipo
**Editar → Usuarios → Agregar usuario**. Dos roles:
- **Editor:** agrega, edita, mueve y quita puntos, tramos, zonas y fotos; cambia el título; archiva eventos.
- **Administrador:** además borra eventos definitivamente y crea o desactiva usuarios.

Para pasar los bloqueos actuales al nuevo sistema: **Editar → Evento → Importar puntos del archivo de datos**.

## Seguridad
- Contraseñas guardadas con hash (PBKDF2) y sal; nunca en texto.
- Tras 5 intentos fallidos el usuario y la red quedan bloqueados 15 minutos.
- Sesión de 12 horas en cookie segura (HttpOnly, SameSite=Strict).
- Cualquier cambio queda en **Historial** con usuario y hora.
- Quien no inicia sesión solo puede ver el mapa.
