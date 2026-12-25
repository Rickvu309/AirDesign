# AirDesign

AirDesign is one studio where you and your agent design. Make a deck with Air Deck or a page with Air Page.

- **Air Deck:** Tell a story across slides.
- **Air Page:** Show one message on one page, to post or print.

You design in the editor, and your agent edits the same file through MCP or through Aira, the agent inside the app. It is for people who design with an AI agent, such as Claude Code or Codex, and want to see and change everything the agent makes.

![The AirDesign editor with a revenue chart on a slide, beside Aira's chat that made it](docs/images/editor-and-aira.png)

- **Try it:** [studio.airdesign.app](https://studio.airdesign.app), sign in with your email.
- **Connect your agent:** [airdesign.app/mcp](https://airdesign.app/mcp) has the one or two lines for Claude Code, Codex and Antigravity. Any other agent adds `https://studio.airdesign.app/mcp` as a remote MCP server and signs in with your browser. There is no API key.
- **Run it yourself:** [one command](#run-it-yourself), with no account anywhere.
- **Open source:** under the [MIT License](LICENSE), so you may change, host and sell it. [Licence](#licence) has the details.
- **Docs:** [airdesign.app/docs](https://airdesign.app/docs/), with a door for people, agents and developers. Agents can start at [llms.txt](https://airdesign.app/llms.txt).

## Run it yourself

```sh
git clone https://github.com/Rickvu309/AirDesign.git
cd AirDesign
docker compose up
```

Open http://localhost:3000 and sign in with any email address. The first account signs in on the page; later sign-ins print their link and code in `docker compose logs app`.

It needs Docker with Compose 2.24 or later, on x86 or ARM. The image is about 580 MB. The app and its database together use about 420 MB of memory once a deck is made, exported and edited by an agent.

Settings go in a `.env` file beside `compose.yaml`; [`.env.example`](.env.example) lists them all. If port 3000 is taken, set `PORT`. For Aira, set `AIRA_ANTHROPIC_KEY`; Aira then also reaches Anthropic's API, or the address in `ANTHROPIC_BASE_URL`. A missing or wrong setting stops the start with one sentence that names it and what to put there. A default start reaches exactly one outside host, raw.githubusercontent.com, for the Google Fonts files a deck names, and `FONT_LIBRARY=off` keeps to the two bundled families and reaches none; [`self-host-outbound.test.ts`](apps/api/src/self-host-outbound.test.ts) and the [`self-host` walk](.github/workflows/self-host.yml) check this on every change. On your own domain, set `PUBLIC_ORIGIN`, `SMTP_URL` and `SMTP_FROM`, and put a TLS proxy in front of it.

## What it can do today

- About 250 blocks, from column charts and waterfalls to process flows and system maps. Each is built from ordinary layers you can still edit.
- A 3D figure block that shows a real machine as named parts.
- **A deck** is 16:9 or 4:3. It exports to PDF, PowerPoint and PNG. It has a present mode, and a present link that someone can open without an account.
- **A page** is A4, Poster (A3), Square, Portrait or Story, and an agent can set a custom size. It exports to PNG and PDF. A share link shows it, and one file may hold several pages of the same size.
- Undo of an agent's whole run, from the chat or by the agent itself.

## Licence

AirDesign is open source under the [MIT License](LICENSE). You may use, change, share, host and sell it, for any purpose, and keep your changes private. Keep the copyright and licence notice in every copy. Other companies' names, logos and marks in this repository, such as the agent logos and the bundled logo set, are not under the MIT License: they belong to their owners, and the licence gives no right to use them. [NOTICE](NOTICE) lists them, and the third-party code, fonts, icons and pictures here with the licence each keeps. [TRADEMARK.md](TRADEMARK.md) says how the AirDesign name and logo may be used. For permission to use the name or logo, write to Rick Vu at minhquanvu3902@gmail.com.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). To report a security fault, see [SECURITY.md](SECURITY.md).
