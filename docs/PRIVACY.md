# Privacy — Docs Viewer

Docs Viewer is a local CEP panel. It has no backend, no analytics, no
telemetry and no account system.

## Network activity

For each opened document, the panel itself performs at most two
**unauthenticated GET** requests via Premiere's embedded Node runtime
(`cep_node`). No cookies are attached and no credentials are involved —
link-shared public documents only.

| Request | When | Purpose | Caps |
|---|---|---|---|
| `GET https://docs.google.com/<type>/d/<id>/preview` | every open | read `<title>` for the document bar and the start page | 256 KB, 8 s, ≤ 3 redirects |
| `GET https://docs.google.com/document/d/<id>/export?format=html` | reading view only (documents; on by default) | re-render the text in the panel's own stylesheet | 4 MB, 15 s, ≤ 3 redirects |

Rendering the document in Google's `/preview` is a **normal browser request**
from the embedded Chromium, the same as opening the preview in a browser.
Google may apply its own logging/tracking to that request; the panel does not
add anything to it.

Nothing else is fetched. There is no update check, no crash report, no
usage ping.

Redirects are followed only while they stay on `docs.google.com`. Google's
sign-in redirect — the response to a document that is **not** link-shared —
is never followed: the panel detects it and shows a notice instead.

## Local state inventory

All user state lives in the extension's CEP `localStorage` profile
(per-user, on disk) and never leaves the machine:

| Key | Content |
|---|---|
| `docsviewer.docs` | recent document entries: `{id, type, title, url, pinned, openedAt}`; unpinned capped at 10 |
| `docsviewer.lastDoc` | id of the document to resume on panel open |
| `docsviewer.zoom` | last preview zoom factor |
| `docsviewer.appearance` | reading-view settings `{reader, theme, fontSize, lineHeight, font}` |

## What is *not* collected

- No personal data, no Adobe ID, no Google account
- No document *contents* stored by the panel (the reading view is a
  transient snapshot in memory / the frame)
- No IP addresses, fingerprints or identifiers beyond what Google already
  sees from a normal preview request
- No third-party analytics or error-reporting SDKs

## Removing state

The list of documents is local to the machine. Removing the extension
(`scripts\uninstall.ps1`) leaves that storage in place; panel state is not
synced anywhere. Clear the extension's site data in the same profile, or
simply leave it — a reinstall reuses it.

## ZXP packaging

`scripts/build-zxp.ps1` creates a **self-signed** certificate locally
(`%TEMP%\dv-signing.p12`). The default certificate password is a build
convenience documented in `docs/INSTALL.md` and is not a secret in the
security sense — it protects a personal self-signed cert, not user data.
Override it with `-CertPassword` if you prefer. The certificate and
ZXPSignCmd are not committed to this repository.
