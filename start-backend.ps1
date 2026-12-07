$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$ServerDir = Join-Path $Root "server"

Set-Location $ServerDir
if (-not (Test-Path "node_modules")) {
    Write-Host "[UniPulse] 首次启动，正在安装后端依赖..." -ForegroundColor Cyan
    npm install
}

Write-Host "[UniPulse] 启动协作后端与共享交流频道服务 (端口 3001)..." -ForegroundColor Green
Write-Host "  • 本机浏览器/同学端预览: http://localhost:3001"
Write-Host "  • Android 模拟器连接地址: http://10.0.2.2:3001"
node index.js
