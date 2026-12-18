# The `look` guide tells an agent everything a layer can take: every field of every kind, every value a field chooses from, every theme colour and every limit

`packages/agent/src/look-complete.test.ts` fails unless the guide names each look field Doom reads for each kind, each value of each choice field, each theme colour and each limit, all read from `doom.intentsSchema` and `doom.lookFieldsOf`. A new field, value or limit lands with its line in `packages/taste/files/procedures/look/SKILL.md`.
