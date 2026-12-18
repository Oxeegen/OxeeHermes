<#
.SYNOPSIS
  Install, update and uninstall test of the Oxee Hermes setup.exe, on a clean Windows machine.

.DESCRIPTION
  Runs the way an end user's machine lives it, with the per-user ("only for me") install:
    1. installs the previous release (-PreviousSetup), as electron-updater would find it;
    2. updates it with the new setup (-NewSetup) using the arguments electron-updater passes
       (--updated --force-run /S, how a 0.8.2 app updates), then again without /S (how the app
       updates from now on: progress window, no question, closes and relaunches by itself);
       The previous gateway still runs during the first update, and one process alone during the
       second: both must be stopped, and the local gateway must then run the installed version.
       An update that finds payload files in use must leave an app that still starts;
    3. uninstalls it;
    4. with -DeltaPlan: reinstalls the previous release, prepares the delta while the app runs
       (the app's own code, apply-delta.mjs), swaps it in as the app quits
       (apps/desktop/scripts/oxeegen-delta-swap.ps1), checks the result and uninstalls again.
  After each step it checks what the user sees: the Apps & features version, the Start menu and
  Desktop shortcuts, the extracted payload (no agent-payload.tar left behind), the oxee-hermes
  command, and it prints how long each step took. Any failed check fails the script.

  Run it only on a disposable machine (CI runner): it installs into and removes the real
  per-user location.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File oxeegen\scripts\packaged\windows-install-test.ps1 `
    -PreviousSetup dist\previous\OxeeHermesBundled-Setup-0.8.2-x64.exe `
    -NewSetup dist\windows\OxeeHermesBundled-Setup-0.8.3-x64.exe -NewVersion 0.8.3
#>
param(
  [Parameter(Mandatory = $true)][string]$PreviousSetup,
  [Parameter(Mandatory = $true)][string]$NewSetup,
  [Parameter(Mandatory = $true)][string]$NewVersion,
  # The delta from the previous release (oxeegen/scripts/packaged/build-deltas.mjs); with it, the
  # test also reinstalls the previous release and updates it the delta way.
  [string]$DeltaPlan = '',
  [string]$DeltaPack = '',
  [int]$StepTimeoutMinutes = 30
)
$ErrorActionPreference = 'Stop'
$failures = New-Object System.Collections.Generic.List[string]
$timings = [ordered]@{}

$installDir = Join-Path $env:LOCALAPPDATA 'Programs\Oxee Hermes'
$startMenuLink = Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs\Oxee Hermes.lnk'
$desktopLink = Join-Path ([Environment]::GetFolderPath('Desktop')) 'Oxee Hermes.lnk'

function Check([string]$name, [bool]$ok, [string]$detail = '') {
  if ($ok) { Write-Host "PASS  $name" } else { Write-Host "FAIL  $name $detail"; $failures.Add("$name $detail") }
}

function Uninstall-Entry {
  Get-ChildItem 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall' -ErrorAction SilentlyContinue |
    ForEach-Object { Get-ItemProperty $_.PSPath } | Where-Object { $_.DisplayName -eq 'Oxee Hermes' } | Select-Object -First 1
}

$timingsLog = Join-Path $env:TEMP 'oxee-hermes-setup-timings.log'

# What the disk shows while a step runs, so a slow phase can be told from the others.
function Disk-State {
  $res = Join-Path $installDir 'resources'
  $sevenOut = [bool](Get-ChildItem $env:TEMP -Directory -Filter 'ns*.tmp' -ErrorAction SilentlyContinue |
    Where-Object { Test-Path (Join-Path $_.FullName '7z-out') })
  "app.asar=$([int](Test-Path "$res\app.asar")) payload=$([int](Test-Path "$res\agent-payload\manifest.json")) payload.tar=$([int](Test-Path "$res\agent-payload.tar")) 7z-out=$([int]$sevenOut)"
}

# Waits for the process, printing each change of Disk-State with the elapsed seconds. Returns
# $true when it exited within the timeout.
function Wait-Watching($process, [Diagnostics.Stopwatch]$watch, [int]$timeoutMinutes) {
  $last = ''
  while (-not $process.HasExited -and $watch.Elapsed.TotalMinutes -lt $timeoutMinutes) {
    $state = Disk-State
    if ($state -ne $last) { Write-Host ("      {0,5:N0} s  {1}" -f $watch.Elapsed.TotalSeconds, $state); $last = $state }
    Start-Sleep -Milliseconds 500
  }
  return $process.HasExited
}

# The installer's own phase marks (packaging/oxeegen-installer.nsh), as seconds between phases.
function Show-InstallerMarks([string]$name) {
  if (-not (Test-Path $timingsLog)) { Write-Host "      (no installer phase marks)"; return }
  $marks = Get-Content $timingsLog | Where-Object { $_ -match '^\d+ ' } | ForEach-Object {
    $tick, $phase = $_ -split ' ', 2; [pscustomobject]@{ Tick = [int64]$tick; Phase = $phase } }
  Write-Host "      installer phases ($name):"
  $previousTick = $marks[0].Tick
  foreach ($mark in $marks) {
    Write-Host ("      +{0,6:N1} s  {1}" -f (($mark.Tick - $previousTick) / 1000), $mark.Phase)
    $previousTick = $mark.Tick
  }
  Remove-Item $timingsLog -Force
}

function Run-Step([string]$name, [string]$file, [string[]]$arguments) {
  Remove-Item $timingsLog -Force -ErrorAction SilentlyContinue
  $watch = [Diagnostics.Stopwatch]::StartNew()
  $process = Start-Process -FilePath $file -ArgumentList $arguments -PassThru
  if (-not (Wait-Watching $process $watch $StepTimeoutMinutes)) {
    $process | Stop-Process -Force
    throw "$name did not finish within $StepTimeoutMinutes minutes"
  }
  # An update relaunches the app; the installer may hand over to child processes first.
  Start-Sleep -Seconds 5
  $timings[$name] = [math]::Round($watch.Elapsed.TotalSeconds)
  Write-Host "----  $name took $($timings[$name]) s (exit $($process.ExitCode))"
  Show-InstallerMarks $name
  return $process.ExitCode
}

function Stop-App {
  Get-Process | Where-Object { $_.Path -like "$installDir\*" } | Stop-Process -Force -ErrorAction SilentlyContinue
  Start-Sleep -Seconds 3
}

function Check-Installed([string]$step, [string]$version) {
  $entry = Uninstall-Entry
  Check "${step}: Apps & features lists Oxee Hermes $version" ($entry -and $entry.DisplayVersion -eq $version) "(found '$($entry.DisplayVersion)')"
  Check "${step}: Start menu entry" (Test-Path $startMenuLink)
  Check "${step}: Desktop shortcut" (Test-Path $desktopLink)
  Check "${step}: app executable" (Test-Path (Join-Path $installDir 'Oxee Hermes.exe'))
  Check "${step}: payload extracted" (Test-Path (Join-Path $installDir 'resources\agent-payload\manifest.json'))
  Check "${step}: no payload archive left behind" (-not (Test-Path (Join-Path $installDir 'resources\agent-payload.tar')))
  $count = (Get-ChildItem $installDir -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object).Count
  Write-Host "      $count files installed"
  $cli = Join-Path $installDir 'cli\oxee-hermes.cmd'
  Check "${step}: oxee-hermes command shim" (Test-Path $cli)
}

# What runs from the install folder, with or without a window. Callers count it as @(Install-Processes).Count:
# one process alone has no Count in Windows PowerShell 5.1.
function Install-Processes {
  Get-CimInstance Win32_Process | Where-Object { $_.ExecutablePath -and $_.ExecutablePath.StartsWith("$installDir\", 'OrdinalIgnoreCase') }
}

# The local gateway as the app starts or finds it (`gateway ensure`): its state, the version of its
# code (gateway) and the version of the installed code (client). The launcher uses the app's own data folder.
function Ensure-Gateway {
  $output = (& (Join-Path $installDir 'cli\oxee-hermes.cmd') gateway ensure --json --timeout 180) -join "`n"
  try { $answer = $output | ConvertFrom-Json } catch { $answer = $null }
  $found = [pscustomobject]@{ State = "$($answer.state)"; Gateway = "$($answer.endpoint.code_sha)"; Client = "$($answer.client_code_sha)" }
  Write-Host "      gateway: state=$($found.State) runs=$($found.Gateway) installed=$($found.Client) processes=$(@(Install-Processes).Count)"
  return $found
}

# 1. First install of the previous release, "only for me".
Run-Step 'install previous release' $PreviousSetup @('/S', '/currentuser') | Out-Null
Stop-App
$previous = (Uninstall-Entry).DisplayVersion
Check-Installed 'install' $previous

# 2. Update to the new build, with electron-updater's arguments.
# The window is closed but the previous release's gateway still runs: the installer must stop it.
$before = Ensure-Gateway
Check 'update: the previous gateway runs before it' ($before.State -eq 'ready')
$oldProcesses = @(Install-Processes | ForEach-Object { $_.ProcessId })
Check 'update: it is still there without a window' ($oldProcesses.Count -gt 0)
Run-Step 'update to the new build' $NewSetup @('--updated', '--force-run', '/S') | Out-Null
Check 'update: the previous gateway was stopped' (-not (Install-Processes | Where-Object { $oldProcesses -contains $_.ProcessId }))
$after = Ensure-Gateway
Check 'update: the local gateway starts' ($after.State -eq 'ready')
Check 'update: the local gateway runs the installed version' ($after.Gateway -and $after.Gateway -eq $after.Client) "(gateway $($after.Gateway), installed $($after.Client))"
Check 'update: the app was relaunched' ([bool](Get-Process | Where-Object { $_.Path -like "$installDir\Oxee Hermes.exe" }))
Stop-App
Check-Installed 'update' $NewVersion

# 2b. The update path the app takes from now on (electron/updater/nsis-client.ts: no /S): the
# installer shows its progress but must ask nothing and close by itself. A page waiting for an
# answer (install mode, folder, finish) would hold it until the timeout, which fails the step.
# One process alone in the install folder: electron-builder's own check does not see it.
$python = Get-ChildItem (Join-Path $installDir 'resources\agent-payload\tools') -Recurse -Filter python.exe | Select-Object -First 1
Check 'update with progress window: the payload has a python to leave running' ([bool]$python)
$lone = Start-Process -FilePath $python.FullName -ArgumentList '-c', '"import time; time.sleep(3600)"' -WindowStyle Hidden -PassThru
Start-Sleep -Seconds 2
Check 'update with progress window: a lone process runs before it' (@(Install-Processes).Count -eq 1) "(found $(@(Install-Processes).Count))"
Remove-Item $timingsLog -Force -ErrorAction SilentlyContinue
$interactive = [Diagnostics.Stopwatch]::StartNew()
$process = Start-Process -FilePath $NewSetup -ArgumentList @('--updated', '--force-run') -PassThru
$closed = Wait-Watching $process $interactive 15
$timings['update with progress window'] = [math]::Round($interactive.Elapsed.TotalSeconds)
Show-InstallerMarks 'update with progress window'
Check 'update with progress window: closes by itself, asking nothing' $closed
if (-not $closed) { $process | Stop-Process -Force }
Check 'update with progress window: the lone process was stopped' $lone.HasExited
Start-Sleep -Seconds 8
Check 'update with progress window: the app was relaunched' ([bool](Get-Process | Where-Object { $_.Path -like "$installDir\Oxee Hermes.exe" }))
Stop-App
Check-Installed 'update with progress window' $NewVersion

# 2c. Another program holds a file of the payload: the update's uninstall gives up and the app still starts.
$payload = Join-Path $installDir 'resources\agent-payload'
function Payload-Files { @(Get-ChildItem $payload -Recurse -File -Force -ErrorAction SilentlyContinue).Count }
$filesBefore = Payload-Files
$held = [IO.File]::Open((Join-Path $payload 'manifest.json'), 'Open', 'Read', 'None')
try {
  # _?= runs it in place, as the installer does, so that its exit code comes back; it must stay last, unquoted.
  $process = Start-Process -FilePath (Join-Path $installDir 'Uninstall Oxee Hermes.exe') -PassThru `
    -ArgumentList "/S /KEEP_APP_DATA /currentuser --updated _?=$installDir"
  $null = $process.Handle
  $ended = $process.WaitForExit(300000)
  if (-not $ended) { $process | Stop-Process -Force }
} finally { $held.Dispose() }
Check 'files in use: the uninstall reports a failure' ($ended -and $process.ExitCode -ne 0) "(ended $ended, exit $($process.ExitCode))"
$filesAfter = Payload-Files
Check 'files in use: the payload is complete' ($filesBefore -gt 0 -and $filesAfter -eq $filesBefore) "($filesBefore files before, $filesAfter after)"
Check 'files in use: the gateway still starts' ((Ensure-Gateway).State -eq 'ready')
Stop-App

# 3. Uninstall.
$uninstaller = Join-Path $installDir 'Uninstall Oxee Hermes.exe'
# An NSIS uninstaller copies itself to %TEMP% and returns at once: the step ends when the
# Apps & features entry is gone (or the timeout), not when the first process exits.
Remove-Item $timingsLog -Force -ErrorAction SilentlyContinue
$watch = [Diagnostics.Stopwatch]::StartNew()
Start-Process -FilePath $uninstaller -ArgumentList @('/S', '/currentuser') -Wait
while ((Uninstall-Entry) -and $watch.Elapsed.TotalMinutes -lt $StepTimeoutMinutes) { Start-Sleep -Seconds 2 }
while ((Get-Process | Where-Object { $_.ProcessName -like 'Un_*' -or $_.ProcessName -like 'Au_*' }) -and $watch.Elapsed.TotalMinutes -lt $StepTimeoutMinutes) { Start-Sleep -Seconds 2 }
Start-Sleep -Seconds 3
$timings['uninstall'] = [math]::Round($watch.Elapsed.TotalSeconds)
Write-Host "----  uninstall took $($timings['uninstall']) s"
Show-InstallerMarks 'uninstall'
Check 'uninstall: Apps & features entry removed' (-not (Uninstall-Entry))
Check 'uninstall: Start menu entry removed' (-not (Test-Path $startMenuLink))
Check 'uninstall: Desktop shortcut removed' (-not (Test-Path $desktopLink))
Check 'uninstall: install folder removed' (-not (Test-Path (Join-Path $installDir 'resources')))

# 4. Delta update: what a 0.8.4+ app does when the release carries a delta from its version.
if ($DeltaPlan) {
  $repo = Resolve-Path (Join-Path $PSScriptRoot '..\..\..')
  $plan = Get-Content $DeltaPlan -Raw | ConvertFrom-Json
  Run-Step 'reinstall previous release' $PreviousSetup @('/S', '/currentuser') | Out-Null
  Stop-App
  Check "delta: the previous release is $($plan.from)" ((Uninstall-Entry).DisplayVersion -eq $plan.from)
  # When a newer version is online, the app prepares that update by itself, in the folder this test uses.
  $appData = New-Item -ItemType Directory -Force (Join-Path $env:APPDATA 'Oxee Hermes-oxeegen')
  Set-Content -Path (Join-Path $appData.FullName 'updates.json') -Value '{"backgroundPrestage": false}' -Encoding ASCII
  $app = Start-Process -FilePath (Join-Path $installDir 'Oxee Hermes.exe') -PassThru
  Start-Sleep -Seconds 20

  $watch = [Diagnostics.Stopwatch]::StartNew()
  & node (Join-Path $repo 'oxeegen\scripts\packaged\apply-delta.mjs') prepare --install-dir $installDir --plan $DeltaPlan --pack $DeltaPack
  $timings['delta: prepare (app running)'] = [math]::Round($watch.Elapsed.TotalSeconds)
  Check 'delta: prepared while the app runs' ($LASTEXITCODE -eq 0)

  # "Install and restart": the swap script starts, the app quits, the script swaps and relaunches.
  $marker = Join-Path $env:TEMP 'oxee-delta-failed.txt'
  Remove-Item $marker -Force -ErrorAction SilentlyContinue
  $watch = [Diagnostics.Stopwatch]::StartNew()
  $swapStarted = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
  $swap = Start-Process -FilePath powershell.exe -PassThru -WindowStyle Hidden -ArgumentList @(
    '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', (Join-Path $repo 'apps\desktop\scripts\oxeegen-delta-swap.ps1'),
    '-InstallDir', "`"$installDir`"", '-StagedDir', "`"$installDir.oxee-update`"", '-Version', $NewVersion,
    '-FailureMarker', "`"$marker`"", '-AppPid', $app.Id)
  Stop-App
  $swapped = $swap.WaitForExit(5 * 60 * 1000)
  $timings['delta: swap after the app quit'] = [math]::Round($watch.Elapsed.TotalSeconds)
  Check 'delta: swap finished' ($swapped -and $swap.ExitCode -eq 0) "(exit $($swap.ExitCode))"
  Check 'delta: no failure recorded' (-not (Test-Path $marker))
  Get-Content (Join-Path $env:TEMP 'oxee-hermes-delta-update.log') -Tail 8 -ErrorAction SilentlyContinue | ForEach-Object { Write-Host "      $_" }
  Start-Sleep -Seconds 8
  Check 'delta: the app was relaunched' ([bool](Get-Process | Where-Object { $_.Path -like "$installDir\Oxee Hermes.exe" }))
  Stop-App
  Check-Installed 'delta update' $NewVersion
  & node (Join-Path $repo 'oxeegen\scripts\packaged\apply-delta.mjs') verify --install-dir $installDir --plan $DeltaPlan --since $swapStarted
  Check 'delta: the install holds exactly the new version' ($LASTEXITCODE -eq 0)
  # scripts/bundles/bytecode.py: every pyc unchecked-hash (flags 1), so the next delta carries
  # only the modules that really changed.
  $timestampPycs = @(Get-ChildItem (Join-Path $installDir 'resources\agent-payload\venv\Lib\site-packages') -Recurse -Filter *.cpython-3*.pyc |
    Where-Object { $bytes = [IO.File]::ReadAllBytes($_.FullName); $bytes[4] -ne 1 })
  Check 'payload: the venv bytecode is reproducible (unchecked-hash)' ($timestampPycs.Count -eq 0) "($($timestampPycs.Count) timestamp pycs, e.g. $($timestampPycs[0].Name))"
  Check 'delta: the prepared folder is gone' (-not (Test-Path "$installDir.oxee-update"))
  # The swap script deletes the old folder in the background once the app is back (rd /s /q):
  # ~50,000 files can take longer than a few seconds on a runner.
  $deleteWatch = [Diagnostics.Stopwatch]::StartNew()
  while ((Test-Path "$installDir.oxee-old") -and $deleteWatch.Elapsed.TotalSeconds -lt 180) { Start-Sleep -Seconds 5 }
  Write-Host ("      old folder gone after {0:N0} s" -f $deleteWatch.Elapsed.TotalSeconds)
  Check 'delta: the old folder is deleted' (-not (Test-Path "$installDir.oxee-old")) '(still there after 180 s)'

  $uninstaller = Join-Path $installDir 'Uninstall Oxee Hermes.exe'
  $watch = [Diagnostics.Stopwatch]::StartNew()
  Start-Process -FilePath $uninstaller -ArgumentList @('/S', '/currentuser') -Wait
  while ((Uninstall-Entry) -and $watch.Elapsed.TotalMinutes -lt $StepTimeoutMinutes) { Start-Sleep -Seconds 2 }
  while ((Get-Process | Where-Object { $_.ProcessName -like 'Un_*' -or $_.ProcessName -like 'Au_*' }) -and $watch.Elapsed.TotalMinutes -lt $StepTimeoutMinutes) { Start-Sleep -Seconds 2 }
  Start-Sleep -Seconds 3
  Check 'delta: uninstall afterwards removes the entry' (-not (Uninstall-Entry))
  Check 'delta: uninstall afterwards removes the folder' (-not (Test-Path (Join-Path $installDir 'resources')))
}

Write-Host ''
Write-Host '=== TIMINGS ==='
$timings.GetEnumerator() | ForEach-Object { Write-Host ("{0,-28} {1,5} s" -f $_.Key, $_.Value) }
if ($failures.Count) {
  Write-Host "=== $($failures.Count) check(s) failed ==="
  exit 1
}
Write-Host '=== install, update and uninstall checks passed ==='
