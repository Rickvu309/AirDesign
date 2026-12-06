---
name: share
description: "Run when the person asks to share a deck, make a present link or publish a template."
---

# Share

Owner only; `deck` defaults to the open deck: `people({ deck? })`, `share({ deck?, email, role })` with `role` `can-view` or `can-edit`, `shareLink({ deck?, access, role })` with `access` `restricted` or `everyone`, `unshare({ deck?, email })`, `presentLink({ deck?, on })`: `true` answers `{ url }`, where anyone watches the slideshow without signing in; `false` turns it off. For a template: `people({ template })`, `share({ template, email })`, `unshare({ template, email })`, `templateAccess({ template, visibility })`, `publishTemplate({ template, name?, description?, tags?, visibility? })`; `makeTemplate({ deck?, keepImages? })` copies the deck as a private template with placeholder words. Edits stay private until the next publish.
