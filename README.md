# Dialect Payments – Frontend Openpay

Frontend en **Angular 19** que funciona como **página de pago hospedada (hosted checkout)** para la plataforma Dialect Payments. Captura los datos de tarjeta del usuario final, los **tokeniza en el navegador con Openpay.js** (los datos sensibles nunca pasan por nuestros servidores) y envía únicamente el `token_id` al backend Laravel, que realiza el cargo o guarda la tarjeta en Openpay.

Soporta dos flujos:

| Flujo | Ruta | Descripción |
|-------|------|-------------|
| **Pago con token** (Payment Request) | `/pay/:uuid` | Cobro único con tarjeta, con soporte de **3D Secure**. |
| **Agregar tarjeta** (CardRequest / OneClick) | `/add-card/:uuid` | Guarda una tarjeta en el customer de Openpay para cobros posteriores sin re‑tokenizar. |

> El `uuid` lo genera el backend cuando un *sistema cliente* crea la solicitud. Sin un enlace válido, la app redirige a `/not-found`.

---

## 📑 Contenido

- [Arquitectura](#-arquitectura)
- [Tecnologías y versiones](#-tecnologías-y-versiones)
- [Instalación y ejecución](#-instalación-y-ejecución)
- [Configuración de entornos](#️-configuración-de-entornos)
- [Estructura del proyecto](#-estructura-del-proyecto)
- [Rutas](#️-rutas)
- [Endpoints consumidos (requests)](#-endpoints-consumidos-requests)
- [Flujo de pago](#-flujo-de-pago)
- [Tarjetas de prueba (Sandbox)](#-tarjetas-de-prueba-sandbox)
- [Manejo de errores](#️-manejo-de-errores)
- [Seguridad / PCI DSS](#-seguridad--pci-dss)
- [Documentación adicional](#-documentación-adicional)

---

## 🏗 Arquitectura

```
┌──────────────────┐   X-API-Key   ┌────────────────────┐        ┌──────────┐
│ Sistema Cliente  │──────────────►│  Laravel Backend   │◄──────►│ Openpay  │
│ (crea solicitud) │◄── webhook ───│  (API /api/v1)     │        │   API    │
└────────┬─────────┘               └─────────▲──────────┘        └────▲─────┘
         │ redirige al usuario               │ GET/POST /pay, /add-card│
         ▼                                   │                         │
┌──────────────────────────────────────────────────────┐   Openpay.js │
│        Angular Frontend (este proyecto)              │──────────────┘
│  PaymentComponent · AddCardComponent · Success/Error │  (tokenización)
└──────────────────────────────────────────────────────┘
```

| Componente | Responsabilidad |
|------------|-----------------|
| **Sistema Cliente** | Crea `payment-requests` / `card-requests` vía API con `X-API-Key` y redirige al usuario. |
| **Laravel Backend** | API segura; gestiona credenciales de Openpay, realiza cargos y envía webhooks. |
| **Angular Frontend** | Muestra el formulario, obtiene las llaves públicas, tokeniza la tarjeta y la envía al backend. |
| **Openpay.js** | Tokenización PCI‑compliant y generación del `device_session_id` (antifraude). |

---

## 🧰 Tecnologías y versiones

| Herramienta | Versión |
|-------------|---------|
| Angular (core, router, forms…) | `^19.2.0` |
| Angular CLI / build-angular | `^19.2.9` |
| TypeScript | `~5.7.2` |
| RxJS | `~7.8.0` |
| Zone.js | `~0.15.0` |
| PrimeNG / @primeng/themes | `^19.1.3` |
| PrimeIcons | `^7.0.0` |
| Tailwind CSS (+ `tailwindcss-primeui`) | `^3.4.17` (`^0.6.1`) |
| Openpay.js | `v1` (CDN: `openpay.v1.min.js`, `openpay-data.v1.min.js`) |
| Testing | Karma `~6.4` + Jasmine `~5.6` |

**Node.js recomendado:** `18.19+`, `20.11+` o `22.x` (versiones soportadas por Angular 19). Versiones más nuevas funcionan pero el CLI muestra *"Unsupported"*.

---

## 🚀 Instalación y ejecución

```bash
# 1. Instalar dependencias
npm install

# 2. Servidor de desarrollo (http://localhost:4200)
npm start            # ng serve

# 3. Build de producción (salida en dist/)
npm run build        # ng build

# Otros
npm run watch        # build en modo watch (development)
npm test             # pruebas unitarias con Karma
```

Para probar localmente abre una URL con un UUID válido creado por el backend, p. ej.:
`http://localhost:4200/pay/af7f7168-79e3-42ae-9201-8ac403ff2b1e`

> El archivo [src/.htaccess](src/.htaccess) se incluye para servir la SPA en Apache (rewrite a `index.html`).

---

## ⚙️ Configuración de entornos

| Archivo | Uso | `apiUrl` |
|---------|-----|----------|
| [environment.development.ts](src/environments/environment.development.ts) | `ng serve` / desarrollo | `http://localhost/proyecto-openpay-backend/public/api/v1` |
| [environment.ts](src/environments/environment.ts) | `ng build` (producción) | `https://dialectpayments.sejavirtual.com/openpay/production/api/v1` |

En el build de producción, `angular.json` reemplaza `environment.development.ts` por `environment.ts` (`fileReplacements`), por eso los servicios importan `environment.development`.

Para apuntar a *testing* descomenta la URL correspondiente en `environment.ts`:
`https://dialectpayments.sejavirtual.com/openpay/testing/api/v1`

> Las llaves de Openpay (`merchant_id`, `public_key`, `sandbox`) **no se configuran en el frontend**: las entrega el backend en `GET /pay/:uuid` y `GET /add-card/:uuid`, y el SDK se inicializa dinámicamente ([openpay.service.ts](src/app/core/services/openpay.service.ts)).

---

## 📁 Estructura del proyecto

```
src/
├── index.html                      # Carga Openpay.js y openpay-data.js
├── environments/                   # apiUrl por entorno
└── app/
    ├── app.routes.ts               # Rutas raíz (lazy loading)
    ├── app.config.ts
    ├── core/
    │   ├── constants/theme-presets/grips-theme.ts   # Tema PrimeNG
    │   └── services/openpay.service.ts              # Init SDK, tokenización, device session
    ├── features/
    │   ├── payment/                # Flujo /pay
    │   │   ├── services/payment.service.ts
    │   │   └── pages/ payment | payment-complete | payment-success | payment-error
    │   └── card/                   # Flujo /add-card
    │       ├── services/card-request.service.ts
    │       └── pages/ add-card | add-card-success | add-card-error
    └── shared/pages/not-found/
docs/                               # Guías de integración (ver abajo)
public/grips/                       # Logo / favicon
```

---

## 🗺️ Rutas

| Ruta | Componente | Descripción |
|------|-----------|-------------|
| `/pay/:uuid` | `PaymentComponent` | Formulario de pago |
| `/pay/:uuid/complete` | `PaymentCompleteComponent` | Retorno tras 3D Secure; consulta el estado del pago |
| `/pay/:uuid/success` | `PaymentSuccessComponent` | Pago exitoso |
| `/pay/:uuid/error` | `PaymentErrorComponent` | Pago fallido |
| `/add-card/:uuid` | `AddCardComponent` | Formulario para guardar tarjeta |
| `/add-card/:uuid/success` | `AddCardSuccessComponent` | Tarjeta guardada |
| `/add-card/:uuid/error` | `AddCardErrorComponent` | Error al guardar |
| `/not-found` (`''`, `**`) | `NotFoundComponent` | Enlace inválido o inexistente |

---

## 🔌 Endpoints consumidos (requests)

Todos son **públicos** (sin `X-API-Key`); la seguridad se basa en el UUID de la solicitud. Base: `environment.apiUrl`.

### Pago – [payment.service.ts](src/app/features/payment/services/payment.service.ts)

| Método | Endpoint | Descripción |
|--------|----------|-------------|
| GET | `/pay/{uuid}` | Info del pago + llaves públicas de Openpay |
| POST | `/pay/{uuid}` | Procesa el pago con el token |
| GET | `/pay/{uuid}/status` | Estado del pago (usado después de 3DS) |

**`GET /pay/{uuid}` → 200**
```json
{
  "ok": true,
  "data": {
    "uuid": "af7f7168-79e3-42ae-9201-8ac403ff2b1e",
    "amount": 1500.00,
    "currency": "MXN",
    "description": "Orden #12345 - Producto XYZ",
    "order_id": "ORD-12345",
    "customer": { "name": "Juan", "last_name": "Pérez", "email": "juan@example.com" },
    "cancel_url": "https://tu-app.com/pago-cancelado",
    "expires_at": "2026-02-20T21:30:00+00:00",
    "openpay": { "merchant_id": "mxxxxxxxx", "public_key": "pk_xxxxxxxx", "sandbox": true }
  }
}
```

**`POST /pay/{uuid}` – request**
```json
{
  "token_id": "kqgykn96i7bcs1wwhvgw",
  "device_session_id": "kR1MiQhz2otdIuUlQkbEyitIqVMiI16f"
}
```

**`POST /pay/{uuid}` → 200**
```json
{
  "ok": true,
  "data": {
    "redirect_url": "https://sandbox-api.openpay.mx/v1/.../3ds  (o success_url)",
    "charge": { "id": 123, "openpay_id": "tr2aw72fg4tc0tf3hopm", "status": "charge_pending", "authorization": null }
  }
}
```
El frontend redirige a `redirect_url` (pantalla 3DS del banco o `success_url`).

**`GET /pay/{uuid}/status` → 200**
```json
{
  "ok": true,
  "data": {
    "uuid": "af7f7168-...",
    "status": "paid",
    "amount": 1500.00,
    "currency": "MXN",
    "paid_at": "2026-02-20T21:05:32+00:00",
    "charge": { "status": "completed", "authorization": "801585", "card_brand": "visa", "card_last_four": "4242" }
  }
}
```

Estados posibles: `pending`, `processing`, `paid`, `failed`, `expired`, `cancelled`.

### Agregar tarjeta – [card-request.service.ts](src/app/features/card/services/card-request.service.ts)

| Método | Endpoint | Descripción |
|--------|----------|-------------|
| GET | `/add-card/{uuid}` | Info del CardRequest + llaves de Openpay |
| POST | `/add-card/{uuid}` | Guarda la tarjeta con el token |
| GET | `/add-card/{uuid}/status` | Estado del CardRequest |

**`POST /add-card/{uuid}` – request**
```json
{ "token_id": "kqgykn96i7bcs1wwhvgw", "device_session_id": "kR1MiQhz2otd..." }
```

**`POST /add-card/{uuid}` → 200**
```json
{
  "ok": true,
  "data": {
    "redirect_url": "https://tu-app.com/tarjeta-agregada",
    "card": { "id": "kqpn463sn0es49y5mxnx", "brand": "visa", "last_four": "1111",
              "holder_name": "Juan Pérez", "expiration_month": "12", "expiration_year": "28" }
  }
}
```

### Respuesta de error (ambos flujos)
```json
{
  "ok": false,
  "code": "PAYMENT_REQUEST_EXPIRED",
  "fatal": true,
  "message": "La solicitud de pago ha expirado."
}
```
`fatal: true` → se manda a la pantalla de error; `fatal: false` → el usuario puede reintentar en el formulario.

### Endpoints del sistema cliente (referencia, requieren `X-API-Key`)

Estos **no** los llama el frontend, pero son los que generan los enlaces:

```bash
curl -X POST {API}/payment-requests \
  -H "X-API-Key: YOUR_API_KEY" -H "Content-Type: application/json" \
  -d '{
    "amount": 1500.00,
    "currency": "MXN",
    "description": "Orden #12345",
    "callback_url": "https://tu-app.com/api/webhooks/payments",
    "success_url": "https://tu-app.com/pago-exitoso",
    "cancel_url": "https://tu-app.com/pago-cancelado",
    "customer": { "name": "Juan", "last_name": "Pérez", "email": "juan@example.com" },
    "use_3d_secure": true
  }'
# → { "data": { "uuid": "...", "payment_url": "https://<frontend>/pay/<uuid>" } }
```

| Método | Endpoint | Descripción |
|--------|----------|-------------|
| POST | `/payment-requests` | Crea solicitud de pago → `payment_url` |
| GET | `/payment-requests/{uuid}` | Consulta estado |
| DELETE | `/payment-requests/{uuid}` | Cancela (solo `pending`) |
| POST | `/customers` | Crea customer |
| POST | `/customers/{openpay_id}/card-requests` | Crea CardRequest → `add_card_url` |
| GET | `/customers/{openpay_id}/cards` | Lista tarjetas |
| DELETE | `/customers/{openpay_id}/cards/{cardId}` | Elimina tarjeta |
| PUT | `/customers/{openpay_id}/cards/{cardId}/default` | Tarjeta por defecto |

---

## 🔄 Flujo de pago

1. El sistema cliente crea un `payment-request` y redirige al usuario a `/pay/{uuid}`.
2. Angular llama `GET /pay/{uuid}`, inicializa Openpay.js con las llaves recibidas y genera el `device_session_id`.
3. El usuario captura la tarjeta → `OpenPay.token.create()` devuelve un `token_id`.
4. Angular envía `POST /pay/{uuid}` con `token_id` y `device_session_id`.
5. Si aplica **3D Secure**, se redirige al banco; al volver se llega a `/pay/{uuid}/complete`, que consulta `GET /pay/{uuid}/status`.
6. Se muestra éxito/error y el backend notifica al sistema cliente vía webhook (`callback_url`).

El flujo `/add-card/{uuid}` es equivalente pero guarda la tarjeta en lugar de cobrar.

---

## 💳 Tarjetas de prueba (Sandbox)

> Solo funcionan cuando el backend devuelve `openpay.sandbox = true`.

### Pagos (`/pay`)

| Tarjeta | Número | CVV | Resultado |
|---------|--------|-----|-----------|
| Visa (éxito) | `4242 4242 4242 4242` | 123 | ✅ Aprobada |
| Visa (3DS frictionless) | `4242 4242 4242 4242` con monto < $1000 | 123 | ✅ Frictionless |
| Visa (3DS challenge) | `4111 1111 1111 1111` | 123 | ✅ Con challenge |
| Mastercard | `5555 5555 5555 4444` | 123 | ✅ Aprobada |
| AMEX | `3782 8224 6310 005` | 1234 | ✅ Aprobada |
| Rechazada | `4000 0000 0000 0002` | 123 | ❌ Declinada |
| Fondos insuficientes | `4000 0000 0000 9995` | 123 | ❌ Sin fondos |

### Agregar tarjeta (`/add-card`)

| Tarjeta | Número | CVV | Resultado |
|---------|--------|-----|-----------|
| Visa | `4111 1111 1111 1111` | 123 | ✅ Aprobada |
| MasterCard | `5555 5555 5555 4444` | 123 | ✅ Aprobada |
| AMEX | `3456 7800 0000 007` | 1234 | ✅ Aprobada |
| Visa (falla) | `4000 0000 0000 0002` | 123 | ❌ Rechazada |
| Visa 3DS | `4000 0000 0000 0101` | 123 | 🔐 Redirige a 3DS |

### Datos complementarios

- **Vencimiento:** cualquier fecha futura (ej. `12/28`).
- **CVV:** cualquier 3 dígitos (4 para AMEX).
- **Titular:** cualquier nombre válido.

---

## ⚠️ Manejo de errores

### Errores del API

| HTTP | Código | Descripción |
|------|--------|-------------|
| 400 | `VALIDATION_ERROR` | Datos inválidos |
| 404 | `NOT_FOUND` / `CARD_REQUEST_NOT_FOUND` | UUID inexistente |
| 409 | `CANNOT_PROCESS` / `CARD_REQUEST_INVALID_STATUS` | Ya procesado o cancelado |
| 410 | `PAYMENT_REQUEST_EXPIRED` / `CARD_REQUEST_EXPIRED` | Solicitud expirada |
| 500 | `OPENPAY_ERROR` | Error al comunicarse con Openpay |

### Errores de Openpay.js (tokenización)

| Código | Descripción |
|--------|-------------|
| 1001 | Error de conexión |
| 2001 | Cuenta no existe |
| 2002 | Cuenta desactivada |
| 2003 | Llave inválida |
| 2004 | Número de tarjeta inválido |
| 2005 | Fecha de expiración inválida |
| 2006 | CVV inválido |
| 2007 | Tarjeta expirada |
| 2008 | Tarjeta reportada |

### Errores del cargo (Openpay)

| Código | Descripción | Acción |
|--------|-------------|--------|
| 1001 | Sin fondos | Usar otra tarjeta |
| 1002 | Tarjeta declinada | Usar otra tarjeta |
| 1003 | Tarjeta expirada | Actualizar datos |
| 1004 | CVV inválido | Verificar CVV |
| 1005 | Fecha inválida | Verificar fecha |
| 3001 | Tarjeta no soporta 3DS | Usar otra tarjeta |
| 3003 | 3DS falló | Reintentar |

---

## 🔒 Seguridad / PCI DSS

- Los datos de tarjeta se **tokenizan en el navegador**; el frontend nunca envía PAN ni CVV al backend.
- Solo viajan `token_id` y `device_session_id`.
- Las llaves privadas de Openpay viven únicamente en el backend (cifradas).
- Las URLs `/pay/:uuid` y `/add-card/:uuid` expiran (`PAYMENT_REQUEST_EXPIRES_MINUTES`, 30 min por defecto).
- Usar siempre HTTPS en producción.

---

## 📚 Documentación adicional

| Documento | Contenido |
|-----------|-----------|
| [docs/PAYMENT_TOKEN_INTEGRATION_GUIDE.md](docs/PAYMENT_TOKEN_INTEGRATION_GUIDE.md) | Integración completa de pagos, 3DS, webhooks y firma |
| [docs/ANGULAR_ONECLICK_GUIDE.md](docs/ANGULAR_ONECLICK_GUIDE.md) | Flujo de agregar tarjeta (CardRequest / OneClick) |
| [docs/BACKEND_REQUIREMENTS.md](docs/BACKEND_REQUIREMENTS.md) | Requerimientos al backend (códigos HTTP, flag `fatal`, `redirect_url`) |
| [CHANGELOG.md](CHANGELOG.md) | Historial de cambios |

- [Documentación Openpay.js](https://www.openpay.mx/docs/openpayjs.html)
