/**
 * Oxee Hermes .msi (scripts\build-bundle.ps1 -Msi): electron-builder msiProjectCreated hook.
 *
 * The .msi installs for every user of the computer (Program Files), silently, for GPO / Intune
 * deployment. This hook adds what electron-builder's template has no option for: the
 * administrator's Oxeegen region and key, as public properties written to the machine
 * configuration the app reads at every start (electron/oxeegen-managed.ts):
 *
 *   msiexec /i OxeeHermes-X.Y.Z-x64.msi /qn OXEEGEN_REGION=eu OXEEGEN_API_KEY=sk-...
 *     [BRAVE_SEARCH_API_KEY=...] [FIRECRAWL_API_KEY=fc-...]
 *     [HERMES_GATEWAYS="Name|https://gateway|token|image|description;Name|https://gateway"]
 *     [OXEEGEN_ADMIN_PASSWORD=... [OXEEGEN_ADMIN_USERNAME=admin]]
 *
 * The web search keys are optional and hidden like the Oxeegen key; each one given replaces its line.
 * HERMES_GATEWAYS (the users' remote bots, electron/oxeegen-gateways.ts) is hidden too, for its tokens;
 * it replaces every gateway line, and "none" removes them. The name is the gateway's and its bot's; the image
 * (base64 PNG/JPEG) and description are the bot's. It rides the custom action's command line (32,767 characters),
 * so new-oxeegen-mst.ps1 shrinks the images and caps the whole value.
 * OXEEGEN_ADMIN_PASSWORD (hidden) opens the Webapp to the local network for administration, on port
 * 9119, for OXEEGEN_ADMIN_USERNAME ("admin" by default): the script stores the password's hash and adds
 * the inbound firewall rule "Oxee Hermes administration", which an uninstall removes; "none" turns it off.
 *
 * A deferred custom action (WixQuietExec64, as SYSTEM) runs resources\oxeegen-machine-config.ps1,
 * which writes C:\ProgramData\Oxee Hermes\oxeegen.env. Not the IniFile table: Windows Installer
 * writes IniFile values in clear in a verbose log even for a hidden property. Here the key is a
 * Hidden property, the command line that carries it is a hidden property too, and both custom
 * actions hide their target, so no msiexec log shows it. The file is not a component: an
 * uninstall, or an upgrade deployed without the properties, leaves it as it is, hand edits included.
 */
import fs from 'node:fs'

const WRITE = 'OxeegenWriteMachineConfig'
const WHEN =
  '<![CDATA[(OXEEGEN_API_KEY OR BRAVE_SEARCH_API_KEY OR FIRECRAWL_API_KEY OR HERMES_GATEWAYS OR OXEEGEN_ADMIN_PASSWORD) AND NOT (REMOVE~="ALL")]]>'
const UNBLOCK = 'OxeegenRemoveAdminFirewallRule'
// Close every process started from the install folder (the app, its helpers, its Python engine) in
// every session before files are replaced or removed. The app ignores Restart Manager's close and
// stays in the tray, so its files stayed in use: replaced only at the next reboot, while the app
// already ran half new and failed to start (ERR_MODULE_NOT_FOUND). No braces in the command: they
// are formatted-text syntax in an MSI property value.
const CLOSE_APP = 'OxeegenCloseApp'

export const MACHINE_CONFIG_WIX = `
    <Property Id="OXEEGEN_REGION" Secure="yes" Value="eu"/>
    <Property Id="OXEEGEN_API_KEY" Secure="yes" Hidden="yes"/>
    <Property Id="BRAVE_SEARCH_API_KEY" Secure="yes" Hidden="yes"/>
    <Property Id="FIRECRAWL_API_KEY" Secure="yes" Hidden="yes"/>
    <Property Id="HERMES_GATEWAYS" Secure="yes" Hidden="yes"/>
    <Property Id="OXEEGEN_ADMIN_USERNAME" Secure="yes"/>
    <Property Id="OXEEGEN_ADMIN_PASSWORD" Secure="yes" Hidden="yes"/>
    <Property Id="${WRITE}" Hidden="yes"/>
    <CustomAction Id="OxeegenSetMachineConfig" Property="${WRITE}" Execute="immediate" HideTarget="yes"
      Value="&quot;[System64Folder]WindowsPowerShell\\v1.0\\powershell.exe&quot; -NoProfile -NonInteractive -ExecutionPolicy Bypass -File &quot;[APPLICATIONFOLDER]resources\\oxeegen-machine-config.ps1&quot; -Region &quot;[OXEEGEN_REGION]&quot; -ApiKey &quot;[OXEEGEN_API_KEY]&quot; -BraveKey &quot;[BRAVE_SEARCH_API_KEY]&quot; -FirecrawlKey &quot;[FIRECRAWL_API_KEY]&quot; -Gateways &quot;[HERMES_GATEWAYS]&quot; -AdminUsername &quot;[OXEEGEN_ADMIN_USERNAME]&quot; -AdminPassword &quot;[OXEEGEN_ADMIN_PASSWORD]&quot;"/>
    <CustomAction Id="${WRITE}" BinaryKey="WixCA" DllEntry="WixQuietExec64" Execute="deferred" Impersonate="no" Return="check" HideTarget="yes"/>
    <CustomAction Id="OxeegenSetRemoveAdminFirewallRule" Property="${UNBLOCK}" Execute="immediate"
      Value="&quot;[System64Folder]netsh.exe&quot; advfirewall firewall delete rule name=&quot;Oxee Hermes administration&quot;"/>
    <CustomAction Id="${UNBLOCK}" BinaryKey="WixCA" DllEntry="WixQuietExec64" Execute="deferred" Impersonate="no" Return="ignore"/>
    <CustomAction Id="OxeegenSetCloseApp" Property="${CLOSE_APP}" Execute="immediate"
      Value="&quot;[System64Folder]WindowsPowerShell\\v1.0\\powershell.exe&quot; -NoProfile -NonInteractive -ExecutionPolicy Bypass -Command &quot;Get-Process | Where-Object Path -like '[APPLICATIONFOLDER]*' | Stop-Process -Force -PassThru -ErrorAction SilentlyContinue | Wait-Process -Timeout 30 -ErrorAction SilentlyContinue&quot;"/>
    <CustomAction Id="${CLOSE_APP}" BinaryKey="WixCA" DllEntry="WixQuietExec64" Execute="deferred" Impersonate="no" Return="ignore"/>
    <InstallExecuteSequence>
      <Custom Action="OxeegenSetCloseApp" Before="${CLOSE_APP}"/>
      <Custom Action="${CLOSE_APP}" After="InstallInitialize"/>
      <Custom Action="OxeegenSetMachineConfig" Before="${WRITE}">${WHEN}</Custom>
      <Custom Action="${WRITE}" After="InstallFiles">${WHEN}</Custom>
      <Custom Action="OxeegenSetRemoveAdminFirewallRule" Before="${UNBLOCK}">REMOVE~="ALL" AND NOT UPGRADINGPRODUCTCODE</Custom>
      <Custom Action="${UNBLOCK}" Before="RemoveFiles">REMOVE~="ALL" AND NOT UPGRADINGPRODUCTCODE</Custom>
    </InstallExecuteSequence>
`

export function withMachineConfig(wxs) {
  if (wxs.includes(WRITE)) {
    return wxs
  }

  const anchor = '<MediaTemplate'

  if (!wxs.includes(anchor)) {
    throw new Error('[oxeegen-msi] electron-builder MSI template changed: no <MediaTemplate> to anchor on')
  }

  return wxs.replace(anchor, `${MACHINE_CONFIG_WIX.trim()}\n    ${anchor}`)
}

// electron-builder's upgrade removes the old version before it installs the new one. A file the
// running app holds open (Python keeps each zipimported .hpkg open: openai, anthropic) cannot be
// removed then, so it is deleted at the next reboot; the new install finds the same bytes still on
// disk and skips it; the reboot leaves the app without it ("No module named 'openai'"). Removing
// the old version after the new one is installed keeps every file both versions share, since their
// components are the same (electron-builder derives each one from its path).
// A file still in use is replaced at the next restart, never by restarting: a silent redeploy
// (/qn) would otherwise reboot the user's computer itself (exit 1641). It returns 3010 instead,
// and a REBOOT=... on the command line still overrides it.
const UPGRADE = '<MajorUpgrade AllowSameVersionUpgrades="yes"'
const NO_REBOOT = '<Property Id="REBOOT" Value="ReallySuppress"/>'

export function withUpgradeAfterInstall(wxs) {
  if (wxs.includes('Schedule="afterInstallExecute"')) {
    return wxs
  }

  if (!wxs.includes(UPGRADE)) {
    throw new Error('[oxeegen-msi] electron-builder MSI template changed: no <MajorUpgrade> to schedule')
  }

  return wxs.replace(UPGRADE, `${NO_REBOOT}\n    <MajorUpgrade Schedule="afterInstallExecute" AllowSameVersionUpgrades="yes"`)
}

export default async function oxeegenMsiProject(projectFile) {
  const wxs = fs.readFileSync(projectFile, 'utf8')
  fs.writeFileSync(projectFile, withUpgradeAfterInstall(withMachineConfig(wxs)))
}
