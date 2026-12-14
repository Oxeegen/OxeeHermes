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
 *     [OXEEGEN_ADMIN_USERNAME=admin OXEEGEN_ADMIN_PASSWORD=... [OXEEGEN_ADMIN_PORT=9119]]
 *
 * The web search keys are optional and hidden like the Oxeegen key; each one given replaces its line.
 * HERMES_GATEWAYS (the users' remote bots, electron/oxeegen-gateways.ts) is hidden too, for its tokens;
 * it replaces every gateway line, and "none" removes them. The name is the gateway's and its bot's; the image
 * (base64 PNG/JPEG) and description are the bot's. It rides the custom action's command line (32,767 characters),
 * so new-oxeegen-mst.ps1 shrinks the images and caps the whole value.
 * OXEEGEN_ADMIN_USERNAME / OXEEGEN_ADMIN_PASSWORD (hidden) open the backend to the local network for
 * administration, on OXEEGEN_ADMIN_PORT (9119): the script stores the password's hash and adds the
 * inbound firewall rule "Oxee Hermes administration", which an uninstall removes; "none" turns it off.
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
  '<![CDATA[(OXEEGEN_API_KEY OR BRAVE_SEARCH_API_KEY OR FIRECRAWL_API_KEY OR HERMES_GATEWAYS OR OXEEGEN_ADMIN_USERNAME) AND NOT (REMOVE~="ALL")]]>'
const UNBLOCK = 'OxeegenRemoveAdminFirewallRule'

export const MACHINE_CONFIG_WIX = `
    <Property Id="OXEEGEN_REGION" Secure="yes" Value="eu"/>
    <Property Id="OXEEGEN_API_KEY" Secure="yes" Hidden="yes"/>
    <Property Id="BRAVE_SEARCH_API_KEY" Secure="yes" Hidden="yes"/>
    <Property Id="FIRECRAWL_API_KEY" Secure="yes" Hidden="yes"/>
    <Property Id="HERMES_GATEWAYS" Secure="yes" Hidden="yes"/>
    <Property Id="OXEEGEN_ADMIN_USERNAME" Secure="yes"/>
    <Property Id="OXEEGEN_ADMIN_PASSWORD" Secure="yes" Hidden="yes"/>
    <Property Id="OXEEGEN_ADMIN_PORT" Secure="yes"/>
    <Property Id="${WRITE}" Hidden="yes"/>
    <CustomAction Id="OxeegenSetMachineConfig" Property="${WRITE}" Execute="immediate" HideTarget="yes"
      Value="&quot;[System64Folder]WindowsPowerShell\\v1.0\\powershell.exe&quot; -NoProfile -NonInteractive -ExecutionPolicy Bypass -File &quot;[APPLICATIONFOLDER]resources\\oxeegen-machine-config.ps1&quot; -Region &quot;[OXEEGEN_REGION]&quot; -ApiKey &quot;[OXEEGEN_API_KEY]&quot; -BraveKey &quot;[BRAVE_SEARCH_API_KEY]&quot; -FirecrawlKey &quot;[FIRECRAWL_API_KEY]&quot; -Gateways &quot;[HERMES_GATEWAYS]&quot; -AdminUsername &quot;[OXEEGEN_ADMIN_USERNAME]&quot; -AdminPassword &quot;[OXEEGEN_ADMIN_PASSWORD]&quot; -AdminPort &quot;[OXEEGEN_ADMIN_PORT]&quot;"/>
    <CustomAction Id="${WRITE}" BinaryKey="WixCA" DllEntry="WixQuietExec64" Execute="deferred" Impersonate="no" Return="check" HideTarget="yes"/>
    <CustomAction Id="OxeegenSetRemoveAdminFirewallRule" Property="${UNBLOCK}" Execute="immediate"
      Value="&quot;[System64Folder]netsh.exe&quot; advfirewall firewall delete rule name=&quot;Oxee Hermes administration&quot;"/>
    <CustomAction Id="${UNBLOCK}" BinaryKey="WixCA" DllEntry="WixQuietExec64" Execute="deferred" Impersonate="no" Return="ignore"/>
    <InstallExecuteSequence>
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

export default async function oxeegenMsiProject(projectFile) {
  fs.writeFileSync(projectFile, withMachineConfig(fs.readFileSync(projectFile, 'utf8')))
}
