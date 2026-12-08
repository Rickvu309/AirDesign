# A design screen draws the page a person sees, with sample data, never a copy of it

The `screen-pages` step (`tooling/source-checks/screen-pages.mjs`) fails a screen that draws anything but a module the app reaches, plain data, or a harness that draws a page `App.tsx` routes to. The reads from before the check are listed in `tooling/source-checks/screen-pages-known.json`: fix them, never add to them. `tooling/source-checks/screen-pages.test.mjs` holds it.
