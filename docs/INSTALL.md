# Installation & Packaging — DocsViewer

## 1. Requirements

- Windows 10/11
- Adobe Premiere Pro 2020 (14.4) or newer (CEP 10–12)
- For ZXP signing only: Adobe `ZXPSignCMD` (see §4)

## 2. Quick install (recommended for personal use)

Run from the repository root:

```bat
tools\install.bat
```

What it does:

1. Copies the extension (`CSXS/`, `index.html`, `css/`, `js/`, `.debug`) to
   `%APPDATA%\Adobe\CEP\extensions\DocsViewer`.
2. Sets `PlayerDebugMode = "1"` (string) under
   `HKEY_CURRENT_USER\Software\Adobe\CSXS.9` … `CSXS.12`, which allows
   unsigned extensions to load.

Then **restart Premiere Pro** and open the panel:
**Window → Extensions → DocsViewer**.

To re-install after pulling changes, just run the script again — it
overwrites. To remove the panel:

```bat
tools\uninstall.bat
```

(removes the copied folder; leaves `PlayerDebugMode` registry values alone
because other personal extensions may rely on them — manual removal shown in
§3.2).

## 3. Manual steps (reference)

### 3.1 Copy the extension

Any of these locations works; the per-user one needs no admin rights:

```
%APPDATA%\Adobe\CEP\extensions\DocsViewer\    (per-user, recommended)
C:\Program Files (x86)\Common Files\Adobe\CEP\extensions\DocsViewer\   (all users)
```

Copy `CSXS/`, `index.html`, `css/`, `js/`, `.debug` into that folder.

### 3.2 Enable debug mode (unsigned extensions)

`regedit` → for each version your Premiere uses:

```
HKEY_CURRENT_USER\Software\Adobe\CSXS.10   (PPRO 14.4 / 2020)
HKEY_CURRENT_USER\Software\Adobe\CSXS.11   (PPRO 15.x / 2021–22)
HKEY_CURRENT_USER\Software\Adobe\CSXS.12   (PPRO 23+ / current)
```

New → **String Value** → name `PlayerDebugMode`, value `1`.
macOS equivalent (for reference):
`defaults write com.adobe.CSXS.12 PlayerDebugMode 1`.

Which CSXS version matches your Premiere: check `%APPDATA%\Adobe\CEP\` logs
(`CEP*-PPRO.log`) or simply set all of them — it is harmless.

## 4. ZXP packaging (distribution without debug mode)

A `.zxp` is a signed ZIP that installs via the Extensions system, so target
machines do **not** need `PlayerDebugMode`.

### 4.1 One-time setup

1. Download `ZXPSignCmd` for Windows from
   [Adobe-CEP/CEP-Resources → ZXPSignCMD](https://github.com/Adobe-CEP/CEP-Resources/tree/master/ZXPSignCMD)
   — open the latest version folder (currently `4.1.103`) → `win64` →
   `ZXPSignCmd.exe` — and place it into `tools\`. (The binary is deliberately
   not committed; `.gitignore` excludes it.)
2. Create a self-signed certificate (personal use — fine for PPRO debug-free
   installs on your own machines):

```bat
tools\build-zxp.bat cert
```

This runs
`ZXPSignCmd.exe -selfSignedCert RU "Local" "k0v3R" "DocsViewer" <password> cert\docsviewer.p12`
— you will be prompted for the password. The certificate stays in `cert\`
(git-ignored). Adjust country/org/common-name inside the script if you like.

### 4.2 Build

```bat
tools\build-zxp.bat
```

Signs the extension into `dist\DocsViewer-<version>.zxp` (e.g.
`DocsViewer-0.1.0.zxp`):

```bat
ZXPSignCmd.exe -sign plugin\DocsViewer dist\DocsViewer-0.1.0.zxp cert\docsviewer.p12 <password> -tsa http://timestamp.digicert.com
```

The password is read from the script — edit it once, or pass it as the first
argument: `tools\build-zxp.bat <password>`.

### 4.3 Install the ZXP

Options on a target machine:
- **ExManCmd** (Adobe Extension Manager command line, bundled with CEP
  development): `ExManCmd.exe /install dist\DocsViewer-0.1.0.zxp`
- Any third-party ZXP installer (e.g. Anastasiy's Extension Manager)
- Manual: a `.zxp` is a ZIP — for personal debug installs §2 is simpler.

### 4.4 A note on trust

Self-signed certificates trigger an "unverified publisher" warning on other
people's machines. For public distribution you would buy a code-signing
certificate and re-run the same script — nothing else changes.

## 5. Troubleshooting

| Symptom | Fix |
|---|---|
| Panel not in Window → Extensions | Restart PPRO after install; check the folder was copied to the right `extensions\` dir; check `PlayerDebugMode` under the CSXS version your PPRO uses |
| Panel shows blank/white | Open `http://localhost:8088` in Chrome (`.debug` port) and check the console |
| Document area blank with "refused to connect" | The site blocks embedding (see SPEC §4) — use **Open in browser**; for Google Docs make sure the link is `/preview` (automatic) and the doc is link-shared |
| Panel looks wrong after theme change | Reopen the panel; theme is applied on load |

## 6. Debug mode

`PlayerDebugMode` does two things, both standard for CEP development:
allows **unsigned** extensions to load, and activates the `.debug` file so the
panel can be inspected from a desktop Chrome via `http://localhost:<port>`
(DevTools work on the panel exactly as on a normal page).
