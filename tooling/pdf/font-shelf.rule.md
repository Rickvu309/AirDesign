# A browser test or journey never downloads a font while it runs: fonts come from a shelf filled before the first page opens

`tooling/pdf/font-shelf.mjs` holds the shelf and `shelvedFamilies`. In tests a family off the list downloads nothing and logs the family to add. The verify stack still downloads a family off the list, since agents name fonts freely. `apps/api/src/platform/font-route.test.ts` and `font-metrics.test.ts` hold it.
