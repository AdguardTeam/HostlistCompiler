# AGENTS.md

Guidelines for AI agents working on this project.

## Table of Contents

- [Project Overview](#project-overview)
- [Technical Context](#technical-context)
- [Project Structure](#project-structure)
- [Build And Test Commands](#build-and-test-commands)
- [Contribution Instructions](#contribution-instructions)
- [Code Guidelines](#code-guidelines)
    - [System Design](#system-design)
    - [Architecture](#architecture)
    - [Code Quality](#code-quality)
    - [Testing](#testing)
    - [Dependency Management](#dependency-management)
    - [Configuration & Documentation](#configuration--documentation)
    - [Markdown Formatting](#markdown-formatting)
    - [Other](#other)

## Project Overview

**Hostlist Compiler** (`@adguard/hostlist-compiler`) is a Node.js CLI tool and
library for building DNS filter lists; see [README.md](README.md) for the
user-facing description. The sections below summarize what agents need to know
when working on this codebase.

It supports multiple input formats (`/etc/hosts`, adblock-style), configurable
transformations (compress, deduplicate, validate, remove comments, etc.),
inclusion/exclusion rules, and `!#include` directive resolution via
`@adguard/filters-downloader`.

## Technical Context

- **Language**: JavaScript (Node.js, CommonJS modules)
- **Node / pnpm Versions**: see the `engines` field in `package.json` (the
  single source of truth)
- **Primary Dependencies**:
    - `@adguard/filters-downloader` — resolves `!#include` directives and
      downloads remote sources
    - `ajv` / `better-ajv-errors` — JSON schema validation for configuration
    - `lodash` — utility functions
    - `tldts` — TLD parsing for domain validation
    - `yargs` — CLI argument parsing
    - `consola` — logging
- **Testing**: Jest (`jest --runInBand --detectOpenHandles`, silent mode)
- **Linting**: ESLint with `airbnb-base` config and `@babel/eslint-parser`;
  markdownlint for Markdown files
- **Storage**: None (stateless CLI tool, reads remote/local files, writes output
  files)
- **Target Platform**: Node.js (CLI and library; published to npm)
- **Project Type**: Single package (CLI tool + library)
- **License**: GPL-3.0

## Project Structure

```text
├── src/                        # Main source code
│   ├── cli.js                  # CLI entry point (hashbang, yargs, config loading)
│   ├── index.js                # Library entry point: compile(configuration)
│   ├── index.d.ts              # TypeScript type declarations for consumers
│   ├── compile-source.js       # Compiles a single source
│   ├── configuration.js        # Configuration creation and validation (AJV + schema)
│   ├── download.js             # Downloads sources and redacts source credentials
│   ├── filter.js               # Include/exclude wildcard filtering
│   ├── rule.js                 # Rule parsing (adblock, /etc/hosts)
│   ├── ip-normalize.js         # Internal helper: IP rule normalization (used by transformations)
│   ├── source-types.js         # Source-type vocabulary (SOURCE_TYPES) for the schema and the CLI
│   ├── validation-conflicts.js # Validation-conflict rules (runtime checks + generated schema fragments)
│   ├── utils.js                # String, IP, wildcard, and credential-redaction utilities
│   ├── schemas/                # Configuration schema (transformation names + conflict rules)
│   └── transformations/        # 15 transformations + fixed-order pipeline
│       ├── enum.js             # TRANSFORMATIONS enum + VALIDATION_TRANSFORMATIONS (single source of truth)
│       ├── transform.js        # Pipeline orchestrator
│       ├── exclude.js          # Exclusion rules (async, ungated)
│       ├── include.js          # Inclusion rules (async, ungated)
│       └── # ... (13 simple transforms: compress, validate, deduplicate, etc.)
├── test/                       # Jest test suites mirroring src/
│   ├── helpers/                # Shared test helpers (HTTP mocking, Jest global setup)
│   ├── resources/              # Test fixture files
│   └── transformations/        # Transformation-specific tests
├── examples/                   # Example configurations (sdn, energized, china, whitelist)
├── .github/workflows/          # GitHub Actions CI (ci, cleanup-merged-branch, mirror,
│                               # prepare-release, publish-release)
├── Dockerfile                  # Multi-stage build: test-output / build-output targets
├── package.json                # Package manifest and scripts
├── pnpm-workspace.yaml         # pnpm dependency build-script allowlist
├── jest.config.js              # Jest configuration
├── .eslintrc.js                # ESLint configuration (airbnb-base)
├── .markdownlint.json          # Markdownlint configuration
├── .markdownlintignore         # Files excluded from Markdown linting
├── CHANGELOG.md                # Release history
├── DEPLOYMENT.md               # Deployment, CI/CD and release documentation
├── DEVELOPMENT.md              # Environment setup guide (setup, not agent rules)
├── README.md                   # User documentation
└── LICENSE                     # GPL-3.0
```

## Build and Test Commands

**Full verification sequence** (run all of these before considering a task done):

```bash
pnpm lint
pnpm test
```

| Action        | Command                                              |
| ------------- | ---------------------------------------------------- |
| Install       | `pnpm install`                                       |
| Lint (all)    | `pnpm lint` (runs `lint:code` and `lint:md`)         |
| Lint code     | `pnpm lint:code` (ESLint, `airbnb-base` config)      |
| Lint markdown | `pnpm lint:md` (markdownlint)                        |
| Test          | `pnpm test` (`jest --runInBand --detectOpenHandles`) |

For running the CLI locally and bumping the version, see
[DEVELOPMENT.md](DEVELOPMENT.md).

## Contribution Instructions

- You MUST verify your work with the linter and the Markdown formatter. The
  project has no type checker (plain JavaScript); ESLint and markdownlint are
  the gates (see [Build and Test Commands](#build-and-test-commands)); use
  `pnpm exec eslint . --fix` and `pnpm exec markdownlint . --fix` to
  auto-fix issues.
- You MUST update or add unit tests for any changed or new code, mirroring the
  source file structure under `test/` (`<module>.test.js`).
- You MUST run `pnpm test` and confirm all tests pass — a task is not complete
  until all checks are green.
- When you change the project structure or add new build commands, update the
  Project Structure and Build And Test Commands sections in `AGENTS.md`.
- If a prompt asks you to refactor or improve existing code, check whether the
  insight can be phrased as a code guideline; if so, add it to the relevant
  Code Guidelines section in `AGENTS.md`.
- After completing a task, verify that the code you wrote follows the Code
  Guidelines in this file.
- Even when the task is to write or update a document (e.g. a plan or any
  Markdown file) rather than code, run `pnpm lint:md` to verify and fix
  Markdown formatting.
- Install dependencies with `pnpm install` before working.
- Do not commit generated files, `node_modules`, or editor configs.
- Do not create git commits or PRs unless explicitly asked.
- Keep documentation in sync as described in
  [Configuration & Documentation](#configuration--documentation) below.
- **Use ticket-prefixed commit messages**: Commit messages MUST start with the
  ticket number (`AG-XXX`) so they auto-link with the task tracker, followed
  by a short description in the present tense (e.g. `AG-1234 Fix login
  redirect`). Automated commits made by CI (e.g. the CHANGELOG finalization
  in the release-* PRs) use a [Conventional Commits] prefix such as `docs:`
  instead.

[Conventional Commits]: https://www.conventionalcommits.org/en/v1.0.0/

## Code Guidelines

### System Design

The package is both a CLI tool and a library, so both sets of rules apply:

- The CLI runs and exits — no long-lived state, no background daemons. It
  exits with code 0 on success and code 1 on failure; error handling is
  specified in [Code Quality](#code-quality).
- Write the compiled filter list to the required `-o` output file; use
  `consola` for diagnostics (`-v` / `--verbose` enables debug and trace).
- Be composable — support quick `hosts`-file conversion via `-i` without a
  configuration file, and full mode via `-c <config>`; sources can be local
  files or remote URLs.
- Fail fast with clear messages — validate the configuration with AJV before
  compiling; throw errors that include the invalid value so the user can fix
  it.
- Keep startup time fast — no heavy initialization on the CLI code path.
- As a library, `compile(configuration)` must not mutate global state
  (environment variables, process listeners); the only I/O it performs is the
  downloads explicitly requested by the configuration's sources.
- Export a stable public API (`compile`, configuration/source types) with
  complete TypeScript declarations in `src/index.d.ts`; internal functions are
  not exported.
- Handle errors by throwing descriptive `Error` / `TypeError` instances and
  let the caller decide how to recover; see the error-handling rules in
  [Code Quality](#code-quality).

### Architecture

The easiest way to achieve these principles is **layered architecture**.
This project's layers, from top to bottom:

```text
CLI entry (src/cli.js)
    ↓
Library entry / orchestration (src/index.js)
    ↓
Configuration creation and validation (src/configuration.js, src/schemas/configuration.schema.js)
Per-source compilation (src/compile-source.js)
    ↓
Transformation pipeline (src/transformations/transform.js)
    ↓
Transformations (src/transformations/*.js)
    ↓
Rule parsing (src/rule.js)   Filtering (src/filter.js)   Central download layer (src/download.js)
    ↓
Utilities (src/utils.js)
    ↓
@adguard/filters-downloader (external package, downloads sources and includes)
```

Each layer may call the layers below it; no layer depends on a layer above it.
`utils.js` depends on `lodash` only. `download.js` depends on `utils.js` and
`@adguard/filters-downloader`, and re-exports `redactErrorCredentials()` for the
CLI. Neither module imports a higher layer, and there are no circular
dependencies.

Universal design principles the codebase should follow:

- **Separation of Concerns** — parsing, filtering, transformations, and
  configuration validation live in separate modules.
- **Single Responsibility Principle** — each transformation module does exactly
  one transformation; each module has one reason to change.
- **Dependency Direction** — dependencies point downward, from entry points to
  utilities; lower layers never import entry points.
- **Explicit Boundaries** — transformations communicate through
  `(rules, ...) => rules` signatures; the `TRANSFORMATIONS` enum is frozen.
- **Data Flow Clarity** — rules flow through a single fixed-order pipeline,
  making the data path predictable and traceable.
- **Minimize Coupling, Maximize Cohesion** — modules are self-contained and
  interact through narrow interfaces.
- **Make Invalid States Impossible** — configuration is validated against a
  JSON schema; incompatible transformation combinations are rejected at
  runtime and in the schema. Less critical at compile time: the project is
  plain JavaScript, so runtime validation carries this burden.
- **Single Source of Truth for Transformation Names** — the `TRANSFORMATIONS`
  enum in `src/transformations/enum.js` is the single source of truth for
  transformation *names*: the configuration schema's accepted names and the
  validation-conflict rules are derived from it, so renaming a transformation
  in the enum updates those automatically. Registering a *new* transformation
  is still a multi-step process — add the enum entry (`enum.js`), register the
  implementation in the pipeline (`src/transformations/transform.js`), and
  update the exported `Transformation` type (`src/index.d.ts`) and the order
  list (`README.md`) by hand; a test asserts the pipeline covers every enum
  entry. The steps are documented in DEVELOPMENT.md.
- **Single Source of Truth for Conflict Rules** — validation-conflict rules
  (which validation transformations conflict, and at which levels) live in
  `src/validation-conflicts.js`; the schema conflict rules and the runtime
  checks are generated from that module, so they cannot drift apart. The list
  of validation transformations (`VALIDATION_TRANSFORMATIONS`) is defined next
  to the enum in `src/transformations/enum.js`, so the conflict-rule side of
  adding a validator is a single-file change.
- **Observability Built-in** — all logging goes through `consola`; see the
  logging and error-handling rules in [Code Quality](#code-quality).
- **Keep It Boring** — plain CommonJS modules, no framework magic, simple
  synchronous or async transformation functions.

### Code Quality

- **ESLint airbnb-base** rules apply — run `pnpm lint:code` to check; the
  project-specific overrides are configured in `.eslintrc.js` and not
  restated here.
- Use `lodash` helpers (e.g., `_.startsWith`, `_.isEmpty`, `_.trim`) where they
  are already used — stay consistent with the existing style.
- Declare a regular expression that new or changed code uses as a named
  module-level constant before the functions that use it, and keep the pattern
  and its flags together. Do not embed a new regex literal in a function body,
  even if the function uses it only once. Keep existing literals in unchanged
  code in place. When a class builds a pattern from its own state (see
  `Wildcard` in `src/utils.js`), keep the pattern in the class.
- Prefer `for...of` loops over `Array.forEach` for async iteration (the
  codebase disables `no-restricted-syntax` where needed).
- Use JSDoc comments for public functions (parameters and return values), e.g.
  `transform()` in `src/transformations/transform.js`.
- Use `consola` for all logging (`consola.info`, `consola.debug`,
  `consola.error`). Do not use `console.log` / `console.error` directly.
- Throw descriptive `Error` (or `TypeError`) instances with messages that
  include the invalid input value — this helps users diagnose configuration
  and rule problems.
- Propagate errors up to the CLI entry point (`src/cli.js`), which catches
  them, logs via `consola.error`, and exits with code 1.
- Credential-bearing values MUST pass through the sanitizers before they reach
  a header, a log, or an error message. Sanitize the object graph and the
  rendered form: `JSON.stringify`, `better-ajv-errors` output, and
  `cause`/`errors` chains. The sanitizers live in the local parsers in
  `src/utils.js`, in `stripSourceCredentials()` in `src/download.js`, and in
  `redactErrorCredentials()` from `@adguard/filters-downloader`, which
  `src/download.js` re-exports. For download error chains, call
  `redactErrorCredentials(error, source)` first, passing the original source (or
  a list of known replacements) as the second argument, then call the local
  `stripErrorCredentials()`; for the CLI error chain, call
  `redactErrorCredentials(error)` without a source. No further pass over the
  result is needed. `stripSourceCredentials()` runs the local strict
  authority/path pre-pass from `src/utils.js` first, then calls the package
  `stripKnownUrlCredentials()` parser when an `@` remains, and finally calls
  the package `redactErrorCredentials()` string pass when an `@` still remains.
  Keep the local pre-pass: the package known-URL parser can leave part of a
  username that contains whitespace and is quadratic on some repeated
  prefixes. The package passes handle a scheme-less source, a password that
  starts with whitespace, and leak-safe malformed forms such as a dotted
  username with a `?` or `#` password. Use `stripSourceCredentials()` for known
  source display values and pass it as the second argument to
  `sanitizeConfigurationForLog()` so a source field in a configuration dump
  matches the header. Use the local `stripKnownUrlCredentials()` in
  `src/utils.js` for other URL values, for example `homepage`, configuration
  keys, and values under unknown keys. That local function is authority-only
  and does not scan the path, so `File:Logo@2x.png` stays unchanged. Use
  `stripUrlValueCredentials()` for free text. Do not re-scan an already
  rendered document: a path-less URL can make the text up to a later `@` look
  like userinfo.
- The free-text credential parser is a heuristic: it keeps text that reads as
  prose. It can keep a credential that is lexically identical to prose, and it
  can remove prose after a single-label intranet host. Do not add a one-off
  rule for each reported shape: add a row to the host × separator family in
  `test/utils.test.js` and document the shape in the `stripUrlCredentials()`
  JSDoc instead.

### Testing

- **Framework**: Jest, running in Node environment with `--runInBand
  --detectOpenHandles` and `silent: true`.
- **Timezone**: the suite runs in `Europe/Berlin` through
  `test/helpers/global-setup.js`, registered in `jest.config.js`, so a test can
  detect a local-time regression on a UTC CI runner.
- **Mocking**: `mock-fs` for filesystem mocks, `undici` MockAgent for HTTP
  request interception.
- Test files follow the naming convention `<module>.test.js` under `test/`,
  mirroring the structure of `src/`.
- Each transformation has its own test file under `test/transformations/`.
- Add or update tests for every changed or new code path; all tests must pass
  before a task is complete.

### Dependency Management

- **Pin all dependency versions explicitly** — all entries in `dependencies`
  and `devDependencies` in `package.json` use exact versions (no `^`/`~`
  ranges). When adding or updating a dependency, pin it to the version
  resolved in `pnpm-lock.yaml`; never lower a version below what the lockfile
  currently resolves to.
- **Do not commit the `packageManager` field** — pnpm 12 auto-adds it to
  `package.json` when pnpm commands are run. The `engines.pnpm` field is the
  single source of truth for the pnpm version; revert `packageManager` before
  committing if pnpm added it.
- **Prefer vanilla solutions** — use the language's standard library and
  built-in APIs when they adequately solve the problem. Only add a dependency
  when it provides significant value over a vanilla implementation.
- **Reputable sources only** — dependencies MUST come from well-established,
  actively maintained projects (npm download counts, repository activity,
  known maintainers).
- **Avoid unpopular libraries** — do NOT add niche or obscure packages with
  limited community adoption; they pose security risks and may become
  unmaintained.
- **Minimize dependency count** — each new dependency increases attack
  surface, bundle size, and maintenance burden. Justify every addition.
- **Use the latest stable version** — when adding a new dependency, check the
  package registry for the latest stable release and use it; do not copy
  outdated version numbers from memory or other projects.
- **Record prerelease exceptions** — a prerelease pin is allowed only when the
  stable release lacks an API that the change needs, and the exception MUST be
  recorded here with its follow-up. Do not widen the local `engines.node` range
  to cover versions that the dependency excludes.
- **Acknowledge the library-side trade-off** — exact pins favor reproducibility
  but hurt library consumers: duplicates of the same dependency may be
  installed alongside their own ranges, and transitive patches only arrive with
  a new release. This trade-off is deliberate; do not loosen pins without
  discussing the impact.

**Rationale**: Fewer, well-vetted dependencies reduce security
vulnerabilities, supply chain risks, and long-term maintenance costs.

### Configuration & Documentation

- The compiler is controlled by a JSON configuration object validated against
  `src/schemas/configuration.schema.js` (draft-07) via AJV; unknown keys are
  rejected (`additionalProperties: false`).
- Runtime behavior is selected via CLI flags (`-c` config file, `-i` quick
  hosts conversion, `-o` output file, `-v` verbose logging). The compiler
  defines no environment variables of its own and reads no `.env` files, but
  the native `fetch` honors the standard proxy variables (`HTTP_PROXY`,
  `HTTPS_PROXY`, `NO_PROXY`) when `NODE_USE_ENV_PROXY=1` is set.
- Example configurations live in `examples/` (`sdn`, `energized`, `china`,
  `whitelist`) and are used for manual testing.
- Keep documentation in sync with code: update `README.md` when adding or
  reordering transformations (the transformation order in `README.md` MUST
  match `src/transformations/transform.js`), the default quick-conversion
  pipeline documented in the `README.md` "Quick Hosts Conversion" section MUST
  match `DEFAULT_TRANSFORMATIONS` in `src/transformations/transform.js`,
  update `CHANGELOG.md` for user-facing changes, update
  `src/schemas/configuration.schema.js` when adding configuration options
  (transformation names come from `src/transformations/enum.js`, source types
  from `src/source-types.js`), update `src/index.d.ts` when changing the
  public API, and update `DEPLOYMENT.md` when changing the Dockerfile, CI
  workflows, or deployment setup.
- When a change has a related public GitHub issue (for example in the
  `AdguardTeam/HostlistCompiler` mirror), reference that issue in the
  `CHANGELOG.md` entry, for example `[#129]`, and place its link definition at
  the very bottom of `CHANGELOG.md`. A reader of the public changelog must be
  able to find the problem report.
- Write each `CHANGELOG.md` entry for a user: one or two sentences about what
  changes for them, about as long as the neighboring entries, one bullet per
  user-visible effect. Do not narrate the old behavior or what did not change,
  and leave out internal mechanics and follow-up tickets. When an example needs
  a domain, use `example.com` or `example.org`.
- The repository stores no secrets or credentials of its own and commits all
  configuration files. A configuration can still contain credentialed source
  URLs. The compiler sends them to the downloader as Basic auth. It MUST
  redact them before any log, header, or error output (see the sanitizer rule
  in [Code Quality](#code-quality)).

### Markdown Formatting

All Markdown files MUST pass markdownlint; the enforced rules live in
`.markdownlint.json` (plus markdownlint defaults) and are not restated here.
The following conventions go beyond what the linter enforces:

- **Line length**: Don't wrap lines artificially short — keep them close to
  the length limit configured in the linter where possible.
- **Continuation lines**: When a list item wraps to the next line, align the
  continuation with the first character of the item text, not the list
  marker. This applies to all list types (ordered and unordered).
- **Emphasis**: Use asterisks (`*`) for emphasis (`*italic*`, `**bold**`) —
  the linter only enforces a consistent style, not a specific one.

**Rationale**: Uniform Markdown formatting improves readability for both
humans and AI agents that consume project documentation.

### Other

- Do not restate rules that are configured in linter configs (`.eslintrc.js`,
  `.markdownlint.json`) — reference the config files instead; they are the
  source of truth.
- The transformation pipeline always runs in a fixed order regardless of the
  order specified in configuration (see
  [Configuration & Documentation](#configuration--documentation) for keeping
  `README.md` in sync).
- Any recurring agent error is a defect in this document. If you had to be
  corrected twice on the same issue, add a rule here to prevent it in the
  future.
