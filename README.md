# CUX Analytics for Google Tag Manager

Install the CUX web tracker through a custom tag template. Analyze visits,
recordings, heatmaps and user journeys with your existing CUX website project.

**Status: submitted for Community Template Gallery review on 2026-12-03; not yet listed.**
Use the [installation and consent guide](docs/INSTALLATION.md) for evaluation.
Follow [MAINTAINING.md](MAINTAINING.md) for release checks and production evaluation.

## Configure the tag

1. In a dedicated GTM **web** test container, open Templates > Tag Templates > New.
   Import `template.tpl` from the editor's menu and review the fields and permissions.
2. Create a tag using **CUX Analytics**.
3. Set **Project token** to the `id` value in the tracking code under
   CUX Project Settings > Data Collection. Paste the token, not the complete script.
4. **Track across subdomains** is enabled by default. Turn it off when each
   hostname should have a separate CUX identity. This does not join different
   registrable domains.
5. Select the pages eligible for collection. Use All Pages only when all pages
   are eligible. Let the CMP initialize consent before the tag runs.
6. Follow the consent setup below, use Preview and Tag Assistant, and confirm
   the intended visit and playable recording in the correct CUX test project.

The tag loads `https://dc.cux.io/analyzer.js?v=gtm-consent-a415b04c`. This fixed
cache key avoids reusing an older unversioned Analyzer that lacks the admission
hook. It does not make the CDN resource immutable. A successful GTM tag status means
the entry script loaded, or the execution was skipped while consent was denied.
It does not confirm admission, recording or receipt of data by CUX.

## Consent setup

- Initialize `analytics_storage` to **denied** through your CMP during Consent
  Initialization, before this tag is evaluated. Let the CMP update it to granted
  after the appropriate user choice. The template reads this state; it never sets it.
- The template uses a built-in `analytics_storage` check and a change listener.
  After the tag has run on an eligible page, a grant starts CUX; withdrawal calls
  the existing `_cux.disconnect(true)` teardown and discards queued commands.
  A subsequent grant loads Analyzer again. Existing Analyzer instance protection
  handles repeated tag executions.
- If you add GTM **Additional Consent Checks**, GTM may block the entire execution,
  including listener registration. In that setup, configure the CMP's grant event
  to trigger the tag as well, respecting the same page restrictions.
- **An unset consent type is treated as granted by GTM.** This template cannot
  infer the absence of a legally required user choice. Do not select an override
  that ignores consent, and test the actual CMP configuration.
- Withdrawal during a script download is checked by `_cuxSettings.canStart` at
  Analyzer evaluation time. This requires an SDK with the admission hook.
  An old cached Analyzer ignores this hook and is not qualified for this
  template. Already requested script bytes cannot be recalled.

The template's consent state does not establish a legal basis or configure
masking, excluded pages, retention or project collection settings. Review those
settings for the website before collecting real data.

## Migrate from Custom HTML

Use one installation method per page. In the same container version, disable the
old Custom HTML tag and add the template tag with the same project token, eligible
pages and intended cross-subdomain behavior. Remove direct/plugin installs through
the corresponding website change. Test the migration before publication.

If the old tag omitted `crossSubdomain`, it used hostname-local identities. Decide
whether to preserve that behavior by disabling the new checkbox. Enabling sharing
can change the identity scope; continuity across that transition is not guaranteed.
Conflicting existing project or cross-subdomain settings fail without replacement.

Installing CUX and enabling dataLayer Capture are separate tasks. This template
does not add custom events, user identification or arbitrary SDK URLs.

## Permissions and support

The sandbox may load only the fixed Analyzer URL, access the CUX bootstrap globals,
execute CUX's forced teardown, read `analytics_storage`, and log errors in GTM
debug mode. It stores consent subscription state in template-local storage; it
requests no direct page cookie, localStorage or dataLayer permissions.
The loaded SDK runs in the page and uses its ordinary project configuration and
network endpoints; the template permission list is not a sandbox around that SDK.

Report template issues in [GitHub Issues](https://github.com/cuxio/gtm-template/issues). Do not attach
production identifiers, cookies, tokens, recordings or visitor data. Include a
synthetic reproduction, GTM template version, CMP sequence and redacted errors.

## Development

No additional npm dependencies are required. From `extensions/cux-gtm-template/`
in the workspace, or the root of its standalone repository:

```sh
npm run build
npm run verify
```

The build produces `template.tpl` from `src/template.js`, fields, permissions,
the existing CUX marketing 48px brand icon and embedded GTM test scenarios.
Do not edit the generated file by hand. Local tests model GTM API contracts;
Google's actual compiler, editor import and Preview remain separate release checks.

To qualify against an existing production SDK build, from the same directory:

```sh
npm run test:sdk -- /absolute/path/to/services/sdk/web
```

An optional second argument selects frozen compiled assets instead of that
checkout's `dist/production`. To qualify those exact bytes in an isolated real
Chrome, from this package directory:

```sh
npm run test:sdk:browser -- /absolute/sdk/root /absolute/frozen/assets /absolute/public/baseline /absolute/Chrome /absolute/browser-test/node_modules
```

The baseline and frozen directories must contain their original `manifest.json`
and matching assets. Browser dependencies are the existing `puppeteer-core` and
`ws` from `services/websites/marketing-v2/node_modules`; none are added to this
package. The runner uses a temporary browser profile, loopback HTTP/WS receivers
and local DNS mappings for `.com.pl` identity checks. It holds actual Analyzer
responses across consent changes, verifies teardown/regrant, duplicate loads,
real recorder masking and a public-Analyzer negative control. This local contract
qualification complements the real Google sandbox and Preview checks.

To prepare a standalone repository directory, from the same directory:

```sh
npm run export -- /absolute/path/to/new-directory
```

The destination must not exist. Export copies repository files without creating a
remote, accepting terms or publishing. `metadata.yaml` records the actual template commit at the standalone repository
root; add a new version only after committing its reviewed template.

The template integration is licensed under Apache 2.0. Loading the CUX service or
SDK does not change their separate terms or licenses.

## References

- [Google submission requirements](https://developers.google.com/tag-platform/tag-manager/templates/gallery)
- [Google template APIs](https://developers.google.com/tag-platform/tag-manager/templates/api)
- [Google template permissions](https://developers.google.com/tag-platform/tag-manager/templates/permissions)
- [CUX current Custom HTML installation guide](https://cux.io/knowledge-base/install-cux-snippet-with-google-tag-manager/)
