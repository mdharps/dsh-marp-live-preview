import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const manifest = JSON.parse(await fs.readFile(path.join(root, 'package.json'), 'utf8'))

const result = await build({
  entryPoints: [path.join(root, 'src/client.jsx')],
  bundle: true,
  write: false,
  format: 'cjs',
  platform: 'browser',
  target: 'es2020',
  external: ['react'],
  jsx: 'transform',
  jsxFactory: 'h',
  jsxFragment: 'Fragment',
  minify: false,
  legalComments: 'none',
  logLevel: 'info',
})

const code = result.outputFiles[0].text
const indented = code.split('\n').map((line) => (line.length === 0 ? '' : `    ${line}`)).join('\n')
const wrapped = [
  '/* Built from src/client.jsx by scripts/build.mjs. */',
  'window.__ModuleLoader__.load({',
  `  id: ${JSON.stringify(manifest.name)},`,
  '  factory(require) {',
  '    const module = { exports: {} };',
  '    const exports = module.exports;',
  indented,
  '    return module.exports;',
  '  },',
  '});',
  '',
].join('\n')

await fs.writeFile(path.join(root, 'client.js'), wrapped, 'utf8')
console.log(`Built client.js (${Buffer.byteLength(wrapped, 'utf8')} bytes)`)
