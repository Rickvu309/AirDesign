# Sign in

After: usage-page

API tests and journeys `sign-in-pages`, `sign-in-mail` and `account-name` hold sign-in.

## Driving it with verify-airdesign

- `$V sign-in <run>` prints `{"email":…,"cookie":"airdesign.session=…"}`. Pass the cookie to `$V api <run> list '{}' --cookie '<cookie>'`. Each call makes a new account unless you pass `--email`.
- In a journey, `signIn()` does the same and sets the cookie; `kit.mail(email)` returns the last mail to that address.

## Gotchas

- Mail does not leave the machine. The stack writes each mail to `mail.jsonl` in `~/tmp/verify-airdesign-scratch/<run>/`, which `stop` removes.
- The sixth sign-in mail to one address in 15 minutes is refused with 429, and `$V sign-in` fails with `sign-in email answered 429`. Leave out `--email` to get a fresh address.
- The cookie is `Secure`. Chromium accepts it on `http://127.0.0.1` only through `context.addCookies`, as `signIn()` does.
