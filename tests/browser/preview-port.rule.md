# A browser run starts its preview server at its worktree's port and uses the port the server reports, so two worktrees on one machine never fail on a shared port

Nothing but the server's report sets the port. `tooling/worktrees/preview-port.test.mjs` holds the start port, the next free port, two servers at once, and no fixed url in the config.
