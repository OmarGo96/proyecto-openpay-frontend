import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';

// PrimeNG
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { DividerModule } from 'primeng/divider';

// Servicios
import { OpenpayService, CardData } from '../../../../core/services/openpay.service';
import { CardRequestService, CardRequestInfo } from '../../services/card-request.service';

@Component({
  selector: 'app-add-card',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    InputTextModule,
    MessageModule,
    ProgressSpinnerModule,
    DividerModule
  ],
  templateUrl: './add-card.component.html',
  styleUrl: './add-card.component.scss'
})
export class AddCardComponent implements OnInit, OnDestroy {
  uuid: string = '';
  cardRequestInfo: CardRequestInfo | null = null;
  loading = false;
  loadingInfo = true;
  error: string | null = null;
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
    private router: Router,
    private openpayService: OpenpayService,
    private cardRequestService: CardRequestService
  ) {}

  ngOnInit(): void {
    this.uuid = this.route.snapshot.params['uuid'];
    if (!this.uuid) {
      this.error = 'UUID de solicitud no proporcionado';
      this.loadingInfo = false;
      return;
    }
    this.loadCardRequestInfo();
  }

  ngOnDestroy(): void {
    if (this.expirationInterval) {
      clearInterval(this.expirationInterval);
    }
    this.openpayService.reset();
  }

  loadCardRequestInfo(): void {
    this.cardRequestService.getInfo(this.uuid).subscribe({
      next: (response) => {
        this.cardRequestInfo = response.data;
        this.initializeOpenpay();
        this.startExpirationCountdown();
        this.loadingInfo = false;
      },
      error: (err) => {
        this.error = err.error?.message || 'No se pudo cargar la información de la solicitud';
        this.loadingInfo = false;
      }
    });
  }

  private initializeOpenpay(): void {
    if (!this.cardRequestInfo) return;
    this.openpayService.initialize(this.cardRequestInfo.openpay, 'add-card-form');
  }

  private startExpirationCountdown(): void {
    if (!this.cardRequestInfo?.expires_at) return;

    const updateCountdown = () => {
      const now = new Date().getTime();
      const expires = new Date(this.cardRequestInfo!.expires_at).getTime();
      const diff = expires - now;

      if (diff <= 0) {
        this.expiresIn = 'Expirado';
        clearInterval(this.expirationInterval);
        return;
      }

      const hours = Math.floor(diff / (1000 * 60 * 60));
      const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((diff % (1000 * 60)) / 1000);

      if (hours > 0) {
        this.expiresIn = `${hours}h ${minutes}m`;
      } else if (minutes > 0) {
        this.expiresIn = `${minutes}m ${seconds}s`;
      } else {
        this.expiresIn = `${seconds}s`;
      }
    };

    updateCountdown();
    this.expirationInterval = setInterval(updateCountdown, 1000);
  }

  formatCardNumber(event: Event): void {
    const input = event.target as HTMLInputElement;
    let value = input.value.replace(/\D/g, '');
    value = value.substring(0, 16);

    // Formatear con espacios cada 4 dígitos
    const formatted = value.replace(/(\d{4})(?=\d)/g, '$1 ');
    this.cardForm.cardNumber = formatted;

    // Detectar tipo de tarjeta
    this.cardType = this.openpayService.getCardType(value);
  }

  formatExpirationMonth(event: Event): void {
    const input = event.target as HTMLInputElement;
    let value = input.value.replace(/\D/g, '');

    if (value.length > 2) {
      value = value.substring(0, 2);
    }

    if (value.length === 2) {
      const monthNum = parseInt(value, 10);
      if (monthNum < 1) {
        value = '01';
      } else if (monthNum > 12) {
        value = '12';
      }
    }

    if (value.length === 1 && parseInt(value, 10) > 1) {
      value = '0' + value;
    }

    this.cardForm.expirationMonth = value;
  }

  formatExpirationYear(event: Event): void {
    const input = event.target as HTMLInputElement;
    let value = input.value.replace(/\D/g, '');

    if (value.length > 2) {
      value = value.substring(0, 2);
    }

    if (value.length === 2) {
      const currentYear = new Date().getFullYear();
      const currentYearShort = currentYear % 100;
      const yearNum = parseInt(value, 10);

      if (yearNum < currentYearShort) {
        value = currentYearShort.toString().padStart(2, '0');
      }
    }

    this.cardForm.expirationYear = value;
  }

  isFormValid(): boolean {
    const { holderName, cardNumber, expirationMonth, expirationYear, cvv } = this.cardForm;

    if (!holderName || holderName.trim().length < 3) return false;
    if (!cardNumber || cardNumber.replace(/\s/g, '').length < 15) return false;
    if (!expirationMonth || !expirationYear) return false;
    if (!cvv || cvv.length < 3) return false;

    return true;
  }

  async processCard(): Promise<void> {
    if (!this.openpayService.isInitialized()) {
      this.error = 'Error de configuración. Por favor recarga la página.';
      return;
    }

    if (!this.isFormValid() || this.loading) {
      this.error = 'Por favor completa todos los campos correctamente';
      return;
    }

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

      // 2. Enviar token al backend para guardar la tarjeta
      this.cardRequestService.process(this.uuid, {
        token_id: tokenId,
        device_session_id: deviceSessionId
      }).subscribe({
        next: (response) => {
          if (response.data.redirect_url) {
            window.location.href = response.data.redirect_url;
          } else {
            this.router.navigate(['/add-card', this.uuid, 'success']);
          }
        },
        error: (err) => {
          this.error = err.error?.message || 'Error al procesar la tarjeta';
          this.loading = false;
        }
      });
    } catch (err: any) {
      this.error = err?.data?.description || 'Error al procesar la tarjeta. Por favor verifica los datos.';
      this.loading = false;
    }
  }

  onCancel(): void {
    if (this.cardRequestInfo?.cancel_url) {
      window.location.href = this.cardRequestInfo.cancel_url;
    }
  }
}
