# Rifa Navideña (GitHub Pages + Google Sheets + Apps Script)

Sistema de rifa de 100 números (`01` al `00`) con bloqueo temporal ("en pausa") mientras el comprador realiza el pago por **Nequi o Llave** y envía su comprobante por **WhatsApp**.

---

## Archivos del proyecto

- [index.html](index.html): Página principal lista para GitHub Pages.
- [styles.css](styles.css): Estilos navideños y estados de los números (disponible, seleccionado, en pausa, vendido).
- [config.js](config.js): URL de Google Apps Script, valor del número (`$15.000 COP`), Nequi/WhatsApp y tiempo de pausa (`30` minutos).
- [app.js](app.js): Lógica del comprador (reserva atómica, temporizador, WhatsApp) y panel del organizador protegido por PIN.
- [google-apps-script/Code.gs](google-apps-script/Code.gs): Backend que guarda los números en Google Sheets y evita que dos personas aparten el mismo número al tiempo.

---

## Paso 1: Configurar Google Sheets + Apps Script

1. Crea una hoja nueva en [Google Sheets](https://sheets.google.com/) (por ejemplo: `Rifa Navidad`).
2. En el menú superior ve a **Extensiones → Apps Script**.
3. Borra el contenido que viene por defecto y pega todo el contenido de `google-apps-script/Code.gs`.
4. **Cambia tu PIN de organizador**:
   - En la línea `const DEFAULT_ADMIN_PIN = "2026";` cámbialo por el PIN que prefieras (o configúralo en *Configuración del proyecto → Propiedades del script* con clave `ADMIN_PIN`).
5. Guarda el proyecto (`Ctrl + S`).
6. En la barra superior del editor selecciona la función **`setup`** y haz clic en **Ejecutar** (te pedirá autorizar permisos sobre tu hoja de cálculo; acepta en *Configuración avanzada → Ir a proyecto*). Esto creará automáticamente la pestaña **`Rifa`** con los 100 números (`01` al `00`).

---

## Paso 2: Publicar el Apps Script como Web App

1. Arriba a la derecha haz clic en **Implementar → Nueva implementación**.
2. En tipo (ícono de engranaje), elige **Aplicación web**.
3. Configura exactamente así:
   - **Ejecutar como:** `Yo` (tu cuenta de Google).
   - **Quién tiene acceso:** `Cualquier usuario` (necesario para que tus conocidos puedan apartar números desde GitHub Pages sin iniciar sesión en Google).
4. Haz clic en **Implementar** y copia la **URL de la aplicación web** (termina en `/exec`).

> **Importante:** si después editas `Code.gs`, vuelve a hacer **Implementar → Administrar implementaciones → Editar (lápiz) → Nueva versión**, para que los cambios se reflejen en la URL.

---

## Paso 3: Conectar el frontend

1. Abre [config.js](config.js).
2. Pega tu URL en `APPS_SCRIPT_URL`:
   ```js
   APPS_SCRIPT_URL: "https://script.google.com/macros/s/TU_ID_AQUI/exec",
   ```
3. Guarda el archivo.

---

## Paso 4: Desplegar en GitHub Pages

1. Crea un repositorio en GitHub (puede ser público o privado según tu plan; para páginas gratuitas suele ser público) y sube estos archivos a la rama `main`:
   - `index.html`
   - `styles.css`
   - `config.js`
   - `app.js`
   *(No hace falta subir `rifa_navidad.html` ni `google-apps-script/`, aunque tampoco afecta si están).*
2. En tu repositorio de GitHub ve a **Settings → Pages**.
3. En **Source**, selecciona **Deploy from a branch** → rama **`main`** y carpeta **`/ (root)`** → **Save**.
4. En 1 o 2 minutos GitHub te dará tu enlace público (ej. `https://tuusuario.github.io/rifa-navidad/`) listo para compartir por WhatsApp.

---

## Cómo funciona en el día a día

1. **Comprador:** elige sus números → ingresa nombre y WhatsApp → pulsa **Apartar números (30 min)**.
   - Los números pasan a estado **En pausa** en Google Sheets; nadie más puede seleccionarlos.
   - Le aparece el botón **Enviar comprobante por WhatsApp** con el código de reserva (ej. `NAV-4K9P`), los números y el total.
2. **Organizador:** cuando recibes el comprobante por Nequi/WhatsApp, entras al botón **🔐 Acceso organizador** en el pie de página (o agregas `?admin=1` a tu URL), pones tu PIN y presionas **✅ Confirmar pago** sobre esa reserva.
   - Los números pasan a **Vendido** y quedan bloqueados permanentemente.
   - Si pasaron los 30 minutos y la persona nunca pagó, los números se liberan automáticamente (o puedes liberarlos manualmente antes desde el mismo panel).
