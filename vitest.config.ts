import { defineConfig } from 'vitest/config';
import { budgetsDefine } from './apps/mf-insights/budgets.define.ts';

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'scripts',
          include: ['scripts/**/*.test.ts'],
          environment: 'node',
        },
      },
      {
        test: {
          name: 'shell',
          include: ['apps/shell/src/**/*.test.{ts,tsx}'],
          environment: 'jsdom',
        },
      },
      {
        test: {
          name: 'ui',
          include: ['packages/ui/src/**/*.test.{ts,tsx}'],
          environment: 'jsdom',
        },
      },
      {
        test: {
          name: 'data',
          include: ['packages/data/src/**/*.test.ts'],
          environment: 'node',
        },
      },
      {
        test: {
          name: 'shell-api',
          include: ['packages/shell-api/src/**/*.test.{ts,tsx}'],
          environment: 'jsdom',
        },
      },
      {
        test: {
          name: 'podcasts',
          include: ['packages/podcasts/src/**/*.test.ts'],
          environment: 'node',
        },
      },
      {
        // Los budgets que el build de mf-insights inyecta (add-insight-pages, D7).
        define: budgetsDefine,
        test: {
          name: 'remotes',
          include: ['apps/mf-*/src/**/*.test.{ts,tsx}'],
          environment: 'jsdom',
        },
      },
      {
        test: {
          name: 'config',
          include: ['packages/config/**/*.test.ts'],
          environment: 'node',
        },
      },
    ],
  },
});
