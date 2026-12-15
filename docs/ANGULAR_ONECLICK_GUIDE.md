# 🎯 Guía Angular - Integración OneClick (Tarjetas Guardadas)

> **Versión:** 1.0.0  
> **Última actualización:** 27 de febrero de 2026  
> **Framework Frontend:** Angular 17+  
> **Backend:** Laravel API (Dialect Payments)

---

## 📋 Tabla de Contenidos

1. [Arquitectura del Sistema](#1-arquitectura-del-sistema)
2. [Flujos Principales](#2-flujos-principales)
3. [Configuración Inicial](#3-configuración-inicial)
4. [Agregar Tarjeta (CardRequest)](#4-agregar-tarjeta-cardrequest)
5. [Pago con Tarjeta Guardada](#5-pago-con-tarjeta-guardada)
6. [Servicios Angular](#6-servicios-angular)
7. [Componentes](#7-componentes)
8. [Manejo de Errores](#8-manejo-de-errores)
9. [Tarjetas de Prueba](#9-tarjetas-de-prueba)

---

## 1. Arquitectura del Sistema

### 1.1 Componentes

```
┌──────────────────┐     ┌────────────────────┐     ┌──────────┐
│   Sistema        │     │  Laravel Backend   │     │  Openpay │
│   Cliente        │     │  (API)             │     │   API    │
│ (tu app backend) │     │                    │     │          │
└───────┬──────────┘     └─────────┬──────────┘     └────┬─────┘
        │ X-API-Key                │                     │
        │                          │                     │
        ▼                          ▼                     │
┌──────────────────────────────────────────────┐         │
│          Angular Frontend (este proyecto)    │         │
│  ┌────────────┐  ┌────────────┐             │         │
│  │ AddCard    │  │ SavedCards │             │◄────────┘
│  │ Component  │  │ Component  │             │ Openpay.js
│  └────────────┘  └────────────┘             │
└──────────────────────────────────────────────┘
```

### 1.2 Responsabilidades

| Componente | Responsabilidad |
|------------|-----------------|
| **Sistema Cliente** | Crea customers y CardRequests via API con X-API-Key |
| **Laravel Backend** | API segura, gestiona credenciales Openpay |
| **Angular Frontend** | Captura datos de tarjeta, genera token con Openpay.js |
| **Openpay.js** | Tokenización PCI-compliant, nunca envía datos raw |

---

## 2. Flujos Principales

### 2.1 Flujo Agregar Tarjeta (CardRequest Pattern)

```
[Sistema Cliente]              [Laravel API]              [Angular]              [Openpay]
       │                             │                        │                      │
       │ 1. POST /customers          │                        │                      │
       │   {name, email, ...}        │                        │                      │
       │────────────────────────────►│                        │                      │
       │◄────────────────────────────│ customer.openpay_id    │                      │
       │                             │                        │                      │
       │ 2. POST /customers/{id}/card-requests                │                      │
       │   {success_url, cancel_url} │                        │                      │
       │────────────────────────────►│                        │                      │
       │◄────────────────────────────│                        │                      │
       │   {add_card_url}            │                        │                      │
       │                             │                        │                      │
       │ 3. Redirigir usuario ───────────────────────────────►│                      │
       │    /add-card/{uuid}         │                        │                      │
       │                             │                        │                      │
       │                             │ 4. GET /add-card/{uuid}│                      │
       │                             │◄───────────────────────│                      │
       │                             │                        │                      │
       │                             │ 5. openpay keys        │                      │
       │                             │───────────────────────►│                      │
       │                             │                        │                      │
       │                             │                        │ 6. OpenPay.token.create()
       │                             │                        │─────────────────────►│
       │                             │                        │◄─────────────────────│
       │                             │                        │    token_id          │
       │                             │                        │                      │
       │                             │ 7. POST /add-card/{uuid}                      │
       │                             │   {token_id}           │                      │
       │                             │◄───────────────────────│                      │
       │                             │                        │                      │
       │                             │ 8. Guarda tarjeta en Openpay                  │
       │                             │───────────────────────────────────────────────►│
       │                             │◄───────────────────────────────────────────────│
       │                             │                        │                      │
       │                             │ 9. Redirige a success_url                     │
       │◄─────────────────────────────────────────────────────│                      │
       │                             │                        │                      │
       │ 10. Webhook: card.added     │                        │                      │
       │◄────────────────────────────│                        │                      │
```

### 2.2 Flujo Pago con Tarjeta Guardada

```
[Sistema Cliente]              [Laravel API]              [Openpay]
       │                             │                        │
       │ 1. POST /payment-requests   │                        │
       │   {amount, customer_id,     │                        │
       │    card_id}                 │                        │
       │────────────────────────────►│                        │
       │                             │                        │
       │                             │ 2. Cargo con card_id   │
       │                             │───────────────────────►│
       │                             │◄───────────────────────│
       │                             │                        │
       │ 3. Respuesta + webhook      │                        │
       │◄────────────────────────────│                        │
```

---

## 3. Configuración Inicial

### 3.1 Instalar Openpay.js

En `index.html`:

```html
<!DOCTYPE html>
<html>
<head>
  <!-- Openpay SDK -->
  <script src="https://js.openpay.mx/openpay.v1.min.js"></script>
  <script src="https://js.openpay.mx/openpay-data.v1.min.js"></script>
</head>
<body>
  <app-root></app-root>
</body>
</html>
```

### 3.2 Declarar tipos TypeScript

Crear `src/types/openpay.d.ts`:

```typescript
declare namespace OpenPay {
  function setId(merchantId: string): void;
  function setApiKey(publicKey: string): void;
  function setSandboxMode(sandbox: boolean): void;
  function deviceData: {
    setup(formId?: string, hiddenFieldName?: string): string;
  };
  
  namespace token {
    function create(
      cardData: {
        card_number: string;
        holder_name: string;
        expiration_year: string;
        expiration_month: string;
        cvv2: string;
        address?: {
          city?: string;
          line1?: string;
          line2?: string;
          postal_code?: string;
          state?: string;
          country_code?: string;
        };
      },
      onSuccess: (response: { data: { id: string } }) => void,
      onError: (error: { data: { description: string; error_code: number } }) => void
    ): void;
  }
}

interface Window {
  OpenPay: typeof OpenPay;
}
```

### 3.3 Environment

```typescript
// src/environments/environment.ts
export const environment = {
  production: false,
  apiUrl: 'http://localhost/dialectpayments-openpay-backend/public/api/v1',
};

// src/environments/environment.prod.ts
export const environment = {
  production: true,
  apiUrl: 'https://api.dialectpayments.com/api/v1',
};
```

---

## 4. Agregar Tarjeta (CardRequest)

### 4.1 Ruta Angular

```typescript
// app.routes.ts
export const routes: Routes = [
  {
    path: 'add-card/:uuid',
    component: AddCardComponent,
  },
];
```

### 4.2 AddCard Component

```typescript
// add-card.component.ts
import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { CardRequestService } from '../services/card-request.service';

interface CardRequestInfo {
  uuid: string;
  status: string;
  customer: {
    name: string;
    last_name: string;
    email: string;
  };
  merchant: {
    name: string;
  };
  openpay: {
    merchant_id: string;
    public_key: string;
    is_sandbox: boolean;
  };
  expires_at: string;
  success_url: string;
  cancel_url: string;
}

@Component({
  selector: 'app-add-card',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './add-card.component.html',
})
export class AddCardComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private fb = inject(FormBuilder);
  private cardRequestService = inject(CardRequestService);

  uuid: string = '';
  info: CardRequestInfo | null = null;
  loading = true;
  processing = false;
  error: string | null = null;
  deviceSessionId: string = '';

  cardForm: FormGroup = this.fb.group({
    card_number: ['', [Validators.required, Validators.pattern(/^\d{16}$/)]],
    holder_name: ['', [Validators.required, Validators.minLength(3)]],
    expiration_month: ['', [Validators.required, Validators.pattern(/^(0[1-9]|1[0-2])$/)]],
    expiration_year: ['', [Validators.required, Validators.pattern(/^\d{2}$/)]],
    cvv2: ['', [Validators.required, Validators.pattern(/^\d{3,4}$/)]],
  });

  ngOnInit(): void {
    this.uuid = this.route.snapshot.paramMap.get('uuid') || '';
    this.loadCardRequestInfo();
  }

  private async loadCardRequestInfo(): Promise<void> {
    try {
      const response = await this.cardRequestService.getInfo(this.uuid);
      
      if (!response.ok) {
        this.error = response.message;
        this.loading = false;
        return;
      }

      this.info = response.data;
      this.initializeOpenpay();
      this.loading = false;
    } catch (err) {
      this.error = 'Error al cargar información de la solicitud';
      this.loading = false;
    }
  }

  private initializeOpenpay(): void {
    if (!this.info) return;

    const { merchant_id, public_key, is_sandbox } = this.info.openpay;

    window.OpenPay.setId(merchant_id);
    window.OpenPay.setApiKey(public_key);
    window.OpenPay.setSandboxMode(is_sandbox);

    // Generar device session ID para antifraude
    this.deviceSessionId = window.OpenPay.deviceData.setup('card-form', 'device_session_id');
  }

  async onSubmit(): Promise<void> {
    if (this.cardForm.invalid || this.processing) return;

    this.processing = true;
    this.error = null;

    const cardData = this.cardForm.value;

    // 1. Crear token con Openpay.js
    window.OpenPay.token.create(
      {
        card_number: cardData.card_number,
        holder_name: cardData.holder_name,
        expiration_year: cardData.expiration_year,
        expiration_month: cardData.expiration_month,
        cvv2: cardData.cvv2,
      },
      async (response) => {
        // Token creado exitosamente
        const tokenId = response.data.id;
        await this.processCardRequest(tokenId);
      },
      (error) => {
        // Error al crear token
        this.error = error.data.description || 'Error al procesar la tarjeta';
        this.processing = false;
      }
    );
  }

  private async processCardRequest(tokenId: string): Promise<void> {
    try {
      const response = await this.cardRequestService.process(this.uuid, {
        token_id: tokenId,
        device_session_id: this.deviceSessionId,
      });

      if (response.ok) {
        // Redirigir a success_url
        if (this.info?.success_url) {
          window.location.href = this.info.success_url;
        }
      } else {
        this.error = response.message;
        this.processing = false;
      }
    } catch (err) {
      this.error = 'Error al guardar la tarjeta';
      this.processing = false;
    }
  }

  onCancel(): void {
    if (this.info?.cancel_url) {
      window.location.href = this.info.cancel_url;
    }
  }
}
```

### 4.3 AddCard Template

```html
<!-- add-card.component.html -->
<div class="add-card-container">
  <!-- Loading State -->
  <div *ngIf="loading" class="loading">
    <p>Cargando...</p>
  </div>

  <!-- Error State -->
  <div *ngIf="error && !loading" class="error-message">
    <p>{{ error }}</p>
    <button (click)="onCancel()">Volver</button>
  </div>

  <!-- Card Form -->
  <div *ngIf="info && !loading" class="card-form-container">
    <header>
      <h2>{{ info.merchant.name }}</h2>
      <p>Agregar tarjeta para: {{ info.customer.name }} {{ info.customer.last_name }}</p>
      <p class="email">{{ info.customer.email }}</p>
    </header>

    <form id="card-form" [formGroup]="cardForm" (ngSubmit)="onSubmit()">
      <input type="hidden" name="device_session_id" id="device_session_id">

      <div class="form-group">
        <label for="holder_name">Nombre del titular</label>
        <input
          type="text"
          id="holder_name"
          formControlName="holder_name"
          placeholder="Como aparece en la tarjeta"
          autocomplete="cc-name"
        >
      </div>

      <div class="form-group">
        <label for="card_number">Número de tarjeta</label>
        <input
          type="text"
          id="card_number"
          formControlName="card_number"
          placeholder="1234 5678 9012 3456"
          maxlength="16"
          autocomplete="cc-number"
        >
      </div>

      <div class="form-row">
        <div class="form-group">
          <label>Vencimiento</label>
          <div class="expiry-inputs">
            <input
              type="text"
              formControlName="expiration_month"
              placeholder="MM"
              maxlength="2"
              autocomplete="cc-exp-month"
            >
            <span>/</span>
            <input
              type="text"
              formControlName="expiration_year"
              placeholder="AA"
              maxlength="2"
              autocomplete="cc-exp-year"
            >
          </div>
        </div>

        <div class="form-group">
          <label for="cvv2">CVV</label>
          <input
            type="text"
            id="cvv2"
            formControlName="cvv2"
            placeholder="123"
            maxlength="4"
            autocomplete="cc-csc"
          >
        </div>
      </div>

      <div class="form-actions">
        <button
          type="button"
          class="btn-cancel"
          (click)="onCancel()"
          [disabled]="processing"
        >
          Cancelar
        </button>
        <button
          type="submit"
          class="btn-submit"
          [disabled]="cardForm.invalid || processing"
        >
          {{ processing ? 'Guardando...' : 'Guardar Tarjeta' }}
        </button>
      </div>
    </form>

    <footer>
      <p class="expires">Expira: {{ info.expires_at | date:'short' }}</p>
      <p class="powered">Powered by Openpay {{ info.openpay.is_sandbox ? '(Sandbox)' : '' }}</p>
    </footer>
  </div>
</div>
```

---

## 5. Pago con Tarjeta Guardada

Una vez que el customer tiene tarjetas guardadas, el sistema cliente puede crear PaymentRequests con `card_id` directamente (sin necesidad de tokenizar nuevamente).

### 5.1 Desde el Sistema Cliente (Backend)

```bash
# Crear pago con tarjeta guardada
curl -X POST https://api.dialectpayments.com/api/v1/payment-requests \
  -H "X-API-Key: tu_api_key" \
  -H "Content-Type: application/json" \
  -d '{
    "amount": 150.00,
    "description": "Pago de suscripción mensual",
    "customer_id": "a7qqnvg7xsoq88ztwdc5",
    "card_id": "kqpn463sn0es49y5mxnx",
    "callback_url": "https://tu-sistema.com/webhooks/pagos"
  }'
```

*Nota: El flujo de pago con tarjeta guardada es backend-to-backend y no requiere intervención del usuario si ya autorizó previamente.*

---

## 6. Servicios Angular

### 6.1 CardRequestService

```typescript
// services/card-request.service.ts
import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';
import { firstValueFrom } from 'rxjs';

interface ApiResponse<T> {
  ok: boolean;
  message: string;
  data: T;
}

interface ProcessCardRequest {
  token_id: string;
  device_session_id?: string;
}

@Injectable({
  providedIn: 'root'
})
export class CardRequestService {
  private http = inject(HttpClient);
  private apiUrl = environment.apiUrl;

  /**
   * Obtener información del CardRequest (endpoint público)
   * GET /add-card/{uuid}
   */
  async getInfo(uuid: string): Promise<ApiResponse<any>> {
    return firstValueFrom(
      this.http.get<ApiResponse<any>>(`${this.apiUrl}/add-card/${uuid}`)
    );
  }

  /**
   * Procesar CardRequest con token (endpoint público)
   * POST /add-card/{uuid}
   */
  async process(uuid: string, data: ProcessCardRequest): Promise<ApiResponse<any>> {
    return firstValueFrom(
      this.http.post<ApiResponse<any>>(`${this.apiUrl}/add-card/${uuid}`, data)
    );
  }

  /**
   * Consultar estado del CardRequest (endpoint público)
   * GET /add-card/{uuid}/status
   */
  async getStatus(uuid: string): Promise<ApiResponse<any>> {
    return firstValueFrom(
      this.http.get<ApiResponse<any>>(`${this.apiUrl}/add-card/${uuid}/status`)
    );
  }
}
```

---

## 7. Componentes Adicionales

### 7.1 Listar Tarjetas Guardadas (Requiere autenticación)

Para mostrar las tarjetas del customer en tu app:

```typescript
// Solo desde el sistema cliente con X-API-Key
// GET /api/v1/customers/{openpay_id}/cards

interface Card {
  id: number;
  openpay_id: string;
  brand: string;
  last_four: string;
  holder_name: string;
  expiration_month: string;
  expiration_year: string;
  is_default: boolean;
}
```

### 7.2 Eliminar Tarjeta

```typescript
// DELETE /api/v1/customers/{openpay_id}/cards/{cardId}
```

### 7.3 Establecer Tarjeta por Default

```typescript
// PUT /api/v1/customers/{openpay_id}/cards/{cardId}/default
```

---

## 8. Manejo de Errores

### 8.1 Códigos de Error Comunes

| Código | Descripción | Acción |
|--------|-------------|--------|
| `CARD_REQUEST_NOT_FOUND` | UUID inválido o no existe | Verificar URL |
| `CARD_REQUEST_EXPIRED` | Solicitud expirada | Crear nuevo CardRequest |
| `CARD_REQUEST_INVALID_STATUS` | Ya procesado o cancelado | Verificar estado |
| `INVALID_TOKEN` | Token de Openpay inválido | Reintentar tokenización |
| `CARD_DECLINED` | Tarjeta rechazada | Usar otra tarjeta |
| `OPENPAY_ERROR` | Error de Openpay | Ver error_code |

### 8.2 Errores de Openpay.js (Tokenización)

```typescript
// Error codes de Openpay.js
const openpayErrors: Record<number, string> = {
  1001: 'Error de conexión',
  2001: 'Cuenta no existe',
  2002: 'Cuenta desactivada',
  2003: 'Llave inválida',
  2004: 'Número de tarjeta inválido',
  2005: 'Fecha de expiración inválida',
  2006: 'CVV inválido',
  2007: 'Tarjeta expirada',
  2008: 'Tarjeta reportada',
};
```

---

## 9. Tarjetas de Prueba

### Sandbox Mode

| Tarjeta | Número | CVV | Vencimiento | Resultado |
|---------|--------|-----|-------------|-----------|
| Visa | 4111111111111111 | 123 | 12/25 | Aprobada |
| MasterCard | 5555555555554444 | 123 | 12/25 | Aprobada |
| AMEX | 345678000000007 | 1234 | 12/25 | Aprobada |
| Visa (falla) | 4000000000000002 | 123 | 12/25 | Rechazada |

### 3D Secure (requiere autenticación)
| Tarjeta | Número | Resultado |
|---------|--------|-----------|
| Visa 3DS | 4000000000000101 | Redirige a 3DS |

---

## 📚 Endpoints Referencia

### Públicos (sin auth) - Usados por Angular

| Método | Endpoint | Descripción |
|--------|----------|-------------|
| GET | `/add-card/{uuid}` | Info del CardRequest + llaves Openpay |
| POST | `/add-card/{uuid}` | Procesar tarjeta con token |
| GET | `/add-card/{uuid}/status` | Estado del CardRequest |

### Autenticados (X-API-Key) - Usados por Sistema Cliente

| Método | Endpoint | Descripción |
|--------|----------|-------------|
| POST | `/customers` | Crear customer |
| GET | `/customers/{openpay_id}` | Consultar customer |
| POST | `/customers/{openpay_id}/card-requests` | Crear CardRequest → devuelve `add_card_url` |
| GET | `/customers/{openpay_id}/cards` | Listar tarjetas |
| DELETE | `/customers/{openpay_id}/cards/{cardId}` | Eliminar tarjeta |
| PUT | `/customers/{openpay_id}/cards/{cardId}/default` | Establecer default |

---

## ✅ Checklist de Implementación

- [ ] Agregar scripts Openpay.js en `index.html`
- [ ] Crear tipos TypeScript para OpenPay
- [ ] Configurar environments con `apiUrl`
- [ ] Crear `CardRequestService`
- [ ] Crear `AddCardComponent` con ruta `/add-card/:uuid`
- [ ] Manejar errores de tokenización
- [ ] Manejar redirección a `success_url` / `cancel_url`
- [ ] Testing con tarjetas de prueba en sandbox

---

## 🔗 Referencias

- [Openpay.js Documentación](https://www.openpay.mx/docs/openpayjs.html)
- [API Backend - OpenAPI Spec](http://localhost/dialectpayments-openpay-backend/public/api/documentation)
