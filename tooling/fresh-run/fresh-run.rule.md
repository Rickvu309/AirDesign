# Land takes one fresh run for a test failure the pull request did not edit, and records a race only after that run passes the test

Evidence decides, not the change map. A failed test is owned only by the files it runs. Missing job logs, unread files and a failed step that is not a browser or journeys step stop land. When the fresh run on the same head passes, land files a `Race:` issue. When it fails the same test again, land records nothing and stops for a fix. `tooling/fresh-run/fresh-run.test.mjs` holds this.
