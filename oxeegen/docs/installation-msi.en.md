# Installing Oxee Hermes with the `.msi` (per machine)

*Version française : [installation-msi.md](installation-msi.md).*

A guide for administrators: a silent install into Program Files, for every user of the computer,
through GPO, Intune, SCCM or by hand. The Oxeegen region and API key can be supplied at install
time, so users have nothing to type. The Brave and Firecrawl web search keys, and remote gateways
(the bots), can be supplied too, optionally.

Validated in Windows Sandbox (Windows 11) with 0.8.6 on 17 November 2026, with 1.0.4 on
15 December 2026 (administration over the local network), then with 1.0.7 on 18 December 2026
(update from 1.0.4 with the app open). Every release is also installed,
redeployed and uninstalled automatically before it is published.

## Quick start

```powershell
msiexec /i OxeeHermesBundled-1.0.7-x64.msi /qn OXEEGEN_REGION=eu OXEEGEN_API_KEY=sk-...
```

With the optional web search keys:

```powershell
msiexec /i OxeeHermesBundled-1.0.7-x64.msi /qn OXEEGEN_REGION=eu OXEEGEN_API_KEY=sk-... BRAVE_SEARCH_API_KEY=... FIRECRAWL_API_KEY=fc-...
```

- A silent install, in about 5 to 10 minutes. If Oxee Hermes is open, in any session, the `.msi`
  closes it before it replaces its files: the user opens it again afterwards. The `.msi` never
  restarts the computer by itself. The package holds about 38,000 files, 2.5 GB once installed.
- The app is installed in `C:\Program Files\Oxee Hermes`, with a Start menu and a desktop shortcut
  for every user.
- The region and key are written to `C:\ProgramData\Oxee Hermes\oxeegen.env`, which the app reads
  at every start.

## 1. Requirements

| | |
|---|---|
| System | Windows 10 or 11, 64-bit (x64) |
| Rights | Administrator (per-machine install) |
| Disk | About 3 GB free on the system drive |
| File | `OxeeHermesBundled-X.Y.Z-x64.msi`, about 850 MB, attached to every Oxee Hermes GitHub release with the `new-oxeegen-mst.ps1` script. It holds everything: the install downloads nothing. |

## 2. Installer properties

| Property | Values | Default | Purpose |
|---|---|---|---|
| `OXEEGEN_REGION` | `eu` or `us` | `eu` | Oxeegen server used: Europe or United States |
| `OXEEGEN_API_KEY` | The Oxeegen key for that region | none | API key for every user of the computer |
| `BRAVE_SEARCH_API_KEY` | A Brave Search key | none | Optional: web search through Brave for every user |
| `FIRECRAWL_API_KEY` | A Firecrawl key | none | Optional: web search and page reading through Firecrawl for every user |
| `HERMES_GATEWAYS` | `"Name\|URL\|token\|image\|description;…"`, or `none` | none | Optional: remote Hermes servers, each with its bot (name, image, description), present for every user from the first launch |
| `OXEEGEN_ADMIN_PASSWORD` | A password, or `none` | none | Optional: opens each computer's web app to the local network (port 9119) for administration; hidden in the logs |
| `OXEEGEN_ADMIN_USERNAME` | A username (letters, digits, `.` `@` `_` `-`) | `admin` | Optional: username for that access |

- **Without any of these keys**, the installer writes no machine configuration. Each user then
  enters their region and key at first launch.
- **The web search keys are independent** of the Oxeegen key: either can be supplied without the
  other. They are hidden in the logs like the Oxeegen key.
- **Which service is used**: with both keys, search goes through Brave and page reading through
  Firecrawl, which saves Firecrawl credits. With one key only, Firecrawl does both search and
  reading, or Brave does search alone. Users can change this in Settings › Advanced › Tools ›
  Web search. The same split applies when a user enters both keys themselves (standard install),
  as long as they have not picked a service.
- **With an Oxeegen key, a region other than `eu` or `us`** makes the install fail (code 1603):
  nothing is installed.
- Property names are written in upper case.

### Remote gateways (bots)

From a command prompt, Intune or SCCM:

```bat
msiexec /i OxeeHermesBundled-X.Y.Z-x64.msi /qn OXEEGEN_REGION=eu OXEEGEN_API_KEY=sk-... HERMES_GATEWAYS="Customer support|https://support.client.com|token1;Accounting|https://accounting.client.com|token2"
```

PowerShell mangles the quotes of such a property: pass a single string instead:

```powershell
Start-Process msiexec.exe -Wait -ArgumentList '/i "C:\path\file.msi" /qn OXEEGEN_REGION=eu OXEEGEN_API_KEY=sk-... HERMES_GATEWAYS="Customer support|https://support.client.com|token1"'
```

- **Each entry: `Name|URL|token|image|description`**; only the name and URL are required
  (`Name|URL`, `Name|URL|token`, `Name|URL||image|description`…). The name is the gateway's and
  its agent's.
- **One bot per gateway**: at first launch, the app creates a bot (a profile) of that name on the
  remote Hermes, with the description in its "Description" field and the image as its icon. If it
  already exists (another user created it), it is updated only if you changed the name, the image
  or the description. Users cannot delete this bot.
- **The image** is a base64 PNG or JPEG: `new-oxeegen-mst.ps1` (§ 3) reads it from its URL or from
  a file on the computer, crops it square and shrinks it for you. It travels on the installer's
  command line: about 30,000 characters in all, a few gateways with an image each. The description
  holds no `;`, `|` or `"`.
- **With a token** (the remote Hermes's session token), the bot is connected with nothing to type.
  **Without a token** (`Name|URL`), the bot is there and each user signs in with their own account:
  Settings › Gateway › Saved connections, the pencil of the connection.
- **The token must be fixed on the server**: set `HERMES_DASHBOARD_SESSION_TOKEN` in the remote
  Hermes's environment. Without it, the server creates a new token at every start and the bots
  would lose their access.
- The remote Hermes's other profiles show up as bots too. The URL must be reachable from the
  computers.
- **These connections are locked**: marked "Set by your administrator", they can be neither
  deleted nor edited. Users can add their own, which stay theirs.
- `HERMES_GATEWAYS` replaces the whole list; `none` empties it; when absent, the list is kept.
- A gateway the user already had (same URL) is taken over under the same id, and given back to
  them as it was if you remove it.
- A malformed entry makes the install fail (code 1603). `;`, `|` and `"` are not allowed in
  names, URLs and tokens.
- SSH connections and proxy headers (Cloudflare Access): not supported here.

> **A token gives full access to the remote agent**, and every user of the computer can read it
> (§ 6). Use HTTPS, a Hermes dedicated to the client, and the token-less mode if people must not
> share the same access.

### Administration over the local network

For support and administration (VDI desktops, for example), each computer's web app can be
reached from the local network, behind a username and a password:

```powershell
msiexec /i OxeeHermesBundled-X.Y.Z-x64.msi /qn OXEEGEN_REGION=eu OXEEGEN_API_KEY=sk-... OXEEGEN_ADMIN_PASSWORD=...
```

The username is `admin`, unless `OXEEGEN_ADMIN_USERNAME` sets another. The port is always 9119.
Through GPO, both properties go into the `.mst`: the `-AdminPassword` and `-AdminUsername` options
of `new-oxeegen-mst.ps1` (§ 3).

- The administrator opens `http://<computer-address>:9119` in a browser, signs in, and finds the
  user's Oxee Hermes: chats, agents, settings. It is the web app served by the app's gateway.
- **The web app listens on every address of the computer** (`0.0.0.0`): no need to know the IP at
  install time. It is reachable only **while the app is open**.
- **The password is never stored in clear**: the installer computes its hash (scrypt) with the
  app's own Python and writes only the hash to the machine file (§ 4), which every user of the
  computer can read. The property is hidden in the msiexec logs.
- **Firewall**: the installer adds the inbound rule "Oxee Hermes administration" (TCP 9119, Domain
  and Private profiles), for this port and for the app's Python, so Windows does not ask users to
  allow Python. On a network classified as "Public", the access stays closed. Uninstalling removes
  the rule.
- **No valid password, no access**: without a session, the API answers 401 and the page sends you
  to the sign-in. An invalid username or hash in the machine file keeps the access closed (app
  log).
- `OXEEGEN_ADMIN_PASSWORD=none` removes the access and the firewall rule; when absent, the current
  configuration is kept.

> **This access opens the computer's whole agent**, command execution included. Keep it to a
> trusted local network or a VPN, never the Internet. The traffic is plain HTTP: the password
> crosses the network in clear. One password for the whole fleet opens every computer if it leaks:
> prefer one password per computer or per group of computers. The microphone, the clipboard and
> notifications do not work in the browser on an `http://` address other than `localhost`.

> **One port per computer**: on a server shared by several sessions (RDS, Citrix in session mode),
> only the first app opened gets the port.

## 3. Installing

### By hand (testing, single computer)

In an **administrator** PowerShell:

```powershell
msiexec /i "C:\path\OxeeHermesBundled-1.0.7-x64.msi" /qn OXEEGEN_REGION=eu OXEEGEN_API_KEY=sk-... /l*v "C:\Temp\oxee-install.log"
```

- `/qn`: no window. `msiexec` returns at once and installs in the background. The install is done
  when Oxee Hermes appears in the Start menu.
- `/l*v`: detailed log, optional. The key does not appear in it (see § 6).
- To wait for the end and get the exit code:
  `Start-Process msiexec.exe -Wait -PassThru -ArgumentList '/i', '"C:\path\file.msi"', '/qn', 'OXEEGEN_REGION=eu', 'OXEEGEN_API_KEY=sk-...'`

> A key typed in a command stays in the PowerShell history
> (`%APPDATA%\Microsoft\Windows\PowerShell\PSReadLine\ConsoleHost_history.txt`). On a shared
> computer, delete the line afterwards.

### Intune

Add a **Windows app (Win32)**, that is the `.msi` packaged as `.intunewin`, or a **line-of-business
(LOB)** `.msi` app:

- Install command: `msiexec /i "OxeeHermesBundled-1.0.7-x64.msi" /qn OXEEGEN_REGION=eu OXEEGEN_API_KEY=sk-...`
  (for a LOB app, put only the properties in "Command-line arguments").
- Install behavior: **device**.
- Uninstall command: `msiexec /x {ProductCode} /qn`. Intune fills it in from the `.msi`.
- Detection rule: the MSI product code, filled in automatically.

### GPO (computer assignment)

GPO software installation **passes no properties on a command line**: the region, the key and the
options go through a **`.mst` transform**, one per client, made by the `new-oxeegen-mst.ps1`
script. The `.msi` and this script are attached to every Oxee Hermes GitHub release.

**1. Download**, from the release (`https://github.com/Oxeegen/OxeeHermes/releases/latest`):
`OxeeHermesBundled-1.0.7-x64.msi` and `new-oxeegen-mst.ps1`.

**2. Make the client's `.mst`**, on any Windows computer, in PowerShell 5.1 or later, with neither
administrator rights nor the Windows SDK, in the folder of both files:

```powershell
Unblock-File .\new-oxeegen-mst.ps1
Set-ExecutionPolicy -Scope Process Bypass
.\new-oxeegen-mst.ps1 -Msi .\OxeeHermesBundled-1.0.7-x64.msi -Region eu -Out .\client-a.mst
```

- **Each key is asked for, masked**, so it stays out of the history. Paste it with a right-click:
  Ctrl+V can corrupt a masked prompt.
- **The script shows the region and the start of each key** read back through the transform, to
  check.
- **The `.mst` checks neither the product nor the version**: the same file serves the next
  versions of the `.msi`.

Options, added to the same command:

| Option | Effect |
|---|---|
| `-Brave`, `-Firecrawl` | Web search keys, asked for masked |
| `-AdminPassword` | Administration over the local network (§ 2): the password is asked for twice, masked. Typing `none` removes that access |
| `-AdminUsername support` | Username for that access, `admin` by default |
| `-Gateway` | Remote gateways and their bots, one hashtable per gateway (below) |

`-Gateway` takes one hashtable per gateway: `Name` (the gateway's and the bot's name), `Url`, and
optionally `Image` (a PNG, JPEG, GIF or BMP image: an http(s) URL, or the path of a file on the
computer, absolute or relative to the current folder; read and shrunk when the `.mst` is made),
`Description` and `Token`. Without `Token`, the token is asked for, masked (empty = each user signs
in):

```powershell
.\new-oxeegen-mst.ps1 -Msi .\OxeeHermesBundled-1.0.7-x64.msi -Region eu -Out .\client-a.mst -Gateway @{
  Name = 'Customer support'; Url = 'https://support.client.com'
  Image = 'https://www.client.com/support-logo.png'; Description = 'Answers support questions'
}, @{ Name = 'Accounting'; Url = 'https://accounting.client.com' }
```

The script shows the size it keeps for each image: a logo stays PNG if it is light, otherwise it
becomes JPEG on a white background, and a photo is shrunk down to 128 px if needed.

To try the `.mst` before deploying it, on a test computer or in Windows Sandbox, as administrator:

```powershell
msiexec /i .\OxeeHermesBundled-1.0.7-x64.msi TRANSFORMS=.\client-a.mst /qn /l*v C:\Temp\oxee.log
```

**3. Put the files on a share**, one folder per version, for example
`\\server\deploy\OxeeHermes\1.0.7\` with the `.msi` and the `.mst`. Computer accounts must be able
to read them (share and NTFS permissions). With one `.mst` per client, restrict each `.mst` to that
client's computers, not to all "Domain Computers": the key is readable in it.

**4. Create the GPO**, linked to the organizational unit of the client's computers:

1. Computer Configuration › Policies › Software Settings › Software installation › New › Package.
2. Pick the `.msi` **by its network path** (`\\server\...`), never a local path.
3. Choose **Advanced**, not "Assigned": a transform cannot be added afterwards.
4. In the **Modifications** tab, add the `.mst`, then confirm.
5. For a pilot, restrict the GPO's security filtering to a group of a few computers.

**5. Trigger and check.** A GPO software install runs when the computer starts: `gpupdate /force`,
then restart. That first start takes 5 to 10 more minutes. Then Oxee Hermes is in every user's
Start menu and `C:\ProgramData\Oxee Hermes\oxeegen.env` exists. If in doubt: `gpresult /r`, and the
Event Viewer (Application log, source `MsiInstaller`).

**A new version**: add the new `.msi`, in its own folder, as a new package of the same GPO, with
**the same `.mst`** in the Modifications tab. In its **Upgrades** tab, add the previous package
with "Package can upgrade over the existing package". If the app is open, the `.msi` closes it
before it replaces its files, and never restarts the computer.

Alternatives: a **computer startup script** that runs the `msiexec` command above with its
properties, or the `.msi` deployed **without a key** and the machine configuration file (§ 4)
dropped by a Group Policy preference (Files). In every case the key is readable in the `.mst`, the
script or the file: restrict access to the share.

### SCCM / Configuration Manager

Create a **Windows Installer (\*.msi)** deployment type with the install command above and the
installation behavior **Install for system**.

## 4. The machine configuration file

`C:\ProgramData\Oxee Hermes\oxeegen.env` is written by the installer when one of the § 2 keys is
supplied. You can also write or edit it by hand:

```ini
# Oxee Hermes: Oxeegen region and key for every user of this computer
OXEEGEN_REGION=eu
OXEEGEN_API_KEY=sk-...
# Optional: web search
BRAVE_SEARCH_API_KEY=...
FIRECRAWL_API_KEY=fc-...
# Optional: gateways, one numbered line each (token optional), and the bot of each
HERMES_GATEWAY_1=Customer support|https://support.client.com|token1
HERMES_GATEWAY_1_DESCRIPTION=Answers support questions
HERMES_GATEWAY_1_IMAGE=gateway-1.png
HERMES_GATEWAY_2=Accounting|https://accounting.client.com
# Optional: administration over the local network (the installer writes the password's hash)
OXEEGEN_ADMIN_USERNAME=admin
OXEEGEN_ADMIN_PASSWORD_HASH=scrypt$16384$8$1$...$...
```

- `HERMES_GATEWAY_n_IMAGE`: a `.png` or `.jpg` file of 2 MB at most, in the same folder (the
  installer writes it there). Without an image, the bot has the default avatar.
- `OXEEGEN_REGION`: `eu` or `us`, required.
- The key: `OXEEGEN_API_KEY`, or the region-specific variant, `OXEEGEN_EU_API_KEY` or
  `OXEEGEN_US_API_KEY`. When both are present, the region-specific one wins.
- Blank lines, `#` comments, quotes around values, Windows line endings and UTF-8 with or without
  BOM are accepted.
- **The file is read at every start of the app**: a change applies at the next launch, with no
  reinstall.
- **An invalid Oxeegen connection is ignored**: unknown region, or no key. The user then gets the
  usual sign-in form. The web search keys in the file still apply.

Permissions set by the installer on the `C:\ProgramData\Oxee Hermes` folder (inherited by the file):

| Account | Rights |
|---|---|
| SYSTEM | Full control |
| Administrators | Full control |
| Users | Read only |

## 5. What users see

- At first launch, **no sign-in form**: Oxee Hermes is ready.
- In **Settings › Oxeegen**, the region shows with "Set by your administrator". The key is never
  shown, and users can neither see nor change it.
- The web search keys supplied by the administrator apply with no setting: users cannot replace
  them with their own.
- Each user's data (chats, settings, logs) stays in their profile: `%LOCALAPPDATA%\hermes-oxeegen`.
- **No updates from within the app**: the administrator deploys new versions. The app neither
  checks for nor downloads any update from GitHub. **Settings › About** shows "Updates are
  installed by your administrator.", with no check button. Users cannot uninstall from the app
  either.

## 6. Key security

- What follows also applies to the Brave and Firecrawl keys and to the gateway tokens.
- **Install logs**: the key is hidden (`OXEEGEN_API_KEY = **********`), even in a detailed `/l*v`
  log. This was checked on install, upgrade, redeploy and uninstall logs.
- **On the computer, every user of the computer can read the key.** This is required, since the
  app runs under each user's account. Only administrators can change it. On a shared computer,
  every user therefore shares the same key and its usage. If each person must have their own key,
  do not supply `OXEEGEN_API_KEY`: each will enter theirs at first launch.
- **On the command line**, the key is visible during the install to an administrator listing the
  processes, and in the deployment tool's configuration (Intune, `.mst`, script). Restrict access
  to these tools.

## 7. Updating, changing keys

| Situation | Command | Effect on the machine configuration |
|---|---|---|
| New version, same key | `msiexec /i OxeeHermesBundled-<new>-x64.msi /qn` | Kept as is, including your manual edits |
| New version and new key or region | `msiexec /i OxeeHermesBundled-<new>-x64.msi /qn OXEEGEN_REGION=us OXEEGEN_API_KEY=sk-...` | Region and key replaced, your other lines kept |
| Same version, new key or region | `msiexec /i OxeeHermesBundled-1.0.7-x64.msi /qn REINSTALL=ALL REINSTALLMODE=vomus OXEEGEN_REGION=us OXEEGEN_API_KEY=sk-...` | Region and key replaced |
| Add or change a web search key | One of the two commands above, with only `BRAVE_SEARCH_API_KEY=...` or `FIRECRAWL_API_KEY=...` | That key replaced; region, Oxeegen key and other lines kept |
| Add, change or remove bots | One of the commands above, with only `HERMES_GATEWAYS="..."` (the full list, or `none`) | List replaced, other lines kept |
| Change the key without reinstalling | Edit `C:\ProgramData\Oxee Hermes\oxeegen.env` as administrator | Applied at the next launch |

- A new version replaces the previous one: a single entry stays in "Installed apps".
- When the region changes, every previous Oxeegen key in the file is removed, so that a key for
  another region does not stay in place.
- With an `msiexec` command, users have nothing to do: the `.msi` closes Oxee Hermes before it
  replaces its files, and they open it again. After a manual edit of the file, they must quit
  Oxee Hermes, including its icon next to the clock, then start it again.
- Through GPO, a new version goes through the Upgrades tab (§ 3, GPO), with the same `.mst`.

## 8. Uninstalling

```powershell
msiexec /x "C:\path\OxeeHermesBundled-1.0.7-x64.msi" /qn
```

Or, without the file, finding the install by its name:

```powershell
$app = Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\*' | Where-Object { $_.DisplayName -eq 'Oxee Hermes' -and $_.WindowsInstaller -eq 1 }
msiexec /x $app.PSChildName /qn
```

- The app, the shortcuts and the "Installed apps" entry are removed, as is the
  "Oxee Hermes administration" firewall rule.
- **The machine configuration is kept** (`C:\ProgramData\Oxee Hermes`), so that a reinstall finds
  the key again. To erase it: `Remove-Item 'C:\ProgramData\Oxee Hermes' -Recurse -Force` as
  administrator.
- User data (`%LOCALAPPDATA%\hermes-oxeegen`) is kept.

## 9. Living alongside the `setup.exe` installer

Oxee Hermes also ships as a `setup.exe` installer, which installs for **a single user**, in their
profile, and updates itself. The `.msi` does not see these installs: a deployment runs under the
system account and does not reach users' profiles.

So the `.msi` version does the cleanup: **when a user starts it, it silently uninstalls their
`setup.exe` version**. Its shortcuts disappear, the "Oxee Hermes" entry of their account leaves
"Installed apps", and their data (`%LOCALAPPDATA%\hermes-oxeegen`), shared by both versions, is
kept and taken over by the `.msi` version. A `setup.exe` version installed "for all users" needs
administrator rights: uninstall it by hand.

## 10. Troubleshooting

| Exit code | Meaning |
|---|---|
| `0` | Install succeeded |
| `3010` | Succeeded, but a file was still in use by another program: it will be replaced at the computer's next restart, which the `.msi` never starts itself. Restart the computer before starting Oxee Hermes again |
| `1603` | Failed: run again with `/l*v` and look for `Return value 3` in the log. Common cause: an invalid `OXEEGEN_REGION` |
| `1618` | Another install is in progress: try again later |
| `1925` | Insufficient rights: the command must run as administrator |

| Symptom | What to check |
|---|---|
| The sign-in form shows anyway | Does `oxeegen.env` exist? Is the region `eu` or `us`? Is the key there? |
| "Invalid key" or an authentication error | Does the key match the region? An EU key does not work on the US server. Check it was not truncated when copied. |
| The new key is not used | Did the user fully quit Oxee Hermes, including its icon next to the clock? |

## Known limitations

- **`oxee-hermes` terminal command**: the `.msi` version does not add it to the PATH.
- **Signing**: the `.msi` is not signed yet, release builds included. SmartScreen and some
  antivirus software may warn about it or block it during a manual install; a GPO or Intune
  deployment shows no SmartScreen.
