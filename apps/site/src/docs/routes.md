---
title: "AirDesign API routes"
description: "Every HTTP route the AirDesign server answers, and which need a signed-in session."
order: 5
---

# API routes

The AirDesign server answers these 77 routes. The editor calls them, and they change with it, so an agent works through the [MCP tools](/docs/tools/) instead.

A route that needs a session refuses a caller with no sign-in cookie with 401 and `"refusal": "session"`.

| Method | Path                                        | Needs a session |
| ------ | ------------------------------------------- | --------------- |
| GET    | `/fonts/family`                             | no              |
| GET    | `/fonts/file`                               | no              |
| GET    | `/.well-known/oauth-protected-resource`     | no              |
| GET    | `/.well-known/oauth-protected-resource/mcp` | no              |
| GET    | `/.well-known/oauth-authorization-server`   | no              |
| GET    | `/health`                                   | no              |
| GET    | `/version`                                  | no              |
| POST   | `/smoke/session`                            | no              |
| any    | `/mcp`                                      | no              |
| any    | `/mcp/server-card`                          | no              |
| POST   | `/decks/images/upload`                      | no              |
| POST   | `/aira/turn`                                | yes             |
| POST   | `/aira/stop`                                | yes             |
| POST   | `/aira/usage`                               | yes             |
| POST   | `/feedback`                                 | yes             |
| POST   | `/aira/credits`                             | yes             |
| POST   | `/aira/credits/reset`                       | yes             |
| POST   | `/aira/credits/waitlist`                    | yes             |
| POST   | `/aira/credits/auto-reset`                  | yes             |
| POST   | `/oauth/register`                           | no              |
| POST   | `/oauth/client`                             | yes             |
| POST   | `/oauth/approve`                            | yes             |
| POST   | `/oauth/token`                              | no              |
| POST   | `/oauth/revoke`                             | no              |
| POST   | `/sign-in/email`                            | no              |
| POST   | `/sign-in/code`                             | no              |
| GET    | `/sign-in/link`                             | no              |
| POST   | `/decks/export`                             | yes             |
| any    | `/files`                                    | no              |
| POST   | `/crash`                                    | yes             |
| GET    | `/intercom/token`                           | yes             |
| POST   | `/decks/list`                               | yes             |
| POST   | `/decks/star`                               | yes             |
| POST   | `/decks/trash`                              | yes             |
| POST   | `/decks/restore`                            | yes             |
| POST   | `/decks/delete`                             | yes             |
| POST   | `/decks/media/upload`                       | yes             |
| POST   | `/decks/media`                              | yes             |
| POST   | `/doom/create`                              | yes             |
| POST   | `/doom/open`                                | yes             |
| POST   | `/doom/edit`                                | yes             |
| POST   | `/doom/screenshots`                         | yes             |
| POST   | `/doom/run`                                 | yes             |
| POST   | `/doom/runs`                                | yes             |
| POST   | `/doom/since`                               | yes             |
| POST   | `/logos/find`                               | yes             |
| POST   | `/decks/share/people`                       | yes             |
| POST   | `/decks/share/set`                          | yes             |
| POST   | `/decks/share/remove`                       | yes             |
| POST   | `/decks/share/link`                         | yes             |
| POST   | `/decks/shared`                             | yes             |
| POST   | `/templates/get`                            | yes             |
| POST   | `/templates/of-deck`                        | yes             |
| POST   | `/templates/make`                           | yes             |
| POST   | `/templates/list`                           | yes             |
| POST   | `/templates/visibility`                     | yes             |
| POST   | `/templates/people`                         | yes             |
| POST   | `/templates/share`                          | yes             |
| POST   | `/templates/unshare`                        | yes             |
| POST   | `/templates/publish`                        | yes             |
| POST   | `/templates/use`                            | yes             |
| POST   | `/templates/preview`                        | yes             |
| GET    | `/templates/media`                          | yes             |
| POST   | `/templates/published`                      | yes             |
| POST   | `/decks/share/present`                      | yes             |
| GET    | `/decks/present/fold`                       | no              |
| GET    | `/decks/present/media`                      | no              |
| GET    | `/decks/guest/fold`                         | no              |
| GET    | `/decks/guest/media`                        | no              |
| POST   | `/account/profile`                          | yes             |
| POST   | `/account/name`                             | yes             |
| POST   | `/account/format`                           | yes             |
| POST   | `/account/delete`                           | yes             |
| POST   | `/account/agents`                           | yes             |
| POST   | `/account/agents/revoke`                    | yes             |
| POST   | `/creators/profile`                         | yes             |
| POST   | `/sign-out`                                 | no              |

## Source

Generated from `apps/api/src/server.ts` by `pnpm regen --only site-docs`.
