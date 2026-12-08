# A hung step cannot hold a check slot

`stepRunner` in `tooling/check/check.mjs` stops a step past its limit (`stepLimit` in `tooling/check/check-steps.mjs`, locally and on CI), kills its group and fails it naming the command. `tooling/check/check-hung.test.mjs` checks the slot is free.
