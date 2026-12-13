import { createHash } from 'node:crypto'
import { readFile, readdir, writeFile } from 'node:fs/promises'

const output = new URL('../dist/', import.meta.url)
// Vite emits bundles in assets/ and copies the PWA resources to the root.
const root = await readdir(output, { withFileTypes: true })
const assets = root.filter(entry => entry.isFile() && entry.name !== 'sw.js').map(entry => entry.name)
assets.push(...(await readdir(new URL('assets/', output))).map(name => 'assets/' + name))
assets.sort()

const worker = new URL('sw.js', output)
const source = await readFile(worker, 'utf8')
const digest = createHash('sha256').update(source)
for (const asset of assets) digest.update(asset).update(await readFile(new URL(asset, output)))
await writeFile(worker, source
  .replace('__PRECACHE_VERSION__', digest.digest('hex').slice(0, 16))
  .replace('__PRECACHE_ASSETS__', JSON.stringify(assets)))
