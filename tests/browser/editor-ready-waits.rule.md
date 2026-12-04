# The editor marks a deck ready only once it is opened with the server and its fonts are in, and no filmstrip thumbnail still waits on fonts at that moment

`tests/browser/editor-ready-waits.spec.ts` fails when `data-editor-ready` is set before the deck is opened or while a font is arriving, or when a filmstrip thumbnail still waits on fonts the moment the flag appears.
