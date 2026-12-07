# Slide commands and Present

After: slide-background

`tests/browser/editor-slides.spec.ts`, `editor-slides-transform.spec.ts`, `editor-presenting.spec.ts` and `editor-slide-address.spec.ts` hold slide commands, the show and the slide address.

## Gotchas

- Focus stays on the current slide's entry after a command, so two Ctrl+] presses move the same slide twice.
- An entry's text is its thumbnail's text plus its number, so `toContainText` works and `toHaveText` does not.
- Enter adds a slide only while an entry has focus; on the canvas it edits the selected layer.
