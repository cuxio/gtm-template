# Maintain the CUX GTM template

The CUX organization maintains this repository and its Issues. The template is
a Gallery candidate; publishing source does not submit it to Google or publish
a GTM container. Keep those actions and approvals separate.

## Validate a change

From this repository root, using Node 20 or newer:

```sh
npm run build
npm run verify
```

No npm dependencies are required for these checks. Edit `src/template.js`, fields
and permissions in `scripts/build.mjs`, then regenerate `template.tpl`. Keep the
fixed Analyzer URL identical in source, exact permission and harness assertion.
Each dotted global needs its own permission. Do not broaden endpoints or add
arbitrary SDK URL input.

Local contract tests do not establish Google compatibility. Import into a GTM
web draft, run Google's embedded Tests and use Preview on an owned website.
Check actual CMP ordering, denied/granted/withdrawn/regranted behavior, pending
downloads, SPA continuity, identity scope, masking and stored playable recording.
Test repeated firing through Analyzer's existing instance guard. Verify current
public SDK bytes; the CDN resource can change independently of this repository.

Optional SDK qualification scripts accept a separately available SDK checkout
and frozen assets. They do not include private SDK code in this repository.
`test:sdk` uses that checkout's existing JSDOM dependency. The optional Chrome
runner needs existing `puppeteer-core` and `ws` dependencies and owned loopback
fixtures. See each script's usage; it must not send synthetic test traffic to
customer projects.

## Gallery Terms and final export

An authorized organization representative must read and accept the current
[Gallery Terms](https://developers.google.com/tag-platform/tag-manager/templates/gallery-tos)
in Google's Template Editor. No script in this repository accepts them. The
candidate intentionally has no acceptance block until that step occurs.

After authorized acceptance, export the template from the editor. Copy only its
`___TERMS_OF_SERVICE___` section body verbatim into `src/gallery-terms.txt`.
Run the build and compare the resulting section with the approved editor export.
The generator preserves that optional body; do not invent, prefill or replace
its text with a claim of acceptance. Re-import the final file and repeat Google
checks before submission. Commit the body with the final template.

## Repository and version metadata

Keep `template.tpl`, `metadata.yaml` and the unmodified Apache-2.0 license text at
repository root on `main`; the copyright owner is CUX Research Sp. z o. o.
Keep one template per repository. `metadata.documentation` points to the public
[installation guide](docs/INSTALLATION.md). Keep Issues enabled and ensure the
assigned maintainer receives review and issue notifications.

After committing the exact reviewed root template, from this repository root:

```sh
npm run version:gallery -- FULL_40_CHARACTER_TEMPLATE_COMMIT_SHA Initial release.
```

The script validates that the commit contains the exact current template. Review
and commit `metadata.yaml` separately: its SHA identifies the template commit,
not the metadata commit. Preserve older versions in reverse chronological order.
A candidate metadata entry is not evidence that Terms were accepted or Google
approved the version. After final Terms/export changes, add the new actual SHA.

When authorized to submit, verify public files, documentation, Issues, publisher
metadata, icon and version SHA against Google's
[requirements](https://developers.google.com/tag-platform/tag-manager/templates/gallery).
Submit the repository URL through the Gallery using an account with repository
access. Record submission/review/approval separately. After listing, import from
the public Gallery entry and repeat the recording check in a clean test container.

For updates, qualify the exact change, commit it, then add its SHA and useful
change notes. Users choose whether to adopt Gallery template updates. For a
regression, prepare a corrective version from the last known-good source;
container rollback and SDK rollback follow their separate reviewed workflows.
