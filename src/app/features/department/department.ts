import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  HostListener,
  inject,
  input,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { API_END_POINTS } from '../../core/constant/ApiEndPoints';
import { BlogItem } from '../../core/models/blogs.model';
import {
  DepartmentBlogsResponse,
  Department as DepartmentModel,
} from '../../core/models/department.model';
import { ApiService } from '../../core/services/api-service';
import { SeoService } from '../../core/services/seo.service';
import { HeroSection } from '../../shared/components/hero-section/hero-section';
import { Pagination } from '../../shared/components/pagination/pagination';
import { SectionTitle } from '../../shared/components/section-title/section-title';
import { MenuItem } from 'primeng/api';
import { BreadcrumbModule } from 'primeng/breadcrumb';

@Component({
  selector: 'app-department',
  standalone: true,
  imports: [HeroSection, SectionTitle, RouterLink, Pagination, FormsModule, BreadcrumbModule],
  templateUrl: './department.html',
  styleUrl: './department.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Department {
  private readonly apiService = inject(ApiService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly seoService = inject(SeoService);

  private readonly queryParamMap = toSignal(this.route.queryParamMap);

  // Route input
  slug = input<string>('');

  // Query param signals
  readonly routePage = computed(() => {
    const rawPage = Number(this.queryParamMap()?.get('page'));
    return Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1;
  });

  readonly routeSearch = computed(() => this.queryParamMap()?.get('search')?.trim() ?? '');

  // Data signals
  department = signal<DepartmentModel | null>(null);
  blogs = signal<BlogItem[]>([]);
  isLoading = signal(true);

  // Breadcrumb
  breadcrumbItems = signal<MenuItem[]>([]);
  homeItem: MenuItem = { label: 'الرئيسية', routerLink: '/' };

  // Search
  searchInput = signal(''); // What user types in input
  searchQuery = signal(''); // Applied search filter
  showSearchDropdown = signal(false);

  // Computed: Search suggestions based on input
  searchSuggestions = computed(() => {
    const query = this.searchInput().trim();
    if (!query || query.length < 2) return [];

    const queryLower = query.toLowerCase();

    return this.blogs()
      .filter(
        (blog) =>
          blog.title.includes(query) ||
          blog.title.toLowerCase().includes(queryLower) ||
          blog.small_text?.includes(query) ||
          blog.small_text?.toLowerCase().includes(queryLower),
      )
      .slice(0, 6); // Limit to 6 suggestions
  });

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: Event): void {
    const target = event.target as HTMLElement;
    if (!target.closest('.search-container')) {
      this.showSearchDropdown.set(false);
    }
  }

  // Pagination
  currentPage = signal(1);
  perPage = signal(9);
  totalRecords = signal(0);
  lastPage = signal(1);

  // Computed
  hasDepartment = computed(() => !!this.department());
  heroImage = computed(() => this.department()?.banner_image || '/images/blog.png');
  departmentName = computed(() => this.department()?.name || 'المقالات');
  basePath = computed(() => `/department/${this.slug()}`);
  paginationQueryParams = computed<Record<string, string | null>>(() => {
    const query = this.searchQuery();
    return query ? { search: query } : { search: null };
  });

  constructor() {
    // Watch for slug, page, and search query param changes and load data
    effect(() => {
      const slugValue = this.slug();
      const page = this.routePage();
      const search = this.routeSearch();

      if (slugValue) {
        this.searchInput.set(search);
        this.searchQuery.set(search);
        this.currentPage.set(page);
        this.loadDepartmentBlogs(slugValue, page, search || undefined);
      }
    });
  }

  loadDepartmentBlogs(slug: string, page: number, search?: string): void {
    this.isLoading.set(true);
    let endpoint = API_END_POINTS.DEPARTMENT_BLOGS.replace('{slug}', slug) + `?page=${page}`;

    if (search) {
      endpoint += `&search=${encodeURIComponent(search)}`;
    }

    this.apiService.get<DepartmentBlogsResponse>(endpoint).subscribe({
      next: (response) => {
        const actualPage = response?.blogs?.current_page ?? page;
        const totalPages = response?.blogs?.last_page ?? 1;

        if (response?.blogs) {
          this.blogs.set(response.blogs.data);
          this.totalRecords.set(response.blogs.total);
          this.currentPage.set(actualPage);
          this.perPage.set(response.blogs.per_page);
          this.lastPage.set(totalPages);
        }
        if (response?.department) {
          this.department.set(response.department);
          this.setSeoTags(response.department, actualPage, totalPages, search);
          this.updateBreadcrumbs(response.department);
        }
        this.isLoading.set(false);
      },
      error: () => {
        this.isLoading.set(false);
      },
    });
  }

  onSearch(): void {
    const slugValue = this.slug();
    if (!slugValue) return;

    const searchTerm = this.searchInput().trim();
    this.showSearchDropdown.set(false);

    this.router.navigate(['/department', slugValue], {
      queryParams: {
        search: searchTerm || null,
        page: null,
      },
    });
  }

  onSearchInputChange(value: string): void {
    this.searchInput.set(value);
    this.showSearchDropdown.set(value.length >= 2);
  }

  onSearchFocus(): void {
    if (this.searchInput().length >= 2) {
      this.showSearchDropdown.set(true);
    }
  }

  selectSuggestion(blog: BlogItem): void {
    this.showSearchDropdown.set(false);
    this.router.navigate(['/blog', blog.slug]);
  }

  private setSeoTags(
    department: DepartmentModel,
    page = 1,
    lastPage = 1,
    search?: string,
  ): void {
    // Use API meta values if available, otherwise generate defaults
    const baseTitle = department.meta_title ?? department.name;
    const title = page > 1 ? `${baseTitle} - صفحة ${page}` : baseTitle;
    const description =
      department.meta_description ??
      `تصفح جميع مقالات ${department.name} على موقع أسعار الذهب في الإمارات. اقرأ أحدث الأخبار والتحليلات المتعلقة بـ ${department.name}.`;

    const departmentPath = `/department/${department.slug}`;
    const extraParams = search ? { search } : undefined;
    const canonicalUrl = this.seoService.buildPaginatedUrl(departmentPath, page);
    const prevUrl =
      page > 1 ? this.seoService.buildPaginatedUrl(departmentPath, page - 1, extraParams) : null;
    const nextUrl =
      page < lastPage
        ? this.seoService.buildPaginatedUrl(departmentPath, page + 1, extraParams)
        : null;

    this.seoService.updateMetaTags({
      title,
      description,
      keywords: `${department.name}, مقالات ${department.name}, أخبار الذهب, تحليلات الذهب`,
      canonicalUrl,
      prevUrl,
      nextUrl,
      ogType: 'website',
      ogImage: department.banner_image,
    });

    // Breadcrumb Schema
    const siteUrl = this.seoService.getSiteUrl();
    this.seoService.setJsonLd({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: 'الرئيسية',
          item: siteUrl,
        },
        {
          '@type': 'ListItem',
          position: 2,
          name: department.name,
          item: `${siteUrl}/department/${department.slug}`,
        },
      ],
    });
  }

  private updateBreadcrumbs(department: DepartmentModel): void {
    this.breadcrumbItems.set([{ label: department.name }]);
  }
}
