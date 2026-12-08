# Two halves of one model differ only in their partition

A model split in two on a choice made once per run lists its second half in `tooling/specs/spec-halves.json`, with the lines that pick each half. `pnpm check:specs` fails when the halves differ in anything else: a rule line in the `.tla` outside comments, the `.cfg`, or the code `covers.json` names. A rule change edits both halves. `tooling/specs/spec-halves.test.mjs` holds it.
