# Contributing

Most changes to AirDesign are made by coding agents and checked by the repository's own checks. Pull requests from outside are welcome, and each one is read.

## Before you start

For anything bigger than a small fix, open an issue first and say what you want to change and why, so no one builds the same thing twice.

## Get the checks running

You need the Node version in `.node-version` and the pnpm version in `package.json`.

```sh
pnpm install
pnpm gate
```

`pnpm install` also installs two git hooks. `pnpm gate` runs the checks your change reaches, prints each one, and says how to fix any that fails. The push hook refuses a commit the gate has not passed, so run it after your last commit.

`AGENTS.md` is the working guide for anyone changing this code, people included. To find the rule behind a check, run `pnpm rules <word>`, such as `pnpm rules authors`.

## A good pull request

- One change, on a branch from `main`, with no merge commits.
- A test that fails without the change and passes with it, when the change is to how something works.
- Commits under your own name, with no `Co-authored-by` trailer and no "Generated with" line. Using an agent is fine; the commit is yours.
- A body that opens with two lines:

  ```
  **Now:** what is true after this change, in one sentence.
  **Proof:** what you ran and what you saw.
  ```

- If people will see the change, add a `## Before / after` section with a picture of each. Drag the image into the pull request on GitHub. If nothing looks different, write `No visible change:` and the reason.

CI runs the same checks as `pnpm gate`, and more. A red check names its fault and the fix.

An agent bumps the version with `pnpm release patch` or `pnpm release minor`, which also writes that version's section of `CHANGELOG.md`.

## Contribution terms

Before your first pull request is merged, read the contributor licence agreement in `CLA.md` and agree to it by adding your GitHub login, on its own line, to `tooling/licence/signed.txt` in that pull request. You keep the copyright to your work. The agreement lets the copyright holder license your contribution under other terms too, such as the commercial licence sold beside AGPL-3.0. A check refuses a pull request from outside the project until its author has agreed; the owner, members and collaborators are not asked.
