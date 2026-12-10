import { EditBy, byAgent, byPerson } from "../../../apps/api/src/doom/edit-by.js"
import { agentKey } from "../../../apps/api/src/oauth/agent-key.js"

declare const body: { readonly email: string; readonly agent: string; readonly run: string }
declare const owner: EditBy
declare function land(by: EditBy): void

land(byPerson(body.email))
land(byAgent(body.email, agentKey("grant", body.agent)))
land(owner)
land(body.email)
land({ email: body.email })
land({ ...owner })
land({ ...byPerson(body.email), email: body.agent })
land(byAgent(body.email, body.agent))
land(new EditBy(body.email, undefined, body.run))
land({ email: body.email, authors: () => true })
land({ ...byAgent(body.email, agentKey("grant", body.agent)), authors: () => true })
land(JSON.parse(JSON.stringify(byPerson(body.email))) as { email: string })
