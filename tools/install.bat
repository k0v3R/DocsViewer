@echo off
rem ---------------------------------------------------------------------
rem  CepWebBrowser - debug install for Adobe Premiere Pro (Windows).
rem  Copies the extension into the per-user CEP extensions folder and
rem  enables PlayerDebugMode (required for unsigned extensions).
rem  See docs\INSTALL.md for details and manual steps.
rem ---------------------------------------------------------------------
setlocal

set "ROOT=%~dp0.."
set "CEPDIR=%APPDATA%\Adobe\CEP\extensions\CepWebBrowser"

echo.
echo  CepWebBrowser install
echo  ---------------------
echo  Source : %ROOT%
echo  Target : %CEPDIR%
echo.

echo  [1/2] Copying extension files...
if not exist "%APPDATA%\Adobe\CEP\extensions" mkdir "%APPDATA%\Adobe\CEP\extensions"

robocopy "%ROOT%\CSXS" "%CEPDIR%\CSXS" /MIR /NJH /NJS /NDL /NFL /NP >nul
if errorlevel 8 goto :fail
robocopy "%ROOT%\css"   "%CEPDIR%\css"   /MIR /NJH /NJS /NDL /NFL /NP >nul
if errorlevel 8 goto :fail
robocopy "%ROOT%\js"    "%CEPDIR%\js"    /MIR /NJH /NJS /NDL /NFL /NP >nul
if errorlevel 8 goto :fail
copy /Y "%ROOT%\index.html" "%CEPDIR%\" >nul || goto :fail
copy /Y "%ROOT%\.debug"     "%CEPDIR%\" >nul || goto :fail

echo  [2/2] Enabling PlayerDebugMode for unsigned extensions (CSXS 9-12)...
for %%V in (9 10 11 12) do (
    reg add "HKCU\Software\Adobe\CSXS.%%V" /v PlayerDebugMode /t REG_SZ /d 1 /f >nul
)

echo.
echo  Done. Restart Premiere Pro, then open:
echo      Window ^> Extensions ^> CepWebBrowser
echo.
echo  Remote debugging (with PPRO running): http://localhost:8088
echo.
goto :end

:fail
echo.
echo  *** INSTALL FAILED - see messages above. ***
echo.
exit /b 1

:end
endlocal
pause
