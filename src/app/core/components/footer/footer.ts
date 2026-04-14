import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { API_END_POINTS } from '../../constant/ApiEndPoints';
import { ContactInfo } from '../../models/contact.model';
import { ApiService } from '../../services/api-service';
import { DepartmentListItem, DepartmentsListResponse } from '../../models/department.model';

@Component({
  selector: 'app-footer',
  imports: [RouterLink],
  templateUrl: './footer.html',
  styleUrl: './footer.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Footer implements OnInit {
  private readonly apiService = inject(ApiService);

  // Contact info signal
  contactInfo = signal<ContactInfo | null>(null);

  // Dynamic departments
  departments = signal<DepartmentListItem[]>([]);

  ngOnInit(): void {
    this.fetchContactInfo();
    this.loadDepartments();
  }

  private fetchContactInfo(): void {
    this.apiService.get<ContactInfo>(API_END_POINTS.CONTACT_INFO).subscribe({
      next: (response) => {
        if (response) {
          this.contactInfo.set(response);
        }
      },
    });
  }

  private loadDepartments(): void {
    this.apiService.get<DepartmentsListResponse>(API_END_POINTS.DEPARTMENTS).subscribe({
      next: (response) => {
        if (response?.departments) {
          // Filter only active departments
          const activeDepartments = response.departments.filter((dept) => dept.is_active === 1);
          this.departments.set(activeDepartments);
        }
      },
    });
  }
}
