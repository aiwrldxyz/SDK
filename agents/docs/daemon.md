# Agent OS daemon client

```ts
import { connectAgentOs } from "@aiwrld/agents/daemon";

const os = await connectAgentOs();
console.log(await os.homeSummary());
os.close();
```

Node only. The AIWRLD Agent OS desktop app runs a daemon on the Mac, reached only through a Unix socket in the app's owner-only folder: there is no TCP port.

| | Default |
| --- | --- |
| Folder | `~/Library/Application Support/AIWRLD`, or `$AIWRLD_HOME` |
| Socket | `aiwrld.sock` in the folder. A path over the `sun_path` limit moves to `<tmp>/aiwrld-<hash>/s`, as the daemon does |
| Token | `token` in the folder: 64 hex characters |

`daemonPaths()` gives all three. `connectAgentOs({ socketPath?, token?, tokenPath?, client?, timeoutMs?, allowMethods? })` connects and says hello.

## The wire

One JSON object per line, both ways:

```
→ {"id":1,"method":"hello","params":{"token":"…","client":"sdk"}}
← {"id":1,"result":{"ok":true,"version":"…","pid":…}}
→ {"id":2,"method":"home.summary","params":{}}
← {"id":2,"result":{…}}          or  {"id":2,"error":{"code":"E_FORBIDDEN","message":"…"}}
→ {"id":3,"method":"sub","params":{"topics":["activity.","trade."]}}
← {"event":"activity.new","data":{…},"ts":…,"seq":…}
```

`hello` must come first; a bad token ends the connection with `E_AUTH`. The daemon's errors arrive as `AgentOsError` with its code (`E_AUTH`, `E_FORBIDDEN`, `E_NO_METHOD`, `E_BAD_REQUEST`, `E_UPSTREAM`, …). The client's own use `E_CLIENT_*`: `TOKEN`, `CONNECT`, `METHOD`, `TIMEOUT`, `CLOSED`, `LIVE`, `LINE`.

## What it wraps

Reads and paper trading only. `os.call(method, params)` refuses anything outside `DAEMON_READ_METHODS` and `DAEMON_PAPER_METHODS` before sending it, unless you add it with `allowMethods`. Settings, keys, the vault, live arming and launches stay in the app.

| Method | Daemon method |
| --- | --- |
| `homeSummary()` | `home.summary`: P&L today and over 7 days, open positions, the agent and trader, the wallet's balance |
| `activity({ limit, before, kinds, since })` | `activity.timeline`: newest first; pass `next` back as `before` |
| `officialToken({ refresh })` | `market.officialToken`: $AIWRLD's price, market cap and holders. Never fails |
| `engineStatus()`, `strategies()`, `feed()`, `token(mint)`, `decisions()` | `engine.*` reads |
| `positions()`, `position(id)`, `portfolio()`, `equity()` | `trade.positions`, `trade.get`, `portfolio.*` |
| `agentState()` | `agent.state` |
| `marketTrending()`, `marketLanes()`, `marketToken()`, `marketCandles()`, `marketSearch()` | `market.*` reads, through the app's relay |
| `paperAccount(chain)`, `paperPositions()`, `paperPosition(id)` | `market.paper.*` reads |
| `paperBuy({ chain, mint, usd })`, `paperSell({ id, pct })` | Relay-priced paper trades. The daemon takes them from the owner's clients only: connect with `client: "cli"` |
| `startPaperEngine(strategy?)` | `engine.start`, refused if the engine is armed for live trading |
| `stopEngine()` | `engine.stop`: no new entries; open positions run to their exits |
| `subscribe(topics, handler)` | `sub` with topic prefixes (`"*"` for all). Returns a function that removes the handler |
| `ping()`, `status()`, `methods()` | `sys.ping`, `sys.status`, `sys.methods` |

The `client` name decides what the daemon allows: `desktop` and `cli` are the owner at the Mac, `agent` is the model and is refused paper trades. The default here is `sdk`, which reads everything above.
