# Wait for the new layer when one layer was already selected

A count of one can pass while the previous layer is still selected. `.agents/skills/verify-airdesign/look/states.test.mjs` fails a state that counts one canvas selection more than once.
