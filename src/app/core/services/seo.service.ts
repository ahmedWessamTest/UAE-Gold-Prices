import { DOCUMENT } from '@angular/common';
import { inject, Injectable } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';

export interface BreadcrumbListItemSchema {
  '@type': 'ListItem';
  position: number;
  name: string;
  item?: string;
}

export interface BreadcrumbSchema {
  '@context': 'https://schema.org';
  '@type': 'BreadcrumbList';
  itemListElement: BreadcrumbListItemSchema[];
}

export interface SeoConfig {
  title: string;
  description: string;
  keywords?: string;
  ogImage?: string;
  ogType?: 'website' | 'article';
  canonicalUrl?: string;
  prevUrl?: string | null;
  nextUrl?: string | null;
  noIndex?: boolean;
  author?: string;
  publishedTime?: string;
  modifiedTime?: string;
}

@Injectable({
  providedIn: 'root'
})
export class SeoService {
  private readonly meta = inject(Meta);
  private readonly titleService = inject(Title);
  private readonly document = inject(DOCUMENT);

  private readonly siteName = 'أسعار الذهب في الإمارات - UAE Gold Prices';
  private readonly defaultImage = 'https://goldpriceinemirates.com/images/logo/logo.webp';
  private readonly siteUrl = 'https://goldpriceinemirates.com';
  private readonly twitterHandle = '@uaegoldprices';

  /**
   * Update all SEO meta tags for a page
   */
  updateMetaTags(config: SeoConfig): void {
    const fullTitle = `${config.title} | ${this.siteName}`;

    // Set page title
    this.titleService.setTitle(fullTitle);

    // Primary meta tags
    this.updateTag('name', 'description', config.description);
    this.updateTag('name', 'keywords', config.keywords ?? this.getDefaultKeywords());
    this.updateTag('name', 'author', config.author ?? 'UAE Gold Prices');

    // Robots meta tag
    if (config.noIndex) {
      this.updateTag('name', 'robots', 'noindex, nofollow');
    } else {
      this.updateTag('name', 'robots', 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1');
    }

    const canonicalUrl = config.canonicalUrl ?? this.siteUrl;

    // Open Graph tags for social sharing
    this.updateTag('property', 'og:title', fullTitle);
    this.updateTag('property', 'og:description', config.description);
    this.updateTag('property', 'og:image', config.ogImage ?? this.defaultImage);
    this.updateTag('property', 'og:type', config.ogType ?? 'website');
    this.updateTag('property', 'og:url', canonicalUrl);
    this.updateTag('property', 'og:site_name', this.siteName);
    this.updateTag('property', 'og:locale', 'ar_AE');
    this.updateTag('property', 'og:locale:alternate', 'en_AE');

    // Twitter Card tags
    this.updateTag('name', 'twitter:card', 'summary_large_image');
    this.updateTag('name', 'twitter:site', this.twitterHandle);
    this.updateTag('name', 'twitter:url', canonicalUrl);
    this.updateTag('name', 'twitter:title', fullTitle);
    this.updateTag('name', 'twitter:description', config.description);
    this.updateTag('name', 'twitter:image', config.ogImage ?? this.defaultImage);

    // Article specific tags
    if (config.ogType === 'article') {
      if (config.publishedTime) {
        this.updateTag('property', 'article:published_time', config.publishedTime);
      }
      if (config.modifiedTime) {
        this.updateTag('property', 'article:modified_time', config.modifiedTime);
      }
      this.updateTag('property', 'article:author', config.author ?? 'UAE Gold Prices');
    }

    // Update canonical URL
    this.updateCanonicalUrl(canonicalUrl);

    // Update or clear pagination prev/next links in <head>
    if (config.prevUrl !== undefined || config.nextUrl !== undefined) {
      this.updatePaginationLinks(config.prevUrl ?? null, config.nextUrl ?? null);
    } else {
      this.clearPaginationLinks();
    }
  }

  /**
   * Update <link rel="prev"> and <link rel="next"> in document <head> for paginated pages
   */
  updatePaginationLinks(prevUrl: string | null, nextUrl: string | null): void {
    this.setHeadLink('prev', prevUrl);
    this.setHeadLink('next', nextUrl);
  }

  /**
   * Remove pagination <link rel="prev"> and <link rel="next"> from document <head>
   */
  clearPaginationLinks(): void {
    this.setHeadLink('prev', null);
    this.setHeadLink('next', null);
  }

  /**
   * Helper to build absolute paginated URL (omits ?page=1 for clean canonical page 1)
   */
  buildPaginatedUrl(
    basePath: string,
    page: number,
    extraQueryParams?: Record<string, string | number | null | undefined>,
  ): string {
    const normalizedPath = basePath.startsWith('/') ? basePath : `/${basePath}`;
    const url = new URL(`${this.siteUrl}${normalizedPath}`);

    if (extraQueryParams) {
      for (const [key, value] of Object.entries(extraQueryParams)) {
        if (key !== 'page' && value !== null && value !== undefined && `${value}`.trim() !== '') {
          url.searchParams.set(key, String(value));
        }
      }
    }

    if (page > 1) {
      url.searchParams.set('page', String(page));
    }

    return url.toString();
  }

  /**
   * Set JSON-LD structured data for the page
   */
  setJsonLd(data: Record<string, unknown>): void {
    this.injectJsonLdScript('seo-json-ld', data);
  }

  /**
   * Remove JSON-LD script tag
   */
  removeJsonLd(): void {
    this.removeJsonLdScript('seo-json-ld');
  }

  /**
   * Set BreadcrumbList JSON-LD structured data in document <head>
   */
  setBreadcrumbJsonLd(schema: BreadcrumbSchema): void {
    this.injectJsonLdScript('seo-breadcrumb-json-ld', schema);
  }

  /**
   * Remove BreadcrumbList JSON-LD script tag from document <head>
   */
  removeBreadcrumbJsonLd(): void {
    this.removeJsonLdScript('seo-breadcrumb-json-ld');
  }

  /**
   * Set FAQPage JSON-LD structured data in document <head>.
   * Accepts a JSON object, a raw JSON string, or a CMS <script type="application/ld+json">...</script> string.
   */
  setFaqJsonLd(faqSchema: string | Record<string, unknown> | null | undefined): void {
    const parsed = this.parseJsonLdInput(faqSchema);
    if (!parsed) {
      this.removeFaqJsonLd();
      return;
    }

    this.injectJsonLdScript('seo-faq-json-ld', parsed);
  }

  /**
   * Remove FAQPage JSON-LD script tag from document <head>
   */
  removeFaqJsonLd(): void {
    this.removeJsonLdScript('seo-faq-json-ld');
  }

  /**
   * Parse raw JSON-LD input (object, JSON string, or <script type="application/ld+json"> wrapper)
   */
  private parseJsonLdInput(
    raw: string | Record<string, unknown> | null | undefined,
  ): object | null {
    if (!raw) {
      return null;
    }

    if (typeof raw === 'object') {
      return raw;
    }

    let cleaned = raw.trim();
    if (!cleaned) {
      return null;
    }

    const scriptMatch = cleaned.match(/<script\b[^>]*>([\s\S]*?)<\/script>/i);
    if (scriptMatch) {
      cleaned = scriptMatch[1].trim();
    }

    if (!cleaned) {
      return null;
    }

    try {
      const parsed: unknown = JSON.parse(cleaned);
      if (parsed && typeof parsed === 'object') {
        return parsed;
      }
    } catch {
      return null;
    }

    return null;
  }

  /**
   * Create or replace a JSON-LD <script> element in document <head>
   */
  private injectJsonLdScript(id: string, data: object): void {
    const existingScript = this.document.getElementById(id);
    if (existingScript) {
      existingScript.remove();
    }

    const script = this.document.createElement('script');
    script.type = 'application/ld+json';
    script.id = id;
    script.text = JSON.stringify(data).replace(/</g, '\\u003c');
    this.document.head.appendChild(script);
  }

  /**
   * Remove a JSON-LD <script> element by ID from document <head>
   */
  private removeJsonLdScript(id: string): void {
    const script = this.document.getElementById(id);
    if (script) {
      script.remove();
    }
  }

  /**
   * Update or create a meta tag
   */
  private updateTag(attrSelector: 'name' | 'property', name: string, content: string): void {
    const selector = `${attrSelector}="${name}"`;

    if (this.meta.getTag(selector)) {
      this.meta.updateTag({ [attrSelector]: name, content });
    } else {
      this.meta.addTag({ [attrSelector]: name, content });
    }
  }

  /**
   * Update canonical URL link element
   */
  private updateCanonicalUrl(url: string): void {
    this.setHeadLink('canonical', url);
  }

  /**
   * Create, update, or remove a <link rel="..."> element in document <head>
   */
  private setHeadLink(rel: 'canonical' | 'prev' | 'next', href: string | null): void {
    let link: HTMLLinkElement | null = this.document.querySelector(`link[rel="${rel}"]`);

    if (!href) {
      if (link) {
        link.remove();
      }
      return;
    }

    if (!link) {
      link = this.document.createElement('link');
      link.setAttribute('rel', rel);
      this.document.head.appendChild(link);
    }

    link.setAttribute('href', href);
  }

  /**
   * Get default keywords for the site
   */
  private getDefaultKeywords(): string {
    return 'أسعار الذهب, الذهب في الإمارات, سعر الذهب اليوم, gold price UAE, Dubai gold price, gold rate Emirates, حاسبة الذهب, أسعار الذهب دبي, أسعار الذهب أبوظبي, عيار 24, عيار 22, عيار 21, عيار 18, gold calculator, currency converter UAE';
  }

  /**
   * Get the site URL
   */
  getSiteUrl(): string {
    return this.siteUrl;
  }
}
