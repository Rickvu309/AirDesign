# A product file, declaration or export nothing reads is removed, or kept in `dead/kept.json` with a reason

`tooling/source-checks/dead-code.mjs --check` (the `dead-code` step) lists three things in `apps/` and `packages/`: a file or declaration no product entry point, script or check reaches, and an export no other file reads. It fails on one that is not in `tooling/source-checks/dead/kept.json`, and on a line in that file that nothing reports now, so the list only shrinks. `tooling/source-checks/dead-code.test.mjs` holds this.

- Entry points: every file outside `apps/` and `packages/` (scripts, tooling, skills, config), a page's module script, a worker, a file a script or config names by its kebab name, and a child process named by `new URL("./name${ext}", import.meta.url)`.
- A package export is read when a script loads that package by name and reads the export. An ordinary word in a script does not keep it alive.
- Tests never keep code alive. A name only tests read is reported with the tests, and the fix is to remove it with them or move it under a testing folder. A test that lists a folder reads none of the files in it; only product code loads a folder, as the migration runner does.
- An export is not unused when a model's `specs/*/covers.json` names it, a `pack.yml` door lists it, a root file re-exports it, or a namespace import or a dynamic import reads it.
- `--copy` is the separate check of unread copy keys.
