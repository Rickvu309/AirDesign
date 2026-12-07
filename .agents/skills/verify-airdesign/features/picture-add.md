# Add a picture

After: element-edits

`tests/browser/editor-picture.spec.ts` holds drop, paste, refusal, upload and undo; `editor-crop.spec.ts` holds crop.

## Gotchas

- A painted picture is `[data-slide-box] [data-paint="image"]` with a `blob:` `background-image`; poll `getComputedStyle`, not an `img`.
