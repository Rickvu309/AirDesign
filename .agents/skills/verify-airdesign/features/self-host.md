# Run it yourself with no outside service

After: landing-page

A self-host with default settings calls no service of ours. `apps/api/src/self-host-outbound.test.ts` starts the real API with only the database set, walks sign-in, a saved edit, an upload, an export and an agent over OAuth and MCP while every socket is watched, and allows only the public font library. The `outside-hosts` journey walks the same path in a browser, sign-in pages on the app's own origin included, and fails on any request to a host but the stack's own.
