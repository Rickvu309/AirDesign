# A drive step is a few words that wait only on what a person or agent can see, and a missing control fails within the step timeout with what was there instead

`.agents/skills/verify-airdesign/bin/drive-steps.mjs` reads each step and refuses a time wait; `drive-steps.test.mjs` holds the step words, the refusal and the exit codes
