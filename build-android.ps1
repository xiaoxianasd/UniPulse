$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path

$env:ANDROID_HOME = "F:\Android\AndroidSDK"
$env:ANDROID_SDK_ROOT = "F:\Android\AndroidSDK"
$env:JAVA_HOME = "F:\JDK"
$env:CORDOVA_ANDROID_GRADLE_DISTRIBUTION_URL = "file:///F:/Android/gradle/gradle-8.14.2-bin.zip"
$env:PATH = "F:\Android\gradle\gradle-8.14.2\bin;F:\Android\AndroidSDK\platform-tools;F:\JDK\bin;$env:PATH"

Write-Host "[1/3] 编译 Vue 3 前端静态资源..." -ForegroundColor Cyan
Set-Location (Join-Path $Root "frontend")
if (-not (Test-Path "node_modules")) { npm install }
npm run build

Write-Host "[2/3] 同步资源到 Cordova www/..." -ForegroundColor Cyan
$WwwDir = Join-Path $Root "cordova-app\www"
if (Test-Path $WwwDir) { Remove-Item "$WwwDir\*" -Recurse -Force }
Copy-Item (Join-Path $Root "frontend\dist\*") $WwwDir -Recurse -Force

Write-Host "[3/3] 执行 cordova build android..." -ForegroundColor Cyan
Set-Location (Join-Path $Root "cordova-app")
$GradleProps = Join-Path $Root "cordova-app\platforms\android\gradle.properties"
if ((Test-Path $GradleProps) -and -not ((Get-Content $GradleProps -Raw) -match "android\.overridePathCheck=true")) {
    Add-Content -Path $GradleProps -Value "`nandroid.overridePathCheck=true"
}
cordova build android --no-telemetry

$ApkPath = Join-Path $Root "cordova-app\platforms\android\app\build\outputs\apk\debug\app-debug.apk"
if (Test-Path $ApkPath) {
    Copy-Item $ApkPath (Join-Path $Root "UniPulse-debug.apk") -Force
    Write-Host "[SUCCESS] APK 已生成: $(Join-Path $Root 'UniPulse-debug.apk')" -ForegroundColor Green
}
