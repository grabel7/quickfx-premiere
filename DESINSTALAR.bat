@echo off
chcp 65001 >nul
setlocal

title Desinstalador - QuickFX para Adobe Premiere Pro

set "DEST=%APPDATA%\Adobe\CEP\extensions\QuickFXConsole"

echo.
if exist "%DEST%" (
    rmdir /s /q "%DEST%"
    echo [OK] QuickFX foi removido com sucesso de:
    echo      %DEST%
) else (
    echo [INFO] QuickFX nao estava instalado em:
    echo        %DEST%
)
echo.
pause
endlocal
