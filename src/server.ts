import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import express from 'express';
import { join } from 'node:path';

import compression from 'compression';
import { environment } from './environments/environment';

const browserDistFolder = join(import.meta.dirname, '../browser');

const app = express();
const angularApp = new AngularNodeAppEngine();

// Cache for SSR responses
const ssrCache = new Map<string, { body: string; headers: Headers; timestamp: number }>();
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

// Enable Gzip/Brotli compression
app.use(compression());


app.get('/sitemap.xml', async (req, res) => {
  try {
    const response = await fetch(`${environment.apiUrl}sitemap/urls`);
    const data = await response.json();

    if (data.status === 'success' && data.urls) {
      let xml = '<?xml version="1.0" encoding="UTF-8"?>\n';
      xml += '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n';

      for (const url of data.urls) {
        xml += '  <url>\n';
        xml += `    <loc>${url.loc}</loc>\n`;
        if (url.lastmod) {
          xml += `    <lastmod>${url.lastmod}</lastmod>\n`;
        }
        if (url.changefreq) {
          xml += `    <changefreq>${url.changefreq}</changefreq>\n`;
        }
        if (url.priority) {
          xml += `    <priority>${url.priority}</priority>\n`;
        }
        xml += '  </url>\n';
      }

      xml += '</urlset>';

      res.header('Content-Type', 'application/xml');
      res.send(xml);
    } else {
      res.status(500).send('Error generating sitemap');
    }
  } catch (error) {
    console.error('Error fetching sitemap data:', error);
    res.status(500).send('Error generating sitemap');
  }
});


app.use(
  express.static(browserDistFolder, {
    maxAge: '1y',
    index: false,
    redirect: false,
  }),
);

/**
 * Handle all other requests by rendering the Angular application.
 */
app.use((req, res, next) => {
  const url = req.originalUrl;

  // Check cache first
  const cached = ssrCache.get(url);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    res.set('X-SSR-Cache', 'HIT');
    cached.headers.forEach((v, k) => {
      if (v && k.toLowerCase() !== 'content-encoding') {
        res.set(k, v);
      }
    });
    res.send(cached.body);
    return;
  }

  angularApp
    .handle(req)
    .then(async (response) => {
      if (response) {
        res.set('X-SSR-Cache', 'MISS');

        // Clone response to read body for cache
        const clone = response.clone();
        const body = await clone.text();
        ssrCache.set(url, { body, headers: response.headers, timestamp: Date.now() });

        await writeResponseToNodeResponse(response, res);
      } else {
        next();
      }
    })
    .catch(next);
});



/**
 * Start the server if this module is the main entry point, or it is ran via PM2.
 * The server listens on the port defined by the `PORT` environment variable, or defaults to 4000.
 */
if (isMainModule(import.meta.url) || process.env['pm_id']) {
  const port = process.env['PORT'] || 7000;
  app.listen(port, (error) => {
    if (error) {
      throw error;
    }
    console.log(`Node Express server listening on http://localhost:${port}`);
  });
}

/**
 * Request handler used by the Angular CLI (for dev-server and during build) or Firebase Cloud Functions.
 */
export const reqHandler = createNodeRequestHandler(app);

// import { AngularAppEngine, createRequestHandler } from '@angular/ssr'
// import { getContext } from '@netlify/angular-runtime/context.mjs'

// const angularAppEngine = new AngularAppEngine()

// export async function netlifyAppEngineHandler(request: Request): Promise<Response> {
//   const context = getContext()

//   // Example API endpoints can be defined here.
//   // Uncomment and define endpoints as necessary.
//   // const pathname = new URL(request.url).pathname;
//   // if (pathname === '/api/hello') {
//   //   return Response.json({ message: 'Hello from the API' });
//   // }

//   const result = await angularAppEngine.handle(request, context)
//   return result || new Response('Not found', { status: 404 })
// }

// /**
//  * The request handler used by the Angular CLI (dev-server and during build).
//  */
// export const reqHandler = createRequestHandler(netlifyAppEngineHandler)
