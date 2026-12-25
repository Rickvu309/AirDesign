# A card in an architecture block never breaks a word across two lines, laid out with the served fonts

`apps/api/src/platform/architecture-word-breaks.test.ts` draws every architecture-diagrams block in House, Midnight, Clinical and Consulting dense, wide and 4:3, slides and posters, at its default box, its minimum and 1.5 times its minimum, then reads the lines the served-font layout drew. A line may start only after a space, a newline or a hyphen in the source text. Layout is Geist for every style, because the unit run has no network for the other served families.
