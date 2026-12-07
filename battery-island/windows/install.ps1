# Builds the Windows island into %LOCALAPPDATA%\Island, registers the Claude Code hooks and turns coding mode on.
# Needs the .NET 8 SDK and Python. Run again after changing the source.
$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$repo = Resolve-Path "$here\..\.."
$dir = Join-Path $env:LOCALAPPDATA 'Island'
$bling = Join-Path $env:USERPROFILE 'bling'

# Build outside OneDrive so bin/obj never sync or get committed.
$src = Join-Path $dir 'src'
New-Item -ItemType Directory -Force $src, "$dir\fonts", $bling | Out-Null
Copy-Item "$here\*.cs", "$here\*.csproj", "$here\app.manifest" $src -Force

Get-Process Island -ErrorAction SilentlyContinue | Stop-Process -Force
Start-Sleep -Milliseconds 500
dotnet publish "$src\Island.csproj" -c Release -o $dir --nologo -v quiet
if ($LASTEXITCODE -ne 0) { throw 'build failed' }
Copy-Item "$repo\claude-usage\vscode\media\openai.svg" $dir -Force

# Rounded font standing in for SF Rounded (open licence, from Google Fonts).
foreach ($w in 'Medium', 'Bold') {
    $file = "$dir\fonts\MPLUSRounded1c-$w.ttf"
    if (-not (Test-Path $file)) {
        try { Invoke-WebRequest "https://raw.githubusercontent.com/google/fonts/main/ofl/mplusrounded1c/MPLUSRounded1c-$w.ttf" -OutFile $file -UseBasicParsing }
        catch { Write-Host "Font download failed, using Segoe UI: $($_.Exception.Message)" }
    }
}

python "$repo\bling\install.py"
foreach ($flag in 'enabled', 'coding') {
    $p = Join-Path $bling $flag
    if (-not (Test-Path $p)) { New-Item -ItemType File $p | Out-Null }
}

# Start now. At logon too, so it is there before VS Code opens.
$startup = [Environment]::GetFolderPath('Startup')
$shell = New-Object -ComObject WScript.Shell
foreach ($mode in 'coding', 'watch') {
    $link = $shell.CreateShortcut("$startup\Island $mode.lnk")
    $link.TargetPath = "$dir\Island.exe"; $link.Arguments = $mode; $link.Save()
}
Start-Process "$dir\Island.exe" coding
Write-Host "Installed: $dir\Island.exe. Reload each VS Code window once (Developer: Reload Window)."
