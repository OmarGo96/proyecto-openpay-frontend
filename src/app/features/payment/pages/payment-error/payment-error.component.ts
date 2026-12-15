import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { ButtonModule } from 'primeng/button';

import { PaymentService } from '../../services/payment.service';

@Component({
  selector: 'app-payment-error',
  standalone: true,
  imports: [
    CommonModule,
    ProgressSpinnerModule,
    ButtonModule
  ],
  templateUrl: './payment-error.component.html',
  styleUrl: './payment-error.component.scss'
})
export class PaymentErrorComponent implements OnInit {
  uuid: string = '';
  loading = true;
  errorMessage: string = 'El pago no pudo ser procesado';
  canRetry: boolean = false;
  cancelUrl: string | null = null;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private paymentService: PaymentService
  ) {}

  ngOnInit(): void {
    this.uuid = this.route.snapshot.params['uuid'];
    if (this.uuid) {
      this.loadPaymentStatus();
    } else {
      this.loading = false;
    }
  }

  private loadPaymentStatus(): void {
    this.paymentService.getPaymentStatus(this.uuid).subscribe({
      next: (response) => {
        if (response.ok) {
          const data = response.data;
          this.cancelUrl = data.cancel_url || null;

          if (data.status === 'paid') {
            this.router.navigate(['/pay', this.uuid, 'success']);
            return;
          }

          if (data.status === 'pending') {
            this.router.navigate(['/pay', this.uuid]);
            return;
          }

          if (data.status === 'expired') {
            this.errorMessage = 'Esta solicitud de pago ha expirado';
            this.canRetry = false;
          } else {
            this.canRetry = true;
          }
        }
        this.loading = false;
      },
      error: () => {
        this.loading = false;
      }
    });
  }

  retry(): void {
    this.router.navigate(['/pay', this.uuid]);
  }

  goBack(): void {
    if (this.cancelUrl) {
      window.location.href = this.cancelUrl;
    }
  }
}
