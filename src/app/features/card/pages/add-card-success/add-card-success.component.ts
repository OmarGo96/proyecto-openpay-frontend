import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { ButtonModule } from 'primeng/button';

import { CardRequestService } from '../../services/card-request.service';

@Component({
  selector: 'app-add-card-success',
  standalone: true,
  imports: [
    CommonModule,
    ProgressSpinnerModule,
    ButtonModule
  ],
  templateUrl: './add-card-success.component.html',
  styleUrl: './add-card-success.component.scss'
})
export class AddCardSuccessComponent implements OnInit {
  uuid: string = '';
  loading = true;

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
        if (response.ok && response.data.status === 'completed') {
          this.loading = false;
        } else {
          this.router.navigate(['/add-card', this.uuid]);
        }
      },
      error: () => {
        this.router.navigate(['/add-card', this.uuid]);
      }
    });
  }
}
