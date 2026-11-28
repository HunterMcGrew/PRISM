---
load: paths
paths:
  - ".prism/**"
  - "templates/install/**"
  - ".ai-skills/registry/**"
---

# Lazy Artifacts

A file comes into existence when content is written to it, not before. Personas never create an empty or header-only placeholder at install time or session start.

**Why:** a placeholder is a file every audit scans past, and it drifts from how the file would really be created, with a different header or format, by the time the first real write happens.

## When to apply

- **Persona state files** return `null` on absent and are created on the first write, written to `.tmp` and renamed when a reader may read them concurrently.
- **Archive files**, such as `.prism/archived/lessons-archive.md`, are created with their header on the first archive move.
- **Report directories** (`.prism/audits/`, `.prism/retros/`, `.prism/design/mocks/`) are created with the first report, never as an empty `mkdir`.
- **Install templates** under `templates/install/.prism/` never ship an empty or header-only file.

## Exception: schema-required structural stubs

A file whose absence breaks the system on first load stays, when what it holds is structure and not example data. `templates/install/.prism/architect/manifest.stub.json` is the standing case: it ships the default pattern-to-doc routing that fresh installs need before onboarding customizes it. A header, an empty array, or "this fills in when you do X" is not structure.

## Who runs this rule

Every persona that creates files in `.prism/`, and the review, which flags an install-template addition that ships empty as Minor.
