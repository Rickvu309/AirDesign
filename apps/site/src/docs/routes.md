---
title: "AirDesign API routes"
description: "Every HTTP route the AirDesign server answers, and which need sign-in."
order: 5
---

# API routes

The AirDesign server answers these 77 routes. The editor calls them, and they change with it, so an agent works through the [MCP tools](/docs/tools/) instead.

Sign-in yes: the route answers 401 without the editor's session cookie or an agent's MCP sign-in. Link or token: it answers 403 or 404 without the share link, file address, upload link or operator token it was handed.

| Method | Sign-in | Path |
| --- | --- | --- |
| GET | no | `/fonts/family` |
| GET | no | `/fonts/file` |
| GET | no | `/.well-known/oauth-protected-resource` |
| GET | no | `/.well-known/oauth-protected-resource/mcp` |
| GET | no | `/.well-known/oauth-authorization-server` |
| GET | no | `/health` |
| GET | no | `/version` |
| POST | link or token | `/smoke/session` |
| any | yes | `/mcp` |
| any | no | `/mcp/server-card` |
| POST | link or token | `/decks/images/upload` |
| POST | yes | `/aira/turn` |
| POST | yes | `/aira/stop` |
| POST | yes | `/aira/usage` |
| POST | yes | `/feedback` |
| POST | yes | `/aira/credits` |
| POST | yes | `/aira/credits/reset` |
| POST | yes | `/aira/credits/waitlist` |
| POST | yes | `/aira/credits/auto-reset` |
| POST | no | `/oauth/register` |
| POST | yes | `/oauth/client` |
| POST | yes | `/oauth/approve` |
| POST | no | `/oauth/token` |
| POST | no | `/oauth/revoke` |
| POST | no | `/sign-in/email` |
| POST | no | `/sign-in/code` |
| GET | no | `/sign-in/link` |
| POST | yes | `/decks/export` |
| any | link or token | `/files` |
| POST | yes | `/crash` |
| GET | yes | `/intercom/token` |
| POST | yes | `/decks/list` |
| POST | yes | `/decks/star` |
| POST | yes | `/decks/trash` |
| POST | yes | `/decks/restore` |
| POST | yes | `/decks/delete` |
| POST | yes | `/decks/media/upload` |
| POST | yes | `/decks/media` |
| POST | yes | `/doom/create` |
| POST | yes | `/doom/open` |
| POST | yes | `/doom/edit` |
| POST | yes | `/doom/screenshots` |
| POST | yes | `/doom/run` |
| POST | yes | `/doom/runs` |
| POST | yes | `/doom/since` |
| POST | yes | `/logos/find` |
| POST | yes | `/decks/share/people` |
| POST | yes | `/decks/share/set` |
| POST | yes | `/decks/share/remove` |
| POST | yes | `/decks/share/link` |
| POST | yes | `/decks/shared` |
| POST | yes | `/templates/get` |
| POST | yes | `/templates/of-deck` |
| POST | yes | `/templates/make` |
| POST | yes | `/templates/list` |
| POST | yes | `/templates/visibility` |
| POST | yes | `/templates/people` |
| POST | yes | `/templates/share` |
| POST | yes | `/templates/unshare` |
| POST | yes | `/templates/publish` |
| POST | yes | `/templates/use` |
| POST | yes | `/templates/preview` |
| GET | yes | `/templates/media` |
| POST | yes | `/templates/published` |
| POST | yes | `/decks/share/present` |
| GET | link or token | `/decks/present/fold` |
| GET | link or token | `/decks/present/media` |
| GET | link or token | `/decks/guest/fold` |
| GET | link or token | `/decks/guest/media` |
| POST | yes | `/account/profile` |
| POST | yes | `/account/name` |
| POST | yes | `/account/format` |
| POST | yes | `/account/delete` |
| POST | yes | `/account/agents` |
| POST | yes | `/account/agents/revoke` |
| POST | yes | `/creators/profile` |
| POST | no | `/sign-out` |

## Source

Generated from `apps/api/src/server.ts` by `pnpm regen --only site-docs`.
