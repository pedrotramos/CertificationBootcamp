import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { findBlockedSameOriginImages, hasUnboundedHttpsConnectSource } from './buildSecurityChecks.mjs';

const root = new URL('../dist/', import.meta.url).pathname;
const files = [];

function collect(path) {
  for (const name of readdirSync(path)) {
    const fullPath = join(path, name);
    if (statSync(fullPath).isDirectory()) collect(fullPath);
    else files.push(fullPath);
  }
}

collect(root);
const output = files.map((path) => readFileSync(path, 'utf8')).join('\n');
const html = readFileSync(join(root, 'index.html'), 'utf8');
const problems = [];

if (/<script\b[^>]*\bsrc=["']https?:\/\//i.test(html)) problems.push('external script source');
if (/<script\b[^>]*type=["']importmap["']/i.test(html)) problems.push('import map');
if (/cdn\.tailwindcss\.com|esm\.sh/i.test(output)) problems.push('runtime CDN reference');
if (!/Content-Security-Policy/i.test(html)) problems.push('missing Content-Security-Policy meta');
if (hasUnboundedHttpsConnectSource(html)) problems.push('unbounded HTTPS connect-src');
for (const ref of findBlockedSameOriginImages(html, output)) problems.push(`same-origin image blocked by CSP img-src (missing 'self'): ${ref}`);
if (output.includes('GEMINI')) problems.push('GEMINI build-time secret placeholder');

if (problems.length > 0) {
  console.error(`Build security checks failed: ${problems.join(', ')}.`);
  process.exit(1);
}

console.log('Built assets contain local scripts, no import map/CDN, scoped CSP, and no GEMINI string.');
