import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment.development';

export interface CardRequestCustomer {
  name: string;
  last_name: string;
  email: string;
  phone_number?: string;
}

export interface CardRequestInfo {
  uuid: string;
  customer: CardRequestCustomer;
  merchant?: {
    name: string;
  };
  openpay: {
    merchant_id: string;
    public_key: string;
    sandbox?: boolean;
    is_sandbox?: boolean;
  };
  expires_at: string;
  cancel_url?: string;
}

export interface CardRequestResponse {
  ok: boolean;
  message?: string;
  data: CardRequestInfo;
}

export interface ProcessCardRequestPayload {
  token_id: string;
  device_session_id?: string;
}

export interface ProcessCardResponse {
  ok: boolean;
  data: {
    redirect_url?: string;
    card?: {
      id: string;
      brand: string;
      last_four: string;
      holder_name: string;
      expiration_month: string;
      expiration_year: string;
    };
  };
}

export interface ApiErrorResponse {
  ok: false;
  code: string;
  fatal: boolean;
  message: string;
}

export interface CardRequestStatusResponse {
  ok: boolean;
  data: {
    uuid: string;
    status: string;
    cancel_url?: string;
    completed_at?: string;
  };
}

@Injectable({ providedIn: 'root' })
export class CardRequestService {
  private http = inject(HttpClient);
  private apiUrl = environment.apiUrl;

  /**
   * Obtener información del CardRequest (endpoint público)
   * GET /add-card/{uuid}
   */
  getInfo(uuid: string): Observable<CardRequestResponse> {
    return this.http.get<CardRequestResponse>(`${this.apiUrl}/add-card/${uuid}`);
  }

  /**
   * Procesar CardRequest con token de tarjeta (endpoint público)
   * POST /add-card/{uuid}
   */
  process(uuid: string, data: ProcessCardRequestPayload): Observable<ProcessCardResponse> {
    return this.http.post<ProcessCardResponse>(`${this.apiUrl}/add-card/${uuid}`, data);
  }

  /**
   * Consultar estado del CardRequest (endpoint público)
   * GET /add-card/{uuid}/status
   */
  getStatus(uuid: string): Observable<CardRequestStatusResponse> {
    return this.http.get<CardRequestStatusResponse>(`${this.apiUrl}/add-card/${uuid}/status`);
  }
}
