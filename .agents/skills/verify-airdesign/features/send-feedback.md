# Send feedback

Home and the editor each open a dialog for sending a short report. The editor includes the open deck's ID.

## Sub-features

- Enter adds a line. Ctrl or Cmd+Enter sends. Escape closes the dialog and returns focus to its trigger.
- A late answer shows Sending and blocks a second submission. A successful answer shows a thank-you and closes the dialog.
- A failed request keeps the text for a retry. After twenty reports in twenty-four hours, the dialog keeps the text and shows when the account can send again.

## How to get to it (user POV)

- On Home, open the account menu and choose Send feedback.
- In the editor, open Actions and choose Send feedback.

## Driving it with verify-airdesign

Run `$V doctor <run>` and `$V journey <run> send-feedback`. The journey opens the dialog from both places, retries a failed request, checks the payload and successful API answer, then reaches the real daily limit.

Use `$V compare <run> feedback-empty` to compare the open dialog with its sample screen. The other look states end in `sending`, `sent`, `failed` and `limit`.

## Gotchas

The limit is shared by the person and agent tool for each account. The journey uses a fresh test account for each entry point.
