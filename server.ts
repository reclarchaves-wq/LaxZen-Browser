import express from 'express';
import type { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { analyzePageFairness } from './src/fairness/fairPlayEngine.ts';
import { isAllowedExternalUrl, sanitizeMarkupForViewport } from './src/security/arnisEngine.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

function extractTitle(html: string, fallbackUrl: string): string {
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (match && match[1]) {
    const cleaned = decodeHtmlEntities(match[1].replace(/\s+/g, ' ').trim());
    if (cleaned) return cleaned;
  }
  try {
    return new URL(fallbackUrl).hostname;
  } catch {
    return fallbackUrl;
  }
}

function extractMetaDescription(html: string): string {
  const match =
    html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([\s\S]*?)["']/i) ||
    html.match(/<meta[^>]+content=["']([\s\S]*?)["'][^>]+name=["']description["']/i);
  if (match && match[1]) {
    return decodeHtmlEntities(match[1].replace(/\s+/g, ' ').trim());
  }
  return '';
}

function extractBodyContent(html: string): string {
  const bodyMatch = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  const content = bodyMatch ? bodyMatch[1] : html;
  return sanitizeMarkupForViewport(
    content
      .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '')
      .replace(/<noscript\b[^<]*(?:(?!<\/noscript>)<[^<]*)*<\/noscript>/gi, '')
      .replace(/<svg\b[^<]*(?:(?!<\/svg>)<[^<]*)*<\/svg>/gi, '')
  );
}

function stripTagsToText(html: string): string {
  return decodeHtmlEntities(
    html
      .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, ' ')
      .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
  );
}

function rewriteRelativeLinks(html: string, baseUrl: string): string {
  try {
    const base = new URL(baseUrl);
    return html.replace(
      /\s(href|src)=["'](?!https?:\/\/|mailto:|tel:|data:|#|blocked:)([^"']+)["']/gi,
      (_full, attr: string, relPath: string) => {
        try {
          const resolved = new URL(relPath, base).toString();
          return ` ${attr}="${resolved}"`;
        } catch {
          return ` ${attr}="${relPath}"`;
        }
      }
    );
  } catch {
    return html;
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Silent security headers applied across all routes
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Web proxy & page fairness inspection endpoint
  app.get('/api/browse', async (req: Request, res: Response) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    if (!rawUrl || !isAllowedExternalUrl(rawUrl)) {
      res.status(400).json({ error: 'Invalid or restricted URL' });
      return;
    }

    const startTime = Date.now();
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);

      const response = await fetch(rawUrl, {
        method: 'GET',
        redirect: 'follow',
        signal: controller.signal,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9',
        },
      });
      clearTimeout(timeout);

      const finalUrl = response.url || rawUrl;
      const contentType = response.headers.get('content-type') || 'text/html';
      const rawText = await response.text();
      const responseTimeMs = Date.now() - startTime;

      const xFrame = (response.headers.get('x-frame-options') || '').toLowerCase();
      const csp = (response.headers.get('content-security-policy') || '').toLowerCase();
      const blocksFrame =
        xFrame.includes('deny') ||
        xFrame.includes('sameorigin') ||
        csp.includes('frame-ancestors');

      const headersList: { name: string; value: string }[] = [];
      response.headers.forEach((value, name) => {
        if (
          ['content-type', 'cache-control', 'server', 'x-frame-options', 'strict-transport-security', 'content-security-policy'].includes(
            name.toLowerCase()
          )
        ) {
          headersList.push({ name, value });
        }
      });

      const title = extractTitle(rawText, finalUrl);
      const description = extractMetaDescription(rawText);
      const textPreview = stripTagsToText(rawText).slice(0, 6000);
      const cleanBodyHtml = rewriteRelativeLinks(extractBodyContent(rawText), finalUrl);
      const fairness = analyzePageFairness(finalUrl, textPreview, rawText);

      res.json({
        url: rawUrl,
        finalUrl,
        title,
        description,
        html: cleanBodyHtml,
        textPreview,
        statusCode: response.status,
        contentType,
        responseTimeMs,
        headers: headersList,
        fairness,
        viewMode: blocksFrame ? 'reader' : 'frame',
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to reach destination host';
      res.status(502).json({
        error: `Could not load ${rawUrl}: ${message}`,
      });
    }
  });

  // Live web search endpoint (Wikipedia + DuckDuckGo Instant Answer)
  app.get('/api/search', async (req: Request, res: Response) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (!q) {
      res.json({ query: '', results: [] });
      return;
    }

    const results: { title: string; url: string; snippet: string; displayDomain: string }[] = [];

    try {
      // Query DuckDuckGo Instant Answer API
      const ddgRes = await fetch(
        `https://api.duckduckgo.com/?q=${encodeURIComponent(q)}&format=json&no_html=1&skip_disambig=1`,
        { headers: { 'User-Agent': 'LaxZenBrowser/1.0' } }
      );
      if (ddgRes.ok) {
        const ddgData = (await ddgRes.json()) as {
          AbstractText?: string;
          AbstractURL?: string;
          Heading?: string;
          RelatedTopics?: Array<{ Text?: string; FirstURL?: string }>;
        };
        if (ddgData.AbstractURL && ddgData.AbstractText) {
          results.push({
            title: ddgData.Heading || q,
            url: ddgData.AbstractURL,
            snippet: ddgData.AbstractText,
            displayDomain: new URL(ddgData.AbstractURL).hostname,
          });
        }
        if (Array.isArray(ddgData.RelatedTopics)) {
          for (const topic of ddgData.RelatedTopics.slice(0, 5)) {
            if (topic.FirstURL && topic.Text) {
              try {
                const domain = new URL(topic.FirstURL).hostname;
                results.push({
                  title: topic.Text.split(' - ')[0].slice(0, 90),
                  url: topic.FirstURL,
                  snippet: topic.Text,
                  displayDomain: domain,
                });
              } catch {
                // ignore malformed topic URL
              }
            }
          }
        }
      }
    } catch {
      // Continue to Wikipedia search
    }

    try {
      // Query Wikipedia OpenSearch / Query API for rich live web knowledge results
      const wikiRes = await fetch(
        `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
          q
        )}&format=json&srlimit=6`,
        { headers: { 'User-Agent': 'LaxZenBrowser/1.0' } }
      );
      if (wikiRes.ok) {
        const wikiData = (await wikiRes.json()) as {
          query?: { search?: Array<{ title: string; snippet: string }> };
        };
        const items = wikiData.query?.search || [];
        for (const item of items) {
          const url = `https://en.wikipedia.org/wiki/${encodeURIComponent(
            item.title.replace(/ /g, '_')
          )}`;
          const cleanSnippet = decodeHtmlEntities(item.snippet.replace(/<[^>]+>/g, ''));
          if (!results.some((r) => r.url === url)) {
            results.push({
              title: `${item.title} - Wikipedia`,
              url,
              snippet: cleanSnippet,
              displayDomain: 'en.wikipedia.org',
            });
          }
        }
      }
    } catch {
      // Fallback handled below
    }

    res.json({ query: q, results: results.slice(0, 10) });
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
