/**
 * Rehype plugin: prefix root-relative links to files in docs/public
 * (`/images/x.png`, `/logo/…`) with the base path.
 *
 * Vocs routes page links (`/en/…`) through its router, which adds the base
 * path, but it leaves `src`/`href` that point at public files untouched. Pages
 * reference those both as Markdown images and as inline JSX (`<img src=…>`),
 * and the cn/ko pages are generated from English, so the fix belongs in the
 * build rather than the content.
 *
 * Node-only (reads docs/public); imported by vocs.config.ts.
 */
import { readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { withBase } from './base-path'

const PUBLIC_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'public')

/** Top-level entries of docs/public, e.g. `images`, `logo`, `favicon.png`. */
const PUBLIC_ENTRIES = new Set(readdirSync(PUBLIC_DIR))

const URL_ATTRIBUTES = new Set(['src', 'href', 'srcSet', 'poster'])

/** Whether a URL is root-relative and points into docs/public. */
export function isPublicPath(value: string): boolean {
  if (!value.startsWith('/') || value.startsWith('//')) return false
  const first = value.slice(1).split(/[/?#]/)[0]
  try {
    return PUBLIC_ENTRIES.has(decodeURIComponent(first))
  } catch {
    return false // malformed escape, e.g. a stray `%`: not a public file
  }
}

type Node = {
  type: string
  tagName?: string
  properties?: Record<string, unknown>
  attributes?: { type: string; name?: string; value?: unknown }[]
  children?: Node[]
}

function rewrite(node: Node): void {
  // Markdown images and plain HTML elements. Markdown links (`<a>`) are left
  // alone: Vocs renders them through its router, which adds the base itself.
  if (node.type === 'element' && node.properties) {
    for (const name of URL_ATTRIBUTES) {
      if (name === 'href' && node.tagName === 'a') continue
      const value = node.properties[name]
      if (typeof value === 'string' && isPublicPath(value))
        node.properties[name] = withBase(value)
    }
  }
  // Inline JSX in MDX (`<img src="/images/…" />`): string attributes only.
  if (
    (node.type === 'mdxJsxFlowElement' || node.type === 'mdxJsxTextElement') &&
    node.attributes
  ) {
    for (const attribute of node.attributes) {
      if (
        attribute.type === 'mdxJsxAttribute' &&
        attribute.name &&
        URL_ATTRIBUTES.has(attribute.name) &&
        typeof attribute.value === 'string' &&
        isPublicPath(attribute.value)
      )
        attribute.value = withBase(attribute.value)
    }
  }
  for (const child of node.children ?? []) rewrite(child)
}

export function rehypePublicBasePath() {
  return (tree: Node) => rewrite(tree)
}
