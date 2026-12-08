# A field refusal names the true path, the fault, and that field's accepted form

`packages/doom/src/intents/field-refusal.test.ts` fails unless each refused edit names the field path, the fault, and the field's accepted form, the condition it needs, or the kind that takes no such field. `packages/agent/src/field-refusal.test.ts` holds the same detail through `airdesign_execute`.
