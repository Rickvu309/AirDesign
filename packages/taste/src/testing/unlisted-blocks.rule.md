# A block in unlisted.json is never offered to an agent, and every deck that holds one keeps working

`packages/taste/files/blocks/unlisted.json` names the blocks an agent draws from layers instead. `packages/taste/src/unlisted-blocks.test.ts` fails when find, a kit page, a guide, another block's page or the closest spelling names one, and when one no longer inserts by name, takes new props, redraws or restyles. To stop a block from being redrawn at all, retire it with `null` in `names.json`.
