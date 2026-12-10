# One exact Node: `.node-version`, `self-host.Dockerfile` and `package.json` engines agree, and the gate, vitest, playwright and the tooling tests refuse another major

`.node-version` names an exact release, so ci, the deploy and the hosting platform run the Node this machine runs instead of the newest of a major. `repoPinFaults` in `tooling/gate/node-version.cjs` fails when it floats, when a `FROM node:` line in `self-host.Dockerfile` names another release, or when engines is not its major followed by `.x`. `tooling/gate/node-version.test.mjs`
