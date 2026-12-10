# Connected agents

After: aira-turn

Journeys `connected-agents`, `consulting-mcp` and `execute-agent` drive the page, connect, disconnect and an agent's run; `hostile-content` sends hostile text, pictures and a typed stand-in through an agent and times every answer; `apps/api/src/server-card.test.ts` and the OAuth tests hold the server side.

## Gotchas

- Only grants whose code was exchanged and not revoked appear. Approving on `/oauth/authorize` without the token exchange leaves the grant unlisted.
