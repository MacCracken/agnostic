# Architecture Decision Records

Decisions about agnostic — what we chose, the context, and the consequences we accept. Use these when a future reader would reasonably ask *"why did we do it this way?"*

## Conventions

- **Filename**: `NNNN-kebab-case-title.md`, zero-padded to four digits. Never renumber.
- **One decision per ADR.** If a decision supersedes a prior one, add a new ADR and set the old one's status to `Superseded by NNNN`.
- **Status lifecycle**: `Proposed` → `Accepted` → (optionally) `Superseded` or `Deprecated`.
- Use [`template.md`](template.md) as the starting point.

## ADR vs. architecture note vs. guide

| Kind | Lives in | Answers |
|---|---|---|
| ADR | `docs/adr/` | *Why did we choose X over Y?* |
| Architecture note | `docs/architecture/` | *What non-obvious constraint is true about the code?* |
| Guide | `docs/guides/` | *How do I do X?* |

## Index

| ADR | Decision |
|---|---|
| [0001](0001-health-and-readiness-are-separate.md) | Health and readiness are separate probes |
| [0002](0002-daimon-tier-1-deferred.md) | Daimon Tier 1 registration is deferred |
| [0003](0003-one-store-lock-not-a-handle-per-worker.md) | One store lock, not a patra handle per worker |
| [0004](0004-webgui-plugins-compiled-in-switched-at-run-time.md) | WebGUI plugins are compiled in and switched at run time |
| [0005](0005-plugins-reach-the-server-through-the-host-bridge.md) | Plugins reach the server only through the shell's host bridge, under their manifest's permissions |
| [0006](0006-loopback-host-and-json-only-writes.md) | With authentication off the server answers only a loopback Host, and every POST and PUT must declare JSON |
| [0007](0007-plugin-requests-are-checked-by-the-server.md) | Plugin requests are checked by the server, against one permission vocabulary |
| [0008](0008-crews-belong-to-the-submitting-tenant.md) | Crews belong to the tenant that submitted them, are listed by cursor, and a keyed submit is idempotent |
| [0009](0009-crew-progress-is-collected-by-the-server.md) | Crew progress is collected by the server and read by cursor, not streamed |
| [0010](0010-views-link-through-the-shell-and-share-one-bridge-client.md) | Views link to each other through the shell, and every plugin carries one bridge client |
| [0011](0011-audit-entries-are-read-from-a-bounded-copy.md) | The audit trail's newest entries are read from a bounded copy, not the store |
| [0012](0012-a-cancelled-crew-keeps-its-finished-results.md) | A cancelled crew keeps the results its finished tasks produced |
| [0013](0013-a-crew-interrupted-by-a-restart-is-interrupted.md) | A crew a restart interrupted answers `interrupted`, not 404 |
| [0014](0014-the-estimators-one-agent-baseline-is-its-own-model.md) | Swarm Command's estimator prices one agent at the swarm's own token spend, with its own model, not the Sim's |
| [0015](0015-the-http-api-is-described-by-a-generated-schema.md) | The HTTP API is described by a schema generated from the server's own tables (`agnostic api schema`), and a committed snapshot freezes it |
| [0016](0016-a-selection-explanation-is-recomputed-at-read-time.md) | A crew's agent selection is explained by recomputing it when asked (`/plan?explain=selection`), within a fixed budget and a shared scratch |
| [0017](0017-a-task-carries-selection-hints.md) | A task carries the hints the engine selects its agent by (`required_tools`, `complexity`, `domain`, `gpu_required`), checked at the door and forwarded into its context |
| [0018](0018-crews-join-the-request-trace-and-export-is-opt-in.md) | A crew joins the trace of the request that submitted it, inbound traceparents are checked by the engine's own parser, and OTLP span export is switched on by `OTEL_EXPORTER_OTLP_ENDPOINT` |
| [0019](0019-an-interrupted-crew-keeps-what-its-finished-tasks-answered.md) | An interrupted crew keeps the output its finished tasks answered, and the start-up sweep reports it |
| [0020](0020-each-request-records-an-http-server-span.md) | Each request records an HTTP SERVER span through agnosai's exporter, and an inbound traceparent gets a child, so crews nest under the request |
| [0021](0021-request-arenas-grow-and-do-not-spill.md) | Request arenas grow, and do not spill |
| [0022](0022-a-finished-crew-leaves-the-engines-registry.md) | A finished crew leaves the engine's registry |
| [0023](0023-provisioning-is-routes-and-one-recovery-command.md) | Provisioning is routes and one recovery command, and ADMIN runs a tenant |
| [0024](0024-the-client-is-the-rightmost-address-no-listed-proxy-added.md) | The client is the rightmost address no listed proxy added |
| [0025](0025-a-refusal-always-counts-and-is-written-within-a-budget.md) | A refusal always counts, and is written within a budget |
| [0026](0026-a-tenants-limits-are-on-crews-and-a-place-is-reserved.md) | A tenant's limits are on crews, and a place is reserved before the crew is built |
| [0027](0027-a-scraper-has-a-credential-of-its-own.md) | A scraper has a credential of its own, and metrics stay in the request's arena |
| [0028](0028-a-field-row-says-what-it-holds.md) | A field's row says what it holds, and one check reads it |
| [0029](0029-the-operator-lists-the-hosts-a-crew-may-test.md) | A crew's target is checked at the door, and the operator lists the hosts it may name |
| [0030](0030-a-crew-names-a-stored-definition-and-copies-it.md) | A crew can name a stored definition, and copies it when it is accepted |
| [0031](0031-output-schema-takes-what-the-engine-checks.md) | `output_schema` takes what the engine checks, and a result says whether it was met |
| [0032](0032-the-gpu-route-reads-the-host-once-and-binds-no-crew.md) | The GPU route reads the host once, and binds no crew |
| [0033](0033-output-valid-is-the-engines-word.md) | `output_valid` is the engine's word, and a placeholder has none |
| [0034](0034-a-crew-lives-in-an-arena-and-readers-are-waited-for.md) | A crew lives in an arena, and goes back when no reader can hold it |
| [0035](0035-every-write-of-a-definition-is-a-version.md) | Every write of a definition is a version, and a delete keeps them |
| [0036](0036-a-package-is-json-and-all-of-itself.md) | A package is JSON, and all of itself or none |
| [0037](0037-a-team-becomes-agents-and-a-recommendation-is-words.md) | A team becomes agents at the door, and a recommendation is a table of words |
| [0038](0038-the-views-use-the-permissions-they-had-and-a-rollback-sends-its-revision.md) | The views reach the new routes through the permissions they had, and a rollback sends its revision |
| [0039](0039-a-file-in-the-binary-is-an-embed-entry.md) | A file in the binary is an `[embed]` entry, and a page's policy comes from the page |
| [0040](0040-a-crews-agents-call-what-resolves.md) | A crew's agents call what resolves, held to its target and written down first |
| [0041](0041-a-qa-tool-computes-from-what-it-is-given.md) | A QA tool computes from what it is given, and refuses a call that does not give it |
