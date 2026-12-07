# A drive step is a few words that wait only on what a person or agent can see, matches a control by its full name, and fails within the step timeout with what was there instead

`.agents/skills/verify-airdesign/bin/drive-steps.mjs` reads each step and refuses a time wait; `drive-steps.test.mjs` holds the step words, the help, the refusal and the exit codes; `tests/browser/drive-verbs.spec.ts` drives the verbs in Chromium on a stand-in page: a partial name fails naming the full one, a missing deck fails on its own page, and every picture goes through `kit.capture`
