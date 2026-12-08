# A Vitest hook does not import the catalog barrel or a namespace import of Doom

`tooling/boundaries/hook-heavy-import.test.mjs` fails the repo when a hook's dynamic import reaches a value import of `@airdesign/catalog`, or an uncalled `import * as` from `@airdesign/doom`; such an import can pass Vitest's hook limit under parallel load. Import a type, or `@airdesign/catalog/icon-names`, instead of the barrel.
