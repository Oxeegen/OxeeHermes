<#
.SYNOPSIS
  Oxee Hermes: builds the .mst transform that gives the .msi a client's Oxeegen region and key,
  and optionally its web search keys (Brave, Firecrawl) and remote gateways (bots).

.DESCRIPTION
  GPO software installation passes no msiexec properties: the region and key reach the .msi
  through a transform declared in the package's Modifications tab. This writes a .mst that sets
  OXEEGEN_REGION and OXEEGEN_API_KEY in the Property table, one file per client:

    .\new-oxeegen-mst.ps1 -Msi .\OxeeHermesBundled-1.0.7-x64.msi -Region eu -Out .\client-a.mst
    .\new-oxeegen-mst.ps1 -Msi .\OxeeHermesBundled-1.0.7-x64.msi -Region eu -Out .\client-a.mst -Brave -Firecrawl
    .\new-oxeegen-mst.ps1 -Msi .\OxeeHermesBundled-1.0.7-x64.msi -Region eu -Out .\client-a.mst -Gateway @{
      Name = 'Support client'; Url = 'https://support.client.com'
      Image = 'https://www.client.com/logo-support.png'; Description = 'Answers the support questions'
    }, @{ Name = 'Compta'; Url = 'https://compta.client.com' }
    .\new-oxeegen-mst.ps1 -Msi .\OxeeHermesBundled-1.0.7-x64.msi -Region eu -Out .\client-a.mst -AdminPassword

  Each key is asked for, masked (right-click to paste: Ctrl+V can corrupt a masked prompt), so it
  stays out of the shell history. -Brave and -Firecrawl add the BRAVE_SEARCH_API_KEY and
  FIRECRAWL_API_KEY properties. -ApiKey, -BraveKey and -FirecrawlKey take them on the command
  line for scripted runs. -Gateway adds remote gateways (HERMES_GATEWAYS), one hashtable each:
    Name         the gateway's name and its agent's: the app gives it to the gateway's own agent
    Url          https://...
    Image        optional: the bot's image (PNG, JPEG, GIF or BMP), an http(s) URL or a file on
                 this computer (absolute, or relative to the current folder), read now and shrunk
                 to a square avatar that travels in the transform
    Description  optional: the bot's description
    Token        optional: the session token, otherwise asked for, masked (empty: each user signs in)
  -AdminPassword opens each computer's web app to the local network on port 9119 for
  administration (OXEEGEN_ADMIN_PASSWORD): the password is asked for twice, masked, and typing
  none removes that access. -AdminUsername sets its username (admin by default);
  -AdminPasswordText takes the password on the command line for scripted runs. The installer
  stores only the password's hash on the computer; the .mst holds it in clear, like the keys.
  'Name|URL' is short for @{ Name = 'Name'; Url = 'URL' }. The images travel through the custom
  action's command line: about 30,000 characters in all, a few gateways with an image each.

  The transform carries no product or version check: the same .mst applies to the next .msi
  versions. The key is in clear inside the .mst: restrict the share to the client's computers.
  The installer still hides it in every msiexec log.
#>
param(
  [Parameter(Mandatory)] [string] $Msi,
  [Parameter(Mandatory)] [ValidateSet('eu', 'us')] [string] $Region,
  [Parameter(Mandatory)] [string] $Out,
  [string] $ApiKey,
  [switch] $Brave,
  [string] $BraveKey,
  [switch] $Firecrawl,
  [string] $FirecrawlKey,
  [object[]] $Gateway,
  [switch] $AdminPassword,
  [string] $AdminPasswordText,
  [string] $AdminUsername
)
$ErrorActionPreference = 'Stop'
# The installer hands HERMES_GATEWAYS to its custom action on a command line (32,767 characters).
$GatewaysBudget = 30000
$ImageBudget = 9000

function Read-Key([string] $value, [string] $label) {
  if (-not $value) {
    $secure = Read-Host "$label for this client (right-click to paste)" -AsSecureString
    $value = [Net.NetworkCredential]::new('', $secure).Password
  }
  $value = $value.Trim()
  # The custom action passes the key between double quotes on a command line.
  if (-not $value -or $value -match '[\s"]') { throw "The $label is empty or holds a space or a double quote." }
  $value
}
$keys = [ordered]@{ OXEEGEN_API_KEY = Read-Key $ApiKey 'Oxeegen API key' }
if ($Brave -or $BraveKey) { $keys.BRAVE_SEARCH_API_KEY = Read-Key $BraveKey 'Brave Search API key' }
if ($Firecrawl -or $FirecrawlKey) { $keys.FIRECRAWL_API_KEY = Read-Key $FirecrawlKey 'Firecrawl API key' }
if ($AdminPassword -or $AdminPasswordText) {
  $password = $AdminPasswordText
  if (-not $password) {
    $first = Read-Host 'Administration password for these computers, or none (right-click to paste)' -AsSecureString
    $password = [Net.NetworkCredential]::new('', $first).Password
    if ($password -ne 'none') {
      $again = Read-Host 'The same password again' -AsSecureString
      if ($password -ne [Net.NetworkCredential]::new('', $again).Password) { throw 'The two passwords differ.' }
    }
  }
  # The custom action passes the password between double quotes on a command line.
  if (-not $password -or $password.Contains('"')) { throw 'The administration password is empty or holds a double quote.' }
  $keys.OXEEGEN_ADMIN_PASSWORD = $password
  if ($AdminUsername) {
    if ($AdminUsername -notmatch '^[\w.@-]{1,64}$') { throw 'The administration username must be 1 to 64 letters, digits, ".", "@", "_" or "-".' }
    $keys.OXEEGEN_ADMIN_USERNAME = $AdminUsername
  }
  $password = $null; $first = $null; $again = $null
}
function Convert-Avatar($source, [int] $edge, [string] $format) {
  # The centre square, as the app crops an uploaded avatar.
  $bitmap = New-Object Drawing.Bitmap $edge, $edge
  $graphics = [Drawing.Graphics]::FromImage($bitmap)
  try {
    $graphics.InterpolationMode = [Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $graphics.PixelOffsetMode = [Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    if ($format -ne 'png') { $graphics.Clear([Drawing.Color]::White) }
    $side = [Math]::Min($source.Width, $source.Height)
    $from = New-Object Drawing.Rectangle ([int](($source.Width - $side) / 2)), ([int](($source.Height - $side) / 2)), $side, $side
    $graphics.DrawImage($source, (New-Object Drawing.Rectangle 0, 0, $edge, $edge), $from, [Drawing.GraphicsUnit]::Pixel)
    $stream = New-Object IO.MemoryStream
    if ($format -eq 'png') { $bitmap.Save($stream, [Drawing.Imaging.ImageFormat]::Png) }
    else {
      $codec = [Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
      $quality = New-Object Drawing.Imaging.EncoderParameters 1
      $quality.Param[0] = New-Object Drawing.Imaging.EncoderParameter ([Drawing.Imaging.Encoder]::Quality), ([long]$format.Substring(4))
      $bitmap.Save($stream, $codec, $quality)
    }
    [Convert]::ToBase64String($stream.ToArray())
  } finally { $graphics.Dispose(); $bitmap.Dispose() }
}

function Get-AgentImage([string] $url, [string] $name) {
  Add-Type -AssemblyName System.Drawing
  $downloaded = $url -match '^https?://'
  if ($downloaded) {
    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
    $file = Join-Path $env:TEMP ("oxeegen-agent-{0}" -f [guid]::NewGuid())
  } else {
    # A file on this computer: absolute, or relative to the current folder.
    $file = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($url)
    if (-not (Test-Path -LiteralPath $file -PathType Leaf)) { throw "Gateway ${name}: no image at $file (Image is an http(s) URL or a file path)." }
  }
  try {
    if ($downloaded) { Invoke-WebRequest -Uri $url -OutFile $file -UseBasicParsing }
    try { $source = [Drawing.Image]::FromFile($file) } catch { throw "Gateway ${name}: $url is not a PNG, JPEG, GIF or BMP image." }
    try {
      # A logo stays a transparent PNG; a photo becomes a smaller JPEG, then a smaller square.
      foreach ($try in @(@(256, 'png'), @(256, 'jpeg85'), @(192, 'jpeg80'), @(128, 'jpeg80'), @(96, 'jpeg75'))) {
        $data = Convert-Avatar $source $try[0] $try[1]
        if ($data.Length -le $ImageBudget) {
          "Image of ${name}: $($try[0])x$($try[0]) $($try[1] -replace '\d', ''), $($data.Length) characters" | Write-Host
          return $data
        }
      }
    } finally { $source.Dispose() }
    throw "Gateway ${name}: the image stays too large even shrunk; use a simpler one."
  } finally { if ($downloaded) { Remove-Item $file -ErrorAction SilentlyContinue } }
}

if ($Gateway) {
  $entries = foreach ($spec in $Gateway) {
    if ($spec -is [string]) {
      $parts = @($spec -split '\|' | ForEach-Object { $_.Trim() })
      if ($parts.Count -ne 2) { throw "-Gateway expects @{ Name = ...; Url = ... } or 'Name|https://gateway'." }
      $spec = @{ Name = $parts[0]; Url = $parts[1] }
    }
    if ($spec -isnot [hashtable]) { throw "-Gateway expects @{ Name = ...; Url = ... } or 'Name|https://gateway'." }
    $name = "$($spec.Name)".Trim(); $url = "$($spec.Url)".Trim(); $description = "$($spec.Description)".Trim()
    if (-not $name -or $url -notmatch '^https?://[^\s/]+') { throw "-Gateway: each gateway needs a Name and an http(s) Url." }
    if (($name + $url + $description) -match '["|;\r\n]') { throw "Gateway ${name}: no double quote, vertical bar, semicolon or line break in Name, Url or Description." }
    if ($spec.ContainsKey('Token')) { $token = "$($spec.Token)".Trim() }
    else {
      $secure = Read-Host "Session token of $name (right-click to paste; empty: each user signs in)" -AsSecureString
      $token = [Net.NetworkCredential]::new('', $secure).Password.Trim()
    }
    if ($token -match '[\s"|;]') { throw "Gateway ${name}: the token holds a space, a double quote, a vertical bar or a semicolon." }
    $image = if ($spec.Image) { Get-AgentImage "$($spec.Image)".Trim() $name } else { '' }
    (@($name, $url, $token, $image, $description) -join '|').TrimEnd('|')
  }
  $keys.HERMES_GATEWAYS = @($entries) -join ';'
  if ($keys.HERMES_GATEWAYS.Length -gt $GatewaysBudget) {
    throw "The gateways take $($keys.HERMES_GATEWAYS.Length) characters, over ${GatewaysBudget}: fewer images, or simpler ones."
  }
}
$ApiKey = $null; $BraveKey = $null; $FirecrawlKey = $null; $AdminPasswordText = $null

$Msi = (Resolve-Path $Msi).Path
$Out = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Out)
$installer = New-Object -ComObject WindowsInstaller.Installer
# COM late binding through InvokeMember; PowerShell wraps values in PSObject, which COM refuses.
$open = { param([string] $path, [int] $mode) $installer.GetType().InvokeMember('OpenDatabase', 'InvokeMethod', $null, $installer, @($path, $mode)) }
$call = { param($obj, [string] $name, [object[]] $argv)
  $argv = [object[]]@($argv | ForEach-Object { if ($_ -is [psobject]) { $_.PSObject.BaseObject } else { $_ } })
  $obj.GetType().InvokeMember($name, 'InvokeMethod', $null, $obj, $argv) }

# The transform is the difference between the .msi and an edited copy; the .msi stays as it is.
$copy = Join-Path $env:TEMP ("oxeegen-mst-{0}.msi" -f [guid]::NewGuid())
Copy-Item $Msi $copy
try {
$reference = & $open $Msi 0
$edited = & $open $copy 1
$rows = New-Object System.Collections.Generic.List[string[]]
$rows.Add([string[]]@('OXEEGEN_REGION', $Region))
foreach ($name in $keys.Keys) { $rows.Add([string[]]@($name, $keys[$name])) }
foreach ($row in $rows) {
  $view = & $call $edited 'OpenView' @("SELECT ``Property``, ``Value`` FROM ``Property`` WHERE ``Property`` = '$($row[0])'")
  & $call $view 'Execute' @() | Out-Null
  $existing = & $call $view 'Fetch' @()
  & $call $view 'Close' @() | Out-Null
  $sql = if ($existing) { "UPDATE ``Property`` SET ``Value`` = ? WHERE ``Property`` = '$($row[0])'" }
         else { "INSERT INTO ``Property`` (``Property``, ``Value``) VALUES ('$($row[0])', ?)" }
  $record = $installer.GetType().InvokeMember('CreateRecord', 'InvokeMethod', $null, $installer, @(1))
  $record.GetType().InvokeMember('StringData', 'SetProperty', $null, $record, [object[]]@([int]1, [string]$row[1]))
  $view = & $call $edited 'OpenView' @($sql)
  & $call $view 'Execute' @($record) | Out-Null
  & $call $view 'Close' @() | Out-Null
}

if (Test-Path $Out) { Remove-Item $Out }
& $call $edited 'GenerateTransform' @($reference, $Out) | Out-Null
# Errors 0x3F: tolerate rows and tables that differ in a later .msi. Validation 0: no product,
# version or upgrade-code check, so the .mst follows the next versions.
& $call $edited 'CreateTransformSummaryInfo' @($reference, $Out, 0x3F, 0) | Out-Null
} finally {
  $keys = $null; $rows = $null
  $view = $null; $record = $null; $edited = $null; $reference = $null; [GC]::Collect(); [GC]::WaitForPendingFinalizers()
  Remove-Item $copy -ErrorAction SilentlyContinue
}

# Check: the .msi seen through the transform carries the region and the keys (shown masked).
$check = & $open $Msi 0
& $call $check 'ApplyTransform' @($Out, 0x3F) | Out-Null
$view = & $call $check 'OpenView' @("SELECT ``Property``, ``Value`` FROM ``Property`` WHERE ``Property`` = 'OXEEGEN_REGION' OR ``Property`` = 'OXEEGEN_API_KEY' OR ``Property`` = 'BRAVE_SEARCH_API_KEY' OR ``Property`` = 'FIRECRAWL_API_KEY' OR ``Property`` = 'HERMES_GATEWAYS' OR ``Property`` = 'OXEEGEN_ADMIN_PASSWORD' OR ``Property`` = 'OXEEGEN_ADMIN_USERNAME'")
& $call $view 'Execute' @() | Out-Null
while ($r = & $call $view 'Fetch' @()) {
  $name = $r.GetType().InvokeMember('StringData', 'GetProperty', $null, $r, @(1))
  $value = $r.GetType().InvokeMember('StringData', 'GetProperty', $null, $r, @(2))
  if ($name -eq 'HERMES_GATEWAYS') {
    $value = @($value -split ';' | ForEach-Object {
      $f = @($_ -split '\|') + @('', '', '')
      $token = if ($f[2]) { 'token {0}... ({1} characters)' -f $f[2].Substring(0, [Math]::Min(4, $f[2].Length)), $f[2].Length } else { 'sign-in' }
      $image = if ($f[3]) { 'image' } else { 'default avatar' }
      '{0}|{1} ({2}, {3}{4})' -f $f[0], $f[1], $token, $image, $(if ($f[4]) { ", description: $($f[4])" } else { '' })
    }) -join '; '
  } elseif ($name -eq 'OXEEGEN_ADMIN_PASSWORD') {
    # Never even the start of a password: only whether it removes the access, or its length.
    $value = if ($value -eq 'none') { 'none (access removed)' } else { 'set ({0} characters)' -f $value.Length }
  } elseif ($name -notin 'OXEEGEN_REGION', 'OXEEGEN_ADMIN_USERNAME') { $value = '{0}... ({1} characters)' -f $value.Substring(0, [Math]::Min(4, $value.Length)), $value.Length }
  "$name = $value"
}
"Transform written: $Out"
