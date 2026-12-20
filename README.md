# TechDesk — Sistema Full-Stack de Tickets de Soporte, Órdenes de Servicio e Inventario

Aplicación web full-stack para gestionar un taller de soporte técnico y mantenimiento de equipos de cómputo: control de órdenes de servicio por folio, asignación de técnicos, inventario de refacciones con descuento automático transaccional, seguimiento con notas internas/públicas, exportación real a Excel (`.xlsx`) y generación de órdenes de servicio imprimibles en PDF.

> Proyecto de portafolio desarrollado por **Manuel Minutti Moreno** (Ingeniería en TICs) · GitHub: [@minutti2109](https://github.com/minutti2109).

---

## Arquitectura

```mermaid
flowchart LR
    U[Navegador Web] --> F["Frontend (React 19 + Vite + Tailwind v4)"]
    F -->|"/api (REST + JWT)"| B["Backend (Node.js + Express 5)"]
    B -->|"SQL + Transacciones"| D[("SQLite (node:sqlite, WAL)")]
```

---

## Funcionalidades principales

- **Autenticación y control de acceso por roles (RBAC):**
  - Hashing seguro con `crypto.scrypt` + comparación `timingSafeEqual` y tokens **JWT (HMAC-SHA256)**.
  - **Administrador:** métricas globales, ingresos, gestión de usuarios/roles, eliminación de registros, clientes, inventario y todas las órdenes.
  - **Técnico:** diagnóstico, cambio de estados, asignación, carga de refacciones (con descuento automático en stock), notas internas y públicas.
  - **Cliente:** portal de autoservicio donde crea solicitudes, consulta **únicamente sus órdenes**, deja comentarios y descarga su orden en PDF.
- **Órdenes de servicio / Tickets:**
  - Folio secuencial automático (`TD-AAAA-0001`).
  - Flujo de estados: *Recibido → Diagnóstico → En reparación → Espera refacción → Listo → Entregado / Cancelado*.
  - Búsqueda y filtros combinables por texto, estado y prioridad.
  - **Orden de servicio imprimible / PDF** con datos de cliente, equipo, diagnóstico, refacciones, mano de obra, garantía y firmas.
- **Inventario transaccional de refacciones:**
  - Al agregar una refacción a un ticket se ejecuta una **transacción SQL** que valida existencias, descuenta el stock y recalcula el total automáticamente.
  - Si se elimina la refacción o la orden, el stock se restaura automáticamente.
  - Alertas de stock bajo/agotado y ajuste rápido `+/-`.
- **Reportes y exportación:**
  - Exportación real a **Excel (`.xlsx` con SheetJS)**: autofiltro, formato moneda (`$#,##0.00`), fórmulas vivas (`SUM`/`IF`) con valor en caché, hoja de **Resumen por Estado** en Órdenes, y **Margen % / Valor Inventario** en Inventario (con sanitización contra *formula injection*).
  - Dashboard con KPIs, distribución por estado y carga de trabajo por técnico.
- **Diseño responsivo y accesible:**
  - Tablas responsivas con encabezados fijos y modales nativos `<dialog>` con manejo de foco y tecla `Esc`.

---

## Cuentas de demostración

La base de datos se crea y llena automáticamente con datos realistas en el primer arranque:

| Rol | Correo | Contraseña |
|---|---|---|
| Administrador | `admin@techdesk.mx` | `Admin123!` |
| Técnico | `carlos@techdesk.mx` | `Tecnico123!` |
| Cliente | `cliente@techdesk.mx` | `Cliente123!` |

---

## Ejecución local

### Requisitos
- **Node.js 22.5+** (probado en Node 24; usa `node:sqlite` nativo sin compilación extra).

### Opción 1: Windows (1 clic)
Ejecuta **`Start-TechDesk.bat`** y se abrirá automáticamente en `http://localhost:5173`.

### Opción 2: Terminal manual
```bash
# Terminal 1 — Backend API (puerto 4000)
cd backend
npm install
npm start

# Terminal 2 — Frontend React (puerto 5173)
cd frontend
npm install
npm run dev
```

### Opción 3: Docker Compose
```bash
docker compose up --build
```
Disponible en `http://localhost:8080`.

---

## Endpoints principales de la API

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| `POST` | `/api/auth/login` | Público | Inicia sesión y devuelve JWT |
| `POST` | `/api/auth/register` | Público | Registro de cuenta cliente |
| `GET` | `/api/auth/me` | Autenticado | Datos del usuario actual |
| `GET` | `/api/dashboard` | Autenticado | KPIs y gráficas por rol |
| `GET / POST` | `/api/tickets` | Autenticado | Listar / crear órdenes |
| `GET` | `/api/tickets/:id` | Autenticado | Detalle completo de orden |
| `PATCH` | `/api/tickets/:id` | Admin / Técnico | Actualizar estado, diagnóstico y costos |
| `DELETE` | `/api/tickets/:id` | Admin | Eliminar orden y devolver stock |
| `POST / DELETE` | `/api/tickets/:id/parts` | Admin / Técnico | Agregar / quitar refacción (transaccional) |
| `POST` | `/api/tickets/:id/comments` | Autenticado | Agregar comentario o nota interna |
| `GET / POST / PATCH` | `/api/inventory` | Admin / Técnico | Gestión de inventario de refacciones |
| `GET / POST / PATCH` | `/api/customers` | Admin / Técnico | Gestión de clientes |
| `GET / POST / PATCH / DELETE` | `/api/users` | Admin | Gestión completa de usuarios y roles |

---

## Estructura del proyecto

```text
TechDesk/
├── backend/
│   ├── Dockerfile
│   ├── .env.example
│   ├── package.json
│   └── src/
│       ├── auth.js      # scrypt hashing + JWT HMAC-SHA256 + middlewares RBAC
│       ├── db.js        # Esquema SQLite (node:sqlite) + datos semilla
│       └── server.js    # API REST Express 5
├── frontend/
│   ├── Dockerfile
│   ├── nginx.conf
│   ├── package.json
│   ├── vite.config.js
│   └── src/
│       ├── api.js
│       ├── App.jsx
│       ├── components/  # Login, Dashboard, Tickets, Modal, Inventario, Clientes, Usuarios
│       └── utils/       # Formateo MXN, exportación Excel (.xlsx) y orden imprimible PDF
├── docker-compose.yml
├── Start-TechDesk.bat
└── README.md
```
