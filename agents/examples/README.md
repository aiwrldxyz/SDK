# Examples

Each file runs with `npx tsx examples/<file>.ts` from this folder, after `npm install` and `npm run build` at the repo root. None signs anything.

| File | What it shows |
| --- | --- |
| [function-calling.ts](function-calling.ts) | The read tools in function-calling and `input_schema` form, and one tool call run through the guard |
| [agent-loop.ts](agent-loop.ts) | The agent loop with a scripted stand-in for a model, a paper-mode guard and spend caps |
| [daemon-home.ts](daemon-home.ts) | The AIWRLD Agent OS app's Home, engine, Activity and $AIWRLD, over its local socket (the app must be running) |
| [market-trending.ts](market-trending.ts) | The site's agent market routes: trending, lanes, candles and the official token |
