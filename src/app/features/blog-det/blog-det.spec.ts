import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BlogDet } from './blog-det';
import { ApiService } from '../../core/services/api-service';
import { SeoService } from '../../core/services/seo.service';
import { of } from 'rxjs';
import { provideRouter } from '@angular/router';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { BlogDetail, BlogDetailsResponse } from '../../core/models/blog-details.model';

describe('BlogDet', () => {
  let component: BlogDet;
  let fixture: ComponentFixture<BlogDet>;
  let apiServiceMock: any;
  let seoServiceMock: any;

  const mockBlog: BlogDetail = {
    title: 'Test Blog Title',
    small_text: 'Test small text',
    text: '<p>Test content</p>',
    slug: 'test-blog',
    main_image: 'test.jpg',
    banner_image: 'test-banner.jpg',
    image: null,
    publish_at_ar: 'اليوم',
    is_active: true,
    meta_title: 'Meta Title',
    meta_description: 'Meta Description',
    page_schema: null,
    faq_schema:
      '<script type="application/ld+json">\r\n{"@context":"https://schema.org","@type":"FAQPage","mainEntity":[{"@type":"Question","name":"Q1","acceptedAnswer":{"@type":"Answer","text":"A1"}}]}\r\n</script>',
    published_at: '2026-04-14',
  };

  const mockResponse: BlogDetailsResponse = {
    blog: mockBlog,
    related_blogs: []
  };

  beforeEach(async () => {
    apiServiceMock = {
      get: jasmine.createSpy('get').and.returnValue(of(mockResponse))
    };

    seoServiceMock = {
      updateMetaTags: jasmine.createSpy('updateMetaTags'),
      getSiteUrl: jasmine.createSpy('getSiteUrl').and.returnValue('https://test.com'),
      setJsonLd: jasmine.createSpy('setJsonLd'),
      removeJsonLd: jasmine.createSpy('removeJsonLd'),
      setBreadcrumbJsonLd: jasmine.createSpy('setBreadcrumbJsonLd'),
      removeBreadcrumbJsonLd: jasmine.createSpy('removeBreadcrumbJsonLd'),
      setFaqJsonLd: jasmine.createSpy('setFaqJsonLd'),
      removeFaqJsonLd: jasmine.createSpy('removeFaqJsonLd'),
    };

    await TestBed.configureTestingModule({
      imports: [BlogDet],
      providers: [
        { provide: ApiService, useValue: apiServiceMock },
        { provide: SeoService, useValue: seoServiceMock },
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting()
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(BlogDet);
    component = fixture.componentInstance;
    
    // Set required input
    fixture.componentRef.setInput('slug', 'test-blog');
    
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should inject breadcrumb schema via SeoService', () => {
    expect(seoServiceMock.setBreadcrumbJsonLd).toHaveBeenCalled();
  });

  it('should pass dynamic blog faq_schema to SeoService', () => {
    expect(seoServiceMock.setFaqJsonLd).toHaveBeenCalledWith(mockBlog.faq_schema);
  });

  it('should inject WebPage and Article JSON-LD linked to site @ids', () => {
    expect(seoServiceMock.setJsonLd).toHaveBeenCalledWith(
      jasmine.objectContaining({
        '@context': 'https://schema.org',
        '@graph': jasmine.arrayContaining([
          jasmine.objectContaining({
            '@type': 'WebPage',
            '@id': 'https://test.com/blog/test-blog#webpage',
            isPartOf: { '@id': 'https://test.com/#website' },
          }),
          jasmine.objectContaining({
            '@type': 'Article',
            '@id': 'https://test.com/blog/test-blog#article',
            url: 'https://test.com/blog/test-blog',
            headline: 'Test Blog Title',
            mainEntityOfPage: { '@id': 'https://test.com/blog/test-blog#webpage' },
            author: { '@id': 'https://test.com/#organization' },
            publisher: { '@id': 'https://test.com/#organization' },
            image: { '@type': 'ImageObject', url: 'https://test.com/test.jpg' },
          }),
        ]),
      }),
    );
  });

  it('should generate correct breadcrumb items after loading blog', () => {
    const items = component.breadcrumbItems();
    expect(items.length).toBe(2);
    expect(items[0].label).toBe('المقالات');
    expect(items[1].label).toBe('Test Blog Title');
  });

  it('should render breadcrumb in the template', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const breadcrumb = compiled.querySelector('p-breadcrumb');
    expect(breadcrumb).toBeTruthy();
  });

  it('should render the standardized hero section with the blog title', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const heroTitle = compiled.querySelector('app-hero-section h1');
    expect(heroTitle?.textContent?.trim()).toBe('Test Blog Title');
  });

  it('should handle error when loading blog', () => {
    apiServiceMock.get.and.returnValue(of(null));
    component.loadBlogDetails('non-existent');
    expect(component.blog()).toBeNull();
  });
});
