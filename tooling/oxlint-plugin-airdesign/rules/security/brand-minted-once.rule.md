# A value that proves who called, or what a picture or a word is, is made once where the proof is, and nowhere else

`airdesign/brand-minted-once` fails, in `apps/*/src` and `packages/*/src` outside tests and `testing` folders, a cast (`as`, `as unknown as`, `<T>`, a brand inside an intersection) to a guarded type outside the file that declares it, an import, namespace read or destructure of a guarded mint outside the files allowed to call it, and a re-export that gives a mint another name. The table is at the top of `brand-minted-once.js`:

- `EditBy` (`apps/api/src/doom/edit-by.ts`): `editDoom` takes one and lands an edit only when its author matches. A page route makes `byPerson(email)`; only the agent host calls `byAgent(email, key)`; only the idle-run sweep calls `bySweep(owner, run)`, which lands nothing but an empty stop of that run.
- `AgentKey` (`apps/api/src/oauth/agent-key.ts`): made by `agentKey()`, called only in `apps/api/src/server.ts`'s `caller()` on a grant a bearer token proved or an email a session proved.
- `Quoted` and `Said`, with `figureWords`: deck words marked as data and words built for an agent, declared in `packages/taste/src/tree/deck-words.ts` by the change that types them; a row names a home that exists.

`EditBy` is a class with a private field and a private constructor, so an object literal, a spread or `new` outside the class does not compile. What the compiler holds, line by line, is in `tooling/boundary-fixtures/forged-edit-author`: `tooling/boundaries/check-boundaries.mjs` compiles each and fails when a line its `expect.json` lists compiles. What neither holds: `as never` and a value typed `any` (a bare `JSON.parse`) pass any type; `typescript/no-unsafe-argument` would refuse the second. `brand-minted-once.test.js` holds each case.
