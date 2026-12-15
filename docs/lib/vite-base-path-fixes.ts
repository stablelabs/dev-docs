/**
 * Vite plugins that fix the places where Vocs 1.x ignores `basePath`.
 *
 * `vocsSourcePatches` rewrites one exact snippet in each of a few Vocs modules
 * as Vite bundles them (see PATCHES for what each fixes). `llmsHintLinks`
 * fixes the links in Vocs' HTML template.
 *
 * Every fix fails the build if Vocs' code no longer matches, so an upgrade
 * can't silently undo it; check whether the new version still needs it.
 * Node-only; imported by vocs.config.ts.
 */
import { BASE_PATH } from './base-path'

type Plugin = {
  name: string
  enforce?: 'pre' | 'post'
  configResolved?: (config: { command: string; build: { ssr?: unknown } }) => void
  transform?: (code: string, id: string) => string | null
  buildEnd?: (error?: Error) => void
  transformIndexHtml?: (html: string) => string
}

/** `build`: the Vite build that must bundle the file (Vocs builds the
 * client and the prerender server separately). */
type Patch = { file: string; build: 'client' | 'server'; from: string; to: string }

const PATCHES: Patch[] = [
  // Prerendering: the StaticRouter gets the base path as its basename but the
  // page's location without it, so no route matches and every prerendered
  // page comes out empty (wevm/vocs#622, closed against v2 without a 1.x fix).
  {
    file: '/vocs/_lib/app/index.server.js',
    build: 'server',
    from: 'StaticRouter, { location: location, basename: basePath',
    to: "StaticRouter, { location: `${basePath ?? ''}${location}`, basename: basePath",
  },
  // Same-page links (`[x](#id)` in MDX, and the skip link) are written as
  // `${pathname}#id` with the router's pathname, which has the base stripped,
  // so they would leave the docs for www.stable.xyz/en/…#id. A bare `#id`
  // resolves against the current page, which is what they mean.
  {
    file: '/vocs/_lib/app/components/mdx/Anchor.js',
    build: 'client',
    from: 'href: `${pathname}${href}`',
    to: 'href: href',
  },
  {
    file: '/vocs/_lib/app/components/SkipLink.js',
    build: 'client',
    from: 'href: `${pathname}#${skipLinkId}`',
    to: 'href: `#${skipLinkId}`',
  },
  // Search result previews are page HTML from the search index, built
  // without the router or the Markdown plugins, so their links and images are
  // root-relative (`/en/…`, `/images/…`). Prefix them when rendering.
  {
    file: '/vocs/_lib/app/components/SearchDialog.js',
    build: 'client',
    from: '__html: result.html }',
    to: `__html: result.html.replace(/(href|src)="\\/(?!\\/|${BASE_PATH.slice(1)}\\/)/g, '$1="${BASE_PATH}/') }`,
  },
]

function vocsSourcePatches(): Plugin {
  let build: Patch['build'] | undefined // undefined: dev server, no check
  const applied = new Set<string>()
  return {
    name: 'stable-docs:vocs-source-patches',
    enforce: 'pre',
    configResolved(config) {
      if (config.command === 'build') build = config.build.ssr ? 'server' : 'client'
    },
    transform(code, id) {
      const path = id.split('?')[0].replace(/\\/g, '/')
      const patch = PATCHES.find(({ file }) => path.endsWith(file))
      if (!patch) return null
      if (!code.includes(patch.from))
        throw new Error(
          `${patch.file} no longer contains "${patch.from}". Check whether this ` +
            'Vocs version still needs the fix in docs/lib/vite-base-path-fixes.ts.',
        )
      applied.add(patch.file)
      return code.replace(patch.from, patch.to)
    },
    // A Vocs upgrade that moves or renames a patched file would otherwise skip
    // the patch silently (for the prerender one: every page built empty).
    buildEnd(error) {
      if (error || !build) return
      const missing = PATCHES.filter((p) => p.build === build && !applied.has(p.file))
      if (missing.length)
        throw new Error(
          `Vocs patches not applied: ${missing.map((p) => p.file).join(', ')}. ` +
            'The files moved or were renamed; update docs/lib/vite-base-path-fixes.ts.',
        )
    },
  }
}

// The hidden "Are you an LLM?" note in Vocs' HTML template links /llms.txt
// and /llms-full.txt at the site root, which on www.stable.xyz is the main
// site's file. Point them at the docs' own copies.
function llmsHintLinks(): Plugin {
  return {
    name: 'stable-docs:llms-hint-links',
    transformIndexHtml(html) {
      if (!html.includes('href="/llms.txt"') || !html.includes('href="/llms-full.txt"'))
        throw new Error(
          'Vocs index.html no longer links /llms.txt and /llms-full.txt. ' +
            'Check the template and update or remove the fix in docs/lib/vite-base-path-fixes.ts.',
        )
      return html
        .replace('href="/llms.txt"', `href="${BASE_PATH}/llms.txt"`)
        .replace('href="/llms-full.txt"', `href="${BASE_PATH}/llms-full.txt"`)
    },
  }
}

export function basePathFixes(): Plugin[] {
  return [vocsSourcePatches(), llmsHintLinks()]
}
