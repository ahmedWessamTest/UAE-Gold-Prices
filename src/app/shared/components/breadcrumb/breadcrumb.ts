import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { MenuItem } from 'primeng/api';
import { BreadcrumbModule } from 'primeng/breadcrumb';
import { filter, map } from 'rxjs';
import {
  BreadcrumbListItemSchema,
  BreadcrumbSchema,
  SeoService,
} from '../../../core/services/seo.service';

@Component({
  selector: 'app-breadcrumb',
  imports: [BreadcrumbModule],
  templateUrl: './breadcrumb.html',
  styleUrl: './breadcrumb.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Breadcrumb {
  private readonly seoService = inject(SeoService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  /** Breadcrumb trail items passed to PrimeNG p-breadcrumb */
  items = input<MenuItem[]>([]);

  /** Root/home breadcrumb item */
  home = input<MenuItem>({ label: 'الرئيسية', routerLink: '/' });

  /** Optional explicit URL or path for the active (last) breadcrumb item */
  currentUrl = input<string | null>(null);

  /** Wrapper CSS class (defaults to global hero breadcrumb styling) */
  containerClass = input<string>('hero-breadcrumb');

  /** Text direction for the breadcrumb container */
  dir = input<'rtl' | 'ltr'>('rtl');

  /** Whether to inject the BreadcrumbList JSON-LD schema into <head> */
  injectSchema = input<boolean>(true);

  private readonly currentRouteUrl = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );

  /** Schema.org BreadcrumbList object derived from home + items */
  readonly breadcrumbSchema = computed<BreadcrumbSchema | null>(() => {
    const trail = this.items();
    if (!trail.length) {
      return null;
    }

    const siteUrl = this.seoService.getSiteUrl().replace(/\/+$/, '');
    const homeItem = this.home();
    const combinedItems: MenuItem[] = homeItem ? [homeItem, ...trail] : [...trail];
    const validItems = combinedItems.filter((item) => Boolean(item.label?.trim()));

    if (!validItems.length) {
      return null;
    }

    const itemListElement: BreadcrumbListItemSchema[] = validItems.map((item, index) => {
      const isLast = index === validItems.length - 1;
      const resolvedUrl = this.resolveItemUrl(item, siteUrl, isLast);

      return {
        '@type': 'ListItem',
        position: index + 1,
        name: item.label!.trim(),
        ...(resolvedUrl ? { item: resolvedUrl } : {}),
      };
    });

    return {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement,
    };
  });

  constructor() {
    effect(() => {
      if (!this.injectSchema()) {
        this.seoService.removeBreadcrumbJsonLd();
        return;
      }

      const schema = this.breadcrumbSchema();
      if (schema) {
        this.seoService.setBreadcrumbJsonLd(schema);
      } else {
        this.seoService.removeBreadcrumbJsonLd();
      }
    });

    this.destroyRef.onDestroy(() => {
      if (this.injectSchema()) {
        this.seoService.removeBreadcrumbJsonLd();
      }
    });
  }

  private resolveItemUrl(item: MenuItem, siteUrl: string, isLast: boolean): string | undefined {
    if (item.url) {
      return this.toAbsoluteUrl(item.url, siteUrl);
    }

    if (item.routerLink !== undefined && item.routerLink !== null) {
      const rawPath = Array.isArray(item.routerLink)
        ? item.routerLink.map((segment) => String(segment)).join('/')
        : String(item.routerLink);
      return this.toAbsoluteUrl(rawPath, siteUrl);
    }

    if (isLast) {
      const fallbackPath = this.currentUrl() ?? this.currentRouteUrl().split(/[?#]/)[0];
      return this.toAbsoluteUrl(fallbackPath, siteUrl);
    }

    return undefined;
  }

  private toAbsoluteUrl(pathOrUrl: string, siteUrl: string): string {
    const trimmed = pathOrUrl.trim();
    if (!trimmed || trimmed === '/') {
      return siteUrl;
    }

    if (/^https?:\/\//i.test(trimmed)) {
      return trimmed;
    }

    const normalizedPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
    return `${siteUrl}${normalizedPath.replace(/\/{2,}/g, '/')}`;
  }
}
