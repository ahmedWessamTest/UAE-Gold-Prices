import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  HostListener,
  inject,
  NgZone,
  OnDestroy,
  OnInit,
  PLATFORM_ID,
  signal,
} from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { AppButton } from '../../../shared/components/app-button/app-button';
import { ApiService } from '../../services/api-service';
import { API_END_POINTS } from '../../constant/ApiEndPoints';
import { DepartmentListItem, DepartmentsListResponse } from '../../models/department.model';
import { fromEvent, throttleTime } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

@Component({
  selector: 'app-navbar',
  imports: [RouterLink, RouterLinkActive, AppButton],
  templateUrl: './navbar.html',
  styleUrl: './navbar.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Navbar implements OnInit {
  private apiService = inject(ApiService);
  private readonly destroyRef = inject(DestroyRef);

  isScrolled = signal(false);
  isMobileMenuOpen = signal(false);
  isMobileDepartmentsOpen = signal(false);
  departments = signal<DepartmentListItem[]>([]);

  private platformId = inject(PLATFORM_ID);
  private isBrowser = isPlatformBrowser(this.platformId);

  ngOnInit(): void {
    this.loadDepartments();

    if (!this.isBrowser) return;

    this.handleResize();

    fromEvent(window, 'resize')
      .pipe(throttleTime(150), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.handleResize();
      });
  }
  private handleResize(): void {
    const isLargeScreen = window.innerWidth >= 768;

    if (!isLargeScreen) {
      this.isScrolled.set(false);
    }
  }
  loadDepartments(): void {
    this.apiService
      .get<DepartmentsListResponse>(API_END_POINTS.DEPARTMENTS)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          if (response?.departments) {
            // Filter only active departments
            const activeDepartments = response.departments.filter((dept) => dept.is_active === 1);
            this.departments.set(activeDepartments);
          }
        },
      });
  }

  toggleMobileMenu() {
    this.isMobileMenuOpen.update((value) => !value);
  }

  closeMobileMenu() {
    this.isMobileMenuOpen.set(false);
    this.isMobileDepartmentsOpen.set(false);
  }

  toggleMobileDepartments() {
    this.isMobileDepartmentsOpen.update((value) => !value);
  }
}
