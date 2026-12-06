# The browser reaches the API only through a Next.js reverse proxy

Browser code calls `/api/*` on the web app's own origin, and a Next.js rewrite forwards those requests to FastAPI. Free hosts put the web app and the API on different sites (`*.vercel.app`, `*.onrender.com`), and a session cookie the API set directly would be a third-party cookie that Safari and Firefox block. Through the proxy, the session cookie is always first-party and no CORS is needed, whatever the hosting or domain setup.

## Considered Options

- **Browser calls the API directly, on a bought domain with an `api.` subdomain**: also first-party, but it ties auth to owning a domain and needs CORS. It's still possible later. The proxy doesn't prevent it.
- **Bearer tokens in JavaScript instead of cookies**: works cross-site, but any XSS can steal the token.

## Consequences

- FastAPI sees the proxy's IP address. Per-client logic such as rate limiting must read `X-Forwarded-For`, and trust it only when the request comes from the proxy.
- Every API call also counts against the web host's request limits, and the API is unreachable from browsers while the web app is down.
- Long-lived connections (WebSockets, streaming) aren't supported through the proxy.
