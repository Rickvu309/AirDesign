# A script on `packwerk.yml`'s `cited` list names only real paths, so `ts-packwerk move` rewrites references and leaves test fixtures alone

`ts-packwerk move` rewrites every moved path written in a cited file. Every script that is not a test is cited, since the `cited-paths` step holds its paths real. A test script is cited by name only when each repo path it writes names a tracked file or folder; a test that writes paths as data, such as a quoted log or a temp repo, stays off the list. `scripts/cited-list.test.mjs` holds it and names any cited script that writes a path that is not real.
