# Repository instructions

## PDA launcher versioning

Bump the PDA launcher version only when the installed userscript changes, including changes to its startup code, install metadata, or the code generated for the Cloudflare launcher. Keep the package and Cloudflare launcher versions in sync. The installed launcher, runtime, add-ons, and client diagnostics use Cloudflare distribution. GitHub serves as a source repository for the build.

For runtime-only and add-on changes, leave launcher version numbers unchanged. Run `node build.mjs --write` from `SLINK-PDA` to refresh the source manifest revision and publish through the normal distribution flow. The manifest revision identifies the new runtime for installed launchers.

## Known-good checkpoint requirements

Before modifying a previously stabilized feature or subsystem, consult `STABLE-CHECKPOINTS.md`.

When investigating a regression:

1. Identify the most recent relevant known-good checkpoint.
2. Review the historical working implementation.
3. Compare the current implementation against the checkpoint.
4. Review intermediate commits affecting the relevant functionality.
5. Identify changes that potentially introduced the regression.
6. Reproduce the regression where practical.
7. Implement targeted repairs while preserving unrelated improvements.
8. Add and execute regression tests.

For PDA storage investigations, run these comparisons in `Considious/Torn-Scripts` from the branch or commit under investigation:

```bash
git diff pda-storage-stable-2026-12-02 HEAD -- SLINK-PDA/
git log pda-storage-stable-2026-12-02..HEAD -- SLINK-PDA/
```

Use Git bisect where appropriate if a reliable regression test is available.
Avoid blanket reverts. Treat the checkpoint as a historical working reference and preserve later improvements that remain valid.

In regression reports, name the checkpoint, relevant differences, suspected commits, confirmed root cause when established, restored behavior, preserved improvements, tests added and run, and open issues. Review why earlier attempts failed before repeating a repair.

Use annotated tags named `<subsystem>-stable-YYYY-MM-DD` for a validated resolution to a recurring issue, a validated architectural improvement, sustained stability in a previously unreliable feature, a completed and verified migration, or an explicit owner request. Check the exact revision and deployment evidence before tagging a production checkpoint. Record validation limits and check how tag pushes interact with deployment automation. A passing build or test alone is insufficient.

Keep historical tags and documentation intact. Never move, overwrite, or force-push a stable tag, or rewrite history to create a checkpoint. Deleting a stable tag requires explicit authorization. Append newly discovered limitations, mark superseded checkpoints, and add a new dated checkpoint once an improvement is validated.

## Shared backlog

Read the [SLINK master backlog](https://github.com/Considious/SLINK-Browser-Extension/blob/main/docs/SLINK-BACKLOG.md) before starting work on a tracked feature. Inspect the relevant PDA and Extension source and tests. Preserve stable task IDs and update the canonical backlog with implementation evidence, separate live checks, and remaining tasks. Obtain project-owner review before major architectural changes.
