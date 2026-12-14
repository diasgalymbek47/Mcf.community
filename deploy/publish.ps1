param(
    [ValidateSet("all", "prod", "dev")]
    [string]$Env = "all"
)

$ErrorActionPreference = "Stop"

$repoRoot = Split-Path -Parent $PSScriptRoot
$apiProject = Join-Path $repoRoot "src\backend\Mcf.Community\Api\Api.csproj"
$frontendDir = Join-Path $repoRoot "src\frontend"
$publishRoot = Join-Path $repoRoot "publish"
$configsRoot = Join-Path $repoRoot "deploy\configs"

$environments = if ($Env -eq "all") { @("prod", "dev") } else { @($Env) }

# 1. Build frontend once
Write-Host "=== Building Frontend (Vite production bundle) ===" -ForegroundColor Cyan
Push-Location $frontendDir
try {
    npm run build
    if ($LASTEXITCODE -ne 0) { throw "Frontend build failed." }
} finally {
    Pop-Location
}

$frontendDist = Join-Path $frontendDir "dist"

# 2. Publish backend once into a staging folder, then package per environment
$stagingBackend = Join-Path $publishRoot "_staging_backend"
if (Test-Path $stagingBackend) { Remove-Item $stagingBackend -Recurse -Force }

Write-Host "=== Publishing Backend (Release) ===" -ForegroundColor Cyan
dotnet publish $apiProject -c Release -o $stagingBackend --no-restore
if ($LASTEXITCODE -ne 0) { throw "Backend publish failed." }

# Remove legacy un-split folders if present
foreach ($legacy in @("backend", "frontend")) {
    $legacyPath = Join-Path $publishRoot $legacy
    if (Test-Path $legacyPath) { Remove-Item $legacyPath -Recurse -Force }
}

foreach ($targetEnv in $environments) {
    Write-Host "=== Packaging environment: $targetEnv ===" -ForegroundColor Green

    $envRoot = Join-Path $publishRoot $targetEnv
    $outBackend = Join-Path $envRoot "backend"
    $outFrontend = Join-Path $envRoot "frontend"

    if (Test-Path $envRoot) { Remove-Item $envRoot -Recurse -Force }
    New-Item -ItemType Directory -Path $outBackend -Force | Out-Null
    New-Item -ItemType Directory -Path $outFrontend -Force | Out-Null

    Copy-Item -Path (Join-Path $stagingBackend "*") -Destination $outBackend -Recurse -Force
    Copy-Item -Path (Join-Path $frontendDist "*") -Destination $outFrontend -Recurse -Force

    # Apply environment-specific configs
    $envConfigDir = Join-Path $configsRoot $targetEnv
    Copy-Item -Path (Join-Path $envConfigDir "backend-settings.json") -Destination (Join-Path $outBackend "backend-settings.json") -Force
    Copy-Item -Path (Join-Path $envConfigDir "config.json") -Destination (Join-Path $outFrontend "config.json") -Force

    Write-Host "  Backend  -> $outBackend"
    Write-Host "  Frontend -> $outFrontend"
}

Remove-Item $stagingBackend -Recurse -Force
Write-Host "=== Done! ===" -ForegroundColor Cyan
