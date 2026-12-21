/**
 * Write docs/dist/docs/sitemap.xml from the built pages.
 *
 * Runs after `vocs build` (see `docs:build` in package.json). Every built
 * `index.html` is one page, listed at its URL without a trailing slash, the
 * form the Worker serves. Pages that exist in more than one language list each other
 * as hreflang alternates, with English as x-default. Built from the output,
 * so it can only list pages that exist.
 *
 *   node docs/lib/sitemap.mjs
 */
import { readdirSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const SITE_URL = 'https://www.stable.xyz/docs'
const OUT_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist', 'docs')

/** Locale directory → hreflang code (same tags as structured-data.ts). */
const LOCALES = { en: 'en', cn: 'zh-CN', ko: 'ko' }

/** Routes of every built page: `/`, `/en`, `/en/tutorial/quick-start`, … */
function builtRoutes(dir) {
  const routes = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) routes.push(...builtRoutes(path))
    else if (entry.name === 'index.html') {
      const rel = relative(OUT_DIR, dir).split(sep).filter(Boolean).join('/')
      routes.push(rel ? `/${rel}` : '/')
    }
  }
  return routes
}

const xml = (s) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const url = (route) => xml(encodeURI(route === '/' ? SITE_URL : SITE_URL + route))

const routes = builtRoutes(OUT_DIR).sort()
const present = new Set(routes)

/** The same page in every locale it exists in, as [hreflang, route] pairs. */
function alternates(route) {
  const [first, ...rest] = route.split('/').filter(Boolean)
  if (!(first in LOCALES)) return []
  const tail = rest.map((s) => `/${s}`).join('')
  const found = Object.entries(LOCALES)
    .map(([dir, tag]) => [tag, `/${dir}${tail}`])
    .filter(([, alt]) => present.has(alt))
  return found.length > 1 ? found : []
}

const entries = routes.map((route) => {
  const alts = alternates(route)
  const links = alts.map(
    ([tag, alt]) => `    <xhtml:link rel="alternate" hreflang="${tag}" href="${url(alt)}"/>`,
  )
  const en = alts.find(([tag]) => tag === 'en')
  if (en)
    links.push(`    <xhtml:link rel="alternate" hreflang="x-default" href="${url(en[1])}"/>`)
  return ['  <url>', `    <loc>${url(route)}</loc>`, ...links, '  </url>'].join('\n')
})

const sitemap = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
  ...entries,
  '</urlset>',
  '',
].join('\n')

writeFileSync(join(OUT_DIR, 'sitemap.xml'), sitemap)
console.log(`sitemap.xml: ${routes.length} pages`)
