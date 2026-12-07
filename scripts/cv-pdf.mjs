// Prints the built CV page to dist/filip-jelic-cv.pdf, so the PDF always matches the page.
// Run after `npm run build`. Needs Playwright's Chromium: `npx playwright install chromium`.
import { existsSync } from 'node:fs';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { preview } from 'astro';
import { chromium } from 'playwright';

const root = fileURLToPath(new URL('..', import.meta.url));
const cvPage = fileURLToPath(new URL('../dist/cv/index.html', import.meta.url));
const output = fileURLToPath(new URL('../dist/filip-jelic-cv.pdf', import.meta.url));
const host = '127.0.0.1';

/** Asks the OS for a port nothing is listening on. */
function freePort() {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.unref();
    probe.on('error', reject);
    probe.listen(0, host, () => {
      const address = probe.address();
      probe.close(() => (address && typeof address === 'object' ? resolve(address.port) : reject(new Error('No free port'))));
    });
  });
}

async function main() {
  if (!existsSync(cvPage)) {
    throw new Error('dist/cv/index.html is missing. Run `npm run build` first.');
  }

  const port = await freePort();
  const server = await preview({ root, logLevel: 'warn', server: { host, port } });
  let browser;
  try {
    browser = await chromium.launch();
    const page = await browser.newPage();
    await page.emulateMedia({ media: 'print' });
    const response = await page.goto(`http://${host}:${port}/cv/`, { waitUntil: 'networkidle' });
    if (!response || !response.ok()) {
      throw new Error(`/cv/ answered with status ${response ? response.status() : 'none'}`);
    }
    await page.evaluate(() => document.fonts.ready);
    await page.pdf({ path: output, format: 'A4', printBackground: true, preferCSSPageSize: true });
    console.log(`Wrote ${output}`);
  } finally {
    await browser?.close();
    await server.stop();
  }
}

try {
  await main();
} catch (error) {
  console.error(`cv:pdf failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}
