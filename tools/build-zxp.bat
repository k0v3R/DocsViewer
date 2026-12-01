@echo off
rem ---------------------------------------------------------------------
rem  DocsViewer - ZXP packaging with Adobe ZXPSignCmd.
rem
rem  Usage:
rem    build-zxp.bat cert [password]   - create self-signed cert\docsviewer.p12
rem    build-zxp.bat [password]        - build dist\DocsViewer-<ver>.zxp
rem
rem  One-time setup: download ZXPSignCmd.exe from
rem  https://github.com/Adobe-CEP/CEP-Resources/tree/master/ZXPSignCMD
rem  (latest version folder, win64 subfolder) and place it next to this
rem  script (it is git-ignored). See docs\INSTALL.md section 4.
rem ---------------------------------------------------------------------
setlocal

rem Keep in sync with ExtensionBundleVersion in CSXS\manifest.xml
set "VERSION=0.1.0"

set "ROOT=%~dp0.."
set "EXT=%ROOT%\plugin\DocsViewer"
set "SIGNER=%~dp0ZXPSignCmd.exe"
set "STAGE=%ROOT%\dist\package"
set "CERTDIR=%ROOT%\cert"
set "CERT=%CERTDIR%\docsviewer.p12"
set "OUT=%ROOT%\dist\DocsViewer-%VERSION%.zxp"
set "TSA=http://timestamp.digicert.com"

if not exist "%SIGNER%" (
    echo.
    echo  *** ZXPSignCmd.exe not found in tools\. ***
    echo  Download it from https://github.com/Adobe-CEP/CEP-Resources/tree/master/ZXPSignCMD
    echo  (latest version folder, win64 subfolder) and place it next to this
    echo  script, then run again.
    echo.
    exit /b 1
)

if /I "%~1"=="cert" (
    set "PWD=%~2"
) else (
    set "PWD=%~1"
)

if "%PWD%"=="" (
    echo.
    set /p PWD=Certificate password: 
)

if /I "%~1"=="cert" (
    echo.
    echo  Creating self-signed certificate: %CERT%
    if not exist "%CERTDIR%" mkdir "%CERTDIR%"
    "%SIGNER%" -selfSignedCert RU "Local" "k0v3R" "DocsViewer" "%PWD%" "%CERT%" || goto :fail
    echo.
    echo  Certificate created: %CERT%
    echo  Now run this script without the "cert" argument to build the ZXP.
    echo.
    goto :end
)

if not exist "%CERT%" (
    echo.
    echo  *** Certificate not found: %CERT% ***
    echo  Create it first with:  build-zxp.bat cert [password]
    echo.
    exit /b 1
)

echo.
echo  [1/2] Staging extension files...
if not exist "%ROOT%\dist" mkdir "%ROOT%\dist"
robocopy "%EXT%\CSXS" "%STAGE%\CSXS" /MIR /NJH /NJS /NDL /NFL /NP >nul
if errorlevel 8 goto :fail
robocopy "%EXT%\css"  "%STAGE%\css"  /MIR /NJH /NJS /NDL /NFL /NP >nul
if errorlevel 8 goto :fail
robocopy "%EXT%\js"   "%STAGE%\js"   /MIR /NJH /NJS /NDL /NFL /NP >nul
if errorlevel 8 goto :fail
copy /Y "%EXT%\index.html" "%STAGE%\" >nul || goto :fail
copy /Y "%EXT%\.debug"     "%STAGE%\" >nul || goto :fail

echo  [2/2] Signing %OUT% ...
"%SIGNER%" -sign "%STAGE%" "%OUT%" "%CERT%" "%PWD%" -tsa %TSA% || goto :fail

rmdir /S /Q "%STAGE%"

echo.
echo  Done: %OUT%
echo  Install on a target machine with ExManCmd /install, or any ZXP installer
echo  (see docs\INSTALL.md section 4.3).
echo.
goto :end

:fail
echo.
echo  *** BUILD FAILED - see messages above. ***
echo.
exit /b 1

:end
endlocal
