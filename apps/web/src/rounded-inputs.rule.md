# A number field writes only what a person changed, never its own rounded text

`apps/web/src/rounded-inputs.test.ts` fails when a `.tsx` file under `apps/web/src` draws a number input and rounds a value without importing `@/design/shown-number`. It reads whole files, so it is a tripwire: a file that imports the helper but commits without `untouched` passes it.
