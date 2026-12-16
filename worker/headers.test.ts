import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { analyticsHead } from '../docs/lib/analytics.ts'

// docs/_headers, which the build copies to the root of the docs Worker's
// assets directory. Its `/*` rule applies to every page and file.
const source = readFileSync(new URL('../docs/_headers', import.meta.url), 'utf8').replace(
  /\r/g,
  '',
)

/** The headers of one rule, by lowercase name. Comment lines are skipped. */
function ruleHeaders(path: string): Map<string, string> {
  const rule = source
    .split(/\n(?=\S)/)
    .filter((block) => !block.startsWith('#'))
    .find((block) => block.split('\n')[0] === path)
  assert.ok(rule, `docs/_headers has no ${path} rule`)
  const headers = new Map<string, string>()
  for (const line of rule.split('\n').slice(1)) {
    const match = line.match(/^\s+([^:]+):\s*(.+)$/)
    if (match) headers.set(match[1].toLowerCase(), match[2])
  }
  return headers
}

/** A policy's directives: name → sources. */
function directives(policy: string): Map<string, string[]> {
  return new Map(
    policy.split(';').map((part) => {
      const [name, ...values] = part.trim().split(/\s+/)
      return [name, values] as [string, string[]]
    }),
  )
}

const REPORT_URL =
  'https://us.i.posthog.com/report/?token=phc_NpoXZtEp7eBCCrKYFxcrfyYqEad6g6x9U3fw87YNPx8&sample_rate=1'

describe('docs/_headers', () => {
  const headers = ruleHeaders('/*')

  it('forbids framing the docs', () => {
    assert.equal(headers.get('x-frame-options'), 'DENY')
    assert.equal(headers.get('content-security-policy'), "frame-ancestors 'none'")
  })

  it('reports the full policy to PostHog without enforcing it', () => {
    const policy = directives(headers.get('content-security-policy-report-only') ?? '')
    assert.deepEqual(policy.get('frame-ancestors'), ["'none'"])
    assert.deepEqual(policy.get('object-src'), ["'none'"])
    assert.deepEqual(policy.get('base-uri'), ["'self'"])
    assert.deepEqual(policy.get('report-uri'), [REPORT_URL])
    assert.deepEqual(policy.get('report-to'), ['posthog'])
    assert.equal(headers.get('reporting-endpoints'), `posthog="${REPORT_URL}"`)
    assert.ok(!policy.get('script-src')?.includes("'unsafe-inline'"))
  })

  it('allows the inline PostHog snippet by its hash', () => {
    const { props } = analyticsHead() as { props: { dangerouslySetInnerHTML: { __html: string } } }
    const hash = createHash('sha256').update(props.dangerouslySetInnerHTML.__html).digest('base64')
    const policy = directives(headers.get('content-security-policy-report-only') ?? '')
    assert.ok(
      policy.get('script-src')?.includes(`'sha256-${hash}'`),
      `script-src needs 'sha256-${hash}', the hash of the snippet in docs/lib/analytics.ts`,
    )
  })

  it('keeps every line within the 2,000 characters Cloudflare reads', () => {
    for (const line of source.split('\n')) assert.ok(line.length <= 2000, line.slice(0, 60))
  })
})
