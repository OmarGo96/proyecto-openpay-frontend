# Guía de Integración de Pagos - Openpay Backend

> **Versión:** 1.0.0  
> **Última actualización:** 20 de febrero de 2026  
> **Patrón:** Payment Request (similar a Stripe Checkout)

---

## Índice

1. [Arquitectura del Sistema](#1-arquitectura-del-sistema)
2. [Flujo de Pago Completo](#2-flujo-de-pago-completo)
3. [Integración Backend-to-Backend](#3-integración-backend-to-backend)
4. [Integración Frontend (Angular)](#4-integración-frontend-angular)
5. [3D Secure](#5-3d-secure)
6. [Webhooks y Callbacks](#6-webhooks-y-callbacks)
7. [Tarjetas de Prueba](#7-tarjetas-de-prueba)
8. [Errores y Códigos](#8-errores-y-códigos)
9. [Seguridad y PCI DSS](#9-seguridad-y-pci-dss)

---

## 1. Arquitectura del Sistema

### 1.1 Componentes

```
┌──────────────────┐     ┌────────────────────┐     ┌──────────────┐     ┌──────────┐
│   Sistema        │     │  Laravel Backend   │     │   Angular    │     │  Openpay │
│   Cliente        │     │  (Este proyecto)   │     │   Frontend   │     │   API    │
│ (tu aplicación)  │     │                    │     │   (pagos)    │     │          │
└──────────────────┘     └────────────────────┘     └──────────────┘     └──────────┘
        │                         │                        │                   │
        │◄── X-API-Key auth ─────►│                        │                   │
        │                         │◄─── UUID público ─────►│                   │
        │                         │                        │◄─── Openpay.js ──►│
```

### 1.2 Roles de cada componente

| Componente | Responsabilidad |
|------------|-----------------|
| **Sistema Cliente** | Tu aplicación (ERP, e-commerce, etc). Crea Payment Requests con datos del pedido. |
| **Laravel Backend** | Este proyecto. Intermediario seguro que maneja credenciales de Openpay. |
| **Angular Frontend** | Formulario de captura de tarjeta. Solo envía token_id. |
| **Openpay API** | Procesador de pagos. Maneja tokenización y 3D Secure. |

### 1.3 ¿Por qué este patrón?

- **Seguridad:** Las credenciales de Openpay nunca se exponen al cliente final
- **Flexibilidad:** Múltiples sistemas pueden usar el mismo backend de pagos
- **PCI Compliance:** Los datos de tarjeta nunca tocan tu servidor
- **Escalabilidad:** Un solo frontend de pagos para todos tus sistemas

---

## 2. Flujo de Pago Completo

```
┌─────────────────────────────────────────────────────────────────────────────────┐
│                           FLUJO PAYMENT REQUEST                                 │
└─────────────────────────────────────────────────────────────────────────────────┘

[Sistema Cliente]         [Laravel Backend]         [Angular Frontend]        [Openpay]
       │                         │                         │                      │
       │ 1. POST /payment-requests                         │                      │
       │   {amount, customer, callback_url}                │                      │
       │────────────────────────►│                         │                      │
       │                         │                         │                      │
       │ 2. Response:            │                         │                      │
       │   {uuid, payment_url}   │                         │                      │
       │◄────────────────────────│                         │                      │
       │                         │                         │                      │
       │ 3. Redirige usuario ────────────────────────────►│                      │
       │    a payment_url        │                         │                      │
       │                         │                         │                      │
       │                         │ 4. GET /pay/{uuid}      │                      │
       │                         │◄────────────────────────│                      │
       │                         │                         │                      │
       │                         │ 5. Datos del pago       │                      │
       │                         │────────────────────────►│                      │
       │                         │                         │                      │
       │                         │                         │ 6. Usuario llena     │
       │                         │                         │    formulario        │
       │                         │                         │                      │
       │                         │                         │ 7. OpenPay.token.create()
       │                         │                         │─────────────────────►│
       │                         │                         │◄─────────────────────│
       │                         │                         │    token_id          │
       │                         │                         │                      │
       │                         │ 8. POST /pay/{uuid}     │                      │
       │                         │   {token_id, device_session_id}                │
       │                         │◄────────────────────────│                      │
       │                         │                         │                      │
       │                         │ 9. Crear cargo ────────────────────────────────►│
       │                         │◄───────────────────────────────────────────────│
       │                         │    charge + 3DS URL     │                      │
       │                         │                         │                      │
       │                         │ 10. Response con payment_method_url            │
       │                         │────────────────────────►│                      │
       │                         │                         │                      │
       │                         │                         │ 11. Si 3DS:          │
       │                         │                         │     redirect         │
       │                         │                         │────────────────────►│
       │                         │                         │◄────────────────────│
       │                         │                         │ 12. Redirect a       │
       │                         │                         │     success_url      │
       │                         │                         │                      │
       │ 13. POST callback_url (webhook)                   │                      │
       │   {uuid, status: "paid", charge: {...}}           │                      │
       │◄────────────────────────│                         │                      │
       │                         │                         │                      │
       │ 14. Procesa resultado   │                         │                      │
       │     (actualiza orden)   │                         │                      │
       │                         │                         │                      │
```

---

## 3. Integración Backend-to-Backend

### 3.1 Autenticación

Todas las llamadas desde tu sistema cliente requieren el header `X-API-Key`:

```bash
curl -X POST https://api.dialectpayments.com/api/v1/payment-requests \
  -H "X-API-Key: YOUR_API_KEY" \
  -H "Content-Type: application/json"
```

### 3.2 Crear Payment Request

**Endpoint:** `POST /api/v1/payment-requests`

**Request:**
```json
{
  "amount": 1500.00,
  "currency": "MXN",
  "description": "Orden #12345 - Producto XYZ",
  "order_id": "ORD-12345",
  "reference": "REF-ABC",
  "callback_url": "https://tu-app.com/api/webhooks/payments",
  "success_url": "https://tu-app.com/pago-exitoso?order=12345",
  "cancel_url": "https://tu-app.com/pago-cancelado?order=12345",
  "customer": {
    "name": "Juan",
    "last_name": "Pérez",
    "email": "juan@example.com",
    "phone_number": "+525551234567"
  },
  "use_3d_secure": true,
  "metadata": {
    "internal_id": "abc123",
    "source": "mobile_app"
  }
}
```

**Response (201 Created):**
```json
{
  "ok": true,
  "message": "Solicitud de pago creada exitosamente",
  "data": {
    "uuid": "af7f7168-79e3-42ae-9201-8ac403ff2b1e",
    "status": "pending",
    "amount": 1500.00,
    "currency": "MXN",
    "description": "Orden #12345 - Producto XYZ",
    "payment_url": "https://pagos.dialectpayments.com/pay/af7f7168-79e3-42ae-9201-8ac403ff2b1e",
    "expires_at": "2026-02-20T21:30:00+00:00",
    "created_at": "2026-02-20T21:00:00+00:00",
    "order_id": "ORD-12345",
    "reference": "REF-ABC",
    "customer": {
      "name": "Juan",
      "last_name": "Pérez",
      "email": "juan@example.com",
      "phone_number": "+525551234567"
    },
    "callback_url": "https://tu-app.com/api/webhooks/payments",
    "success_url": "https://tu-app.com/pago-exitoso?order=12345",
    "cancel_url": "https://tu-app.com/pago-cancelado?order=12345",
    "use_3d_secure": true,
    "metadata": {
      "internal_id": "abc123",
      "source": "mobile_app"
    }
  }
}
```

### 3.3 Campos del Request

| Campo | Tipo | Requerido | Descripción |
|-------|------|-----------|-------------|
| `amount` | decimal | ✅ | Monto a cobrar (0.01 - 999999.99) |
| `currency` | string | ❌ | Moneda: MXN, USD, COP, PEN (default: MXN) |
| `description` | string | ✅ | Descripción del cobro (max 255) |
| `order_id` | string | ❌ | ID de orden de tu sistema (max 100) |
| `reference` | string | ❌ | Referencia adicional (max 100) |
| `callback_url` | url | ✅ | URL para notificar resultado (webhook) |
| `success_url` | url | ❌ | URL para redirect si pago exitoso |
| `cancel_url` | url | ❌ | URL para redirect si falla/cancela |
| `customer.name` | string | ✅ | Nombre del cliente |
| `customer.last_name` | string | ✅ | Apellido del cliente |
| `customer.email` | email | ✅ | Email del cliente |
| `customer.phone_number` | string | ❌ | Teléfono del cliente |
| `use_3d_secure` | boolean | ❌ | Usar 3D Secure (default: true) |
| `metadata` | object | ❌ | Datos adicionales de tu sistema |

> **Nota:** El tiempo de expiración se configura en el backend mediante la variable `PAYMENT_REQUEST_EXPIRES_MINUTES` (default: 30 minutos).

### 3.4 Consultar Estado

**Endpoint:** `GET /api/v1/payment-requests/{uuid}`

```bash
curl https://api.dialectpayments.com/api/v1/payment-requests/af7f7168-... \
  -H "X-API-Key: YOUR_API_KEY"
```

**Response:**
```json
{
  "ok": true,
  "data": {
    "uuid": "af7f7168-79e3-42ae-9201-8ac403ff2b1e",
    "status": "paid",
    "amount": 1500.00,
    "paid_at": "2026-02-20T21:05:32+00:00",
    "charge": {
      "id": 123,
      "openpay_id": "tr2aw72fg4tc0tf3hopm",
      "status": "completed",
      "authorization": "801585"
    }
  }
}
```

### 3.5 Estados del Payment Request

| Estado | Descripción |
|--------|-------------|
| `pending` | Creado, esperando que el usuario pague |
| `processing` | Usuario está procesando el pago |
| `paid` | Pago completado exitosamente |
| `failed` | Pago falló (tarjeta rechazada, etc) |
| `expired` | Expiró sin procesarse |
| `cancelled` | Cancelado por el sistema cliente |

### 3.6 Cancelar Payment Request

**Endpoint:** `DELETE /api/v1/payment-requests/{uuid}`

Solo se pueden cancelar solicitudes en estado `pending`.

```bash
curl -X DELETE https://api.dialectpayments.com/api/v1/payment-requests/af7f7168-... \
  -H "X-API-Key: YOUR_API_KEY"
```

---

## 4. Integración Frontend (Angular)

El frontend de pagos es una aplicación Angular separada que captura los datos de tarjeta.

### 4.1 Configuración Inicial

**environment.ts:**
```typescript
export const environment = {
  production: false,
  
  // Backend API (este proyecto) - NO SE NECESITAN CREDENCIALES DE OPENPAY
  // Las credenciales se obtienen dinámicamente del endpoint GET /pay/{uuid}
  apiUrl: 'https://api.dialectpayments.com/api/v1'
};
```

**index.html:**
```html
<head>
  <!-- SDK de Openpay -->
  <script src="https://js.openpay.mx/openpay.v1.min.js"></script>
  <script src="https://js.openpay.mx/openpay-data.v1.min.js"></script>
</head>
```

### 4.2 Servicio de Openpay (Dinámico)

Las credenciales de Openpay se obtienen del backend, permitiendo múltiples merchants.

```typescript
// openpay.service.ts
import { Injectable } from '@angular/core';

declare var OpenPay: any;

export interface OpenpayConfig {
  merchant_id: string;
  public_key: string;
  sandbox: boolean;
}

@Injectable({ providedIn: 'root' })
export class OpenpayService {
  private deviceSessionId: string = '';
  private initialized: boolean = false;

  /**
   * Inicializar Openpay con credenciales del backend
   * Se llama después de obtener la info del pago
   */
  initialize(config: OpenpayConfig): void {
    OpenPay.setId(config.merchant_id);
    OpenPay.setApiKey(config.public_key);
    OpenPay.setSandboxMode(config.sandbox);
    
    this.deviceSessionId = OpenPay.deviceData.setup('payment-form', 'device_session_id');
    this.initialized = true;
  }

  getDeviceSessionId(): string {
    return this.deviceSessionId;
  }

  isInitialized(): boolean {
    return this.initialized;
  }

  createToken(cardData: CardData): Promise<string> {
    if (!this.initialized) {
      return Promise.reject(new Error('Openpay no ha sido inicializado'));
    }

    return new Promise((resolve, reject) => {
      OpenPay.token.create(
        {
          card_number: cardData.cardNumber.replace(/\s/g, ''),
          holder_name: cardData.holderName,
          expiration_year: cardData.expirationYear,
          expiration_month: cardData.expirationMonth,
          cvv2: cardData.cvv
        },
        (response: any) => resolve(response.data.id),
        (error: any) => reject(error)
      );
    });
  }
}

interface CardData {
  cardNumber: string;
  holderName: string;
  expirationMonth: string;
  expirationYear: string;
  cvv: string;
}
```

### 4.3 Servicio de Pagos

```typescript
// payment.service.ts
import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../environments/environment';

@Injectable({ providedIn: 'root' })
export class PaymentService {
  private apiUrl = environment.apiUrl;

  constructor(private http: HttpClient) {}

  // Obtener información del pago (endpoint público)
  getPaymentInfo(uuid: string) {
    return this.http.get(`${this.apiUrl}/pay/${uuid}`);
  }

  // Procesar pago (endpoint público)
  processPayment(uuid: string, tokenId: string, deviceSessionId: string) {
    return this.http.post(`${this.apiUrl}/pay/${uuid}`, {
      token_id: tokenId,
      device_session_id: deviceSessionId
    });
  }

  // Consultar estado (endpoint público)
  getPaymentStatus(uuid: string) {
    return this.http.get(`${this.apiUrl}/pay/${uuid}/status`);
  }
}
```

### 4.4 Componente de Pago

```typescript
// payment.component.ts
import { Component, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { OpenpayService } from '../services/openpay.service';
import { PaymentService } from '../services/payment.service';

@Component({
  selector: 'app-payment',
  templateUrl: './payment.component.html'
})
export class PaymentComponent implements OnInit {
  uuid: string = '';
  paymentInfo: any = null;
  loading = false;
  loadingPayment = true;
  error: string | null = null;

  cardForm = {
    holderName: '',
    cardNumber: '',
    expirationMonth: '',
    expirationYear: '',
    cvv: ''
  };

  constructor(
    private route: ActivatedRoute,
    private openpayService: OpenpayService,
    private paymentService: PaymentService
  ) {}

  ngOnInit(): void {
    this.uuid = this.route.snapshot.params['uuid'];
    this.loadPaymentInfo();
  }

  loadPaymentInfo(): void {
    this.paymentService.getPaymentInfo(this.uuid).subscribe({
      next: (response: any) => {
        if (response.ok) {
          this.paymentInfo = response.data;
          
          // Inicializar Openpay con las credenciales del backend
          this.openpayService.initialize(response.data.openpay);
        } else {
          this.error = response.message;
        }
        this.loadingPayment = false;
      },
      error: (err) => {
        this.error = 'Error al cargar información del pago';
        this.loadingPayment = false;
      }
    });
  }

  async processPayment(): Promise<void> {
    if (!this.openpayService.isInitialized()) {
      this.error = 'Error de configuración de Openpay';
      return;
    }

    this.loading = true;
    this.error = null;

    try {
      // 1. Crear token con Openpay
      const tokenId = await this.openpayService.createToken(this.cardForm);
      const deviceSessionId = this.openpayService.getDeviceSessionId();

      // 2. Enviar al backend
      this.paymentService.processPayment(this.uuid, tokenId, deviceSessionId).subscribe({
        next: (response: any) => {
          if (response.ok) {
            this.handlePaymentResponse(response.data);
          } else {
            this.error = response.message;
          }
          this.loading = false;
        },
        error: (err) => {
          this.error = err.error?.message || 'Error al procesar el pago';
          this.loading = false;
        }
      });
    } catch (err: any) {
      this.error = err.data?.description || 'Error al tokenizar la tarjeta';
      this.loading = false;
    }
  }

  private handlePaymentResponse(data: any): void {
    if (data.requires_action && data.redirect_url) {
      // Requiere 3D Secure - redirigir al usuario
      window.location.href = data.redirect_url;
    } else if (data.charge.status === 'completed') {
      // Pago exitoso sin 3DS
      window.location.href = this.paymentInfo.success_url || `/pay/${this.uuid}/success`;
    } else if (data.charge.status === 'failed') {
      this.error = 'El pago fue rechazado';
    } else {
      this.error = 'Estado de pago inesperado: ' + data.charge.status;
    }
  }
}
```

### 4.5 Template HTML

```html
<!-- payment.component.html -->
<div class="payment-container" *ngIf="paymentInfo">
  <div class="payment-summary">
    <h2>{{ paymentInfo.description }}</h2>
    <div class="amount">
      {{ paymentInfo.amount | currency: paymentInfo.currency }}
    </div>
  </div>

  <form id="payment-form" (ngSubmit)="processPayment()">
    <!-- Campo oculto para device_session_id -->
    <input type="hidden" id="device_session_id" name="device_session_id">

    <div class="form-group">
      <label>Nombre del titular</label>
      <input type="text" 
             [(ngModel)]="cardForm.holderName" 
             name="holderName"
             placeholder="Como aparece en la tarjeta"
             required>
    </div>

    <div class="form-group">
      <label>Número de tarjeta</label>
      <input type="text" 
             [(ngModel)]="cardForm.cardNumber" 
             name="cardNumber"
             placeholder="4242 4242 4242 4242"
             maxlength="19"
             required>
    </div>

    <div class="form-row">
      <div class="form-group">
        <label>Expiración</label>
        <input type="text" 
               [(ngModel)]="cardForm.expirationMonth" 
               name="expirationMonth"
               placeholder="MM"
               maxlength="2"
               required>
        <input type="text" 
               [(ngModel)]="cardForm.expirationYear" 
               name="expirationYear"
               placeholder="YY"
               maxlength="2"
               required>
      </div>

      <div class="form-group">
        <label>CVV</label>
        <input type="password" 
               [(ngModel)]="cardForm.cvv" 
               name="cvv"
               placeholder="123"
               maxlength="4"
               required>
      </div>
    </div>

    <div class="error-message" *ngIf="error">
      {{ error }}
    </div>

    <button type="submit" [disabled]="loading">
      <span *ngIf="!loading">Pagar {{ paymentInfo.amount | currency: paymentInfo.currency }}</span>
      <span *ngIf="loading">Procesando...</span>
    </button>
  </form>
</div>

<div class="error-container" *ngIf="error && !paymentInfo">
  <p>{{ error }}</p>
</div>
```

### 4.6 Rutas del Frontend

```typescript
// app-routing.module.ts
const routes: Routes = [
  { path: 'pay/:uuid', component: PaymentComponent },
  { path: 'pay/:uuid/complete', component: PaymentCompleteComponent },
  { path: 'pay/:uuid/success', component: PaymentSuccessComponent },
  { path: 'pay/:uuid/error', component: PaymentErrorComponent },
];
```

---

## 5. 3D Secure

### 5.1 ¿Qué es 3D Secure?

3D Secure es una capa adicional de autenticación donde el banco del tarjetahabiente verifica la identidad del usuario. Puede ser:

- **Challenge Flow:** El banco muestra una pantalla de verificación (código SMS, app del banco, etc.)
- **Frictionless Flow:** El banco aprueba automáticamente sin interacción del usuario

### 5.2 Flujo 3D Secure

```
[Angular]                    [Backend]                    [Openpay]
    │                           │                            │
    │ POST /pay/{uuid}          │                            │
    │  {token_id, device...}    │                            │
    │──────────────────────────>│                            │
    │                           │                            │
    │                           │ create charge              │
    │                           │───────────────────────────>│
    │                           │                            │
    │                           │ status: charge_pending     │
    │                           │ payment_method_url: https://sandbox-api...
    │                           │<───────────────────────────│
    │                           │                            │
    │ Response:                 │                            │
    │  {charge: {               │                            │
    │    status: "charge_pending"                            │
    │    payment_method_url: "https://sandbox-api..."        │
    │  }}                       │                            │
    │<──────────────────────────│                            │
    │                           │                            │
    │ Redirect to               │                            │
    │ payment_method_url ───────────────────────────────────>│
    │                           │                            │
    │                           │  [Usuario autentica        │
    │                           │   con su banco]            │
    │                           │                            │
    │ Redirect to success_url <──────────────────────────────│
    │                           │                            │
```

### 5.3 URLs de Redirect

| URL | Propósito |
|-----|-----------|
| `success_url` | Donde redirigir al usuario después de 3DS exitoso |
| `cancel_url` | Donde redirigir si el usuario cancela o falla 3DS |

Si no se proporcionan, el backend usa: `{PAYMENT_FRONTEND_URL}/pay/{uuid}/complete`

---

## 6. Webhooks y Callbacks

### 6.1 Notificación al Sistema Cliente

Cuando el pago se completa (exitoso o fallido), el backend envía un POST al `callback_url`:

```http
POST https://tu-app.com/api/webhooks/payments
Content-Type: application/json
X-Webhook-Signature: sha256=abc123...

{
  "event": "payment.completed",
  "uuid": "af7f7168-79e3-42ae-9201-8ac403ff2b1e",
  "status": "paid",
  "order_id": "ORD-12345",
  "reference": "REF-ABC",
  "amount": 1500.00,
  "currency": "MXN",
  "paid_at": "2026-02-20T21:05:32+00:00",
  "charge": {
    "openpay_id": "tr2aw72fg4tc0tf3hopm",
    "status": "completed",
    "authorization": "801585",
    "card_brand": "visa",
    "card_last_four": "4242"
  },
  "metadata": {
    "internal_id": "abc123",
    "source": "mobile_app"
  }
}
```

### 6.2 Verificar Firma (Recomendado)

```php
// En tu aplicación cliente
$payload = file_get_contents('php://input');
$signature = $_SERVER['HTTP_X_WEBHOOK_SIGNATURE'];

$expectedSignature = 'sha256=' . hash_hmac('sha256', $payload, $webhookSecret);

if (!hash_equals($expectedSignature, $signature)) {
    http_response_code(401);
    exit('Invalid signature');
}

$data = json_decode($payload, true);
// Procesar el evento...
```

### 6.3 Respuestas del Webhook

Tu endpoint debe responder:
- `200 OK` - Recibido correctamente
- `4xx/5xx` - El backend reintentará hasta 3 veces

---

## 7. Tarjetas de Prueba

### 7.1 Tarjetas Sandbox

| Tarjeta | Número | CVV | Resultado |
|---------|--------|-----|-----------|
| Visa (éxito) | 4242 4242 4242 4242 | 123 | ✅ Aprobada |
| Visa (3DS frictionless) | 4242 4242 4242 4242 con monto < $1000 | 123 | ✅ Frictionless |
| Visa (3DS challenge) | 4111 1111 1111 1111 | 123 | ✅ Con challenge |
| Mastercard | 5555 5555 5555 4444 | 123 | ✅ Aprobada |
| AMEX | 3782 8224 6310 005 | 1234 | ✅ Aprobada |
| Rechazada | 4000 0000 0000 0002 | 123 | ❌ Declinada |
| Fondos insuficientes | 4000 0000 0000 9995 | 123 | ❌ Sin fondos |

### 7.2 Datos de Prueba

- **Fecha expiración:** Cualquier fecha futura (ej: 12/28)
- **CVV:** Cualquier 3 dígitos (4 para AMEX)
- **Nombre:** Cualquier nombre válido

---

## 8. Errores y Códigos

### 8.1 Errores del API

| HTTP | Código | Descripción |
|------|--------|-------------|
| 400 | `VALIDATION_ERROR` | Datos inválidos en el request |
| 401 | `INVALID_API_KEY` | API Key inválida o faltante |
| 404 | `NOT_FOUND` | Recurso no encontrado |
| 409 | `CANNOT_PROCESS` | No se puede procesar (estado inválido) |
| 410 | `PAYMENT_REQUEST_EXPIRED` | La solicitud expiró |
| 500 | `OPENPAY_ERROR` | Error al comunicar con Openpay |

### 8.2 Errores de Openpay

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

## 9. Seguridad y PCI DSS

### 9.1 Principios de Seguridad

1. **Tokenización:** Los datos de tarjeta se tokenizan en el navegador con Openpay.js
2. **No almacenamos PANs:** Solo guardamos últimos 4 dígitos enmascarados
3. **Credenciales encriptadas:** Las private keys de Openpay se encriptan con AES-256-GCM
4. **Autenticación:** X-API-Key para sistemas cliente, UUID público para usuarios
5. **HTTPS obligatorio:** Todas las comunicaciones son cifradas

### 9.2 Datos que NO se almacenan

- ❌ Número completo de tarjeta (PAN)
- ❌ CVV/CVC
- ❌ PIN
- ❌ Datos de la banda magnética

### 9.3 Datos que SÍ se almacenan

- ✅ Últimos 4 dígitos (enmascarado: `424242XXXXXX4242`)
- ✅ Marca de la tarjeta (visa, mastercard)
- ✅ Nombre del titular
- ✅ ID del token (temporal)
- ✅ ID del cargo (permanente)

---

## Archivos de Referencia

Consulta también:
- `API_DOCUMENTATION.md` - Especificación completa de endpoints
- `DEVELOPER_GUIDE.md` - Guía de arquitectura interna
- `ENCRYPTION_GUIDE.md` - Guía de encriptación PCI DSS
- `archive/` - Documentos históricos de referencia

---

## Soporte

¿Preguntas? Contacta al equipo de desarrollo:
- Email: soporte@dialectpayments.com
- Slack: #payments-backend
