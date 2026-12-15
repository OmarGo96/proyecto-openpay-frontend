import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { ButtonModule } from 'primeng/button';

import { CardRequestService } from '../../services/card-request.service';

@Component({
  selector: 'app-add-card-error',
  standalone: true,
  imports: [
    CommonModule,
    ProgressSpinnerModule,
    ButtonModule
  ],
  templateUrl: './add-card-error.component.html',
  styleUrl: './add-card-error.component.scss'
})
export class AddCardErrorComponent implements OnInit {
  uuid: string = '';
  loading = true;
  errorMessage: string = 'No se pudo guardar la tarjeta';
  canRetry: boolean = false;
  cancelUrl: string | null = null;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private cardRequestService: CardRequestService
  ) {}

  ngOnInit(): void {
    this.uuid = this.route.snapshot.params['uuid'];
    if (this.uuid) {
      this.loadStatus();
    } else {
      this.loading = false;
    }
  }

  private loadStatus(): void {
    this.cardRequestService.getStatus(this.uuid).subscribe({
      next: (response) => {
        if (response.ok) {
          const data = response.data;
          this.cancelUrl = data.cancel_url || null;

          if (data.status === 'completed') {
            this.router.navigate(['/add-card', this.uuid, 'success']);
            return;
          }

          if (data.status === 'pending') {
            this.router.navigate(['/add-card', this.uuid]);
            return;
          }

          this.canRetry = false;
        }
        this.loading = false;
      },
      error: () => {
        this.loading = false;
      }
    });
  }

  retry(): void {
    this.router.navigate(['/add-card', this.uuid]);
  }

  goBack(): void {
    if (this.cancelUrl) {
      window.location.href = this.cancelUrl;
    }
  }
}
