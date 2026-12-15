/**
 * Permanent redirects from the docs' old hostname to where they live now:
 *
 *   docs.stable.xyz/... -> https://www.stable.xyz/docs/...
 *
 * Deployed on its own (wrangler.redirects.jsonc), so retiring the old
 * hostname is deleting this Worker; the docs themselves aren't touched.
 *
 * Keep it for good: partner sites, GitHub READMEs and AI tools link deep into
 * the old hostname, and the paths map one to one.
 */

/** Where the old hostname's pages live now. */
const ORIGIN = 'https://www.stable.xyz'
const BASE = '/docs'

/**
 * An old path as a path under the new base. Pages are served as directories
 * (`/en/tutorial/quick-start/`), so a path whose last segment has no file
 * extension gets its trailing slash here, and lands in one hop instead of a
 * 301 followed by the assets layer's 307 to the slashed URL.
 */
export function newPath(oldPath: string): string {
  if (oldPath === '/' || oldPath === '') return `${BASE}/`
  const last = oldPath.slice(oldPath.lastIndexOf('/') + 1)
  const page = last !== '' && !last.includes('.')
  return BASE + oldPath + (page ? '/' : '')
}

/** The full new URL for a request to the old hostname. */
export function newUrl(url: URL): string {
  return ORIGIN + newPath(url.pathname) + url.search
}

export default {
  fetch(request: Request): Response {
    const url = new URL(request.url)
    // Crawlers fetch robots.txt before anything else. Allowing everything lets
    // them reach the old URLs and see the 301s.
    if (url.pathname === '/robots.txt') {
      return new Response('User-agent: *\nAllow: /\n', {
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      })
    }
    return Response.redirect(newUrl(url), 301)
  },
}
