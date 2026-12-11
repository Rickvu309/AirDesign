import { expectAccepts, expectRejects } from "../../harness.js"

const rule = { "airdesign/brand-minted-once": "error" }
const cast = "Cast to EditBy only in apps/api/src/doom/edit-by.ts"
const sweep = "Call bySweep only in apps/api/src/doom/idle-runs.ts"
const key = "Call agentKey only in apps/api/src/server.ts"
const route = "apps/api/src/doom/doom-route.ts"

expectRejects(
  "a page route casting a body to EditBy fails",
  route,
  'import type { EditBy } from "./edit-by.js"\nexport const by = (body) => body as EditBy\n',
  rule,
  cast,
)
expectRejects(
  "a double cast fails",
  route,
  'import type { EditBy } from "./edit-by.js"\nexport const by = (body) => body as unknown as EditBy\n',
  rule,
  cast,
)
expectRejects(
  "a qualified name fails",
  route,
  'import type * as edits from "./edit-by.js"\nexport const by = (body) => body as edits.EditBy\n',
  rule,
  cast,
)
expectRejects(
  "an angle cast fails",
  route,
  'import type { EditBy } from "./edit-by.js"\nexport const by = (body) => <EditBy>body\n',
  rule,
  cast,
)
expectRejects(
  "a cast to quoted words fails",
  "packages/taste/src/blocks/explain/git-graph/block.ts",
  "export const named = (name) => name as Quoted\n",
  rule,
  "Cast to Quoted only in packages/taste/src/tree/deck-words.ts",
)
expectRejects(
  "a cast to said words fails",
  "packages/agent/src/problem-words.ts",
  "export const note = (name) => `${name} is off` as Said\n",
  rule,
  "Cast to Said only in packages/taste/src/tree/deck-words.ts",
)
expectRejects(
  "a cast inside an intersection fails",
  route,
  'import type { AgentKey } from "../oauth/agent-key.js"\nexport const by = (body) => body.agent as AgentKey & string\n',
  rule,
  "Cast to AgentKey only in apps/api/src/oauth/agent-key.ts",
)
expectRejects(
  "a page route calling the sweep mint fails",
  route,
  'import { bySweep } from "./edit-by.js"\nexport const by = (email, body) => bySweep(email, body.run)\n',
  rule,
  sweep,
)
expectRejects(
  "a renamed import of the sweep mint fails",
  route,
  'import { bySweep as stop } from "./edit-by.js"\nexport const by = (email, body) => stop(email, body.run)\n',
  rule,
  sweep,
)
expectRejects(
  "a namespace call of the sweep mint fails",
  route,
  'import * as edits from "./edit-by.js"\nexport const by = (email, body) => edits.bySweep(email, body.run)\n',
  rule,
  sweep,
)
expectRejects(
  "a destructured dynamic import of the sweep mint fails",
  route,
  'export const by = async (email, body) => {\n  const { bySweep } = await import("./edit-by.js")\n  return bySweep(email, body.run)\n}\n',
  rule,
  sweep,
)
expectRejects(
  "a page route hashing another account's Aira key fails",
  route,
  'import { agentKey } from "../oauth/agent-key.js"\nexport const key = (body) => agentKey("aira", body.owner)\n',
  rule,
  key,
)
expectRejects(
  "the agent mint outside the agent host fails",
  route,
  'import { byAgent } from "./doom-deck.js"\nexport const by = (email, key) => byAgent(email, key)\n',
  rule,
  "Call byAgent only in apps/api/src/doom/agent-host.ts",
)
expectRejects(
  "a re-export that renames a mint fails, since the new name escapes the call check",
  "apps/api/src/doom/doom-deck.ts",
  'export { byAgent as mintFor } from "./edit-by.js"\n',
  rule,
  "Re-export byAgent under its own name",
)
expectRejects(
  "a default re-export of a mint fails",
  "apps/api/src/aira/aira-route.ts",
  'export { bySweep as default } from "../doom/doom-deck.js"\n',
  rule,
  "Re-export bySweep under its own name",
)
expectAccepts(
  "a re-export under the mint's own name passes, since each caller is still checked",
  "apps/api/src/doom/doom-deck.ts",
  'export { byAgent, byPerson, type EditBy } from "./edit-by.js"\n',
  rule,
)
expectRejects(
  "an agent answer casting a deck's picture name fails",
  "packages/agent/src/picture-sizes.ts",
  'import type { StoredPicture } from "@airdesign/catalog"\nexport const held = (paint) => paint.asset as StoredPicture\n',
  rule,
  "Cast to StoredPicture only in packages/catalog/src/stored-picture.ts",
)
expectRejects(
  "a fetch casting a raw address fails",
  "apps/api/src/platform/site-icons.ts",
  'import type { WebAddress } from "./web-address.js"\nexport const home = (raw) => raw as unknown as WebAddress\n',
  rule,
  "Cast to WebAddress only in apps/api/src/platform/web-address.ts",
)
expectAccepts(
  "the stored picture reader casts once it has read the name",
  "packages/catalog/src/stored-picture.ts",
  "export const read = (raw) => (/^[0-9a-f]{64}$/.test(raw) ? (raw as StoredPicture) : undefined)\n",
  rule,
)
expectAccepts(
  "a page route minting a person passes",
  route,
  'import { byPerson } from "./edit-by.js"\nexport const by = (email) => byPerson(email)\n',
  rule,
)
expectAccepts(
  "the home file casts",
  "packages/taste/src/tree/deck-words.ts",
  "export const quote = (words) => JSON.stringify(words) as Quoted\n",
  rule,
)
expectAccepts(
  "the home file destructures its own mints",
  "apps/api/src/doom/edit-by.ts",
  "export const { byPerson, byAgent, bySweep } = EditBy\n",
  rule,
)
expectAccepts(
  "server.ts hashes the bearer's grant",
  "apps/api/src/server.ts",
  'import { agentKey } from "./oauth/agent-key.js"\nexport const key = (grant) => agentKey("grant", grant)\n',
  rule,
)
expectAccepts(
  "the agent host mints its agent",
  "apps/api/src/doom/agent-host.ts",
  'import { byAgent } from "./edit-by.js"\nexport const by = (email, key) => byAgent(email, key)\n',
  rule,
)
expectAccepts(
  "the sweep mints its stop",
  "apps/api/src/doom/idle-runs.ts",
  'import { bySweep } from "./edit-by.js"\nexport const by = (email, run) => bySweep(email, run)\n',
  rule,
)
expectAccepts(
  "a test stand-in casts",
  "apps/api/src/testing/stand-in.ts",
  "export const key = (id) => id as AgentKey\n",
  rule,
)
