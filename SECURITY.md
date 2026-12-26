# Security Policy

## Scope

Agnostic is a multi-agent QA platform. It accepts untrusted job definitions over
HTTP, drives browsers and target systems under test, executes tools, and stores
results. Its security surface is therefore wider than a typical library:

- **Inbound API** — REST under `/api/v1`, an MCP surface, and the A2A callback
  endpoint. Anything reachable before authentication is in scope.
- **Delegated execution** — crews run through the linked
  [AgnosAI](https://github.com/maccracken/agnosai) engine, which owns tool
  sandboxing. A sandbox escape is an AgnosAI issue; a failure to *ask* for the
  right sandbox tier is an Agnostic issue.
- **Targets under test** — Agnostic drives browsers and issues requests at
  systems named in a job. Anything that lets a job reach a host it was not
  authorised for (SSRF, redirect following, DNS rebinding) is in scope.
- **Stored artefacts** — reports, baselines, session records and audit entries.
- **Credentials** — API keys, tenant tokens, and any provider credentials passed
  through configuration.

Out of scope: vulnerabilities in a system Agnostic was legitimately pointed at by
an authorised job, and issues in `python-port/`, which is a frozen behavioural
oracle that is never built or shipped.

## Reporting a Vulnerability

Report privately through
[GitHub Security Advisories](https://github.com/maccracken/agnostic/security/advisories/new).

Please do **not** open a public issue for anything exploitable.

Include what you have: the version (`cat VERSION` in the source tree, or the
`version` field of a running server's `GET /ready`), configuration relevant to
the finding, a reproduction, and the impact you believe it has. A minimal
reproduction is worth more than a long report.

You should get an acknowledgement within a few days. Fixes ship in the next
patch release; anything actively exploitable gets an out-of-band release.

## What Gets Treated as a Vulnerability

- Authentication or authorisation bypass on any `/api/v1` route, the MCP
  surface, or the A2A endpoint
- Tenant isolation failure — one tenant reading, altering, or cancelling
  another's crews, results, or configuration
- Credential disclosure through logs, error messages, reports, or API responses
- Server-side request forgery, including via job-supplied target URLs
- Injection into a stored artefact that executes when a report is later viewed
- Any path that causes a tool to run at a weaker sandbox tier than its
  definition requires
- Denial of service reachable without authentication

## Deployment

- agnostic serves plain HTTP. Terminate TLS in a reverse proxy, and set `AGNOSTIC_TRUSTED_PROXIES`, or
  every client shares its login limit. [Deployment](docs/guides/deployment.md) has a working setup.
- `AGNOSTIC_TRUSTED_PROXIES` is a list of who may claim to be any client. Name only what you run.
- Deleting an agent definition keeps its versions, so that a rollback can bring it back. A delete is not an
  erasure: what a definition said stays in the database until `AGNOSTIC_MAX_VERSIONS` pushes it out or an
  operator removes it. Keep credentials out of definitions.
- `AGNOSTIC_GPU_TOOLS=on` runs vendor tools, found on the server's `PATH`, once at start. Nothing else in
  agnostic spawns a process. Leave it off unless you need an NVIDIA GPU listed.
- `AGNOSTIC_TARGET_HOSTS` is what crews may name as a target, and it is compared by name: a listed name
  resolves to whatever DNS says. Name only what you may test. Unset, no crew may name a target.
- One connection holds one worker while it is read, so as many idle sockets as workers stall the
  server for `AGNOSTIC_REQUEST_MS` (15 s by default). A proxy that buffers requests removes this. Without
  one, set `AGNOSTIC_MAX_CONNS_PER_PEER` below `AGNOSTIC_WORKERS`, so that one address cannot hold them
  all. It is off by default, because behind a proxy or a NAT many clients are one address.
- With `AGNOSTIC_AUTH=off` the server refuses any bind but loopback.
- A change answered with a 500 that says it "may not be stored" can hold all the same, and is then not in the audit
  trail: a role, a password, a revoked key. Read the user or the key again after one.

## What Does Not

- Missing hardening headers on a response that carries no sensitive data
- Rate-limit thresholds you consider too generous — these are configurable
- Findings that require an already-privileged operator account
- Reports from an automated scanner with no demonstrated impact

## Hardening Notes

- **Authentication is off by default in development and must be enabled for any
  networked deployment.** A default-open configuration reachable from a network
  is a deployment error, not a product default to rely on.
- Provide credentials through the environment, never in a job definition or a
  committed file. That includes `AGNOSTIC_JWT_SECRET`: anyone who holds it can
  forge a token for any user.
- Whoever can write the database file can reset any password with
  `agnostic admin reset-password`, as they could anything else in that file.
  It is 0600 for that reason, and the reset is recorded in the audit trail.
- Terminate TLS in front of Agnostic, or configure it explicitly. Do not assume
  a plain-HTTP listener is private because it binds a private address.
- Treat every job definition as untrusted input, including ones that arrive from
  an orchestrator you control.

## Supply Chain

Dependencies are pinned by tag in `cyrius.cyml` and resolved by `cyrius deps`;
the toolchain itself is pinned via `[package].cyrius`. There are no transitive
package-manager dependencies. A dependency's own security policy governs its
code — report there, and tell us so we can move the pin.
