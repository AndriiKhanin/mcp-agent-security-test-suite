# MCP Review Desk

Review a proposed MCP configuration change against its previous evidence, assign follow-up and return a compact client report. This offline companion and the installed CLI run the same rules. No account, telemetry, browser extension, server or npm dependency is needed. The desk is a separate distribution and stays outside the 80-path npm candidate.

## Open the desk

From a clean source checkout on Node 20 or 22, choose new output names outside the checkout.

```sh
node desk/build.mjs ../review-desk.html > ../desk-receipt.json
node --test desk/desk.test.mjs
```

Open the HTML file locally in a modern browser. The desk starts in English regardless of browser locale. Select RU for Russian or EN to switch back. Keep the receipt with the file. The build hashes the exact inputs, normalizes source line endings for HTML and embeds Public Sans with its OFL license. A strict content security policy restricts script and style execution to the embedded content and blocks network connections. No script is fetched. The receipt is self-generated and requires an independent comparison for provenance.

## Complete a review

1. Switch between **Candidate** and **After fixes** to see a regression and a clean rerun. These are examples.
2. Select **New review**. Use an alias, select allowed and required capabilities and record only observations you already have permission to use. Check each boolean deliberately. Unknown evidence must not be presented as a negative. Supply one to sixteen actions. **Open files** accepts one review v1 JSON packet per project or a private workspace saved in this app. No raw captures, server URLs, logs, accounts or credentials belong here.
3. Use **Compare** to replace the baseline or evaluate a new packet. Keep the same alias, source and policy. Case numbers identify the same operation across versions. A missing case, a newly allowed denial, or an earlier failure that was not re-tested blocks a clean result. A policy change needs separate human review and a new baseline. A packet can be authored or altered by anyone. Store trusted baselines outside the producer's control.
4. Assign a team and track work. The workflow never changes a test outcome. Open **Portfolio** to aggregate up to twelve distinct aliases. Examples and your files are kept in separate groups.
5. Export the current review or portfolio. Print the client view to PDF and turn off browser headers and footers to avoid disclosing a local filename. Only include aliases or company names with permission. JSON and CSV reports omit aliases. **Current evidence** and **Save workspace** retain the alias, policy and actions. Treat those files as private. Save before closing. There is no background save.

**Discovery import.** In a new review, expand *Fill from a local discovery response* to project an existing redacted JSON response into the version, capability and instruction controls. Raw server text is discarded. Confirm the projected facts before continuing. For direct CLI verification against a separate export use `start --review current.json --capture discovery.json`.

## Request an implementation estimate

Select **Export → Plan team support**. A one-project pilot covers onboarding, a report and a retest. Managed reviews also cover follow-up and baseline maintenance. Inspect `scope.json` before sending it through your chosen provider's agreed channel. Its five fields are a format version, project and comparison counts, desired service and example or unverified classification. It contains no observations, contacts, aliases or findings. Keep the workspace private. No request is sent automatically.

## Use the same result in CI

Use the installed CLI for an individual packet, or the source companion for multiple projects. The following commands run in a POSIX shell.

```sh
node src/cli.mjs start --review current.json --baseline baseline.json --text
node desk/batch.mjs < workspace.json > report.json
node desk/batch.mjs --csv < workspace.json > controls.csv
```

PowerShell 7 accepts `Get-Content -Raw -Encoding utf8 workspace.json | node desk/batch.mjs`. Capture each exit code before the next command. Exit 0 means the supplied checks matched. Exit 1 means findings or missing follow-up. Exit 2 means invalid input. A red result is not suppressed by importing another red baseline. Workspace input is capped at 512 KiB with a 10-second stdin budget. The browser does not automatically invoke a CLI, talk to a server, certify a project or grant release permission.

See [the first-run reference](../docs/GETTING_STARTED.md) for packet construction and limits. [The commercial support model](../README.md#team-support) keeps the software open source. No independent review, beta acceptance or publication is implied.
