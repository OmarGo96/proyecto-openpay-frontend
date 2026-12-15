# 🔧 Requerimientos de Backend para Simplificar el Frontend

> **Versión:** 1.0.0  
> **Última actualización:** 12 de marzo de 2026  
> **Contexto:** Actualmente el frontend (`payment.component.ts` y `add-card.component.ts`) contiene lógica de negocio que debería residir exclusivamente en el backend. Este documento especifica los cambios necesarios en la API para eliminar esa lógica del cliente.

---

## 📋 Tabla de Contenidos

1. [Resumen Ejecutivo](#1-resumen-ejecutivo)
2. [REQ-01: Códigos HTTP semánticos en GET /pay/:uuid](#2-req-01-códigos-http-semánticos-en-get-payuuid)
3. [REQ-02: Códigos HTTP semánticos en GET /add-card/:uuid](#3-req-02-códigos-http-semánticos-en-get-add-carduuid)
4. [REQ-03: Traducción de errores de Openpay en el backend](#4-req-03-traducción-de-errores-de-openpay-en-el-backend)
5. [REQ-04: Flag fatal en respuestas de error](#5-req-04-flag-fatal-en-respuestas-de-error)
6. [REQ-05: URL de redirección en respuesta exitosa del POST](#6-req-05-url-de-redirección-en-respuesta-exitosa-del-post)
7. [Impacto en el Frontend](#7-impacto-en-el-frontend)

---

## 1. Resumen Ejecutivo

| # | Requerimiento | Prioridad | Código frontend que elimina |
|---|---|---|---|
| REQ-01 | HTTP semánticos en `GET /pay/:uuid` | Alta | `loadPaymentInfo()` — bloque de evaluación de `status` |
| REQ-02 | HTTP semánticos en `GET /add-card/:uuid` | Alta | `loadCardRequestInfo()` — bloque de evaluación de `status` |
| REQ-03 | Traducción de errores de Openpay | Alta | `handleBackendError()` — mapa de códigos `3xxx`, `1xxx`, `2xxx` |
| REQ-04 | Flag `fatal` en respuestas de error | Media | `handleBackendError()` — lógica fatal/recuperable |
| REQ-05 | `redirect_url` en respuesta POST exitosa | Baja | `handlePaymentResponse()` — lógica de `success_url` |

---

## 2. REQ-01: Códigos HTTP semánticos en `GET /pay/:uuid`

### Situación actual

El backend devuelve `200 OK` con `{ ok: true, data: { status: 'paid' } }` independientemente del estado de la orden. El frontend evalúa el campo `status` dentro del cuerpo y decide a dónde redirigir:

```typescript
// payment.component.ts — lógica que se quiere eliminar
if (this.paymentInfo.status === 'paid') {
  this.router.navigate(['/pay', this.uuid, 'success']);
}
if (this.paymentInfo.status === 'expired') {
  this.error = 'Esta solicitud de pago ha expirado';
}
if (this.paymentInfo.status === 'failed') {
  this.router.navigate(['/pay', this.uuid, 'error']);
}
```

### Comportamiento requerido

El endpoint `GET /pay/:uuid` debe responder con el código HTTP apropiado según el estado de la orden **antes** de devolver los datos:

| Estado de la orden | Código HTTP esperado | Cuerpo de respuesta |
|---|---|---|
| `pending` (pagable) | `200 OK` | `{ ok: true, data: { ... } }` |
| `paid` | `303 See Other` + header `Location: /pay/:uuid/success` | — |
| `expired` | `410 Gone` | `{ ok: false, code: "PAYMENT_REQUEST_EXPIRED", message: "Esta solicitud de pago ha expirado." }` |
| `failed` | `303 See Other` + header `Location: /pay/:uuid/error` | — |
| No encontrada | `404 Not Found` | `{ ok: false, code: "NOT_FOUND", message: "Solicitud de pago no encontrada." }` |

> **Nota:** Si la redirección `303` no es conveniente por la naturaleza SPA del frontend, el backend puede responder con `409 Conflict` para `paid` y el frontend redirige basándose únicamente en el `code` que llega en el error HTTP, sin necesidad de leer el campo `status` del cuerpo.

---

## 3. REQ-02: Códigos HTTP semánticos en `GET /add-card/:uuid`

### Situación actual

Igual que en pagos, el frontend evalúa el `status` de la solicitud de tarjeta:

```typescript
// add-card.component.ts — lógica que se quiere eliminar
if (this.cardRequestInfo.status === 'completed') {
  this.router.navigate(['/add-card', this.uuid, 'success']);
}
if (this.cardRequestInfo.status === 'expired') {
  this.error = 'Esta solicitud para agregar tarjeta ha expirado';
}
if (this.cardRequestInfo.status === 'cancelled') {
  this.error = 'Esta solicitud fue cancelada';
}
```

### Comportamiento requerido

El endpoint `GET /add-card/:uuid` debe responder:

| Estado | Código HTTP esperado | Cuerpo de respuesta |
|---|---|---|
| `pending` (activa) | `200 OK` | `{ ok: true, data: { ... } }` |
| `completed` | `303 See Other` + header `Location: /add-card/:uuid/success` | — |
| `expired` | `410 Gone` | `{ ok: false, code: "CARD_REQUEST_EXPIRED", message: "Esta solicitud ha expirado." }` |
| `cancelled` | `409 Conflict` | `{ ok: false, code: "CARD_REQUEST_CANCELLED", message: "Esta solicitud fue cancelada." }` |

---

## 4. REQ-03: Traducción de errores de Openpay en el backend

### Situación actual

El frontend contiene un mapa completo de códigos de error del gateway de Openpay. Esto acopla el frontend al proveedor de pagos:

```typescript
// payment.component.ts — lógica que se quiere eliminar
const gatewayCodes: Record<string, string> = {
  '3001': 'La tarjeta fue rechazada.',
  '3002': 'La tarjeta está vencida.',
  '3003': 'Fondos insuficientes en la tarjeta.',
  '3004': 'La tarjeta fue rechazada.',
  '3005': 'La tarjeta fue rechazada por sospecha de fraude.',
  '3006': 'Operación no permitida para esta tarjeta.',
  '3007': 'La tarjeta requiere autenticación adicional con tu banco.',
  '3008': 'Tipo de tarjeta no soportado.',
  '3009': 'La tarjeta fue rechazada.',
  '3010': 'El banco ha restringido la tarjeta.',
  '3011': 'Se requiere el código de seguridad (CVV).',
  '3012': 'El número de tarjeta no es válido.',
};

// Y también para errores de request de Openpay (rangos 1000-1012 y 2001-2011):
const isOpenpayRequestError = (c: string) => {
  const n = parseInt(c, 10);
  return (n >= 1000 && n <= 1012) || (n >= 2001 && n <= 2011);
};
```

### Comportamiento requerido

Cuando el backend recibe un error de Openpay al procesar el cobro o al crear el token, debe **interceptarlo, traducirlo y devolver al frontend un mensaje ya procesado** en español, usando los mismos códigos propios del backend.

**Respuesta esperada del `POST /pay/:uuid` ante error de gateway:**

```json
HTTP 422 Unprocessable Entity

{
  "ok": false,
  "code": "CARD_DECLINED",
  "fatal": false,
  "message": "La tarjeta fue rechazada. Por favor intenta con otra tarjeta."
}
```

**Tabla de mapeo sugerida (backend):**

| Código Openpay | Code propio sugerido | Fatal |
|---|---|---|
| `3001` | `CARD_DECLINED` | false |
| `3002` | `CARD_EXPIRED` | false |
| `3003` | `CARD_INSUFFICIENT_FUNDS` | false |
| `3004` | `CARD_DECLINED` | false |
| `3005` | `CARD_FRAUD_DETECTED` | false |
| `3006` | `CARD_NOT_PERMITTED` | false |
| `3007` | `CARD_3DS_REQUIRED` | false |
| `3008` | `CARD_TYPE_NOT_SUPPORTED` | false |
| `3009` | `CARD_DECLINED` | false |
| `3010` | `CARD_RESTRICTED` | false |
| `3011` | `CARD_CVV_REQUIRED` | false |
| `3012` | `CARD_INVALID_NUMBER` | false |
| `1000`–`1012` | `CARD_DATA_INVALID` | false |
| `2001`–`2011` | `CARD_DATA_INVALID` | false |

> **Importante:** Los códigos `3004` (robada) y `3009` (extraviada) **no deben exponerse literalmente** al usuario. Devolver siempre el genérico `CARD_DECLINED`.

---

## 5. REQ-04: Flag `fatal` en respuestas de error

### Situación actual

El frontend determina si un error es fatal (bloquea el formulario) o recuperable (permite reintentar) basándose en el código recibido:

```typescript
// payment.component.ts — lógica que se quiere eliminar
const fatalCodes = {
  'PAYMENT_PROCESSING_ERROR': '...',
  'PAYMENT_REQUEST_INVALID_STATUS': '...',
  'PAYMENT_REQUEST_EXPIRED': '...',
  'CONFIG_ERROR': '...',
  'INIT_ERROR': '...',
  'INTERNAL_ERROR': '...',
};
// Si el código está en fatalCodes → fatal: true, bloquear formulario
// Si no → fatal: false, mostrar error y permitir reintentar
```

### Comportamiento requerido

Todas las respuestas de error del backend deben incluir el campo booleano `fatal`:

```json
{
  "ok": false,
  "code": "PAYMENT_PROCESSING_ERROR",
  "fatal": true,
  "message": "Esta orden de pago ya no puede procesarse. Por favor contacta al comercio."
}
```

```json
{
  "ok": false,
  "code": "CARD_DECLINED",
  "fatal": false,
  "message": "La tarjeta fue rechazada. Por favor intenta con otra tarjeta."
}
```

**Regla general:**
- `fatal: true` → La orden ya no puede procesarse bajo ningún intento. El usuario debe obtener un nuevo enlace.
- `fatal: false` → El error es de la tarjeta o de los datos. La orden sigue vigente y el usuario puede reintentar.

---

## 6. REQ-05: URL de redirección en respuesta exitosa del `POST`

### Situación actual

Cuando el pago es exitoso (sin 3D Secure), el frontend usa la `success_url` que guardó al cargar la información de la orden:

```typescript
// payment.component.ts — lógica que se podría simplificar
if (charge.status === 'completed') {
  if (this.paymentInfo?.success_url) {
    window.location.href = this.paymentInfo.success_url;  // URL guardada en memoria
  } else {
    this.router.navigate(['/pay', this.uuid, 'success']);
  }
}
```

### Comportamiento requerido

La respuesta exitosa del `POST /pay/:uuid` ya incluye `redirect_url` para el flujo 3DS. Se pide unificar ambos casos:

```json
HTTP 200 OK

{
  "ok": true,
  "data": {
    "requires_action": false,
    "redirect_url": "https://comercio.com/gracias",
    "charge": {
      "id": 123,
      "openpay_id": "trx_abc123",
      "status": "completed",
      "authorization": "801585"
    }
  }
}
```

Con esto, el frontend siempre redirige a `data.redirect_url` si está presente, independientemente de si fue 3DS o pago directo, y no necesita guardar la `success_url` en memoria.

---

## 7. Impacto en el Frontend

Una vez implementados estos requerimientos, el frontend quedará reducido a:

### `payment.component.ts` después de los cambios

- `loadPaymentInfo()` → Solo maneja `200 OK`. Los demás casos llegan como errores HTTP y se procesan en el bloque `error:` con el `code` que viene del backend.
- `handleBackendError()` → Desaparece por completo. Solo se muestra `err.error.message` y se aplica `err.error.fatal`.
- `handlePaymentResponse()` → Simplificado: si `data.redirect_url` existe, redirigir. Sin evaluar `charge.status`.

### Código frontend que queda después de los cambios

```typescript
// loadPaymentInfo simplificado
error: (err) => {
  this.error = err.error?.message || 'Error al cargar el pago';
  if (err.error?.fatal) this.fatalError = true;
  this.loadingPayment = false;
}

// processPayment simplificado
error: (err) => {
  this.error = err.error?.message || 'Error al procesar el pago';
  this.fatalError = err.error?.fatal ?? false;
  this.loading = false;
}

// handlePaymentResponse simplificado
if (data.redirect_url) {
  window.location.href = data.redirect_url;
  return true;
}
```

El frontend pasa de ser un intérprete de lógica de negocio a ser únicamente una capa de presentación.
