# Every API route declares who may call it, and the declaration is what the server enforces

`Route` in `apps/api/src/server.ts` requires `caller`, one of `RouteCaller` in `apps/api/src/own-page.ts`:

- `"own-page"`: a browser on the app's own origin, signed in or signing in. A route that changes something calls `ownPage`. Starting a sign-in is one: a page on another site could otherwise start a sign-in to its own address in a visitor's browser and sign them in to it.
- `"admin"`: a signed-in person named in `ADMIN_EMAILS`, from our own page. To anyone else, signed in or not, the route answers exactly what an address the server does not serve answers (`apps/api/src/admin-routes.test.ts`).
- `"agent"`: the MCP route, called by an agent's bearer token or by Aira on our own page with the session cookie. It refuses origins it does not serve itself.
- `"oauth-client"`: an agent's OAuth client registering and trading codes for tokens.
- `"link-or-token"`: whoever holds a share link, a signed file or upload address, or the operator token.
- `"anyone"`: public reads and the sign-in link from a mail.

A route without `caller` does not compile, and every route factory's own type names the callers it may hold. The server serves only the `routes` table, so no route escapes its declaration.

`handle` hides the session cookie from every route that declares none of `"own-page"`, `"admin"` and `"agent"` (`keepSessionFor`), so only those three can act for a signed-in person. `apps/api/src/same-site-forgery.test.ts` walks the table: every `"own-page"` route that changes something answers a same-site post with 403 `origin`, the `"agent"` route refuses it too, and no other route ever answers 401 `session`. Declaring `"own-page"` on a reader without `ownPage`, or a caller without a session on a reader that needs one, fails the walk. The routes page (`pnpm regen --only site-docs`) prints each declaration and refuses one that its probe of the route contradicts.
