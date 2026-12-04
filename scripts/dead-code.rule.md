# An ordinary word in a script does not keep a package export alive

`scripts/dead-code.mjs` roots an export only when a script loads that package and reads the export. `scripts/dead-code.test.mjs` holds this, and the `--copy` check of unread copy keys.
