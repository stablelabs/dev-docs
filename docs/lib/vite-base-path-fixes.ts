/**
 * Vite plugins that fix the places where Vocs 1.x ignores `basePath`.
 *
 * 1. Prerendering. Vocs renders each page with a StaticRouter whose basename is
 *    the base path, but hands it the page's location without that prefix, so
 *    no route matches and every prerendered page comes out empty
 *    (wevm/vocs#622, closed against v2 without a 1.x fix). `prerenderLocation`
 *    adds the prefix in Vocs' server entry at build time.
 * 2. Same-page `#id` links point outside the base path; see `hashLinks`.
 * 3. The hidden "Are you an LLM?" note in Vocs' HTML template links
 *    `/llms.txt` and `/llms-full.txt` at the site root, which on
 *    www.stable.xyz is the main site's file. `llmsHintLinks` points them at
 *    the docs' own copies.
 *
 * Both fail the build if Vocs' code no longer matches, so an upgrade can't
 * silently undo them. Node-only; imported by vocs.config.ts.
 */
import { BASE_PATH } from './base-path'

type Plugin = {
  name: string
  enforce?: 'pre' | 'post'
  transform?: (code: string, id: string) => string | null
  transformIndexHtml?: (html: string) => string
}

const SERVER_ENTRY = '/vocs/_lib/app/index.server.js'
const STATIC_ROUTER_LOCATION = 'StaticRouter, { location: location, basename: basePath'

function prerenderLocation(): Plugin {
  return {
    name: 'stable-docs:prerender-location',
    enforce: 'pre',
    transform(code, id) {
      if (!id.split('?')[0].replace(/\\/g, '/').endsWith(SERVER_ENTRY)) return null
      if (!code.includes(STATIC_ROUTER_LOCATION))
        throw new Error(
          `${SERVER_ENTRY} no longer contains "${STATIC_ROUTER_LOCATION}". ` +
            'Check whether this Vocs version prerenders pages under basePath ' +
            'and update or remove docs/lib/vite-base-path-fixes.ts.',
        )
      return code.replace(
        STATIC_ROUTER_LOCATION,
        "StaticRouter, { location: `${basePath ?? ''}${location}`, basename: basePath",
      )
    },
  }
}

// Same-page links (`[x](#id)` in MDX, and the skip link) are written as
// `${pathname}#id`, where pathname is the router's, with the base path
// stripped: they would leave the docs for www.stable.xyz/en/…#id. A bare
// `#id` resolves against the current page, which is what they mean.
const HASH_LINKS: Record<string, [from: string, to: string]> = {
  '/vocs/_lib/app/components/mdx/Anchor.js': ['href: `${pathname}${href}`', 'href: href'],
  '/vocs/_lib/app/components/SkipLink.js': [
    'href: `${pathname}#${skipLinkId}`',
    'href: `#${skipLinkId}`',
  ],
}

function hashLinks(): Plugin {
  return {
    name: 'stable-docs:hash-links',
    enforce: 'pre',
    transform(code, id) {
      const path = id.split('?')[0].replace(/\\/g, '/')
      const file = Object.keys(HASH_LINKS).find((suffix) => path.endsWith(suffix))
      if (!file) return null
      const [from, to] = HASH_LINKS[file]
      if (!code.includes(from))
        throw new Error(
          `${file} no longer contains "${from}". Check how this Vocs version ` +
            'writes same-page links and update or remove docs/lib/vite-base-path-fixes.ts.',
        )
      return code.replace(from, to)
    },
  }
}

function llmsHintLinks(): Plugin {
  return {
    name: 'stable-docs:llms-hint-links',
    transformIndexHtml(html) {
      if (!html.includes('href="/llms.txt"') || !html.includes('href="/llms-full.txt"'))
        throw new Error(
          'Vocs index.html no longer links /llms.txt and /llms-full.txt. ' +
            'Check the template and update or remove docs/lib/vite-base-path-fixes.ts.',
        )
      return html
        .replace('href="/llms.txt"', `href="${BASE_PATH}/llms.txt"`)
        .replace('href="/llms-full.txt"', `href="${BASE_PATH}/llms-full.txt"`)
    },
  }
}

export function basePathFixes(): Plugin[] {
  return [prerenderLocation(), hashLinks(), llmsHintLinks()]
}
