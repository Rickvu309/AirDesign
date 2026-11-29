# Kit pieces, recipes, guides and Doom's defaults name every design value instead of typing it, so a new style or format changes data and never these files

`scripts/typed-values.mjs` fails `pnpm check` on a typed design number in a kit piece's design fields, a number a recipe types after it reads `variables()` (other than 0, 1 and 2, its input data and its `const block` geometry), pixels typed in guide prose (`x: 120`, `64 px`, `y 990`, `40 apart`), or a typed default form in Doom. `scripts/typed-values.test.mjs` plants each kind and expects it found
