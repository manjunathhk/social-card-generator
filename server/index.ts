import { readFile } from 'node:fs/promises';
import { createServer, type RequestListener, type ServerResponse } from 'node:http';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { brandingFromEnv } from '../src/branding.js';
import { PROM_CONTENT_TYPE, recordRequest, renderMetrics } from './metrics.js';

/**
 * Serves the landing page at `/`, the sandbox at `/studio`, and sample card
 * PNGs at `/samples/<name>.png`, plus a small JSON API for branding, health,
 * and metrics. The server never launches a browser, parses a card, or renders
 * or stores anything itself — every card a visitor exports lives only in that
 * visitor's own browser storage.
 */

export type ServerOptions = {
  html: string;
  landingHtml?: string;
  samplesDir?: string;
};

const SAMPLE_ROUTE = /^\/samples\/([a-z0-9-]+\.png)$/;

export function createRequestListener({ html, landingHtml, samplesDir }: ServerOptions): RequestListener {
  // Read once at server start: the container's branding env vars (set when it was
  // created, e.g. via `docker run -e CARD_AUTHOR=...` or compose's `environment:`)
  // become the sandbox's default branding fields for every visitor.
  const branding = brandingFromEnv(process.env);
  const rootHtml = landingHtml ?? html;

  return async (req, res) => {
    let route = 'unmatched';
    const start = process.hrtime.bigint();
    res.on('finish', () => {
      const durationSeconds = Number(process.hrtime.bigint() - start) / 1e9;
      recordRequest({ method: req.method ?? 'GET', route, status: res.statusCode, durationSeconds });
    });

    try {
      const url = new URL(req.url ?? '/', 'http://localhost');
      const { pathname } = url;

      if (req.method === 'GET' && pathname === '/') {
        route = '/';
        return sendHtml(res, rootHtml);
      }
      if (req.method === 'GET' && (pathname === '/studio' || pathname === '/studio/')) {
        route = '/studio';
        return sendHtml(res, html);
      }
      const sampleMatch = samplesDir && req.method === 'GET' ? SAMPLE_ROUTE.exec(pathname) : null;
      if (sampleMatch && samplesDir) {
        route = '/samples/:file';
        try {
          const data = await readFile(resolve(samplesDir, sampleMatch[1]));
          return sendPng(res, data);
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
            route = 'not_found';
            return sendJson(res, 404, { error: 'Not found.' });
          }
          throw error;
        }
      }
      if (req.method === 'GET' && pathname === '/api/health') {
        route = '/api/health';
        return sendJson(res, 200, { ok: true });
      }
      if (req.method === 'GET' && pathname === '/api/metrics') {
        route = '/api/metrics';
        return sendMetrics(res);
      }
      if (req.method === 'GET' && pathname === '/api/branding') {
        route = '/api/branding';
        return sendJson(res, 200, { branding });
      }

      route = 'not_found';
      return sendJson(res, 404, { error: 'Not found.' });
    } catch (error) {
      console.error(error);
      if (route === 'unmatched') route = 'error';
      return sendJson(res, 500, { error: 'Internal error.' });
    }
  };
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  const text = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(text),
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(text);
}

function sendMetrics(res: ServerResponse): void {
  const text = renderMetrics();
  res.writeHead(200, { 'Content-Type': PROM_CONTENT_TYPE, 'Content-Length': Buffer.byteLength(text) });
  res.end(text);
}

function sendHtml(res: ServerResponse, html: string): void {
  res.writeHead(200, {
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Length': Buffer.byteLength(html),
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'X-Frame-Options': 'DENY',
    'Content-Security-Policy': "frame-ancestors 'none'",
  });
  res.end(html);
}

function sendPng(res: ServerResponse, body: Buffer): void {
  res.writeHead(200, {
    'Content-Type': 'image/png',
    'Content-Length': body.byteLength,
    'Cache-Control': 'public, max-age=3600',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(body);
}

/* c8 ignore start -- exercised by running the server, not by unit tests */
async function main() {
  const port = Number(process.env.PORT) || 8787;
  const htmlPath = resolve(process.env.SANDBOX_HTML_PATH || './out/sandbox.html');
  const landingPath = resolve(process.env.LANDING_HTML_PATH || './out/landing.html');
  const samplesDir = resolve(process.env.SAMPLES_DIR || './sample');
  const [html, landingHtml] = await Promise.all([readFile(htmlPath, 'utf8'), readFile(landingPath, 'utf8')]);

  const server = createServer(createRequestListener({ html, landingHtml, samplesDir }));
  let shuttingDown = false;
  const shutdown = () => {
    if (shuttingDown) return;
    shuttingDown = true;
    server.close((error) => {
      clearTimeout(timeout);
      if (error) {
        console.error('Failed to shut down server:', error);
        process.exitCode = 1;
      }
    });
    const timeout = setTimeout(() => {
      console.error('Forcing server shutdown after 2 seconds.');
      server.closeAllConnections();
      process.exit(0);
    }, 2000);
  };
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
  server.listen(port, () => {
    console.log(`Social Card Studio listening on http://localhost:${port}`);
  });
}

// pathToFileURL, not a hand-built `file://` string: on Windows argv[1] is
// `D:\...\index.ts` and would never equal `file:///D:/.../index.ts`.
// argv[1] is absent under `node -e` or a REPL, where this module is only imported.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error('Failed to start server:', error);
    process.exitCode = 1;
  });
}
/* c8 ignore stop */
