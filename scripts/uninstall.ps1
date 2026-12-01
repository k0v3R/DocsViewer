# Uninstalls the Docs Viewer extension (Windows).
# Usage:  powershell -ExecutionPolicy Bypass -File scripts\uninstall.ps1

$ErrorActionPreference = 'Stop'

$appData = [Environment]::GetFolderPath('ApplicationData')
$cepRoot = Join-Path $appData 'Adobe\CEP\extensions'
$dst = Join-Path $cepRoot 'com.docsviewer'

# Pre-rename copies (older versions of this panel).
foreach ($legacy in @('CepWebBrowser', 'DocsViewer')) {
    $legacyDir = Join-Path $cepRoot $legacy
    if (Test-Path $legacyDir) {
        Remove-Item $legacyDir -Recurse -Force
        Write-Host "Pre-rename copy removed: $legacyDir"
    }
}

if (Test-Path $dst) {
    Remove-Item $dst -Recurse -Force
    Write-Host "Extension removed: $dst"
} else {
    Write-Host "Extension not installed: $dst"
}

Write-Host ""
Write-Host "Left to do:"
Write-Host "  - restart Premiere Pro so the extension unloads from memory;"
Write-Host "  - PlayerDebugMode in HKCU\Software\Adobe\CSXS.9..14 was NOT disabled -"
Write-Host "    it is shared by all unsigned extensions and may be needed by others;"
Write-Host "  - panel state (recents, zoom) lives in the CEP extension storage and is kept."
