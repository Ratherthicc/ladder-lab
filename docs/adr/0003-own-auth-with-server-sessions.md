# Authentication is built into the FastAPI backend, with server-side sessions

The backend owns **Accounts** itself rather than delegating to a hosted identity provider. It supports email and password plus Google sign-in, and signed-in state is an opaque random token in an httpOnly cookie. Only a hash of the token is stored, in a `sessions` table. We chose this so the team learns and controls the backend end to end, it costs nothing, and with a single backend and database, server sessions make logout, revoking a role and locking an Account immediate.

## Considered Options

- **Hosted provider (Clerk, Auth0, WorkOS)**: fastest and safest, but per-user pricing and vendor lock-in, and the backend would only verify tokens.
- **Auth.js or Better Auth in Next.js**: would split authentication across two backends, with FastAPI trusting tokens that Next.js issues.
- **JWTs instead of server sessions**: no per-request lookup, but they can't be revoked before expiry without a blocklist. Their main advantage, verification across many services, doesn't apply to one backend.

## Consequences

- Password hashing (Argon2) and the OAuth protocol come from vetted libraries. Never hand-roll cryptography.
- The backend handles email verification, password reset and login rate limiting itself.
