/**
 * The path the docs are served under (www.stable.xyz/docs). Vocs' `basePath`
 * (vocs.config.ts) handles its own routes and assets; these helpers cover the
 * few places our code builds a root-relative URL or reads the current one.
 *
 * Browser-safe: imported by components as well as the config.
 */
export const BASE_PATH = '/docs'

/** A root-relative path (`/en/…`, `/images/…`) under the base path. */
export function withBase(path: string): string {
  return path.startsWith(`${BASE_PATH}/`) || path === BASE_PATH
    ? path
    : `${BASE_PATH}${path}`
}

/** The current pathname with the base path removed (`/docs/ko/x` → `/ko/x`). */
export function stripBase(pathname: string): string {
  if (pathname === BASE_PATH) return '/'
  return pathname.startsWith(`${BASE_PATH}/`)
    ? pathname.slice(BASE_PATH.length)
    : pathname
}
