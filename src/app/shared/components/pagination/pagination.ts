import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
} from '@angular/core';
import { Params, RouterLink } from '@angular/router';
import { SeoService } from '../../../core/services/seo.service';

export type PaginationDisplayItem =
  | { type: 'page'; page: number; id: string }
  | { type: 'ellipsis'; id: string };

@Component({
  selector: 'app-pagination',
  imports: [RouterLink],
  templateUrl: './pagination.html',
  styleUrl: './pagination.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Pagination {
  private readonly seoService = inject(SeoService);
  private readonly destroyRef = inject(DestroyRef);

  /** Current active page (1-indexed) */
  currentPage = input.required<number>();

  /** Total number of records across all pages */
  totalRecords = input.required<number>();

  /** Number of items displayed per page */
  perPage = input<number>(9);

  /** Optional explicit last page from backend API */
  lastPage = input<number | null>(null);

  /** Route base path for building crawlable anchor links (e.g. '/blogs' or '/department/gold') */
  basePath = input.required<string>();

  /** Optional extra query params to preserve alongside ?page=N */
  queryParams = input<Record<string, string | number | null | undefined>>({});

  /** Maximum number of numbered page links in the sliding window */
  maxVisiblePages = input<number>(5);

  /** Show first and last page icon links */
  showFirstLast = input<boolean>(true);

  /** Accessible label for the <nav> landmark */
  ariaLabel = input<string>('التنقل بين الصفحات');

  /** Automatically manage <link rel="prev"> and <link rel="next"> in document <head> */
  manageHeadLinks = input<boolean>(true);

  readonly totalPages = computed(() => {
    const explicitLast = this.lastPage();
    if (explicitLast !== null && explicitLast > 0) {
      return Math.floor(explicitLast);
    }
    const per = Math.max(1, this.perPage());
    return Math.max(1, Math.ceil(this.totalRecords() / per));
  });

  readonly safeCurrentPage = computed(() => {
    const page = Math.floor(this.currentPage() || 1);
    return Math.min(Math.max(1, page), this.totalPages());
  });

  readonly hasPrev = computed(() => this.safeCurrentPage() > 1);
  readonly hasNext = computed(() => this.safeCurrentPage() < this.totalPages());

  readonly prevPage = computed<number | null>(() =>
    this.hasPrev() ? this.safeCurrentPage() - 1 : null,
  );

  readonly nextPage = computed<number | null>(() =>
    this.hasNext() ? this.safeCurrentPage() + 1 : null,
  );

  readonly showPagination = computed(() => this.totalPages() > 1);

  readonly visibleItems = computed<PaginationDisplayItem[]>(() => {
    const total = this.totalPages();
    const current = this.safeCurrentPage();
    const maxVisible = Math.max(3, this.maxVisiblePages());

    if (total <= maxVisible + 2) {
      return Array.from({ length: total }, (_, idx) => {
        const page = idx + 1;
        return { type: 'page', page, id: `page-${page}` };
      });
    }

    const items: PaginationDisplayItem[] = [{ type: 'page', page: 1, id: 'page-1' }];

    const half = Math.floor((maxVisible - 2) / 2);
    let start = Math.max(2, current - half);
    let end = Math.min(total - 1, current + half);

    // Adjust window near start or end
    const windowSize = maxVisible - 2;
    if (end - start + 1 < windowSize) {
      if (start === 2) {
        end = Math.min(total - 1, start + windowSize - 1);
      } else if (end === total - 1) {
        start = Math.max(2, end - windowSize + 1);
      }
    }

    if (start > 2) {
      if (start === 3) {
        items.push({ type: 'page', page: 2, id: 'page-2' });
      } else {
        items.push({ type: 'ellipsis', id: 'ellipsis-start' });
      }
    }

    for (let page = start; page <= end; page++) {
      items.push({ type: 'page', page, id: `page-${page}` });
    }

    if (end < total - 1) {
      if (end === total - 2) {
        items.push({ type: 'page', page: total - 1, id: `page-${total - 1}` });
      } else {
        items.push({ type: 'ellipsis', id: 'ellipsis-end' });
      }
    }

    items.push({ type: 'page', page: total, id: `page-${total}` });

    return items;
  });

  constructor() {
    effect(() => {
      if (!this.manageHeadLinks()) {
        return;
      }

      const total = this.totalPages();
      if (total <= 1) {
        this.seoService.clearPaginationLinks();
        return;
      }

      const base = this.basePath();
      const extra = this.queryParams();
      const prev = this.prevPage();
      const next = this.nextPage();

      const prevUrl = prev ? this.seoService.buildPaginatedUrl(base, prev, extra) : null;
      const nextUrl = next ? this.seoService.buildPaginatedUrl(base, next, extra) : null;

      this.seoService.updatePaginationLinks(prevUrl, nextUrl);
    });

    this.destroyRef.onDestroy(() => {
      if (this.manageHeadLinks()) {
        this.seoService.clearPaginationLinks();
      }
    });
  }

  /**
   * Build query params for a target page.
   * Page 1 omits `page` so it links cleanly to the canonical base URL.
   */
  getPageQueryParams(page: number): Params {
    const params: Params = {};
    const extra = this.queryParams();

    for (const [key, value] of Object.entries(extra)) {
      if (key !== 'page' && value !== null && value !== undefined && `${value}`.trim() !== '') {
        params[key] = value;
      }
    }

    if (page > 1) {
      params['page'] = page;
    }

    return params;
  }

  /**
   * Return semantic rel attribute ('prev' | 'next' | null) for adjacent page links
   */
  getPageRel(page: number): 'prev' | 'next' | null {
    if (page === this.prevPage()) {
      return 'prev';
    }
    if (page === this.nextPage()) {
      return 'next';
    }
    return null;
  }
}
