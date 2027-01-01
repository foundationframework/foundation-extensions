# @ottili/foundation-extensions

The host side of the Ottili extension runtime — workstream Q, blueprint chapters 20–23.

Runtime support (declared): `B / N / S / T`.
Runtime support proven by the packed-consumer harness: `N, S`.

Public subpaths: `./host`, `./lifecycle`, `./registry`.

## What is here

- **`./registry`** — `ContributionRegistry`, the prepare/commit/compensate protocol across the
  seven registries chapter 21 names. The handler table is typed against the contract's closed
  contribution vocabulary, so a new contribution type stops this package compiling until somebody
  says which registry owns it.
- **`./host`** — `ExtensionHost`, one frame's message discipline: exact origin, exact source
  window, message schema, size and rate limits, request correlation, and termination of a frame
  that violates any of them. `frameAttributes` builds the `sandbox` value from a fixed list;
  `FORBIDDEN_SANDBOX_TOKENS` names the seven tokens that would undo the boundary so a test can
  assert their absence.
- **`./lifecycle`** — the read-only view a surface needs: which lifecycle moves are offered from
  the state an installation is in, given the permissions the operator holds.

## What is deliberately not here

No decision. The service (`services/extensions`) owns every transition, every grant and every
receipt; this package computes what a surface may _offer_ and what a frame may _say_. A UI that
made its own decision would eventually offer a button the service refuses, and the user would
find out by clicking it.

No managed-code runtime. `SHIPPED_RUNTIME_PROFILE.managed_code` is `false`; the iframe and
HTTPS/webhook paths are complete without it. See
`docs/implementation/spikes/sandbox-isolation.v1.json`.
