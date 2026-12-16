/**
 * Prefix the root-relative links inside the built llms.txt and llms-full.txt
 * with the /docs base path.
 *
 * Runs after `vocs build` (see `docs:build` in package.json). Vocs adds the
 * base to the index entries it writes, but copies page descriptions and page
 * bodies as written, with links like `/en/…` and `/images/…`. Read from
 * www.stable.xyz/docs/llms.txt, those would point at the main site.
 *
 * Only targets that are docs pages (`/en`, `/cn`, `/ko`) or files in
 * docs/public are rewritten, so other root-relative text is left alone.
 *
 *   node docs/lib/llms-base-path.mjs
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const BASE_PATH = '/docs'
const DOCS_DIR = join(dirname(fileURLToPath(import.meta.url)), '..')
const OUT_DIR = join(DOCS_DIR, 'dist', 'docs')

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const firstSegments = ['en', 'cn', 'ko', ...readdirSync(join(DOCS_DIR, 'public'))]

// `](/en/…`, `href="/images/…`, `src="/logo/…`: the link opener, then a
// first path segment from the list, ending at `/`, `)`, `"`, `#`, `?` or the end.
const LINK = new RegExp(
  `(\\]\\(|href="|src=")/(${firstSegments.map(escape).join('|')})(?=[/)"#?]|$)`,
  'gm',
)

for (const name of ['llms.txt', 'llms-full.txt']) {
  const path = join(OUT_DIR, name)
  let count = 0
  const text = readFileSync(path, 'utf8').replace(LINK, (_, opener, segment) => {
    count++
    return `${opener}${BASE_PATH}/${segment}`
  })
  writeFileSync(path, text)
  console.log(`${name}: ${count} links prefixed with ${BASE_PATH}`)
}
