# Configuration

agnostic is configured by its environment. A value that cannot be read stops the server at start-up
with a message on stderr; nothing falls back to a default in silence. `src/config.cyr` is the source
of truth.

## The server

| Variable | Default | What it does |
|---|---|---|
| `AGNOSTIC_ADDR` | `loopback` | Where to bind: `any` for 0.0.0.0, or `loopback`, `localhost` or `127.0.0.1`. Anything else is refused. |
| `AGNOSTIC_PORT` | `8000` | The port, 1 to 65535. Falls back to `PORT` when unset. |
| `AGNOSTIC_WORKERS` | `16` | Pool workers. One connection holds one worker while it is read and answered. |
| `AGNOSTIC_BACKLOG` | `128` | The listen backlog. |
| `AGNOSTIC_MAX_BODY_BYTES` | `1048576` | The largest request. Each worker keeps a buffer this size. |
| `AGNOSTIC_REQUEST_MS` | `15000` | How long a connection has from accept to a complete request. Past it the server answers 408 and closes. |
| `AGNOSTIC_IDLE_MS` | `30000` | How long a client may send nothing of its request, or take nothing of its answer. Over `AGNOSTIC_REQUEST_MS`, as it is by default, it bounds only the answer. |
| `AGNOSTIC_MAX_CONNS_PER_PEER` | `0` | How many connections one address may hold at once. One more is answered 503 before it is read, so no log or metric counts it. 0 is no limit. See below. |
| `AGNOSTIC_REQUEST_ARENA_BYTES` | `65536` | A worker's request arena, and each chunk it grows by. Raised at start-up to `AGNOSTIC_MAX_BODY_BYTES` plus 4 KiB, so at the defaults it is about 1 MiB per worker. A worker keeps what its largest request took. |

A client that sends nothing holds a worker for `AGNOSTIC_REQUEST_MS` or `AGNOSTIC_IDLE_MS`, whichever is
sooner, so lower is safer. A slow link needs at least `AGNOSTIC_MAX_BODY_BYTES` divided by the first: the
defaults ask for about 70 KB/s.

`AGNOSTIC_MAX_CONNS_PER_PEER` keeps one client from holding every worker. Set it below `AGNOSTIC_WORKERS`
when clients reach agnostic directly. Leave it at 0 behind a reverse proxy, where every client has the
proxy's address, and leave room for clients that share an address behind a NAT.

## Identity

| Variable | Default | What it does |
|---|---|---|
| `AGNOSTIC_AUTH` | `off` | `off` or `required`. Anything else is refused. With `off`, any bind but loopback is refused too. |
| `AGNOSTIC_BOOTSTRAP_EMAIL` | none | The first administrator, created once, on an empty store with `AGNOSTIC_AUTH=required`. |
| `AGNOSTIC_BOOTSTRAP_PASSWORD` | none | At least 12 characters. It is read, never logged, and has no effect once any user exists. Change it with `PUT /api/v1/auth/password` and unset it ([Users and tenants](users-and-tenants.md)). |
| `AGNOSTIC_JWT_SECRET` | random per process | At least 32 bytes, or the server refuses to start. It is read and never logged. Unset, a restart ends every session. Set it, and tokens survive a restart. Anyone who holds it can forge a token for any user. Changing it ends every session. |
| `AGNOSTIC_TRUSTED_PROXIES` | none | Who may say who the client is: IPv4 addresses and networks, comma-separated, up to 32. Unset, `X-Forwarded-For` is ignored. `/0` and host bits under a mask are refused. See [below](#behind-a-reverse-proxy). |
| `AGNOSTIC_TARGET_HOSTS` | none | The hosts a crew's `target` may name, comma-separated, up to 64. Unset, every target is refused, and a crew with no target is unaffected. See [below](#what-crews-may-test). |
| `AGNOSTIC_MAX_VERSIONS` | `50` | How many versions of each agent definition are kept, 1 to 1000. Anything else refuses to start. Lowering it takes the older ones at each definition's next write. |
| `AGNOSTIC_GPU_TOOLS` | `off` | `off` or `on`. `on` runs vendor tools such as `nvidia-smi` once at start, and is how an NVIDIA GPU is seen. Off, nothing is spawned. See [below](#what-the-gpu-route-says). |
| `AGNOSTIC_METRICS_TOKEN` | none | A scraper's bearer token, at least 32 bytes. It opens `GET /api/v1/metrics` and nothing else. Unset, only a super administrator can read it. It is read and never logged. |
| `AGNOSTIC_TENANT_RATE_LIMIT` | `0` | Crews one tenant may submit in a minute, unless its own limit says otherwise. 0 is no limit. |
| `AGNOSTIC_TENANT_MAX_CREWS` | `0` | Crews of one tenant that may be unfinished at once, unless its own limit says otherwise. 0 is no limit. |

## Storage

| Variable | Default | What it does |
|---|---|---|
| `AGNOSTIC_DB_PATH` | `agnostic.patra` | The database. One process per file. Set to mode 0600 at start-up. |
| `AGNOSTIC_AUDIT_PATH` | `agnostic-audit.patra` | The audit chain. A separate file, also 0600. |

[What survives a restart](../architecture/001-what-survives-a-restart.md) says what each holds.

## The engine

| Variable | Default | What it does |
|---|---|---|
| `AGNOSTIC_LLM_URL` | none | The gateway: hoosh 3.0.1 or newer. Unset, crews run with placeholder output, and each response says so in `engine_mode`. A URL holding `user:pass@` is refused. |
| `AGNOSTIC_LLM_API_KEY` | none | The gateway's bearer token. hoosh asks for one unless it is told not to, or serves only its own machine. Read, never logged. |
| `AGNOSTIC_LLM_TIMEOUT_SECS` | agnosai's 660 s | The ceiling on one inference call, 1 to 86400. |
| `AGNOSAI_MODEL_FAST`, `AGNOSAI_MODEL_CAPABLE`, `AGNOSAI_MODEL_PREMIUM` | the gateway's catalog | The model for an agent that names none, by tier. Sent as written. A crew whose agents name no model reads the gateway's catalog, and fails by name when there is neither a catalog nor one of these. |
| `AGNOSAI_SANDBOX_READ_PATHS`, `AGNOSAI_SANDBOX_WRITE_PATHS` | none | Colon-separated trees a confined tool may read or write, besides the system's own and `/tmp`. Read at start. |
| `AGNOSTIC_CREW_TIMEOUT_SECS` | `3600` | The ceiling on a crew's wall clock, up to 86400. |
| `AGNOSTIC_MAX_CONCURRENT_CREWS` | `10` | How many crews the engine runs at once, 1 to 1000. One past it waits `pending`, in the order it came, and its clock starts when it runs. Anything else refuses to start. |

## Logging and tracing

| Variable | Default | What it does |
|---|---|---|
| `AGNOSTIC_LOG_LEVEL` | `info` | `error`, `warn`, `info`, `debug` or `trace`. |
| `AGNOSTIC_LOG_FORMAT` | text | `json` for structured output. |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | none | A base URL for OTLP span export. Unset, nothing is exported. |
| `OTEL_EXPORTER_OTLP_TRACES_ENDPOINT` | none | A complete traces URL, used as it is. It wins over the base URL. |
| `OTEL_SERVICE_NAME` | `agnostic` | The service name on exported spans. |
| `AGNOSTIC_OTEL_INBOUND` | `honour` | What a caller's `traceparent` does. `honour`: the request joins the caller's trace, and one marked not sampled exports no span, its crews' included. `record`: it joins, and its spans are exported all the same. `restart`: it gets a trace of its own, and its span links to the caller's. Anything else refuses to start. |

## What crews may test

A crew can name a `target`, the system it tests, and that is where its load and security tools will
point. So the hosts are the operator's to name, not the caller's: permission to submit a crew does not
choose one.

```sh
AGNOSTIC_TARGET_HOSTS=staging.example.com,10.0.0.5,[::1]
```

- An entry is a host, and a target must name exactly that host, ignoring case. `example.com` does not
  cover `www.example.com`, and `localhost` is not `127.0.0.1`. List what your targets spell.
- There are no ports and no wildcards. An entry with either stops the server from starting, as does
  anything else it cannot read, because a server with fewer hosts than you wrote is worse than one that
  says so.
- A refused target answers 403, and the audit trail records `crew.target_refused`.
- Today this bounds what a crew says it is testing: no crew calls a tool yet. It is on the list now
  so that a tool, when one runs, has a list to be held to.

## What the GPU route says

`GET /api/v1/gpu` lists the accelerators this host had when the server started, read once.

- **It sees what sysfs shows by default:** AMD, Intel, Vulkan and NPUs, and not NVIDIA, whose source is
  `nvidia-smi`. Set `AGNOSTIC_GPU_TOOLS=on` to run the vendor tools. Each runs under a deadline, and one that
  hangs holds up the start by about 20 seconds before it is killed. `vendor_tools` on the answer says which it
  was, so an empty list on an NVIDIA host does not read as no GPU.
- **It is a snapshot, so it has no free memory, utilization or temperature.** It says when it was taken in
  `detected_at`. A card added later is seen after a restart.
- **`warnings` counts what went wrong:** a tool that failed or hung, or a read that failed. The words are in the
  log. A tool that is not installed is not counted.
- **A crew is not held to this.** `gpu_required` chooses among a crew's agents. It does not look at the
  host, and inference happens at the gateway, usually on another machine. `gpu_required_enforced` says so.

[Deployment](deployment.md#list-a-gpu) has what an NVIDIA card needs under the example unit.

## Behind a reverse proxy

agnostic serves plain HTTP, so TLS belongs to a proxy in front of it. [Deployment](deployment.md) has a
working setup. Two things follow.

- Every client arrives from the proxy's address, and the login rate limit is per source. Set
  `AGNOSTIC_TRUSTED_PROXIES` to the proxy's address, or five bad attempts from anyone lock out everyone
  for that window. agnostic then reads `X-Forwarded-For` from the right, skipping listed addresses, so a
  client cannot pick its own limit by sending that header. `Forwarded` and `X-Real-IP` are not read.
- A proxy that buffers requests also protects the worker pool: one connection holds one worker while
  it is read, and 16 idle sockets stall the server for `AGNOSTIC_REQUEST_MS`. `AGNOSTIC_MAX_CONNS_PER_PEER`
  is for a server with no proxy: here it would hold all your clients to one client's share.
