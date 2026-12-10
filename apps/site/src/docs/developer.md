---
title: "Run AirDesign yourself"
description: "Start the whole of AirDesign on your own machine with one command, then set it up with its settings."
order: 3
---

# Run it yourself

```sh
git clone https://github.com/Rickvu309/AirDesign.git
cd AirDesign
docker compose up
```

Open http://localhost:3000 and sign in with any email address. The first account signs in on the page; later sign-ins print their link and code in `docker compose logs app`. It needs Docker with Compose 2.24 or later. A missing or wrong setting stops the start with one sentence that names it and what to put there.

- [Self-host settings](/docs/settings/): what each setting does. Put them in a file named `.env` beside `compose.yaml`. For Aira, set `AIRA_ANTHROPIC_KEY`: compose already turns off the weekly allowance and the country check, and a copy of `.env.example` also turns off the shared weekly ceiling.
- [MCP tools](/docs/tools/): connect an agent to `http://localhost:3000/mcp` the way the [connect page](/mcp/) shows.
- [API routes](/docs/routes/): the routes the editor calls.
