# A commit never needs `--no-verify`: the pre-commit hook formats what it can, names each comment the gate will refuse, and refuses nothing; formatting never touches unstaged edits

`tooling/gate/pre-commit.mjs`, installed by `tooling/gate/install-hooks.mjs`. `tooling/gate/pre-commit.test.mjs` commits a half-written file beside a formatted one, and a file with a comment, which it names by line. The gate's `format` step checks every file before a push.
