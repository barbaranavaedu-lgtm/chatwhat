# WhatsApp Chatbot & Bulk Message Sender (Guía de Ejecución)

Este sistema modular e inteligente permite administrar auto-respuestas persistentes con SQLite y realizar envíos masivos personalizados a través de plantillas de Excel, CSV o pegado directo desde celdas de hojas de cálculo.

---

## 📋 Requisitos Previos

Asegúrate de tener instalado en tu computadora:
1. **Node.js** (versión 18 o superior).
2. **pnpm** (gestor de paquetes global). Si no lo tienes instalado, ejecútalo en la terminal:
   ```bash
   npm install -g pnpm
   ```

---

## 🚀 Pasos para Iniciar la Aplicación (Cada vez que la uses)

### ⚡ Método Automático (Recomendado en Windows)
Simplemente ve a la carpeta del proyecto y haz **doble clic** en el archivo:
👉 **`start.bat`** (ubicado en la raíz del proyecto).

* **¿Qué hace este script?**
  1. Levanta de forma automática el servidor del backend en una ventana.
  2. Levanta el servidor del frontend en otra ventana de comandos.
  3. Espera 3 segundos y abre automáticamente tu navegador web predeterminado en: [**http://localhost:5173**](http://localhost:5173).

---

### 🛠️ Método Manual (Alternativo)
Si prefieres iniciar cada servicio por separado, abre tu terminal en la raíz del proyecto y ejecuta:

1. **Iniciar el servidor Backend (Base de Datos + WhatsApp Web Client)**:
   ```bash
   pnpm --filter whatsapp-chatbot-backend dev
   ```
2. **Iniciar el cliente Frontend (Dashboard UI) en otra terminal**:
   ```bash
   pnpm --filter frontend dev
   ```
3. **Abrir en tu navegador**:
   👉 [**http://localhost:5173**](http://localhost:5173)

---

## 📲 Vinculación de WhatsApp y Persistencia

1. **Primera vez / Sesión nueva**:
   - En el dashboard verás un código QR. Escanéalo con tu cámara de WhatsApp móvil (en la sección **Dispositivos vinculados**).
   - Verás en pantalla el cambio de estado a **🟢 Conectado** y **¡Sesión Activa!**
2. **Siguientes ejecuciones (Persistencia)**:
   - La sesión de WhatsApp Web se guarda automáticamente de forma local en la carpeta `backend/.wwebjs_auth/`.
   - Las configuraciones de delays y triggers dinámicos se almacenan en `backend/database.sqlite`.
   - **No tendrás que volver a escanear el QR** la próxima vez que inicies las terminales; el bot se conectará de forma transparente.

---

## 🛠️ Comandos de utilidad (Raíz del proyecto)
* **Instalar todas las dependencias**: `pnpm install`
* **Compilar para producción**: `pnpm build`
