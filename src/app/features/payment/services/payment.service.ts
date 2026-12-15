import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment.development';

export interface PaymentInfo {
  uuid: string;
  amount: number;
  currency: string;
  description: string;
  order_id?: string;
  reference?: string;
  customer?: {
    name: string;
    last_name: string;
    email: string;
    phone_number?: string;
  };
  cancel_url?: string;
  expires_at: string;
  openpay: {
    merchant_id: string;
    public_key: string;
    sandbox?: boolean;
    is_sandbox?: boolean;
  };
}

export interface PaymentResponse {
  ok: boolean;
  message?: string;
  data: PaymentInfo;
}

export interface ChargeResponse {
  ok: boolean;
  data: {
    redirect_url: string;
    charge?: {
      id: number;
      openpay_id: string;
      status: string;
      authorization?: string;
    };
  };
}

export interface ApiErrorResponse {
  ok: false;
  code: string;
  fatal: boolean;
  message: string;
}

export interface PaymentStatusResponse {
  ok: boolean;
  data: {
    uuid: string;
    status: string;
    amount: number;
    currency: string;
    cancel_url?: string;
    paid_at?: string;
    charge?: {
      status: string;
      authorization?: string;
      card_brand?: string;
      card_last_four?: string;
    };
  };
}

@Injectable({ providedIn: 'root' })
export class PaymentService {
  private apiUrl = environment.apiUrl;

  constructor(private http: HttpClient) {}

  /**
   * Obtener información del pago (endpoint público)
   * Incluye las credenciales de Openpay para inicializar el SDK
   */
  getPaymentInfo(uuid: string): Observable<PaymentResponse> {
    return this.http.get<PaymentResponse>(`${this.apiUrl}/pay/${uuid}`);
  }

  /**
   * Procesar pago con token de tarjeta (endpoint público)
   */
  processPayment(uuid: string, tokenId: string, deviceSessionId: string): Observable<ChargeResponse> {
    return this.http.post<ChargeResponse>(`${this.apiUrl}/pay/${uuid}`, {
      token_id: tokenId,
      device_session_id: deviceSessionId
    });
  }

  /**
   * Consultar estado del pago (endpoint público)
   * Se usa después de 3D Secure para verificar si se completó
   */
  getPaymentStatus(uuid: string): Observable<PaymentStatusResponse> {
    return this.http.get<PaymentStatusResponse>(`${this.apiUrl}/pay/${uuid}/status`);
  }
}
