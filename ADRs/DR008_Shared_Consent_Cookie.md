# DR008: Shared Consent Cookie

Amends [DR007](./DR007_Analytics_Consent.md). DR007's consent gate stands
unchanged: PostHog inits opted out and cookieless, the banner asks, the footer
link reopens it. This record changes only where the visitor's choice is stored.

## Context

DR007 stored the choice in the docs' own `localStorage` key
`stable-analytics-consent` and deferred cross-property consent "until that
pattern is settled". It is now settled: the main site (`stable-web`) defines one
consent cookie for every `*.stable.xyz` property, in its
`src/constants/consent.ts`.

The docs also moved from `docs.stable.xyz` to `www.stable.xyz/docs`, the same
origin as the main site. A visitor reaches the docs from the main site's
navigation, so asking them a second time on the same origin is both redundant
and confusing.

## Decision

Store the choice in the shared cookie, written exactly as `stable-web` writes it:

| Attribute | Value |
| --- | --- |
| Name | `stable_analytics_consent` |
| Values | `granted` or `denied`; absent or anything else means not yet asked |
| `Domain` | `stable.xyz` on `stable.xyz` hosts; host-only elsewhere (localhost) |
| `Path` | `/` |
| `SameSite` | `Lax` |
| `Secure` | on https |
| `Max-Age` | 180 days |

`docs/lib/analytics.ts` holds the constants and the read/write helpers;
the inline `head` bootstrap reads the same cookie with the same pattern
(`(?:^|; )stable_analytics_consent=([^;]*)`, URI-decoded). `ConsentBanner` is
unchanged: it still calls `getConsent` / `grantConsent` / `denyConsent`.

The cookie is the only source of truth. PostHog also stores its own opt-in
flag in `localStorage`, which the docs now share with the main site on
`www.stable.xyz`, so on every load the bootstrap applies the cookie to PostHog:
`granted` opts in, `denied` opts out, and no cookie clears PostHog's flag, which
leaves it opted out by default. A choice changed on another property, or one
that expired, can't be overridden by a flag left from an earlier visit.

No migration of the old `localStorage` value: it lives on the `docs.stable.xyz`
origin, which the docs no longer serve, so it can't be read from
`www.stable.xyz`.

## Consequences

- **One choice counts everywhere.** Accept or Decline on the main site, the docs,
  or any other `*.stable.xyz` property that follows the spec applies to all of
  them. Visitors who chose on the old docs host are asked once more.
- **The spec has two copies.** The docs can't import from `stable-web`, so the
  values are duplicated in `analytics.ts`. Changing the name, domain, values or
  max-age means changing both, or consent stops being shared.
- **One PostHog identity across site and docs.** Both use the same PostHog
  project key and now share an origin, so once a visitor has consented their
  `distinct_id` is the same on both. Events stay separable: the docs register
  `product: 'docs'`, and `stable-web` stamps `product: 'landing'` on every event
  at send time, which overrides any persisted value.

### Verification

1. **Build:** `npm run docs:build`.
2. **Fresh visit:** no `stable_analytics_consent` cookie → the banner shows and
   no request goes to `us.i.posthog.com`.
3. **Accept:** the cookie is set to `granted` (`Path=/`, `SameSite=Lax`,
   180-day expiry; `Domain=stable.xyz` and `Secure` in production), the banner
   hides, and `$pageview` requests start.
4. **Shared:** with `stable_analytics_consent=granted` already set by the main
   site, a docs page shows no banner and captures from first load.
5. **Withdraw:** "Cookie preferences" in the footer reopens the banner; Decline
   sets the cookie to `denied` and stops capture.
