#!/usr/bin/env node
// Hook PostToolUse de Claude Code (design.md, D12): ESLint --fix y Prettier sobre el
// archivo que el agente acaba de editar, para que vea los errores al momento.
// - Sale 0 en silencio si el archivo no aplica o las herramientas no están instaladas.
// - Sale 2 con los errores que quedan: Claude Code se los muestra al agente.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { isAbsolute, join, relative } from 'node:path';

const LINT = /\.(js|mjs|cjs|ts|tsx)$/;
const FORMAT = /\.(js|mjs|cjs|ts|tsx|json|md|ya?ml|css|html)$/;

const root = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();
const bin = (name) => join(root, 'node_modules', '.bin', name);

function editedFile() {
  try {
    const input = JSON.parse(readFileSync(0, 'utf8'));
    const file = input?.tool_input?.file_path ?? input?.tool_response?.filePath;
    return typeof file === 'string' ? file : undefined;
  } catch {
    return undefined;
  }
}

const file = editedFile();
const inside = file && !relative(root, file).startsWith('..') && !isAbsolute(relative(root, file));
if (!file || !inside || !existsSync(file) || !existsSync(bin('eslint'))) process.exit(0);

let problems = '';
if (LINT.test(file)) {
  const lint = spawnSync(bin('eslint'), ['--fix', '--no-warn-ignored', file], {
    cwd: root,
    encoding: 'utf8',
  });
  if (lint.status !== 0) problems = `${lint.stdout}${lint.stderr}`.trim();
}
if (FORMAT.test(file) && existsSync(bin('prettier'))) {
  spawnSync(bin('prettier'), ['--write', '--ignore-unknown', '--log-level', 'warn', file], { cwd: root });
}

if (problems) {
  process.stderr.write(`ESLint deja errores sin corregir en ${relative(root, file)}:\n${problems}\n`);
  process.exit(2);
}
