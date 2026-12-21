import { defineConfig } from '@rsbuild/core';

// Demostración del design system en HTML puro, sin framework de UI (design.md, D8).
export default defineConfig({
  source: { entry: { index: './demo/main.ts' } },
  html: { template: './demo/index.html' },
  server: { port: 3009 },
  output: {
    manifest: { prefix: false },
    overrideBrowserslist: ['baseline widely available'],
  },
});
