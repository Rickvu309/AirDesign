# Insert a shape

After: picture-add

`tests/browser/editor-tools.spec.ts` holds the shape tools, the tray and frames.

## Gotchas

- A level line's box is 0 px tall, so Playwright may call it hidden; read its node from `doomRoutes.open`.
- The tool goes back to Move after each shape; arm it again before the next one.
