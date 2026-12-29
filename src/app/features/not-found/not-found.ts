import { ChangeDetectionStrategy, Component, inject, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ResponseStatusService } from '../../core/services/response-status.service';
import { SeoService } from '../../core/services/seo.service';

@Component({
  selector: 'app-not-found',
  imports: [RouterLink],
  templateUrl: './not-found.html',
  styleUrl: './not-found.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotFound implements OnInit {
  private readonly responseStatusService = inject(ResponseStatusService);
  private readonly seoService = inject(SeoService);

  ngOnInit(): void {
    this.responseStatusService.setNotFound();
    this.seoService.removeJsonLd();
    this.seoService.removeBreadcrumbJsonLd();
    this.seoService.removeFaqJsonLd();
    this.seoService.updateMetaTags({
      title: 'الصفحة غير موجودة - 404',
      description: 'عذراً، الصفحة التي تبحث عنها غير موجودة أو تم نقلها.',
      noIndex: true,
    });
  }
}
