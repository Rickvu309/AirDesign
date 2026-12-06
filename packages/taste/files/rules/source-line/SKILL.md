---
name: source-line
description: "Apply when a slide shows outside or derived figures."
---

# Source line

Each slide with outside or derived figures names its source, in the exhibit's `source` property when it has one. A measurement names its setup.

A block with figures and an empty `source` is flagged.

`get()` checks it: problem `no-source`.
