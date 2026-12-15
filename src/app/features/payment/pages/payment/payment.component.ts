import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';

// PrimeNG
import { InputTextModule } from 'primeng/inputtext';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { DividerModule } from 'primeng/divider';

// Servicios
import { OpenpayService, CardData } from '../../../../core/services/openpay.service';
import { PaymentService, PaymentInfo } from '../../services/payment.service';

@Component({
  selector: 'app-payment',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    InputTextModule,
    ProgressSpinnerModule,
    DividerModule
  ],
  templateUrl: './payment.component.html',
  styleUrl: './payment.component.scss'
})
export class PaymentComponent implements OnInit, OnDestroy {
  uuid: string = '';
  paymentInfo: PaymentInfo | null = null;
  loading = false;
  loadingPayment = true;
  error: string | null = null;
  fatalError = false;
  cardType: string = '';

  cardForm: CardData = {
    holderName: '',
    cardNumber: '',
    expirationMonth: '',
    expirationYear: '',
    cvv: ''
  };

  // Para el countdown de expiración
  expiresIn: string = '';
  private expirationInterval: any;

  constructor(
    private route: ActivatedRoute,
    private openpayService: OpenpayService,
    private paymentService: PaymentService
  ) {}

  ngOnInit(): void {
    this.uuid = this.route.snapshot.params['uuid'];
    if (!this.uuid) {
      this.error = 'UUID de pago no proporcionado';
      this.loadingPayment = false;
      return;
    }
    this.loadPaymentInfo();
  }

  ngOnDestroy(): void {
    if (this.expirationInterval) {
      clearInterval(this.expirationInterval);
    }
    this.openpayService.reset();
  }

  loadPaymentInfo(): void {
    this.paymentService.getPaymentInfo(this.uuid).subscribe({
      next: (response) => {
        this.paymentInfo = response.data;
        this.openpayService.initialize(this.paymentInfo.openpay);
        this.startExpirationCountdown();
        this.loadingPayment = false;
      },
      error: (err) => {
        this.error = err.error?.message || 'Error al cargar información del pago';
        this.fatalError = err.error?.fatal ?? true;
        this.loadingPayment = false;
      }
    });
  }

  startExpirationCountdown(): void {
    if (!this.paymentInfo?.expires_at) return;

    const updateCountdown = () => {
      const now = new Date().getTime();
      const expiresAt = new Date(this.paymentInfo!.expires_at).getTime();
      const diff = expiresAt - now;

      if (diff <= 0) {
        this.expiresIn = 'Expirado';
        this.error = 'Esta solicitud de pago ha expirado. Solicita un nuevo enlace de pago al comercio.';
        this.fatalError = true;
        clearInterval(this.expirationInterval);
        return;
      }

      const minutes = Math.floor(diff / (1000 * 60));
      const seconds = Math.floor((diff % (1000 * 60)) / 1000);
      this.expiresIn = `${minutes}:${seconds.toString().padStart(2, '0')}`;
    };

    updateCountdown();
    this.expirationInterval = setInterval(updateCountdown, 1000);
  }

  onCardNumberChange(): void {
    const cleanNumber = this.cardForm.cardNumber.replace(/\s/g, '');
    this.cardType = this.openpayService.getCardType(cleanNumber);
  }

  formatCardNumber(event: any): void {
    let value = event.target.value.replace(/\s/g, '').replace(/\D/g, '');
    let formatted = '';

    for (let i = 0; i < value.length && i < 16; i++) {
      if (i > 0 && i % 4 === 0) {
        formatted += ' ';
      }
      formatted += value[i];
    }

    this.cardForm.cardNumber = formatted;
    this.onCardNumberChange();
  }

  formatExpirationMonth(event: any): void {
    let value = event.target.value.replace(/\D/g, ''); // Solo números

    // Limitar a 2 dígitos
    if (value.length > 2) {
      value = value.substring(0, 2);
    }

    // Si ya tiene 2 dígitos, validar que esté entre 01 y 12
    if (value.length === 2) {
      const monthNum = parseInt(value, 10);
      if (monthNum < 1) {
        value = '01';
      } else if (monthNum > 12) {
        value = '12';
      }
    }

    // Si el primer dígito es mayor a 1, auto-completar con 0
    if (value.length === 1 && parseInt(value, 10) > 1) {
      value = '0' + value;
    }

    this.cardForm.expirationMonth = value;
  }

  formatExpirationYear(event: any): void {
    let value = event.target.value.replace(/\D/g, ''); // Solo números

    // Limitar a 2 dígitos
    if (value.length > 2) {
      value = value.substring(0, 2);
    }

    // Si ya tiene 2 dígitos, validar que no sea menor al año actual
    if (value.length === 2) {
      const currentYear = new Date().getFullYear();
      const currentYearShort = currentYear % 100; // Últimos 2 dígitos del año actual
      const yearNum = parseInt(value, 10);

      if (yearNum < currentYearShort) {
        value = currentYearShort.toString().padStart(2, '0');
      }
    }

    this.cardForm.expirationYear = value;
  }

  isFormValid(): boolean {
    return !!(
      this.cardForm.holderName.trim() &&
      this.cardForm.cardNumber.replace(/\s/g, '').length >= 15 &&
      this.cardForm.expirationMonth &&
      this.cardForm.expirationYear &&
      this.cardForm.cvv.length >= 3
    );
  }

  async processPayment(): Promise<void> {
    if (!this.openpayService.isInitialized()) {
      this.error = 'Error de configuración. Por favor recarga la página.';
      return;
    }

    if (!this.isFormValid()) {
      this.error = 'Por favor completa todos los campos correctamente';
      return;
    }

    // Validaciones de Openpay
    if (!this.openpayService.validateCardNumber(this.cardForm.cardNumber)) {
      this.error = 'Número de tarjeta inválido';
      return;
    }

    if (!this.openpayService.validateExpiry(this.cardForm.expirationMonth, this.cardForm.expirationYear)) {
      this.error = 'Fecha de expiración inválida';
      return;
    }

    if (!this.openpayService.validateCVC(this.cardForm.cvv)) {
      this.error = 'CVV inválido';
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
        next: (response) => {
          if (response.data.redirect_url) {
            window.location.href = response.data.redirect_url;
          } else {
            this.loading = false;
          }
        },
        error: (err) => {
          this.error = err.error?.message || 'Error al procesar el pago. Por favor intenta nuevamente.';
          this.fatalError = err.error?.fatal ?? false;
          this.loading = false;
        }
      });
    } catch (err: any) {
      this.error = err?.data?.description || 'Error al procesar la tarjeta. Por favor verifica los datos.';
      this.loading = false;
    }
  }

  formatAmount(): string {
    if (!this.paymentInfo) return '';
    return new Intl.NumberFormat('es-MX', {
      style: 'currency',
      currency: this.paymentInfo.currency
    }).format(this.paymentInfo.amount);
  }

  cancel(): void {
    if (this.paymentInfo?.cancel_url) {
      window.location.href = this.paymentInfo.cancel_url;
    }
  }

  // Contact dropdown handlers
  onContactHover(): void {
    // Método para manejar hover (los estilos manejan la mayoría del comportamiento)
  }

  onContactLeave(): void {
    // Método para manejar cuando el mouse sale del área
  }

  onContactFocus(): void {
    // Método para manejar focus (accesibilidad con teclado)
  }

  onContactBlur(): void {
    // Método para manejar blur
  }
}
