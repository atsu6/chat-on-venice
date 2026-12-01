# Chat On Venice documentation

Write tasks on the Venice page; manage local access, history and recovery in Electron.
Start with the [English project overview](../README.md) or [日本語README](../README.ja.md).

## Use the Venice fork

| Guide | When to read it |
| --- | --- |
| [Getting started / はじめ方](venice-getting-started.md) | Source setup, extension installation, endpoint check and the first read-only task (日本語) |
| [Local permission controls](venice-local-access.md) | Review or revoke one run when the Web panel is unresponsive |
| [Updating this fork](venice-updates.md) | Update from source without applying the regular Chat On Steroids release |
| [Roadmap](venice-progress.md) | Completed capabilities, current work and device-deferred acceptance |
| [macOS integration evidence](venice-regression-20261201.md) | What was exercised locally, in packages and with real Venice |
| [Images and desktop observations](venice-image-input.md) | Read-only screen scope, separate PNG attachments and validation limits |
| [Transport status](venice-attestation-status.md) | Why the working UI route is separate from the held direct-transport proposal |

## Develop this fork

- [Design direction](../DESIGN.md): hierarchy, existing tokens and onboarding behavior.
- [Integration contract](venice-integration-plan.md): grants, run ownership, tool gateway and history.
- [Implementation findings](venice-findings.md): dated observations, failures and unresolved questions; not a beginner setup guide.
- [GitHub About draft](github-description.md): copy prepared locally; not a published settings change.
- [Architecture map](../AGENTS.md), [contributors](../CONTRIBUTORS.md) and [MIT license](../LICENSE).

The UI's quick-start screenshots come from the real renderer with synthetic data:

```sh
npm run verify:ui -- venice-workspace
```

Outputs land in `outputs/venice-workspace/`. After visually reviewing them, the English and Japanese guide captures are copied to `docs/images/venice-quick-start-{en,ja}.png`. Private screenshots, profiles and live-provider traces remain excluded.

## Original Chat On Steroids references

The inherited [setup reference](setup.md), [tool reference](tool-surface.md), [plugins guide](plugins.md), [changelog](../CHANGELOG.md) and [release notes](release-notes/) also describe the original ChatGPT product. They are retained as background, **not the setup instructions or a feature promise for this Venice fork**. Use the Venice guides above for the active path.

Earlier dated engineering material also lives in [archive/](archive/README.md).
