@echo off
rem ---------------------------------------------------------------------
rem  DocsViewer - uninstall.
rem  Removes the copied extension from the per-user CEP extensions folder
rem  (both the current DocsViewer folder and the pre-rename CepWebBrowser
rem  folder, if present). PlayerDebugMode registry values are left
rem  untouched (other personal extensions may rely on them) - see
rem  docs\INSTALL.md for manual removal.
rem ---------------------------------------------------------------------
setlocal

set "CEPDIR=%APPDATA%\Adobe\CEP\extensions\DocsViewer"
set "LEGACYDIR=%APPDATA%\Adobe\CEP\extensions\CepWebBrowser"

echo.
echo  DocsViewer uninstall
echo  --------------------
echo  Target : %CEPDIR%
echo.

set "REMOVED=0"
if exist "%CEPDIR%" (
    echo  Removing DocsViewer...
    rmdir /S /Q "%CEPDIR%" || goto :fail
    set "REMOVED=1"
)
if exist "%LEGACYDIR%" (
    echo  Removing pre-rename CepWebBrowser copy...
    rmdir /S /Q "%LEGACYDIR%" || goto :fail
    set "REMOVED=1"
)
if "%REMOVED%"=="0" (
    echo  Extension is not installed - nothing to remove.
) else (
    echo  Done. Restart Premiere Pro if it is running.
)

echo.
echo  Note: PlayerDebugMode registry values were left as-is.
echo  To remove manually: reg delete HKCU\Software\Adobe\CSXS.12 /v PlayerDebugMode /f
echo.
goto :end

:fail
echo.
echo  *** UNINSTALL FAILED - see messages above. ***
echo.
exit /b 1

:end
endlocal
pause
