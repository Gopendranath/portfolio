import { copyFile } from 'node:fs/promises'
import { build } from 'esbuild'

await build({
  entryPoints: ['src/index.tsx'],
  outfile: 'dist/index.js',
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'esm',
  packages: 'external',
  jsx: 'automatic',
  sourcemap: true,
  logLevel: 'info',
})

await build({
  entryPoints: ['src/web/client/terminal.ts'],
  outfile: 'dist/web/terminal.js',
  bundle: true,
  platform: 'browser',
  target: 'es2022',
  format: 'esm',
  minify: true,
  sourcemap: true,
  logLevel: 'info',
})

await copyFile('node_modules/@xterm/xterm/css/xterm.css', 'dist/web/terminal.css')
