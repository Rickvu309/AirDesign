# Export a PDF

After: new-page

`tests/browser/export-pdf.spec.ts` holds the dialog and printed pages; `pnpm check:pdf` checks the sample deck.

## Gotchas

- Wait for the print sheet's `[data-print-page]` elements before calling Playwright's `page.pdf()`.
