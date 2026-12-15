import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { MessageModule } from 'primeng/message';
import { ButtonModule } from 'primeng/button';

import { PaymentService } from '../../services/payment.service';

@Component({
  selector: 'app-payment-complete',
  standalone: true,
  imports: [
    CommonModule,
    ProgressSpinnerModule,
    MessageModule,
    ButtonModule
  ],
  templateUrl: './payment-complete.component.html',
  styleUrl: './payment-complete.component.scss'
})
export class PaymentCompleteComponent implements OnInit, OnDestroy {
  uuid: string = '';
  loading = true;
  error: string | null = null;
  status: string = '';
  
  private pollInterval: any;
  private pollCount = 0;
  private maxPolls = 30; // 30 intentos (30 segundos)

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private paymentService: PaymentService
  ) {}

  ngOnInit(): void {
    this.uuid = this.route.snapshot.params['uuid'];
    if (!this.uuid) {
      this.error = 'UUID de pago no proporcionado';
      this.loading = false;
      return;
    }
    
    // Iniciar polling para verificar el estado del pago
    this.startPolling();
  }

  ngOnDestroy(): void {
    if (this.pollInterval) {
      clearInterval(this.pollInterval);
    }
  }

  private startPolling(): void {
    this.checkPaymentStatus();
    
    this.pollInterval = setInterval(() => {
      this.pollCount++;
      
      if (this.pollCount >= this.maxPolls) {
        clearInterval(this.pollInterval);
        this.error = 'Tiempo de espera agotado. Por favor verifica el estado de tu pago.';
        this.loading = false;
        return;
      }
      
      this.checkPaymentStatus();
    }, 1000);
  }

  private checkPaymentStatus(): void {
    this.paymentService.getPaymentStatus(this.uuid).subscribe({
      next: (response) => {
        if (response.ok) {
          this.status = response.data.status;
          
          if (this.status === 'paid') {
            clearInterval(this.pollInterval);
            this.router.navigate(['/pay', this.uuid, 'success']);
          } else if (this.status === 'failed') {
            clearInterval(this.pollInterval);
            this.router.navigate(['/pay', this.uuid, 'error']);
          }
          // Si está en 'processing' o 'pending', seguir esperando
        }
      },
      error: (err) => {
        // No detener el polling por errores transitorios
        console.error('Error verificando estado:', err);
      }
    });
  }

  retry(): void {
    this.router.navigate(['/pay', this.uuid]);
  }
}
