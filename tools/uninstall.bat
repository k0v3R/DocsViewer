@echo off
rem ---------------------------------------------------------------------
rem  CepWebBrowser - uninstall.
rem  Removes the copied extension from the per-user CEP extensions folder.
rem  PlayerDebugMode registry values are left untouched (other personal
rem  extensions may rely on them) - see docs\INSTALL.md for manual removal.
rem ---------------------------------------------------------------------
setlocal

set "CEPDIR=%APPDATA%\Adobe\CEP\extensions\CepWebBrowser"

echo.
echo  CepWebBrowser uninstall
echo  -----------------------
echo  Target : %CEPDIR%
echo.

if exist "%CEPDIR%" (
    echo  Removing extension files...
    rmdir /S /Q "%CEPDIR%" || goto :fail
    echo  Done. Restart Premiere Pro if it is running.
) else (
    echo  Extension is not installed - nothing to remove.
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
