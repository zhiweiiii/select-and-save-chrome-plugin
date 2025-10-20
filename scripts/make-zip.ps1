# 用法: 在扩展根目录或任意位置运行（推荐在扩展根目录中运行）
# PS> .\scripts\make-zip.ps1

param(
    [string]$OutName = "selection-recorder.zip"
)

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
# 如果脚本位于 scripts/ 下，扩展根目录在上级
if (Test-Path (Join-Path $root "..\manifest.json")) {
    $extRoot = Resolve-Path (Join-Path $root "..")
} else {
    $extRoot = Resolve-Path $root
}

$dest = Join-Path $extRoot.Path "..\$OutName"
Write-Host "打包扩展（根目录: $($extRoot.Path)）到 $dest ..."

# 排除 scripts 目录、node_modules、.git
$items = Get-ChildItem -Path $extRoot.Path -Force | Where-Object {
    $_.Name -ne "node_modules" -and $_.Name -ne ".git" -and $_.Name -ne "scripts"
}

# Compress-Archive 要求传入路径数组
$paths = $items | ForEach-Object { $_.FullName }
Compress-Archive -Path $paths -DestinationPath $dest -Force

Write-Host "打包完成：$dest"