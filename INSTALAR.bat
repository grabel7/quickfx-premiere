@echo off
chcp 65001 >nul
setlocal

title Instalador - QuickFX para Adobe Premiere Pro

echo.
echo  ========================================================
echo       QuickFX Console - Instalador para Premiere Pro
echo  ========================================================
echo.

set "SRC=%~dp0"
set "DEST=%APPDATA%\Adobe\CEP\extensions\QuickFXConsole"

echo [1/2] Habilitando extensoes CEP no Registro do Windows...
for %%V in (9 10 11 12 13 14 15 16) do (
    reg add "HKCU\Software\Adobe\CSXS.%%V" /v PlayerDebugMode /t REG_SZ /d 1 /f >nul 2>&1
)
echo       OK - PlayerDebugMode ativado (CSXS 9 a 16).

echo [2/2] Copiando arquivos do plugin para o Premiere Pro...
if exist "%DEST%" (
    rmdir /s /q "%DEST%"
)
mkdir "%DEST%" >nul 2>&1

xcopy "%SRC%CSXS" "%DEST%\CSXS" /E /I /Y /Q >nul
xcopy "%SRC%css" "%DEST%\css" /E /I /Y /Q >nul
xcopy "%SRC%js" "%DEST%\js" /E /I /Y /Q >nul
xcopy "%SRC%jsx" "%DEST%\jsx" /E /I /Y /Q >nul
xcopy "%SRC%scripts" "%DEST%\scripts" /E /I /Y /Q >nul
copy /Y "%SRC%index.html" "%DEST%\" >nul
copy /Y "%SRC%bg.html" "%DEST%\" >nul
copy /Y "%SRC%settings.html" "%DEST%\" >nul
if exist "%SRC%.debug" copy /Y "%SRC%.debug" "%DEST%\" >nul

if not exist "%DEST%\CSXS\manifest.xml" (
    echo.
    echo [ERRO] Falha ao copiar os arquivos. Extraia o arquivo .zip antes de executar o instalador.
    echo.
    pause
    exit /b 1
)

echo       OK - Instalado em: %DEST%
echo.
echo  ========================================================
echo   Instalacao concluida com sucesso!
echo  ========================================================
echo.
echo   Como usar:
echo   1. Reinicie o Adobe Premiere Pro (se estiver aberto).
echo   2. O servico do QuickFX inicia automaticamente em segundo plano ao abrir/focar o Premiere
echo      (nao precisa ir em Janela ^> Extensoes).
echo   3. Pressione seu atalho (padrao: Alt + Espaco) dentro do Premiere para abrir/fechar.
echo   4. Para trocar o atalho: clique na engrenagem no console
echo      ou acesse Janela ^> Extensoes ^> QuickFX Settings.
echo.
pause
endlocal
