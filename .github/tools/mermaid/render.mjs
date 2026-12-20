// Renders Mermaid diagrams to SVG in a headless Chromium, without network access:
//   node render.mjs <in.json> <out.json>
// <in.json> holds a list of {id, source}; <out.json> gets a list of {id, svg} or {id, error} in the
// same order. The browser is $CHROMIUM if set, otherwise the installed Google Chrome.
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const [input, output] = process.argv.slice(2);
if (!input || !output) {
  console.error('usage: node render.mjs <in.json> <out.json>');
  process.exit(2);
}
const diagrams = JSON.parse(await readFile(input, 'utf-8'));
const browser = await chromium.launch(
  process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : { channel: 'chrome' },
);
try {
  const page = await browser.newPage();
  await page.route('**/*', (route) => route.abort());
  await page.setContent('<!doctype html><html><body></body></html>');
  await page.addScriptTag({
    path: fileURLToPath(import.meta.resolve('mermaid/dist/mermaid.min.js')),
  });
  const results = await page.evaluate(async (list) => {
    // Without the HTML labels plugin Mermaid draws labels as plain SVG text, so the result also
    // prints and shows in viewers without HTML support; strict keeps scripts and click handlers
    // out of the diagrams. Text is measured in this browser: Arial and Liberation Sans share
    // their metrics, so text measured on the runner fits the boxes wherever the page is read.
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: 'strict',
      theme: 'default',
      themeVariables: { fontFamily: 'Arial, "Liberation Sans", Helvetica, sans-serif' },
      deterministicIds: true,
    });
    const rendered = [];
    for (const { id, source } of list) {
      try {
        // A warning, such as a config key Mermaid ignores, counts as an error, so a diagram
        // never ships drawn differently from what the source and this config say.
        const { svg, warnings } = await mermaid.render(id, source);
        if (warnings?.length) {
          throw new Error(warnings.map((w) => `${w.code}: ${w.message}`).join('; '));
        }
        rendered.push({ id, svg });
      } catch (error) {
        rendered.push({ id, error: String(error?.message ?? error) });
      }
    }
    return rendered;
  }, diagrams);
  await writeFile(output, JSON.stringify(results), 'utf-8');
} finally {
  await browser.close();
}
