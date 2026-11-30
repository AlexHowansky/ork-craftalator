import { execFileSync } from 'node:child_process';
import { defineConfig, type Plugin } from 'vitest/config';

/**
 * Strict Content Security Policy, added to production builds only (the dev
 * server needs inline styles and a websocket for hot reload).
 * frame-ancestors can't be set from a meta tag; set it as a header if the
 * hosting allows. The app makes no network requests at runtime: item data
 * is bundled, so connect-src falls back to default-src 'none'.
 */
const CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "font-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

function cspPlugin(): Plugin {
  return {
    name: 'csp-meta',
    apply: 'build',
    transformIndexHtml: () => [
      {
        tag: 'meta',
        attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP },
        injectTo: 'head-prepend',
      },
    ],
  };
}

const COMMIT_HASH = /^[0-9a-f]{40}$/;

/**
 * The hash of the latest commit, from git or, failing that, GitHub
 * Actions' GITHUB_SHA. Undefined when neither is available (e.g. a build
 * from a source tarball without git).
 */
function commitHash(): string | undefined {
  let hash: string | undefined;
  try {
    hash = execFileSync('git', ['rev-parse', 'HEAD'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    hash = process.env['GITHUB_SHA'];
  }
  return hash !== undefined && COMMIT_HASH.test(hash) ? hash : undefined;
}

/**
 * Stamps production builds with build-date (UTC, ISO 8601) and, when
 * known, build-commit meta tags, to tell which version is deployed.
 */
function buildInfoPlugin(): Plugin {
  return {
    name: 'build-info-meta',
    apply: 'build',
    transformIndexHtml: () => {
      const tags = [
        {
          tag: 'meta',
          attrs: { name: 'build-date', content: new Date().toISOString() },
          injectTo: 'head' as const,
        },
      ];
      const hash = commitHash();
      if (hash !== undefined) {
        tags.push({
          tag: 'meta',
          attrs: { name: 'build-commit', content: hash },
          injectTo: 'head',
        });
      }
      return tags;
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [cspPlugin(), buildInfoPlugin()],
  build: {
    sourcemap: true,
    // The bundled item data (src/data/items.json, ~1 MB, ~130 kB gzipped)
    // is its own lazily loaded chunk, so its size doesn't delay start-up.
    chunkSizeWarningLimit: 1500,
  },
  test: {
    environment: 'jsdom',
    include: ['tests/**/*.test.ts'],
  },
});
