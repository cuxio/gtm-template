# Install CUX Analytics with Google Tag Manager

Use this template to install the CUX web tracker in a GTM web container. It uses
your existing CUX website project to collect visits, recordings and heatmaps.
The template is a Gallery candidate and is not yet listed in the Community
Template Gallery. Use the manual import below for evaluation.

## Before you start

You need a CUX website project, a GTM web container installed on the website,
and access to edit its tags and templates. Mobile and server containers are
not supported. Test with synthetic data before enabling collection for visitors.

Check for an existing CUX install in Custom HTML, the page source or a plugin.
Use one installation method per page. Review the project's masking, excluded
pages, traffic exclusions and collection settings.

If collection requires consent, configure your CMP before adding the tag.
This template reads Google's `analytics_storage` state; it does not display a
consent banner, choose a legal basis or write consent preferences.

## Import and configure

1. Download [`template.tpl`](../template.tpl) from the reviewed repository version.
2. In your GTM **web** workspace, open **Templates → Tag Templates → New**.
   Choose **Import** in the editor menu, select the file and review its permissions.
   Save it as **CUX Analytics**.
3. Open **Tags → New → Tag Configuration → CUX Analytics**.
4. Open CUX **Project Settings → Data Collection** and find the tracking code's
   `id` value. Paste only that value into **Project token**, without script tags.
5. **Track across subdomains** is enabled by default. Keep it enabled to share
   CUX identity across sibling subdomains of one registrable domain. Disable it
   when each hostname needs separate identity. Different registrable domains
   are not joined by this option.
6. Choose a trigger for eligible pages. Use **All Pages** only if every page is
   eligible for collection. Your CMP must initialize consent before the tag runs.
7. Save the tag and use **Preview**. Saving does not publish the container.

The tag loads the fixed URL
`https://dc.cux.io/analyzer.js?v=gtm-consent-a415b04c`. The query separates its
cache entry from earlier unversioned scripts; CDN bytes can still change.
Arbitrary SDK URLs and project-independent settings are not configurable.

## Connect your CMP

Configure the CMP's GTM integration to set `analytics_storage` to **denied** on
**Consent Initialization**, before CUX runs, and update it after the visitor's
choice. Follow the CMP provider's instructions for its consent template and
Google's [consent APIs](https://developers.google.com/tag-platform/tag-manager/templates/consent-apis).
Do not treat this tracker tag as a CMP.

| Consent event | CUX behavior |
| --- | --- |
| Denied when the tag runs | Registers the consent listener; does not inject Analyzer or create CUX bootstrap globals |
| Granted on an eligible page | Loads Analyzer and lets the CUX service admit recording |
| Withdrawn while Analyzer downloads | Rechecks the current choice when Analyzer executes and prevents startup |
| Withdrawn during recording | Forces SDK teardown, clears its identity state and discards queued commands |
| Granted again in the same document | Loads Analyzer again and starts a new recording when admitted |

**GTM treats an unset consent type as granted.** Configure an explicit denied
default when collection must wait for a visitor choice. A delayed or missing
CMP initialization cannot be inferred by this template.

The template already checks `analytics_storage` internally. GTM **Additional
Consent Checks** can block the whole tag, including listener registration. If
you enable them, the CMP's grant event must trigger the tag again on eligible
pages; an initial blocked execution alone cannot register the listener.

Do not configure an override that ignores consent. Test the actual CMP's initial
state, grant, withdrawal and regrant. A programmatic consent test does not qualify
the CMP interface or its ordering on your website.

## Preview and verify a recording

1. Start GTM **Preview** and connect Tag Assistant to a test page.
2. With initial consent denied, confirm there is no CUX Analyzer load or CUX
   analytics connection. Grant consent through the actual CMP and check the
   exact Analyzer URL, Collector load and recording connection.
3. Make a short journey with synthetic data: scroll, click and visit another
   page. On an SPA, check that virtual navigation keeps one active Analyzer.
4. Withdraw consent while downloading and while recording. Confirm collection
   stops, then grant again and verify it can restart.
5. In CUX **Visits**, locate that test in the same project and time range. Open
   it, play the recording, and check its pages, interactions and masking.
6. For a multi-subdomain site, test navigation between its actual sibling hosts
   with sharing enabled and hostname isolation with sharing disabled.

A successful tag status can mean the script loaded **or** the denied execution
was skipped successfully. It does not prove service admission, stored data or a
playable recording. Check requests and actual playback separately.

Site CSP, privacy extensions or traffic exclusions can prevent Preview or
recording. Inspect the blocked request and use a test environment with the
appropriate policy. Google's Preview debug resources can have different URLs
from the ordinary GTM bootstrap. Follow your site's security review process;
changing the template does not change site CSP.

Only publish the GTM container after these checks pass and your team approves
the reviewed workspace changes. Publishing this GitHub repository does not
publish or modify any GTM container.

## Migrate from Custom HTML

Keep the same project token, eligible pages and intended identity scope. In one
reviewed container change, replace the existing Custom HTML tag with this
template tag, or disable the old tag while adding the new one. Remove any direct
or plugin install through the corresponding website change. Preview before
publishing, so two installation methods do not overlap.

An old snippet without `crossSubdomain` uses hostname-local identity. To preserve
that scope, turn **Track across subdomains** off. Enabling sharing can change
existing identity; continuity across that migration is not guaranteed. Conflicting
project or cross-subdomain settings fail without replacing the existing install.

## Troubleshooting and support

| Symptom | Check |
| --- | --- |
| Tag succeeds but no recording | Consent state, script/connection failures, project token, service admission and traffic exclusions |
| Consent grant does not start CUX | CMP update ordering and whether Additional Consent Checks prevented listener registration; add the CMP grant trigger if needed |
| Different-settings error | Remove conflicting direct/plugin/Custom HTML installation and select the intended identity scope |
| Repeated initialization | Use one installation method; avoid retriggering on every SPA navigation |
| Missing or unmasked recording content | Project masking/exclusion settings and actual replay, not only the fired-tag indicator |

This template does not enable dataLayer Capture, custom events or user
identification. Configure those CUX features separately when required.

For reproducible template defects, open a [GitHub issue](https://github.com/cuxio/gtm-template/issues).
Include browser, template commit, CMP version and a synthetic reproduction.
Do not attach tokens, cookies, private visitor data or real visitor recordings.
For account/project support use [CUX support](https://support.cux.io/).

The template code is Apache-2.0 licensed. The loaded CUX SDK and service retain
their separate licenses and terms.
