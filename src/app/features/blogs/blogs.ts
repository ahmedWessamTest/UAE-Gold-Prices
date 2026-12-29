import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  HostListener,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { API_END_POINTS } from '../../core/constant/ApiEndPoints';
import { BlogItem, BlogsBannerSection, BlogsResponse } from '../../core/models/blogs.model';
import { ApiService } from '../../core/services/api-service';
import { SeoService } from '../../core/services/seo.service';
import { HeroSection } from '../../shared/components/hero-section/hero-section';
import { Pagination } from '../../shared/components/pagination/pagination';
import { SectionTitle } from '../../shared/components/section-title/section-title';
import { BlogSearchPipe } from '../../shared/pipes/blog-search.pipe';
import { MenuItem } from 'primeng/api';
import { Breadcrumb } from '../../shared/components/breadcrumb/breadcrumb';

@Component({
  selector: 'app-blogs',
  imports: [
    HeroSection,
    SectionTitle,
    RouterLink,
    Pagination,
    FormsModule,
    BlogSearchPipe,
    Breadcrumb,
  ],
  templateUrl: './blogs.html',
  styleUrl: './blogs.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Blogs implements OnInit {
  private readonly apiService = inject(ApiService);
  private readonly seoService = inject(SeoService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  // Data signals
  blogs = signal<BlogItem[]>([]);
  bannerSection = signal<BlogsBannerSection | null>(null);
  isLoading = signal(true);

  // Search & Filter
  searchInput = signal(''); // What user types in input
  searchQuery = signal(''); // Applied search filter
  selectedDepartment = signal('all');
  showSearchDropdown = signal(false);

  // Computed: Search suggestions based on input (blogs)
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
      .slice(0, 5); // Limit to 5 blog suggestions
  });

  // Computed: Department suggestions based on input
  departmentSuggestions = computed(() => {
    const query = this.searchInput().trim();
    if (!query || query.length < 2) return [];

    const queryLower = query.toLowerCase();

    return this.departments()
      .filter((dept) => dept?.includes(query) || dept?.toLowerCase().includes(queryLower))
      .slice(0, 3); // Limit to 3 department suggestions
  });

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: Event): void {
    const target = event.target as HTMLElement;
    if (!target.closest('.search-container')) {
      this.showSearchDropdown.set(false);
    }
  }

  // Computed: Extract unique departments from blogs
  departments = computed(() => {
    const allDepartments = this.blogs()
      .map((blog) => blog.small_text)
      .filter((dept) => dept && dept.trim() !== '');
    return [...new Set(allDepartments)];
  });

  // Pagination
  currentPage = signal(1);
  perPage = signal(9);
  totalRecords = signal(0);
  lastPage = signal(1);

  ngOnInit(): void {
    this.updateBreadcrumbs();
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const rawPage = Number(params.get('page'));
      const page = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1;
      const search = params.get('search')?.trim() ?? '';

      this.currentPage.set(page);
      this.searchInput.set(search);
      this.searchQuery.set(search);
      this.setSeoTags(page, this.lastPage());
      this.loadBlogs(page);
    });
  }

  breadcrumbItems = signal<MenuItem[]>([]);

  private updateBreadcrumbs(): void {
    this.breadcrumbItems.set([{ label: 'المدونة' }]);
  }

  private setSeoTags(page = 1, lastPage = 1): void {
    const baseTitle = 'المدونة - مقالات وأخبار الذهب';
    const title = page > 1 ? `${baseTitle} - صفحة ${page}` : baseTitle;
    const canonicalUrl = this.seoService.buildPaginatedUrl('/blogs', page);
    const prevUrl = page > 1 ? this.seoService.buildPaginatedUrl('/blogs', page - 1) : null;
    const nextUrl = page < lastPage ? this.seoService.buildPaginatedUrl('/blogs', page + 1) : null;

    this.seoService.updateMetaTags({
      title,
      description:
        'اقرأ أحدث المقالات والأخبار عن أسعار الذهب في الإمارات، نصائح الاستثمار في الذهب، تحليلات السوق، وتوقعات أسعار الذهب. مدونة متخصصة في عالم الذهب والمجوهرات.',
      keywords:
        'مقالات الذهب, أخبار الذهب, مدونة أسعار الذهب, تحليل سوق الذهب, استثمار الذهب, gold news UAE, gold blog',
      canonicalUrl,
      prevUrl,
      nextUrl,
      ogType: 'website',
    });

    this.seoService.removeJsonLd();
  }

  loadBlogs(page: number): void {
    this.isLoading.set(true);
    const endpoint = `${API_END_POINTS.BLOGS}?page=${page}`;

    this.apiService.get<BlogsResponse>(endpoint).subscribe({
      next: (response) => {
        if (response?.bannerSection) {
          this.bannerSection.set(response.bannerSection);
        }
        if (response?.blogs) {
          this.blogs.set(response.blogs.data);
          this.totalRecords.set(response.blogs.total);
          this.currentPage.set(response.blogs.current_page);
          this.perPage.set(response.blogs.per_page);
          this.lastPage.set(response.blogs.last_page);
          this.setSeoTags(response.blogs.current_page, response.blogs.last_page);
        }
        this.isLoading.set(false);
      },
      error: () => {
        this.isLoading.set(false);
      },
    });
  }

  selectDepartment(department: string): void {
    this.selectedDepartment.set(department);
  }

  onSearch(): void {
    this.searchQuery.set(this.searchInput());
    this.showSearchDropdown.set(false);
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

  selectDepartmentSuggestion(department: string): void {
    this.selectedDepartment.set(department);
    this.searchInput.set('');
    this.searchQuery.set('');
    this.showSearchDropdown.set(false);
  }

  clearFilters(): void {
    this.searchInput.set('');
    this.searchQuery.set('');
    this.selectedDepartment.set('all');
    this.showSearchDropdown.set(false);
  }
}
