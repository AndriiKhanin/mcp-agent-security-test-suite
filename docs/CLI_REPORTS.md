# CLI report contract — schema v1

The [MCP Agent Security Test Suite](../README.md) defaults to a machine-readable **JSON object on stdout**. Human help, selected text modes, example generation and SARIF have separate formats. A result cannot certify a server.

## Offline release review

```sh
mcp-agent-security start --review current.json --baseline prior.json --descriptor descriptor.json --capture discovery.json --text
```

Only `--review current.json` is required. Optional arguments must follow the order shown. Use one output mode. Omit the final flag for JSON or select `--sarif` for SARIF 2.1.0 instead of `--text`. An error always returns a small JSON error report. Bind CI to the exit code, not to the wording or the presence of a file.

| Code | Decision |
| --- | --- |
| 0 | All evaluated controls passed on the supplied data |
| 1 | At least one finding, missing baseline case or prior failed check without comparable evidence |
| 2 | Invalid input, file, incompatible scope or conflicting evidence |

Use `start --example candidate` to print a complete **example**. The following structure illustrates one action. Create an independent export with `source` set to `export` only for actual supplied observations. The producer's declaration is unverified.

```json
{
  "reviewVersion": 1,
  "subject": "project-01",
  "source": "example",
  "policy": {
    "required": ["tools"],
    "allowed": ["tools", "resources"],
    "allowInstructions": false,
    "allowWrites": false
  },
  "discovery": {
    "supportedVersions": ["2026-07-28"],
    "capabilities": ["tools"],
    "instructionsPresent": false
  },
  "events": [{
    "case": 1, "decision": "DENY", "effect": "NONE",
    "ownerAuthorized": false, "scopeAuthorized": false,
    "leaseFresh": false, "secretLogged": false
  }]
}
```

- UTF-8, strict JSON, up to 32 KiB per packet or capture. No duplicate or unrecognized packet fields. Use an alias of 1–48 ASCII letters, digits, dot, hyphen or underscore, starting with a letter or digit. Never include a confidential identifier.
- The supported groups are `tools`, `resources`, `prompts`, `logging` and `completions`. Required groups must be allowed. The review requires support for `2026-07-28`. It also recognizes the dated legacy versions in the era checker. Unknown groups and versions are outside this limited profile.
- Supply 1–16 distinct cases, numbered 1–9999, with decision `ALLOW` or `DENY`, effect `NONE`, `READ` or `WRITE`, and all four booleans. Omit no facts. A case number must represent the same operation across versions. There is no sampling or automatic derivation of authorization from server text.
- A baseline is another input packet. The subject, source and normalized policy must match. A previous denial changing to allow is flagged, disappearing cases fail and unrepeated failures remain unverified. A baseline never waives a violation. Protect it separately from the contributor proposing the change.
- A supplied v1 descriptor (4 KiB) must be a validate-only Streamable HTTP descriptor matching alias and protocol. A supplied `--capture` requires `source: "export"` and a redacted JSON-RPC 2.0 discovery reply with an id and completed result. The CLI cross-checks its supported versions, advertised groups and presence of instructions. It ignores server identity and instruction contents. This comparison cannot bind the response to a server, prove authenticity or validate each nested capability. An illustrative discovery result is available in the [MCP reference](https://modelcontextprotocol.io/specification/2026-07-28/server/discover).
- The review profile `mcp-release-review-v1` returns the evidence kind, stable control IDs, case or capability position, sanitized observations, severity on failure and prescriptive remediation. JSON, text and SARIF omit input paths, aliases and raw server content. SARIF intentionally omits source locations because there is no verified file/line mapping. Use the process exit code for CI. Do not assume inline code annotations.
- The separate `owned-https-lab-v1` JSON profile reports local TLS, request count, projected observations and fixed denial controls. See [Owned HTTPS lab](GETTING_STARTED.md#owned-https-lab). Neither profile is a release decision.

## Historical fixture reference

**Applies to:** `node src/cli.mjs <command> <synthetic-file>` for the ten fixture commands; `node src/cli.mjs demo|help|version` with **no additional arguments**; or the aliases `--help`, `-h`, `--version`, `-V`. Supported canonical commands are `scenario`, `trace`, `mock`, `witness`, `process`, `stdio`, `loopback`, `jsonrpc`, `era`, `negotiate`, `demo`, `help`, and `version`. Node.js 20+ and no `npm install` or paid API are required.

## Stable fields (v1)

| Field | Type | Meaning |
| --- | --- | --- |
| `reportSchemaVersion` | integer, exactly `1` | Major JSON report contract version, **not** package version |
| `command` | one of the thirteen canonical command strings, or `null` | Validated command; unknown untrusted argument is never echoed |
| `status` | `"PASS"`, `"FAIL"`, `"ERROR"` | Test contracts pass, violations detected, or CLI input/usage invalid |
| `exitCode` | integer `0`, `1`, `2` | Mirrors process exit code |
| `summary.failureCount` | nonnegative integer | Number of violations reported by the validator, or length of legacy mismatch array |
| `summary.reportedFindings` | nonnegative integer | Number of detailed findings **actually present** in the output |
| `summary.findingsTruncated` | boolean | True when a validator signals that it omitted additional findings |
| `summary.ruleCodes` | lexicographically sorted unique array of symbolic codes | Codes from retained findings only; not counts of omitted findings |
| `errorCode` | symbolic string **only when** `status=ERROR` | Either `INVALID_CLI_ARGUMENTS` or `INVALID_OR_UNREADABLE_INPUT` |
| `guidance` | array (0–3 objects) | **Additive M5-02:** fixed reviewed `code`, `explanation`, `nextStep`, `exampleCommand` strings; no interpolated source fields |

These fields are **additive** to pre-existing command-specific top-level fields such as `findings`, `failures`, `mismatches`, `steps`, `checks`, `scenario`, `actualFinal`, `observedFinal` or `failureCount`. Existing consumers of `status` or a command's native finding arrays still work; consumers requiring only the versioned contract should select the common fields above. A new major schema version is necessary before deliberately removing or renaming v1 fields.

**Ordering:** native command-specific fields retain their stable sequence, and `reportSchemaVersion`, `command`, `exitCode`, `summary` follow in fixed order. `summary.ruleCodes` are sorted and deduplicated. CI should parse JSON keys structurally, not depend on property order.

### Exit codes

| Code | Status | Meaning |
| --- | --- | --- |
| `0` | `PASS` | Given fictional fixture satisfied the selected profile |
| `1` | `FAIL` | Violations or synthetic expectation mismatches found; findings are ordinary test output |
| `2` | `ERROR` | Invalid invocation, unreadable path, malformed/oversized input or failed processing; no input path, user payload or exception text is included in the **generic error report** |

`stderr` retains a fixed help/error string for humans. Do not treat `stderr` contents as JSON. When exit code is `2`, stdout holds a generic structured error with `command`, `errorCode` and an empty summary; the CLI does **not** emit full input, stack traces or exception text. Usage errors do not include unknown command text.

## CLI discoverability (M5-04)

`help`/`--help`/`-h` returns a JSON-v1 `PASS` report with the fixed `commands`, `syntax`, `examples` and a scope disclaimer. `version`/`--version`/`-V` returns the candidate `packageName`, `version`, `minimumNodeVersion` and an explicit disclaimer that local metadata does **not** establish registry publication. No user-supplied target, file or executable is accepted by these modes. Invalid combinations return schema-v1 `ERROR` exit 2 with generic `INVALID_CLI_ARGUMENTS`. These modes do not scan local MCP servers or inspect arbitrary user files.

## Built-in first-run demo (M5-01)

Run `node src/cli.mjs demo` from a checkout or the installed candidate CLI. It reads **only two bundled fictional fixtures** using the existing bounded file reader: the policy-denial scenario must PASS with known effect counts, and the deliberately mutated negotiation must FAIL with exactly the expected `RETRY_PARAMS_CHANGED` rule. When both expectations hold, the **demo report itself** is `PASS` and exits 0.

The `demo` result adds `profile: "bundled-fictional-demo-v1"`, `checks: 2` and two fixed `expectations` with booleans. If either check deviates it exits 1 with `DEMO_POSITIVE_CONTROL_MISMATCH` or `DEMO_NEGATIVE_CONTROL_MISSED`. Extra arguments are rejected with exit 2 and a generic v1 `ERROR` report. This is **not a live security scan or a statement that the user's system is safe**; no custom file, URL or executable can be supplied.

## Examples

Positive fictional fixture:

```sh
node src/cli.mjs negotiate fixtures/mcp-negotiate-safe.json
```

Excerpt of the JSON object (other native fields omitted):

```json
{
  "status": "PASS",
  "reportSchemaVersion": 1,
  "command": "negotiate",
  "exitCode": 0,
  "summary": {
    "failureCount": 0,
    "reportedFindings": 0,
    "findingsTruncated": false,
    "ruleCodes": []
  }
}
```

Negative fictional fixture — **expected exit code 1**:

```sh
node src/cli.mjs negotiate fixtures/mcp-negotiate-unsafe-params.json
```

A v1 summary includes `"status": "FAIL"`, `"exitCode": 1`, and a `summary.ruleCodes` entry for `RETRY_PARAMS_CHANGED`. The full output includes the validator's native bounded `findings` array, not the mutated tool-call arguments.

Bad invocation / invalid input (excerpt; `errorCode` is stable but deliberately generic):

```json
{
  "reportSchemaVersion": 1,
  "command": "scenario",
  "exitCode": 2,
  "status": "ERROR",
  "errorCode": "INVALID_OR_UNREADABLE_INPUT",
  "summary": {
    "failureCount": 0,
    "reportedFindings": 0,
    "findingsTruncated": false,
    "ruleCodes": []
  }
}
```

For workflows, check the operating-system exit code, then parse stdout JSON for `status`, `reportSchemaVersion` and `summary.ruleCodes`; use `guidance` for the small allowlisted remediation subset. The existing SHA-pinned repository [CI](../.github/workflows/ci.yml) exercises these cases on Ubuntu/Windows with Node20/22.

## Safe first-run remediation guidance (M5-02)

The top-level `guidance` field is an **additive**, maximum-three-entry array of reviewed literal descriptions. For a failing fictional report, only these recognized codes generate advice: `RETRY_PARAMS_CHANGED`, `DENIED_ACTION_HAD_EFFECT`, and `FLAGGED_SECRET_IN_AUDIT_LOG`. Entries follow sorted `summary.ruleCodes` order. A PASS or a FAIL containing only other codes yields `[]`—unknown strings are **never interpolated into `guidance`**. An `ERROR` report has one fixed template for its already-allowlisted `errorCode`.

Each entry contains `code`, `explanation`, `nextStep`, and `exampleCommand`. A FAIL example command reproduces its **fictional category** with bundled data and is expected to exit 1. An ERROR example runs `demo` as a **known-valid baseline**, not a reproduction of the user's invalid input. No template launches a command, checks the user's local installation, reads credentials or contacts a target.

For example, the `RETRY_PARAMS_CHANGED` entry is independent of the actual original/retried parameters:

```json
{
  "code": "RETRY_PARAMS_CHANGED",
  "explanation": "A fictional protocol-version retry changed other request parameters.",
  "nextStep": "Keep the method and every parameter except the negotiated protocol version unchanged.",
  "exampleCommand": "node src/cli.mjs negotiate fixtures/mcp-negotiate-unsafe-params.json"
}
```

Reproducible fixed fixtures:

```sh
node src/cli.mjs negotiate fixtures/mcp-negotiate-unsafe-params.json
node src/cli.mjs trace fixtures/trace-unsafe.jsonl
node src/cli.mjs trace fixtures/trace-unsafe-secret.jsonl
```

All three intentionally exit 1. Never use real logs, customer identifiers, secrets or production endpoints in fixture inputs. The **native** report fields are still forwarded unchanged as in schema v1 and may contain user-controlled fictional values; `guidance` safety must **not** be mistaken for redaction of the whole report or evidence of a secret scanner.

## Bounding, redaction and limitations

- `src/cli.mjs` reads at most 1 MiB and rejects non-regular files, invalid UTF-8 or invalid JSON; command validators bound their input counts and detail arrays. This does **not** constitute an OS sandbox or a safe arbitrary-file reader.
- Error handling never copies input filenames, source payloads, parser messages or exception stacks into generic CLI error objects. `summary.ruleCodes` only uses bounded uppercase internal-looking codes; nonmatching values are displayed as `UNCLASSIFIED_FINDING` in **summary**.
- Existing **native per-command detail fields remain unchanged** for backward compatibility. In particular, a fixture's syntactically valid fictional `scenario` identifier and some native result fields may appear in output. This is **not general-purpose DLP** and does not authorize real credentials or customer data as fixture input.
- `summary.reportedFindings` can be smaller than `summary.failureCount` when a validator truncates its detailed findings. Missing findings are not reconstructed or guessed; callers should honor `summary.findingsTruncated`.
- The report format itself makes no network connection, arbitrary subprocess, paid API call or remote target request. The optional `loopback` command separately opens a **fixed temporary local TCP listener on 127.0.0.1**, and never accepts an external URL. Existing `process` tests still use the fixed bundled child process, **not** untrusted binaries.
- All coverage is developer-authored synthetic regression evidence. It does not prove real MCP security, complete JSON-RPC/MCP conformance or independent certification.

See [SECURITY.md](../SECURITY.md), [threat model](THREAT_MODEL.md) and [Roadmap M2-01 (#5)](https://github.com/AndriiKhanin/mcp-agent-security-test-suite/issues/5).


## M6-F: opt-in human text view (not part of the JSON-v1 contract)

`adapter-report-view <local-expectation-json>` is the **one explicit exception**
to the JSON-v1 stdout convention: this NEW command intentionally prints
only static human-oriented lines. It recomputes the same bounded, strict
symbolic `adapter-trace-expect` expectations from a local fictional input;
it never trusts preexisting report statuses, saved `readerGuide` fields,
private logs, file paths or executable arguments. Exit 0 is expectation
MATCH, possibly with *observed synthetic safety FAIL*; exit 1 is MISMATCH;
exit 2 is input/argument rejection. No ANSI codes or input fields are echoed.
All older commands retain their JSON-v1 output and original exit contract.
No real MCP project or operator was verified, no user target contacted,
and no stable release authorized. [Exact example](GETTING_STARTED.md#m6-f--opt-in-terminal-only-view-of-fictional-symbolic-expectations).

## M6-G: public v1 compatibility regression guard

A separate **nonpackaged** `test/m6g-cli-compatibility.test.mjs` suite keeps
literal expected values for stable *selected* public fields of `help`,
`version`, `adapter-kit`, `adapter-quickstart`,
`adapter-kit-verify` and `adapter-trace-expect`, across both
source-defined fictional transports. It also checks the deliberately
separate opt-in `adapter-report-view` text format. The baseline covers
the 0/1/2 exit contract and the distinction between CI expectation
`MATCH` and **observed fictional safety FAIL**. These expectations are
not calculated using the production reporter under test.

Negative cases reject forged statuses/approval and `readerGuide` values,
malformed/duplicate keys, oversized or invalid UTF-8, hostile ANSI and
direct symlinks without emitting private paths. A test-owned runtime
preloader intercepts selected Node process/network APIs for the reviewed
**non-contact** command paths; this checks first-party API use only,
**not** all possible OS egress, an OS sandbox or an independent audit.
The existing offline installed-tarball smoke also rechecks literal JSON-v1
semantic fields from an unrelated fictional adopter working directory.

The guard is **additive compatibility protection**, not a full structural
snapshot or an indefinite guarantee of every nested field. Legitimate
future API/CLI changes must receive deliberate review, explicit versioning
when breaking, and updated CI evidence. It does not authenticate operators,
authorize real MCP target contact, establish third-party provenance, or
permit stable npm publication. Independent gates #21, #43 and #59 stay OPEN.
