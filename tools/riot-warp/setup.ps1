# Valorant / Riot on PLDT: install Cloudflare WARP, keep Riot game servers off the tunnel.
# Running this accepts Cloudflare WARP's terms of service. See README.md.
# Usage: powershell -ExecutionPolicy Bypass -File setup.ps1

$warp = "$env:ProgramFiles\Cloudflare\Cloudflare WARP\warp-cli.exe"

if (-not (Test-Path $warp)) {
    Write-Host 'Installing Cloudflare WARP (click Yes if Windows asks)...'
    winget install --id Cloudflare.Warp -e --silent --accept-source-agreements --accept-package-agreements
    Start-Sleep 8
}
if (-not (Test-Path $warp)) { Write-Host 'Install failed. Get it from https://1.1.1.1 then run this again.'; exit 1 }

# Registration goes through Cloudflare too, so on a bad line it can take several tries.
$registered = $false
for ($i = 1; $i -le 25 -and -not $registered; $i++) {
    $out = (& $warp --accept-tos registration new 2>&1) -join ' '
    if ($out -match 'Success|Old registration') { $registered = $true }
    else { Write-Host "Registering, try $i..."; Start-Sleep 3 }
}
if (-not $registered) { Write-Host "Could not register: $out"; exit 1 }

# Riot's own network (AS6507, pulled 2026-12-07). Match traffic stays on the normal line.
$ranges = '43.229.64.0/22','45.7.36.0/22','45.250.208.0/22','103.219.128.0/22','103.240.224.0/22',
          '104.160.128.0/19','138.0.12.0/22','151.106.246.0/23','151.106.248.0/22','151.106.252.0/23',
          '151.106.254.0/24','162.249.72.0/21','185.40.64.0/22','192.64.168.0/21','192.207.0.0/24'
foreach ($r in $ranges) { & $warp tunnel ip add-range $r 2>&1 | Out-Null }

& $warp mode warp | Out-Null
& $warp connect | Out-Null
for ($i = 0; $i -lt 30; $i++) {
    Start-Sleep 2
    $status = (& $warp status) -join ' '
    if ($status -match 'Status update: Connected') { break }
}
if ($status -notmatch 'Status update: Connected') {
    & $warp disconnect | Out-Null
    Write-Host "WARP did not connect, turned it back off. $status"
    exit 1
}

Start-Sleep 3
$ok = 0
1..10 | ForEach-Object {
    curl.exe -s -o NUL -m 8 https://auth.riotgames.com/.well-known/openid-configuration
    if ($LASTEXITCODE -eq 0) { $ok++ }
}
Write-Host "Riot login server: $ok/10"
Write-Host 'Done. Fully exit the Riot Client and open it again.'
