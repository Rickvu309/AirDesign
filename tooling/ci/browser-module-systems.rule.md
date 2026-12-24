# A browser spec or helper loads an ES module (an .mjs script, an @airdesign package, a file that reaches one, or a file an import() also loads) with await import() where it is used, never a top-level static import. The one file both ways may load is `loadedOnce` (`tests/browser/loaded-once.ts`), which Playwright leaves to Node

`test-imports` step (`tooling/ci/browser-module-systems.mjs`). Playwright loads specs as CommonJS, and a file loaded both ways in one worker loses its exports
