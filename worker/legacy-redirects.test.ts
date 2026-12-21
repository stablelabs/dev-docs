import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import worker, { newPath, newUrl } from './legacy-redirects.ts'

describe('newPath', () => {
  it('sends the root to the docs landing page', () => {
    assert.equal(newPath('/'), '/docs')
    assert.equal(newPath(''), '/docs')
  })

  it('keeps page paths without the trailing slash, the form pages are served at', () => {
    assert.equal(newPath('/en/tutorial/quick-start'), '/docs/en/tutorial/quick-start')
    assert.equal(newPath('/en/tutorial/quick-start/'), '/docs/en/tutorial/quick-start')
    assert.equal(newPath('/cn'), '/docs/cn')
    assert.equal(newPath('/cn/'), '/docs/cn')
    assert.equal(newPath('/ko/reference/faq'), '/docs/ko/reference/faq')
  })

  it('keeps file paths as they are', () => {
    assert.equal(newPath('/llms.txt'), '/docs/llms.txt')
    assert.equal(newPath('/llms-full.txt'), '/docs/llms-full.txt')
    assert.equal(newPath('/images/stableevm.png'), '/docs/images/stableevm.png')
    assert.equal(newPath('/favicon.png'), '/docs/favicon.png')
  })
})

describe('newUrl', () => {
  const url = (href: string) => newUrl(new URL(href))

  it('sends docs.stable.xyz to www.stable.xyz/docs', () => {
    assert.equal(url('https://docs.stable.xyz/'), 'https://www.stable.xyz/docs')
    assert.equal(
      url('https://docs.stable.xyz/en/how-to/install-node'),
      'https://www.stable.xyz/docs/en/how-to/install-node',
    )
  })

  it('keeps the query string', () => {
    assert.equal(
      url('https://docs.stable.xyz/en/tutorial/quick-start/?lang=ko&x=1'),
      'https://www.stable.xyz/docs/en/tutorial/quick-start?lang=ko&x=1',
    )
    assert.equal(url('https://docs.stable.xyz/?q=gas'), 'https://www.stable.xyz/docs?q=gas')
  })
})

describe('fetch', () => {
  it('301s to the new URL', () => {
    const res = worker.fetch(new Request('https://docs.stable.xyz/en/reference/faq?x=1'))
    assert.equal(res.status, 301)
    assert.equal(res.headers.get('Location'), 'https://www.stable.xyz/docs/en/reference/faq?x=1')
  })

  it('answers robots.txt itself so crawlers can follow the redirects', async () => {
    const res = worker.fetch(new Request('https://docs.stable.xyz/robots.txt'))
    assert.equal(res.status, 200)
    assert.equal(await res.text(), 'User-agent: *\nAllow: /\n')
  })
})
