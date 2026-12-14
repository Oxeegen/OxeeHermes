<#
.SYNOPSIS
  Oxee Hermes .msi: writes the administrator's Oxeegen region and key, and the optional web search
  keys and remote gateways, to the machine configuration.

.DESCRIPTION
  Run by the .msi (scripts/oxeegen-msi-project.mjs) as SYSTEM, after the files are installed,
  when msiexec gets OXEEGEN_API_KEY, BRAVE_SEARCH_API_KEY, FIRECRAWL_API_KEY or HERMES_GATEWAYS. Writes
  C:\ProgramData\Oxee Hermes\oxeegen.env, which the app reads at every start
  (electron/oxeegen-managed.ts):

    OXEEGEN_REGION=eu
    OXEEGEN_API_KEY=sk-...
    BRAVE_SEARCH_API_KEY=...
    FIRECRAWL_API_KEY=fc-...
    HERMES_GATEWAY_1=Name|https://gateway|token
    HERMES_GATEWAY_1_DESCRIPTION=What the agent does
    HERMES_GATEWAY_1_IMAGE=gateway-1.png
    OXEEGEN_ADMIN_USERNAME=admin
    OXEEGEN_ADMIN_PASSWORD_HASH=scrypt$16384$8$1$...$...

  Lines the administrator added by hand are kept. An Oxeegen key replaces the region and every
  Oxeegen key line, so a key of another region cannot outlive the new one; a web search key
  replaces its own line. A key not given leaves its line as it is. -Gateways
  "Name|https://gateway|token|image|description;Name|https://gateway" replaces every gateway line
  and image, and "none" removes them; a malformed one fails the install. The name is the gateway's
  and its agent's (the bot the app creates on it). Token, image and description are optional (no
  token: each user signs in): the image is a PNG or JPEG in base64, written next to the machine file
  as gateway-N.png / .jpg (new-oxeegen-mst.ps1 downloads and shrinks it); the description has no
  double quote, semicolon or vertical bar. The folder grants SYSTEM and
  Administrators full control and Users read only.

  -AdminPassword [-AdminUsername, default admin] opens the dashboard (port 9119) and the Webapp
  (port 9120) to the local network for administration (electron/oxeegen-managed.ts
  parseMachineAdminAccess): the file gets the
  password's scrypt hash, computed with the app's own Python (oxeegen-admin-hash.py), never the
  password, since every user can read it; and an inbound firewall rule "Oxee Hermes administration"
  opens both ports on domain and private networks. -AdminPassword none removes both.

  Prints nothing: the .msi logs what a custom action prints, and the key must never reach a log. With an Oxeegen key, a region other than eu / us
  fails the install.
#>
param(
  [Parameter(Mandatory = $true)][string]$Region,
  [string]$ApiKey = '',
  [string]$BraveKey = '',
  [string]$FirecrawlKey = '',
  [string]$Gateways = '',
  [string]$AdminUsername = '',
  [string]$AdminPassword = ''
)
$ErrorActionPreference = 'Stop'
$Region = $Region.Trim().ToLowerInvariant()
$ApiKey = $ApiKey.Trim()
$tools = [ordered]@{ BRAVE_SEARCH_API_KEY = $BraveKey.Trim(); FIRECRAWL_API_KEY = $FirecrawlKey.Trim() }
foreach ($name in @($tools.Keys)) { if (-not $tools[$name]) { $tools.Remove($name) } }
if ($ApiKey -and $Region -notin @('eu', 'us')) { [Console]::Error.WriteLine("OXEEGEN_REGION must be eu or us, not '$Region'"); exit 1 }
$Gateways = $Gateways.Trim()
$gatewayLines = @()
$gatewayImages = @{}
if ($Gateways -and $Gateways -ne 'none') {
  $n = 0
  foreach ($entry in @($Gateways -split ';' | ForEach-Object { $_.Trim() } | Where-Object { $_ })) {
    $n++
    $fields = @($entry -split '\|' | ForEach-Object { $_.Trim() })
    # The entry is not printed: it may carry a token.
    if ($fields.Count -lt 2 -or $fields.Count -gt 5 -or -not $fields[0] -or $fields[1] -notmatch '^https?://[^\s/]+') {
      [Console]::Error.WriteLine("HERMES_GATEWAYS: entry $n is not Name|https://gateway|token|image|description"); exit 1
    }
    $line = @($fields[0], $fields[1])
    if ($fields.Count -gt 2 -and $fields[2]) { $line += $fields[2] }
    $gatewayLines += "HERMES_GATEWAY_$n=$($line -join '|')"
    if ($fields.Count -gt 4 -and $fields[4]) { $gatewayLines += "HERMES_GATEWAY_${n}_DESCRIPTION=$($fields[4])" }
    if ($fields.Count -gt 3 -and $fields[3]) {
      try { $bytes = [Convert]::FromBase64String($fields[3]) } catch { $bytes = @() }
      $extension = if ($bytes.Count -gt 8 -and $bytes[0] -eq 0x89 -and $bytes[1] -eq 0x50 -and $bytes[2] -eq 0x4E -and $bytes[3] -eq 0x47) { 'png' }
                   elseif ($bytes.Count -gt 3 -and $bytes[0] -eq 0xFF -and $bytes[1] -eq 0xD8 -and $bytes[2] -eq 0xFF) { 'jpg' }
      if (-not $extension) { [Console]::Error.WriteLine("HERMES_GATEWAYS: the image of entry $n is not a PNG or JPEG in base64"); exit 1 }
      $gatewayImages["gateway-$n.$extension"] = $bytes
      $gatewayLines += "HERMES_GATEWAY_${n}_IMAGE=gateway-$n.$extension"
    }
  }
}
$AdminUsername = $AdminUsername.Trim()
if (-not $AdminUsername) { $AdminUsername = 'admin' }
$adminLines = @()
$adminPorts = @(9119, 9120)
$firewallRule = 'Oxee Hermes administration'
if ($AdminPassword -and $AdminPassword -ne 'none') {
  if ($AdminUsername -notmatch '^[\w.@-]{1,64}$') { [Console]::Error.WriteLine('OXEEGEN_ADMIN_USERNAME must be 1 to 64 letters, digits, ".", "@", "_" or "-"'); exit 1 }
  # The standalone interpreter, not the venv's launcher: it needs no environment around it.
  $python = Get-ChildItem -Path (Join-Path $PSScriptRoot 'agent-payload\tools\python-*\python.exe') -ErrorAction SilentlyContinue | Select-Object -First 1
  if (-not $python) { [Console]::Error.WriteLine('no Python in the app to hash OXEEGEN_ADMIN_PASSWORD'); exit 1 }
  # The password goes through the environment, never a command line or the output. The whole output is
  # collected before it is read: Select-Object -First on a live pipe kills a still running process (exit -1).
  $env:OXEEGEN_ADMIN_PASSWORD = $AdminPassword
  $output = @(& $python.FullName -I (Join-Path $PSScriptRoot 'oxeegen-admin-hash.py') 2>&1)
  $status = $LASTEXITCODE
  Remove-Item Env:OXEEGEN_ADMIN_PASSWORD
  $hash = $output | Where-Object { "$_" -match '^scrypt\$' } | Select-Object -First 1
  if ($status -or -not $hash) { [Console]::Error.WriteLine("hashing OXEEGEN_ADMIN_PASSWORD failed ($status): $(($output | Where-Object { "$_" -notmatch '^scrypt\$' }) -join ' ')"); exit 1 }
  $adminLines = @("OXEEGEN_ADMIN_USERNAME=$AdminUsername", "OXEEGEN_ADMIN_PASSWORD_HASH=$hash")
}
if ($AdminPassword) {
  # Rules replaced, so a reinstall does not stack copies.
  Remove-NetFirewallRule -DisplayName $firewallRule -ErrorAction SilentlyContinue
  if ($adminLines.Count) {
    New-NetFirewallRule -DisplayName $firewallRule -Direction Inbound -Action Allow -Protocol TCP -LocalPort $adminPorts -Profile Domain, Private | Out-Null
    # A rule naming the app's interpreters as well: without one, Windows asks the user to allow
    # Python when it first listens on the network, and a refusal adds a block rule that wins.
    # The standalone interpreter and the venv's launchers, named: -Include is ignored beside
    # -LiteralPath, which listed every file of the app (a rule each, the install never ending).
    $payload = Join-Path $PSScriptRoot 'agent-payload'
    Get-ChildItem -Path (Join-Path $payload 'tools\python-*\python*.exe'), (Join-Path $payload 'venv\Scripts\python*.exe') -ErrorAction SilentlyContinue | Where-Object { $_.Name -in 'python.exe', 'pythonw.exe' } | ForEach-Object {
      New-NetFirewallRule -DisplayName $firewallRule -Direction Inbound -Action Allow -Protocol TCP -LocalPort $adminPorts -Program $_.FullName -Profile Domain, Private | Out-Null
    }
  }
}
if (-not $ApiKey -and -not $tools.Count -and -not $Gateways -and -not $AdminPassword) { exit 0 }

$dir = Join-Path $env:ProgramData 'Oxee Hermes'
$file = Join-Path $dir 'oxeegen.env'
New-Item -ItemType Directory -Force -Path $dir | Out-Null
# By SID, so it works whatever the Windows language: SYSTEM, Administrators full, Users read.
# Set on the folder only, then the file is reset to inherit them (/T would strip a file of every rule).
& icacls.exe $dir /inheritance:r /grant:r '*S-1-5-18:(OI)(CI)F' '*S-1-5-32-544:(OI)(CI)F' '*S-1-5-32-545:(OI)(CI)RX' /Q | Out-Null
if ($LASTEXITCODE) { [Console]::Error.WriteLine("icacls failed ($LASTEXITCODE)"); exit 1 }
if (Test-Path $file) {
  & icacls.exe $file /reset /Q | Out-Null
  if ($LASTEXITCODE) { [Console]::Error.WriteLine("icacls /reset failed ($LASTEXITCODE)"); exit 1 }
}

$replaced = @($tools.Keys) + $(if ($ApiKey) { @('OXEEGEN_(REGION|API_KEY|[A-Z]+_API_KEY)') } else { @() }) + $(if ($Gateways) { @('HERMES_GATEWAY_\d+(_DESCRIPTION|_IMAGE)?') } else { @() }) + $(if ($AdminPassword) { @('OXEEGEN_ADMIN_[A-Z_]+') } else { @() })
$pattern = '^\s*(export\s+)?(' + ($replaced -join '|') + ')\s*='
$kept = @()
if (Test-Path $file) {
  $kept = @(Get-Content -LiteralPath $file -Encoding UTF8 | Where-Object { $_ -notmatch $pattern })
}
$lines = @($kept)
if ($ApiKey) { $lines += @("OXEEGEN_REGION=$Region", "OXEEGEN_API_KEY=$ApiKey") }
foreach ($name in $tools.Keys) { $lines += "$name=$($tools[$name])" }
$lines += $gatewayLines
$lines += $adminLines
if ($Gateways) {
  # The images of the gateways this install replaces go with their lines.
  Get-ChildItem -LiteralPath $dir -File | Where-Object { $_.Name -match '^gateway-\d+\.(png|jpg)$' } | Remove-Item -Force
  foreach ($name in $gatewayImages.Keys) { [IO.File]::WriteAllBytes((Join-Path $dir $name), [byte[]]$gatewayImages[$name]) }
}
$temp = "$file.tmp"
[IO.File]::WriteAllLines($temp, [string[]]$lines, (New-Object Text.UTF8Encoding($false)))
Move-Item -LiteralPath $temp -Destination $file -Force
exit 0
