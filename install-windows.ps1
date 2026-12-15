$ErrorActionPreference = "Stop"

$src = $PSScriptRoot
$dest = Join-Path $env:APPDATA "Adobe\CEP\extensions\QuickFXConsole"

Write-Host "[1/2] Habilitando extensoes CEP no Registro do Windows (CSXS 9 a 16)..."
foreach ($v in 9..16) {
    $regPath = "HKCU:\Software\Adobe\CSXS.$v"
    if (-not (Test-Path $regPath)) {
        New-Item -Path $regPath -Force | Out-Null
    }
    New-ItemProperty -Path $regPath -Name "PlayerDebugMode" -Value "1" -PropertyType String -Force | Out-Null
}
Write-Host "      OK - PlayerDebugMode ativado."

Write-Host "[2/2] Copiando arquivos do QuickFX para $dest ..."
if (Test-Path $dest) {
    Remove-Item -Path $dest -Recurse -Force
}
New-Item -ItemType Directory -Path $dest -Force | Out-Null

foreach ($dir in @("CSXS", "css", "js", "jsx", "scripts")) {
    Copy-Item -Path (Join-Path $src $dir) -Destination (Join-Path $dest $dir) -Recurse -Force
}
foreach ($file in @("index.html", "bg.html", "settings.html", ".debug")) {
    $full = Join-Path $src $file
    if (Test-Path $full) {
        Copy-Item -Path $full -Destination (Join-Path $dest $file) -Force
    }
}

if (-not (Test-Path (Join-Path $dest "CSXS\manifest.xml"))) {
    throw "Falha ao instalar QuickFX: manifest.xml nao encontrado em $dest"
}

Write-Host "      OK - QuickFX v2.0.3 instalado em: $dest"
Write-Host "Reinicie o Adobe Premiere Pro para aplicar."
