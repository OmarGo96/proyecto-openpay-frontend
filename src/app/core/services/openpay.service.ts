import { Injectable } from '@angular/core';

declare var OpenPay: any;

export interface OpenpayConfig {
  merchant_id: string;
  public_key: string;
  sandbox?: boolean;
  is_sandbox?: boolean;
}

export interface CardData {
  cardNumber: string;
  holderName: string;
  expirationMonth: string;
  expirationYear: string;
  cvv: string;
}

@Injectable({ providedIn: 'root' })
export class OpenpayService {
  private deviceSessionId: string = '';
  private initialized: boolean = false;

  /**
   * Inicializar Openpay con credenciales del backend
   * Se llama después de obtener la info del pago
   */
  initialize(config: OpenpayConfig, formId: string = 'payment-form'): void {
    if (typeof OpenPay === 'undefined') {
      console.error('OpenPay SDK no está cargado');
      return;
    }

    OpenPay.setId(config.merchant_id);
    OpenPay.setApiKey(config.public_key);
    
    // Soportar tanto 'sandbox' como 'is_sandbox' del backend
    const isSandbox = config.sandbox ?? config.is_sandbox ?? true;
    OpenPay.setSandboxMode(isSandbox);
    
    this.deviceSessionId = OpenPay.deviceData.setup(formId, 'device_session_id');
    this.initialized = true;
  }

  getDeviceSessionId(): string {
    return this.deviceSessionId;
  }

  isInitialized(): boolean {
    return this.initialized;
  }

  /**
   * Resetear el servicio para un nuevo pago
   */
  reset(): void {
    this.deviceSessionId = '';
    this.initialized = false;
  }

  /**
   * Crear token de tarjeta con Openpay
   * Retorna el token_id para enviar al backend
   */
  createToken(cardData: CardData): Promise<string> {
    if (!this.initialized) {
      return Promise.reject(new Error('Openpay no ha sido inicializado'));
    }

    return new Promise((resolve, reject) => {
      OpenPay.token.create(
        {
          card_number: cardData.cardNumber.replace(/\s/g, ''),
          holder_name: cardData.holderName.toUpperCase(),
          expiration_year: cardData.expirationYear,
          expiration_month: cardData.expirationMonth,
          cvv2: cardData.cvv
        },
        (response: any) => resolve(response.data.id),
        (error: any) => reject(error)
      );
    });
  }

  /**
   * Validar número de tarjeta (Luhn algorithm)
   */
  validateCardNumber(cardNumber: string): boolean {
    if (typeof OpenPay === 'undefined') return false;
    return OpenPay.card.validateCardNumber(cardNumber.replace(/\s/g, ''));
  }

  /**
   * Validar CVV
   */
  validateCVC(cvv: string): boolean {
    if (typeof OpenPay === 'undefined') return false;
    return OpenPay.card.validateCVC(cvv);
  }

  /**
   * Validar fecha de expiración
   */
  validateExpiry(month: string, year: string): boolean {
    if (typeof OpenPay === 'undefined') return false;
    return OpenPay.card.validateExpiry(month, year);
  }

  /**
   * Obtener tipo de tarjeta (visa, mastercard, amex, etc)
   */
  getCardType(cardNumber: string): string {
    if (typeof OpenPay === 'undefined') return '';
    return OpenPay.card.cardType(cardNumber.replace(/\s/g, ''));
  }
}
