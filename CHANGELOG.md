# Hostlist Compiler Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Validation transformations now write a summary line with the number of
  removed lines for each reason, for example `Validate removed 3 lines: 1 IP
  address, 1 unsupported modifier, 1 rule with invalid characters`. Comments
  and empty lines removed with a rule are counted too. [#91]

### Changed

- The `Validate` documentation now states which URL-level rules are discarded
  and how to keep the blocked domain in a compiled list. [#91]
- Updated [@adguard/filters-downloader] to v4.1.0. Credentials are now removed
  from source values with the package `stripKnownUrlCredentials()` parser,
  which covers a scheme-less source, a password that starts with whitespace,
  and a credential-shaped path segment.
- Updated [@adguard/filters-downloader] to v4.0.0. `!#include` directives are
  now fetched one at a time, so a source with many includes downloads more
  slowly.
- **Breaking:** A scheme-less `!#include` target with a `userinfo@host` shape
  now fails with a redacted error.
- **Breaking:** `engines.node` is now
  `^22.23.5 || ^24.22.3 || >=26.13.1`. Node.js 24.0–24.22.2, 25.x, and
  26.0–26.13.0 are no longer supported.

### Deprecated

### Removed

### Fixed

- The `RemoveModifiers` transformation now keeps a line that contains only
  `@@` unchanged.
- The `RemoveModifiers` transformation now removes `$frame` and
  `$subdocument` from a blocking rule that also has `$document`, `$doc`, or
  `$all`, so a rule such as `||example.org^$doc,frame` keeps its domain after
  `Validate` runs. [#91]
- Validation transformations now keep the `[Adblock Plus 2.0]` format header
  instead of counting it as a rule with invalid characters and removing it.
  [#91]
- Sources that produce no rules, including empty files, files with only blank
  lines, compiler-recognized comment lines, an Adblock Plus format header, and
  files whose rules are all removed by transformations, are now skipped with a
  warning instead of silently producing an empty list. [#88]
- Complete `||domain` rules that have no `^` separator are now validated like
  `||domain^` rules, so whole-public-suffix (`||org`, `||co.uk`) and
  single-label (`||rule1`) rules are dropped. Valid non-hostname patterns
  without `^` stay unchanged: trailing-dot rules such as `||popunder.`
  (they match the name under any TLD and AdGuard lists use them),
  label-prefix masks such as `||countly-`, and wildcard patterns such as
  `||*.example.org`. [#129]
- The `Compress` transformation now compares hostnames case-insensitively
  for `||hostname^` rules, bare domain names, and `/etc/hosts` lines, so rules
  that differ only in letter case are removed as duplicates and mixed-case
  rules are compressed. The first rule keeps its original casing. Exception
  rules (`@@`) and rules with modifiers (for example, `$important`) are not
  compressed and stay unchanged. Rules whose hostname label matches an
  `Object.prototype` property name (for example, `||x.constructor^`) are no
  longer silently dropped. [#59]
- `/etc/hosts` lines with an uppercase hexadecimal IPv6 address or zone
  identifier are now converted to adblock-style rules. A `/etc/hosts` line
  that has no hostname, for example `0.0.0.0  # obsolete`, no longer stops
  the compilation. A line whose first token is not an IP address, for
  example `face example.org`, is no longer treated as an `/etc/hosts` line.
- The `Deduplicate` transformation now keeps rules whose whole text is an
  `Object.prototype` property name, for example `constructor` or `toString`.

### Security

- Updated `yargs` from 15.3.0 to 17.7.3 and `better-ajv-errors` from 0.6.7
  to 1.2.0. This removes the vulnerable `y18n` 4.0.0
  (GHSA-c4w7-xm78-47vh), `yargs-parser` 18.1.0 (GHSA-p9pc-299p-vxgp),
  `jsonpointer` 4.0.1 (GHSA-282f-qqgm-c34q), and `@babel/runtime` 7.8.4
  (GHSA-968p-4wvh-cqc8) transitive dependencies, and removes the deprecated
  `core-js` 3.6.4 dependency. [#36], [#132]
- Updated `lodash` from 4.17.21 to 4.18.1. This fixes code injection through
  `_.template` import key names (GHSA-r5fr-rjxr-66jc) and prototype pollution
  in `_.unset`, `_.omit`, and `_.pullAt` (GHSA-xxjr-mmjv-4gpg). [#131]
- Credentials in a source value are now removed from `Start compiling`
  messages, `! Source:` headers, the configuration log, and download and
  validation errors. This covers a scheme-less source value and a
  credential-shaped segment in the path of an absolute source URL.

## [3.0.0] - 2026-11-17

## [3.0.0-beta.0] - 2026-11-17

### Changed

- Updated [@adguard/filters-downloader] to v3.1.0. This version removes
  `axios` and downloads filters with native `fetch` in Node.js. It requires
  Node.js 22.22.2 or newer, and Node.js 23.x is not supported. Environment
  proxy variables now require `NODE_USE_ENV_PROXY=1`. A relative `!#include`
  path that leaves the directory of the containing file is now ignored
  instead of failing the filter update. Credentials from malformed source
  URLs no longer appear in error messages, stacks, causes, or other error
  properties. `stripUrlCredentials` is now exported from the package root and
  the browser entry point. [#130]
- Remote bodies that look like JSON (e.g. `[]`, `123`, `{"a":1}`) are now
  treated as plain text instead of failing with
  `filter.trim is not a function`. A JSON file served as `text/plain` now
  adds its content to the list. [#130]
- The internal configuration schema moved from `src/schemas/configuration.schema.json`
  to `src/schemas/configuration.schema.js`; the documented API is unchanged.

### Fixed

- CLI to print the original network error (`cause` chain) when a compile fails.

### Security

- Credentials in URL configuration fields (`source`, `homepage`, and the
  source lists) no longer appear in the compiled list, the logs, or error
  messages, including validation, conflict, and download errors. Free-text
  fields use a prose-aware parser, so a credential that is lexically identical
  to prose can still survive.
- Updated lodash to 4.17.21 to fix the ReDoS in `_.trim`
  (GHSA-29mw-wpgm-hmr9).
- The password in a filter URL no longer appears in
  `@adguard/filters-downloader` error messages. [#130]

## [2.1.1] - 2026-08-21

## [2.1.0] - 2026-04-16

### Added

- `ValidateAllowIpAndPublicSuffix` validation that keeps both IP address rules
  and rules matching whole public suffixes (e.g. `||185.149.120.173^`, `.org^`).
  [#126]

### Changed

`ValidateAllowIp` now normalizes incomplete IP rules to the safe format `||ip^`. [#127]
    - 4-octet IPs without proper separators (e.g. `1.2.3.4`, `1.2.3.4^`, `|1.2.3.4^`) are normalized to `||1.2.3.4^`
    - 3-octet subnet wildcards (e.g. `192.168.1.`, `192.168.1.*`) are allowed with `||` prefix
    - 3-octet patterns with `^` are rejected (e.g. `192.168.1^`, `||192.168.1^`)
    - 3-octet patterns without trailing dot/wildcard are rejected (e.g. `192.168.1`, `||192.168.1`)
    - 1-2 octet patterns are rejected (too wide, use regex instead)
    - Normalization (`ip-normalize.js`) is now purely a normalization step:
      it only rewrites valid patterns to canonical form and passes everything
      else through unchanged. Rejection of invalid patterns is the responsibility
      of the validator (`validate.js`), eliminating double-rejection.

### Fixed

- `ValidateAllowPublicSuffix` was letting through terminated ICANN TLDs
  (e.g. `xn--jlq61u9w7b`) because `tldts` v5.x had stale Public Suffix List data.
  Updated `tldts` from v5 to v7 which has the current PSL. [#128]
- Hardened `validHostname()` to reject hostnames that do not contain any
  alphanumeric character (e.g. `..`), covering a behavioral change in `tldts` v7.

[Unreleased]: https://github.com/AdguardTeam/HostlistCompiler/compare/v3.0.0...HEAD
[3.0.0]: https://github.com/AdguardTeam/HostlistCompiler/compare/v3.0.0-beta.0...v3.0.0
[3.0.0-beta.0]: https://github.com/AdguardTeam/HostlistCompiler/compare/v2.1.1...v3.0.0-beta.0
[2.1.1]: https://github.com/AdguardTeam/HostlistCompiler/compare/v2.1.0...v2.1.1
[2.1.0]: https://github.com/AdguardTeam/HostlistCompiler/compare/v2.0.0...v2.1.0
[#126]: https://github.com/AdguardTeam/HostlistCompiler/issues/126
[#127]: https://github.com/AdguardTeam/HostlistCompiler/issues/127
[#128]: https://github.com/AdguardTeam/HostlistCompiler/issues/128
[#130]: https://github.com/AdguardTeam/HostlistCompiler/issues/130

## [2.0.0] - 2026-04-02

### Added

- `ValidateAllowPublicSuffix` transformation option that allows rules matching
  whole public suffixes (e.g. `||hl.cn^`, `||org^`). [#124]

### Changed

- `Validate` now rejects rules matching whole public suffixes consistently
  across syntactic variants such as `||org^`, `||*.org^`, `.org^`, and `*.org^`.
  Use `ValidateAllowPublicSuffix` if you need to keep such rules.
- The compiler now warns when incompatible validation transformations are
  combined at runtime, and configuration validation rejects combining `Validate`,
  `ValidateAllowIp`, and `ValidateAllowPublicSuffix` in the same transformations list.

[2.0.0]: https://github.com/AdguardTeam/HostlistCompiler/compare/v1.0.39...v2.0.0
[#124]: https://github.com/AdguardTeam/HostlistCompiler/issues/124


## [1.0.39] - 2025-03-13

### Changed

- Updated [@adguard/filters-downloader] to 2.3.1. This version handles empty sources correctly. [#85]

[1.0.39]: https://github.com/AdguardTeam/HostlistCompiler/compare/v1.0.38...v1.0.39
[#85]: https://github.com/AdguardTeam/HostlistCompiler/issues/85

## [1.0.38] - 2025-03-06

### Changed

- Updated [@adguard/filters-downloader] to 2.3.0.

### Fixed

- Path determination issue. [#82]

[1.0.38]: https://github.com/AdguardTeam/HostlistCompiler/compare/v1.0.37...v1.0.38
[#82]: https://github.com/AdguardTeam/HostlistCompiler/issues/82

## [1.0.37] - 2025-02-28

### Added

- Resolving the `!#include` directive by using `@adguard/filters-downloader`. [#78]

[1.0.37]: https://github.com/AdguardTeam/HostlistCompiler/compare/v1.0.35...v1.0.37
[#78]: https://github.com/AdguardTeam/HostlistCompiler/issues/78

## [1.0.35] - 2025-02-07

### Added

- `ConvertToAscii` transformation option [#62]

[1.0.35]: https://github.com/AdguardTeam/HostlistCompiler/compare/v1.0.34...v1.0.35
[#62]: https://github.com/AdguardTeam/HostlistCompiler/issues/62

## [1.0.34] - 2025-01-10

### Removed

- Calculation of checksum for filters. [#76]

[1.0.34]: https://github.com/AdguardTeam/HostlistCompiler/compare/v1.0.33...v1.0.34

## [1.0.33] - 2024-12-27

### Fixed

- Bug with checksum calculation. Leave blank lines when counting. [#76]

[1.0.33]: https://github.com/AdguardTeam/HostlistCompiler/compare/v1.0.32...v1.0.33

## [1.0.32] - 2024-12-27

### Fixed

- Bug with checksum calculation. Additional line start. [#76]

[1.0.32]: https://github.com/AdguardTeam/HostlistCompiler/compare/v1.0.31...v1.0.32

## [1.0.31] - 2024-12-23

### Fixed

- Validation of TLD domains [#63]

### Added

- Calculation of checksum for filters and `! Checksum` string to the filter list meta [#76]

[1.0.31]: https://github.com/AdguardTeam/HostlistCompiler/compare/v1.0.29...v1.0.31
[#63]: https://github.com/AdguardTeam/HostlistCompiler/issues/63
[#76]: https://github.com/AdguardTeam/HostlistCompiler/issues/76

## [1.0.29] - 2024-09-26

### Added

- `$network` modifier removing during `RemoveModifiers` transformation [#72]

[1.0.29]: https://github.com/AdguardTeam/HostlistCompiler/compare/v1.0.28...v1.0.29
[#72]: https://github.com/AdguardTeam/FiltersCompiler/issues/72


## [1.0.28] - 2024-09-25

### Fix

- add `ValidateAllowIp` to validate configuration schema [#69]

[1.0.28]: https://github.com/AdguardTeam/HostlistCompiler/compare/v1.0.27...v1.0.28


## [1.0.27] - 2024-09-25

### Added

- `ValidateAllowIp` transformation option [#69]

[1.0.27]: https://github.com/AdguardTeam/HostlistCompiler/compare/v1.0.26...v1.0.27
[#69]: https://github.com/AdguardTeam/FiltersCompiler/issues/69

[@adguard/filters-downloader]: https://github.com/AdguardTeam/FiltersDownloader/blob/master/CHANGELOG.md
[#88]: https://github.com/AdguardTeam/HostlistCompiler/issues/88
[#129]: https://github.com/AdguardTeam/HostlistCompiler/issues/129
[#36]: https://github.com/AdguardTeam/HostlistCompiler/issues/36
[#132]: https://github.com/AdguardTeam/HostlistCompiler/issues/132
[#91]: https://github.com/AdguardTeam/HostlistCompiler/issues/91
[#131]: https://github.com/AdguardTeam/HostlistCompiler/issues/131
[#59]: https://github.com/AdguardTeam/HostlistCompiler/issues/59
