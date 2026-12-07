# The CSP admits Cloudflare Web Analytics

> Purpose: why `nginx.conf`'s Content-Security-Policy now has a `script-src`, and why nothing else changed.

## 1. Why

Cloudflare Web Analytics injects its beacon (`https://static.cloudflareinsights.com/beacon.min.js`)
into the page at Cloudflare's edge. The policy was `default-src 'self'` with no `script-src`, so the
browser refused the beacon and the site recorded no analytics.

## 2. What changed

- `nginx.conf`: a `script-src 'self' https://static.cloudflareinsights.com`. It keeps the effective
  policy for scripts (`'self'`, from `default-src`) and adds the one origin. Every other directive
  is unchanged.
- No `connect-src`: the edge-injected beacon reports to this origin's `/cdn-cgi/rum`, which
  `default-src 'self'` covers.
- `nginx.spec.ts` pins the new policy, and a new test checks that `script-src` is exactly `'self'`
  plus the Cloudflare origin and that no `connect-src` appeared.
- [deployment.md](../docs/deployment.md) §2.
