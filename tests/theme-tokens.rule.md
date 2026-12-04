# The theme draws a field's invalid edge once, and no component draws its own

`tests/theme-tokens.test.ts` wants the invalid edge in `packages/theme/src/tokens.css` and fails a component under `apps/web/src` or `apps/site/src` that styles one itself. A field shows an invalid state by setting `aria-invalid` and nothing else.
