import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { ButtonModule } from 'primeng/button';

import { PaymentService, PaymentStatusResponse } from '../../services/payment.service';

@Component({
  selector: 'app-payment-success',
  standalone: true,
  imports: [
    CommonModule,
    ProgressSpinnerModule,
    ButtonModule
  ],
  templateUrl: './payment-success.component.html',
  styleUrl: './payment-success.component.scss'
})
export class PaymentSuccessComponent implements OnInit {
  uuid: string = '';
  loading = true;
  paymentData: PaymentStatusResponse['data'] | null = null;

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
        if (response.ok && response.data.status === 'paid') {
          this.paymentData = response.data;
          this.loading = false;
        } else {
          this.router.navigate(['/pay', this.uuid]);
        }
      },
      error: () => {
        this.router.navigate(['/pay', this.uuid]);
      }
    });
  }

  formatAmount(): string {
    if (!this.paymentData) return '';
    return new Intl.NumberFormat('es-MX', {
      style: 'currency',
      currency: this.paymentData.currency
    }).format(this.paymentData.amount);
  }

  formatDate(): string {
    if (!this.paymentData?.paid_at) return '';
    return new Intl.DateTimeFormat('es-MX', {
      dateStyle: 'long',
      timeStyle: 'short'
    }).format(new Date(this.paymentData.paid_at));
  }
}
