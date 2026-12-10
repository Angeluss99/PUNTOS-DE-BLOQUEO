# Activar el modo editor (inicio de sesión, edición y fotos compartidas)

Sin estos pasos el mapa funciona igual, pero solo en modo lectura con `data/bloqueos.json`.
Todo se hace en **dash.cloudflare.com**, en la misma cuenta donde está el proyecto `puntos-de-bloqueo`.

## 1. Crear la base de datos (D1)
1. Menú **Storage & databases → D1 SQL Database → Create**.
2. Nombre: `monitor-eventos` → **Create**.
   (No hace falta crear tablas: la app las crea sola la primera vez.)

## 2. Crear el almacén de fotos (R2)
1. Menú **Storage & databases → R2 Object Storage**. La primera vez Cloudflare pide activar R2 (el plan gratuito incluye 10 GB; puede pedir registrar un medio de pago aunque no cobre).
2. **Create bucket** → nombre `monitor-fotos` → **Create bucket**. Déjalo **privado** (las fotos se sirven a través del sitio).

## 3. Conectar ambos al proyecto
1. **Workers & Pages → puntos-de-bloqueo → Settings → Bindings → Add**.
2. **D1 database** → *Variable name*: `DB` → base: `monitor-eventos` → Save.
3. **Add → R2 bucket** → *Variable name*: `PHOTOS` → bucket: `monitor-fotos` → Save.

## 4. Crear la clave de instalación
1. **Settings → Variables and Secrets → Add**.
2. Tipo **Secret**, nombre `SETUP_KEY`, valor: una frase larga que solo tú conozcas. Save.
   Solo sirve para crear la primera cuenta de administrador.

## 5. Volver a publicar
**Deployments →** en el último despliegue, menú **⋯ → Retry deployment**. Los enlaces del paso 3 se aplican desde este despliegue.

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
