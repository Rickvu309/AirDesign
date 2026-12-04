# A hung step cannot hold a check slot

`stepRunner` in `scripts/check.mjs` stops a step past its limit (`stepLimit` in `scripts/check-steps.mjs`, locally and on CI), kills its group and fails it naming the command. `scripts/check-hung.test.mjs` checks the slot is free.
