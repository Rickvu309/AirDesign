---
title: "AirDesign API routes"
description: "Every HTTP route the AirDesign server answers, and which need sign-in."
order: 5
---

# API routes

The AirDesign server answers these 106 routes. The editor calls them, and they change with it, so an agent works through the [MCP tools](/docs/tools/) instead.

Caller: who the route says may call it. Our page is the editor or the site in a browser, agent is an agent over MCP or Aira, and OAuth client is an agent's sign-in software.

Sign-in yes: the route answers 401 without the editor's session cookie or an agent's MCP sign-in. Link or token: it answers 403 or 404 without the share link, file address, upload link or operator token it was handed. Admin session: it answers 404, like an unknown address, unless the editor's session cookie belongs to an admin.

| Method | Caller | Sign-in | Path |
| --- | --- | --- | --- |
| GET | our page | no | `/fonts/family` |
| GET | our page | no | `/fonts/file` |
| GET | anyone | no | `/.well-known/oauth-protected-resource` |
| GET | anyone | no | `/.well-known/oauth-protected-resource/mcp` |
| GET | anyone | no | `/.well-known/oauth-authorization-server` |
| GET | anyone | no | `/health` |
| GET | anyone | no | `/version` |
| GET | anyone | no | `/front` |
| POST | link or token | link or token | `/smoke/session` |
| any | agent | yes | `/mcp` |
| any | anyone | no | `/mcp/server-card` |
| POST | link or token | link or token | `/decks/images/upload` |
| POST | our page | yes | `/aira/turn` |
| POST | our page | yes | `/aira/stop` |
| POST | our page | yes | `/aira/usage` |
| POST | our page | yes | `/feedback` |
| POST | our page | yes | `/aira/credits` |
| POST | our page | yes | `/aira/credits/reset` |
| POST | our page | yes | `/aira/credits/waitlist` |
| POST | our page | yes | `/aira/credits/auto-reset` |
| POST | admin | admin session | `/admin/data/overview` |
| POST | admin | admin session | `/admin/data/people` |
| POST | admin | admin session | `/admin/data/waitlist` |
| POST | admin | admin session | `/admin/data/feedback` |
| POST | admin | admin session | `/admin/data/agents` |
| POST | admin | admin session | `/admin/data/person` |
| POST | admin | admin session | `/admin/data/aira` |
| POST | admin | admin session | `/admin/data/health` |
| POST | admin | admin session | `/admin/data/storage` |
| POST | admin | admin session | `/admin/data/changes` |
| POST | admin | admin session | `/admin/data/service` |
| POST | admin | admin session | `/admin/data/add-credits` |
| POST | admin | admin session | `/admin/data/take-back` |
| POST | admin | admin session | `/admin/data/handle-feedback` |
| POST | our page | yes | `/oauth/client` |
| POST | our page | yes | `/oauth/approve` |
| POST | OAuth client | no | `/oauth/register` |
| POST | OAuth client | no | `/oauth/token` |
| POST | OAuth client | no | `/oauth/revoke` |
| POST | our page | no | `/sign-in/email` |
| POST | our page | no | `/sign-in/code` |
| GET | anyone | no | `/sign-in/link` |
| POST | our page | no | `/waitlist/join` |
| POST | our page | no | `/waitlist/leave` |
| POST | our page | yes | `/decks/export` |
| any | link or token | link or token | `/files` |
| POST | our page | yes | `/crash` |
| GET | our page | yes | `/intercom/token` |
| POST | our page | yes | `/decks/list` |
| POST | our page | yes | `/decks/star` |
| POST | our page | yes | `/decks/trash` |
| POST | our page | yes | `/decks/restore` |
| POST | our page | yes | `/decks/delete` |
| POST | our page | yes | `/decks/media/upload` |
| POST | our page | yes | `/decks/media` |
| POST | our page | yes | `/decks/film/upload` |
| POST | our page | yes | `/decks/film/keep` |
| POST | our page | yes | `/decks/film/bring` |
| POST | our page | yes | `/doom/create` |
| POST | our page | yes | `/doom/open` |
| POST | our page | yes | `/doom/edit` |
| POST | our page | yes | `/doom/screenshots` |
| POST | our page | yes | `/doom/run` |
| POST | our page | yes | `/doom/runs` |
| POST | our page | yes | `/doom/since` |
| POST | our page | yes | `/decks/photo` |
| POST | our page | yes | `/decks/photo/screen` |
| POST | our page | yes | `/decks/photo/parts` |
| POST | our page | yes | `/decks/photo/swap` |
| POST | our page | yes | `/decks/photo/recipe` |
| POST | our page | yes | `/logos/find` |
| POST | our page | yes | `/logos/site` |
| POST | our page | yes | `/decks/share/people` |
| POST | our page | yes | `/decks/share/set` |
| POST | our page | yes | `/decks/share/remove` |
| POST | our page | yes | `/decks/share/link` |
| POST | our page | yes | `/decks/shared` |
| POST | our page | yes | `/templates/get` |
| POST | our page | yes | `/templates/of-deck` |
| POST | our page | yes | `/templates/make` |
| POST | our page | yes | `/templates/list` |
| POST | our page | yes | `/templates/visibility` |
| POST | our page | yes | `/templates/people` |
| POST | our page | yes | `/templates/share` |
| POST | our page | yes | `/templates/unshare` |
| POST | our page | yes | `/templates/publish` |
| POST | our page | yes | `/templates/use` |
| POST | our page | yes | `/templates/preview` |
| GET | our page | yes | `/templates/media` |
| GET | our page | yes | `/decks/media/view` |
| POST | our page | yes | `/templates/published` |
| POST | our page | yes | `/decks/share/present` |
| GET | link or token | link or token | `/decks/present/fold` |
| GET | link or token | link or token | `/decks/present/media` |
| GET | link or token | link or token | `/decks/guest/fold` |
| GET | link or token | link or token | `/decks/guest/media` |
| GET | link or token | link or token | `/decks/guest/card` |
| GET | link or token | link or token | `/decks/guest/card/picture` |
| POST | our page | yes | `/account/profile` |
| POST | our page | yes | `/account/name` |
| POST | our page | yes | `/account/format` |
| POST | our page | yes | `/account/delete` |
| POST | our page | yes | `/account/agents` |
| POST | our page | yes | `/account/agents/revoke` |
| POST | our page | yes | `/creators/profile` |
| POST | our page | no | `/sign-out` |

## Source

Generated from `apps/api/src/server.ts` by `pnpm regen --only site-docs`.
