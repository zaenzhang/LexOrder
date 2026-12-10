# lexorder-connect

Lets another assistant tool on the same computer (WorkBuddy, DeepSeek Harness, AutoClaw, OpenClaw,
or any MCP client) use the running LexOrder app.

It is an MCP server over stdio. The host tool starts it; it forwards each tool call to the app on
`127.0.0.1`. The app publishes its address and a per-run access token in
`<config>/lexorder/connect-discovery.json` only while **Settings → 外部助手** is switched on, so the
host tool's own configuration never holds a secret. Point it at that file with
`LEXORDER_CONNECT_DISCOVERY`; Settings → 外部助手 shows the ready-made entry for each platform.

- Tools and their inputs live in `apps/server/src/lexorder/connect/tools.ts`.
- `catalog.json` is the tool list answered while the app is closed. After changing the tools run
  `bun scripts/gen-connect-catalog.ts` in `apps/server`; a server test fails when it is stale.
- `pnpm --filter @lexorder/connect build` writes the single-file `dist/index.mjs` the desktop app ships.
- `bun test packages/lexorder-connect/tests` drives the built file with the MCP client against a
  real server and the synthetic trial case.
