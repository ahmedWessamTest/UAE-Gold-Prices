import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  NgZone,
  PLATFORM_ID,
  signal,
  ViewEncapsulation,
} from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { Router, RouterLink } from '@angular/router';
import { API_END_POINTS } from '../../core/constant/ApiEndPoints';
import { BlogDetail, BlogDetailsResponse, RelatedBlog } from '../../core/models/blog-details.model';
import { ApiService } from '../../core/services/api-service';
import { SeoService } from '../../core/services/seo.service';
import { MenuItem } from 'primeng/api';
import { Breadcrumb } from '../../shared/components/breadcrumb/breadcrumb';
import { HeroSection } from '../../shared/components/hero-section/hero-section';
import { SafeHtmlPipe } from '../../shared/pipes/safe-html.pipe';

interface Section {
  id: string;
  title: string;
  content: string;
  index: number;
  level: number; // 1-6 for h1-h6
}

@Component({
  selector: 'app-blog-det',
  standalone: true,
  imports: [SafeHtmlPipe, RouterLink, Breadcrumb, HeroSection],
  templateUrl: './blog-det.html',
  styleUrl: './blog-det.css',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BlogDet {
  private readonly apiService = inject(ApiService);
  private readonly router = inject(Router);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly ngZone = inject(NgZone);
  private readonly seoService = inject(SeoService);
  private readonly destroyRef = inject(DestroyRef);

  isBrowser = isPlatformBrowser(this.platformId);

  // ===== ROUTE INPUT =====
  slug = input.required<string>();

  // ===== DATA =====
  blog = signal<BlogDetail | null>(null);
  relatedBlogs = signal<RelatedBlog[]>([]);
  isLoading = signal(true);

  // Breadcrumb items
  breadcrumbItems = signal<MenuItem[]>([]);

  hasBlog = computed(() => !!this.blog());

  // ===== HERO IMAGE =====
  heroImage = computed(() => {
    const blogData = this.blog();
    if (!blogData) return '/images/blog.png';

    const imageSource = blogData.banner_image || blogData.main_image;

    if (typeof imageSource === 'string') {
      return imageSource;
    }

    if (Array.isArray(imageSource)) {
      return imageSource[2] ?? imageSource[0] ?? '/images/blog.png';
    }

    return '/images/blog.png';
  });

  // ===== SECTIONS =====
  sections = signal<Section[]>([]);
  activeSectionIndex = signal<number>(-1);

  activeSection = computed(() => {
    const index = this.activeSectionIndex();
    const sectionsList = this.sections();
    if (index >= 0 && index < sectionsList.length) {
      return sectionsList[index] ?? null;
    }
    return null;
  });

  fullContent = computed(() => {
    const activeIndex = this.activeSectionIndex();
    let html = this.blog()?.text ?? '';

    if (html) {
      const sectionsList = this.sections();
      // Match all heading levels h1-h6
      html = html.replace(
        /<h([1-6])([^>]*)>([\s\S]*?)<\/h\1>/gi,
        (match, level, attributes, content) => {
          const cleanContent = content.replace(/<[^>]*>/g, '').trim();

          const sectionIndex = sectionsList.findIndex((s) => {
            const cleanTitle = s.title.trim();
            return (
              cleanContent === cleanTitle ||
              cleanContent.includes(cleanTitle) ||
              cleanTitle.includes(cleanContent)
            );
          });

          const finalIndex = sectionIndex >= 0 ? sectionIndex : -1;

          let classAttr = '';
          if (finalIndex === activeIndex && finalIndex >= 0) {
            classAttr = ' class="section-heading-active"';
          } else {
            classAttr = ' class="section-heading"';
          }

          let newAttributes = attributes;
          if (finalIndex >= 0) {
            if (newAttributes.includes('id=')) {
              newAttributes = newAttributes.replace(/id="[^"]*"/, `id="section-${finalIndex}"`);
            } else {
              newAttributes = `${newAttributes} id="section-${finalIndex}"`;
            }
          }

          if (!newAttributes.includes('class=')) {
            newAttributes = `${newAttributes}${classAttr}`;
          } else {
            newAttributes = newAttributes.replace(
              /class="([^"]*)"/,
              (m: string, classes: string) => {
                return `class="${classes} ${finalIndex === activeIndex && finalIndex >= 0 ? 'section-heading-active' : 'section-heading'}"`;
              },
            );
          }

          return `<h${level}${newAttributes}>${content}</h${level}>`;
        },
      );

      // Clean up inline styles - remove font-family, font-size, line-height, color, text-align from inline styles
      html = html.replace(/style\s*=\s*"([^"]*)"/gi, (match, styles) => {
        let cleanedStyles = styles
          .replace(/font-family\s*:\s*[^;]+;?\s*/gi, '')
          .replace(/font-size\s*:\s*[^;]+;?\s*/gi, '')
          .replace(/line-height\s*:\s*[^;]+;?\s*/gi, '')
          .replace(/color\s*:\s*[^;]+;?\s*/gi, '')
          .replace(/text-align\s*:\s*[^;]+;?\s*/gi, '');
        cleanedStyles = cleanedStyles.replace(/;\s*;/g, ';').replace(/^\s*;\s*|\s*;\s*$/g, '');
        return cleanedStyles ? `style="${cleanedStyles}"` : '';
      });
    }

    return this.sanitizer.bypassSecurityTrustHtml(html);
  });

  constructor() {
    // Watch slug input and load blog details
    effect(() => {
      const slugValue = this.slug();
      if (!slugValue) {
        this.router.navigate(['/blogs']);
        return;
      }
      this.loadBlogDetails(slugValue);
    });

    effect(() => {
      const html = this.blog()?.text;
      if (html) {
        this.extractSections(html);
      }
    });

    effect(() => {
      const activeIndex = this.activeSectionIndex();
      const sectionsList = this.sections();
      if (activeIndex >= 0 && sectionsList.length > 0 && this.isBrowser) {
        setTimeout(() => {
          sectionsList.forEach((section, index) => {
            const element = document.getElementById(`section-${index}`);
            if (element) {
              if (index === activeIndex) {
                element.classList.add('section-heading-active');
                element.classList.remove('section-heading');
              } else {
                element.classList.remove('section-heading-active');
                element.classList.add('section-heading');
              }
            }
          });
        }, 100);
      }
    });

    this.destroyRef.onDestroy(() => {
      this.seoService.removeJsonLd();
      this.seoService.removeFaqJsonLd();
    });
  }

  // ===== API CALL =====
  loadBlogDetails(slug: string): void {
    this.isLoading.set(true);
    const endpoint = API_END_POINTS.BLOG_DETAILS.replace('{slug}', slug);

    this.apiService.get<BlogDetailsResponse>(endpoint).subscribe({
      next: (response) => {
        if (response?.blog) {
          this.blog.set(response.blog);
          this.relatedBlogs.set(response.related_blogs ?? []);
          this.setSeoTags(response.blog);
          this.updateBreadcrumbs(response.blog);
        } else {
          this.blog.set(null);
          this.seoService.removeJsonLd();
          this.seoService.removeFaqJsonLd();
        }
        this.isLoading.set(false);
      },
      error: () => {
        this.seoService.removeJsonLd();
        this.seoService.removeFaqJsonLd();
        this.isLoading.set(false);
      },
    });
  }

  // ===== LOGIC =====
  extractSections(html: string): void {
    const result: Section[] = [];
    // Match all heading levels h1-h6
    const regex = /<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi;
    let match;

    const matches: { index: number; title: string; level: number }[] = [];
    while ((match = regex.exec(html)) !== null) {
      const level = parseInt(match[1], 10);
      const title = match[2].replace(/<[^>]*>/g, '').trim();
      if (title) {
        matches.push({
          index: match.index,
          title: title,
          level: level,
        });
      }
    }

    if (matches.length === 0) {
      this.sections.set([]);
      this.activeSectionIndex.set(-1);
      return;
    }

    for (let i = 0; i < matches.length; i++) {
      const start = matches[i].index;
      const end = matches[i + 1]?.index ?? html.length;

      result.push({
        id: `sec-${i}`,
        title: matches[i].title,
        content: html.slice(start, end),
        index: i,
        level: matches[i].level,
      });
    }

    this.sections.set(result);
    this.activeSectionIndex.set(0);
  }

  navigateToSection(i: number): void {
    if (i >= 0 && i < this.sections().length) {
      this.activeSectionIndex.set(i);
      if (this.isBrowser) {
        this.ngZone.runOutsideAngular(() => {
          requestAnimationFrame(() => {
            setTimeout(() => {
              const sectionId = `section-${i}`;
              let attempts = 0;
              const findAndScroll = () => {
                const targetElement = document.getElementById(sectionId);
                if (targetElement) {
                  requestAnimationFrame(() => {
                    const elementPosition = targetElement.getBoundingClientRect().top;
                    const scrollY = window.pageYOffset;
                    const offsetPosition = elementPosition + scrollY - 120;

                    window.scrollTo({
                      top: offsetPosition,
                      behavior: 'smooth',
                    });
                  });
                } else if (attempts < 5) {
                  attempts++;
                  setTimeout(findAndScroll, 100);
                }
              };
              findAndScroll();
            }, 200);
          });
        });
      }
    }
  }

  isSectionActive(index: number): boolean {
    const currentIndex = this.activeSectionIndex();
    return currentIndex >= 0 && currentIndex === index;
  }

  getResponsiveImage(images?: string[] | null): string {
    if (!images?.length) return '/images/placeholder.png';
    return images[2] ?? images[0];
  }

  getResponsiveImageFromObject(img: { desktop?: string; mobile?: string } | null): string {
    if (!img) return '/images/placeholder.png';
    return img.desktop ?? img.mobile ?? '/images/placeholder.png';
  }

  private updateBreadcrumbs(blog: BlogDetail): void {
    this.breadcrumbItems.set([{ label: 'المقالات', routerLink: '/blogs' }, { label: blog.title }]);
  }

  private resolveAbsoluteImageUrl(blog: BlogDetail, siteUrl: string): string {
    let rawImage: string | undefined;

    if (typeof blog.main_image === 'string' && blog.main_image.trim()) {
      rawImage = blog.main_image;
    } else if (typeof blog.banner_image === 'string' && blog.banner_image.trim()) {
      rawImage = blog.banner_image;
    } else if (Array.isArray(blog.banner_image)) {
      rawImage = blog.banner_image[2] ?? blog.banner_image[0];
    } else if (blog.banner_image && typeof blog.banner_image === 'object') {
      rawImage = blog.banner_image.desktop ?? blog.banner_image.mobile;
    } else if (blog.image) {
      rawImage = blog.image.desktop ?? blog.image.mobile;
    }

    const trimmed = rawImage?.trim();
    if (!trimmed) {
      return `${siteUrl}/images/logo/logo.webp`;
    }

    if (/^https?:\/\//i.test(trimmed)) {
      return trimmed;
    }

    const normalizedPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
    return `${siteUrl}${normalizedPath}`;
  }

  private setSeoTags(blog: BlogDetail): void {
    const stripHtml = (html: string): string => {
      return html.replace(/<[^>]*>/g, '').trim();
    };

    const description =
      blog.meta_description ??
      (blog.small_text
        ? stripHtml(blog.small_text).substring(0, 160)
        : stripHtml(blog.text ?? '').substring(0, 160));

    const metaTitle = blog.meta_title ?? blog.title;
    const siteUrl = this.seoService.getSiteUrl().replace(/\/+$/, '');
    const pageUrl = `${siteUrl}/blog/${blog.slug}`;
    const image = this.resolveAbsoluteImageUrl(blog, siteUrl);
    const publishedAt = blog.published_at?.trim() || undefined;

    this.seoService.updateMetaTags({
      title: metaTitle,
      description: description + (blog.meta_description ? '' : '...'),
      keywords: `${blog.title}, دبي, الذهب في الإمارات, ${blog.small_text ?? ''}`,
      canonicalUrl: pageUrl,
      ogType: 'article',
      ogImage: image,
      author: 'UAE Gold Prices',
      publishedTime: publishedAt,
    });

    // WebPage & Article Schema (Organization & WebSite are in index.html; BreadcrumbList is in app-breadcrumb)
    this.seoService.setJsonLd({
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'WebPage',
          '@id': `${pageUrl}#webpage`,
          url: pageUrl,
          name: metaTitle,
          description: description,
          isPartOf: { '@id': `${siteUrl}/#website` },
          inLanguage: 'ar-AE',
        },
        {
          '@type': 'Article',
          '@id': `${pageUrl}#article`,
          url: pageUrl,
          isPartOf: { '@id': `${pageUrl}#webpage` },
          mainEntityOfPage: { '@id': `${pageUrl}#webpage` },
          author: { '@id': `${siteUrl}/#organization` },
          publisher: { '@id': `${siteUrl}/#organization` },
          headline: blog.title,
          ...(publishedAt ? { datePublished: publishedAt } : {}),
          image: { '@type': 'ImageObject', url: image },
          description: description,
          inLanguage: 'ar-AE',
        },
      ],
    });

    // Dynamic FAQPage Schema from blog API data
    this.seoService.setFaqJsonLd(blog.faq_schema);
  }
}
