# Bring an element forward or send it backward

After: actions-search

`tests/browser/editor-arrange.spec.ts` and `editor-arrange-keys.spec.ts` hold the bracket keys.

## Gotchas

- Cmd+Shift+[ and Cmd+Shift+] switch tabs in macOS browsers; bare `[` and `]`, or Cmd+Option+[ and Cmd+Option+], avoid that clash.
- While a text is being edited, Ctrl/Cmd+] and Ctrl/Cmd+[ indent and outdent a list instead.
