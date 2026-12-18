# Handoff: the Oxee Hermes Windows installation system

*Version française : [handoff-installation.md](handoff-installation.md).*

This document is a technical handoff. It describes what was built to install Oxee Hermes on
Windows (`setup.exe`, `.msi`, `.mst` and PowerShell scripts), where each piece lives, how to run
them and what remains open. The guide for client administrators is
[installation-msi.en.md](installation-msi.en.md): it is the reference for usage, and this handoff
does not repeat it.

State as of 18 December 2026: `main` (local branch `wip/1.0.7-merge`), on the upstream v1.0.7
base. 1.0.7 is being prepared: no tag and no release yet. Oxee Hermes follows upstream's version
numbers, test builds included. The latest published release is 1.0.4 (15 December 2026), without a macOS `.dmg` for lack of a
Mac runner at GitHub.

## 1. Overview

There are two Windows installers, which do not see each other.

| | `setup.exe` (NSIS) | `.msi` (WiX) |
|---|---|---|
| File | `OxeeHermesBundled-Setup-X.Y.Z-x64.exe` | `OxeeHermesBundled-X.Y.Z-x64.msi` (~850 MB, ~38,000 files, 2.5 GB installed) |
| Audience | End user, or VDI desktop | Administrator: GPO, Intune, SCCM |
| Scope | Chosen on the first page: "just me" (no admin, `%LOCALAPPDATA%\Programs`) or "all users" (Program Files). Silent: `/S [/allusers]` | Always per machine, in `C:\Program Files\Oxee Hermes`, silent (`oneClick`) |
| Updates | electron-updater, from the Oxeegen GitHub releases, plus a **delta** (changed files only) | None in the app (`updateMechanism: 'external'`): the admin deploys the next `.msi` |
| Oxeegen key | Entered by the user at first launch | Optional at install time (MSI properties), written to the machine file |
| `oxee-hermes` command | `.cmd` shims in `$INSTDIR\cli`, added to the PATH | No (known limitation) |
| Admin access over the network | No | Optional: web app on port 9119, behind a username and a password |

User data always lives in `%LOCALAPPDATA%\hermes-oxeegen` and is never deleted by an uninstall.
When a user starts the `.msi` version, it silently uninstalls their per-user `setup.exe` version
(`oxeegen-retire-setup.ts`).

**The local backend never updates from Nous Research.** Three locks prevent it:

- the desktop's `checkBackendUpdates` runs only in remote connection mode;
- `source_check._unsupported_reason` refuses an embedded payload without `.git`;
- `update_contract.evaluate_update_admission` refuses too, since the payload is the desktop app's
  sealed steward.

On the other hand, the "Backend update available" button of a **remote** gateway runs
`hermes update` on that server, from its origin.

## 2. File map

| Path | Role |
|---|---|
| `scripts/build-bundle.ps1` | Entry point of the Windows build. Without options it produces the MSIX; `-Nsis` the setup.exe; `-Msi` the .msi. `-Version X.Y.Z` makes a release build (without it, a commit build). |
| `apps/desktop/electron-builder.config.cjs` | `nsis` blocks (assisted, `perMachine: false`, `allowElevation`, `differentialPackage` on a channel), `msi` (`perMachine`, `oneClick`, `upgradeCode` **fixed for life** `63071DFB-63AD-4268-8D9A-7EE6770418ED`, `-ext WixUtilExtension`), `msiProjectCreated` and `extraResources` (copies `oxeegen-machine-config.ps1` into `resources\`) |
| `apps/desktop/scripts/oxeegen-msi-project.mjs` | `msiProjectCreated` hook: injects the properties and the custom actions into electron-builder's `.wxs`, anchored before `<MediaTemplate` (the build fails if the template changes) |
| `apps/desktop/scripts/oxeegen-machine-config.ps1` | Deferred custom action run as SYSTEM: writes `C:\ProgramData\Oxee Hermes\oxeegen.env` and manages the admin access firewall rule |
| `apps/desktop/scripts/oxeegen-admin-hash.py` | Computes the admin password's scrypt hash with the app's own Python |
| `apps/desktop/electron/oxeegen-retire-setup.ts` | When an `.msi` version starts, uninstalls that user's per-user `setup.exe` |
| `apps/desktop/scripts/patch-electron-builder-makensis.mjs` (+ `.test.mjs`) | Makes electron-builder run `makensis.exe` instead of `makensis.cmd` (§ 9) |
| `apps/desktop/electron/oxeegen-managed.ts` | Reads the machine file at every start (region + key, web keys) and composes the managed scope |
| `apps/desktop/electron/oxeegen-gateways.ts` (+ `.test.ts`) | `HERMES_GATEWAY_n` lines: reconciliation with the user's connection registry, and locks |
| `apps/desktop/scripts/write-build-stamp.mjs` | Build stamp: `win32: { nsis: 'electron-updater', msi: 'external' }` |
| `apps/desktop/electron/updater/oxeegen-msi-updates.test.ts` | Checks that an `.msi` neither looks for nor downloads an update |
| `apps/desktop/electron/updater/oxeegen-delta-*.ts`, `oxeegen-delta.mjs` | App side of the setup.exe delta update |
| `apps/desktop/scripts/oxeegen-delta-swap.ps1` | Swaps the old and new folders after a delta, then relaunches |
| `oxeegen/scripts/packaged/build-deltas.mjs`, `apply-delta.mjs` | Building, in CI, the deltas from the last 3 releases, and applying them |
| `apps/desktop/packaging/oxeegen-installer.nsh`, `oxeegen-cli.ps1` | NSIS include: `oxee-hermes*` shims, user or machine PATH, payload archive, update progress |
| `oxeegen/scripts/new-oxeegen-mst.ps1` | Builds a client's `.mst` transform (for GPO) |
| `oxeegen/scripts/packaged/windows-msi-test.ps1` | CI test of the `.msi`: install, redeploy, uninstall, no key in the logs |
| `oxeegen/scripts/packaged/windows-install-test.ps1` | CI test of the setup.exe (install and delta update) |
| `oxeegen/scripts/github-workflows.sh` | Leaves only the `oxeegen-*.yml` workflow active on GitHub (the 58 upstream workflows are disabled) |
| `.github/workflows/oxeegen-release.yml` | Jobs `windows` (setup.exe + deltas), `windows-install-test`, `windows-msi`, `windows-msi-test`, `macos`, then the release draft |
| `oxeegen/docs/installation-msi.md`, `.en.md` | Administrator guide, in French and in English |

## 3. The `.msi`

### Public properties (WiX, injected by `oxeegen-msi-project.mjs`)

| Property | Attributes | Default |
|---|---|---|
| `OXEEGEN_REGION` | `Secure` | `eu` |
| `OXEEGEN_API_KEY` | `Secure Hidden` | — |
| `BRAVE_SEARCH_API_KEY` | `Secure Hidden` | — |
| `FIRECRAWL_API_KEY` | `Secure Hidden` | — |
| `HERMES_GATEWAYS` | `Secure Hidden` (for the tokens it holds) | — |
| `OXEEGEN_ADMIN_PASSWORD` | `Secure Hidden` | — |
| `OXEEGEN_ADMIN_USERNAME` | `Secure` | `admin` (applied by the script) |

### Custom actions

1. `OxeegenSetMachineConfig` (immediate, `HideTarget`): stores in the hidden property
   `OxeegenWriteMachineConfig` the command line
   `powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "[APPLICATIONFOLDER]resources\oxeegen-machine-config.ps1" -Region … -ApiKey … -BraveKey … -FirecrawlKey … -Gateways … -AdminUsername … -AdminPassword …`.
2. `OxeegenWriteMachineConfig` (deferred, `WixQuietExec64`, `Impersonate="no"` so SYSTEM,
   `Return="check"`, `HideTarget`): runs after `InstallFiles`.

They run only if one of the properties (keys, gateways, admin password) is supplied, and never
during an uninstall (`(… OR OXEEGEN_ADMIN_PASSWORD) AND NOT (REMOVE~="ALL")`).

3. `OxeegenCloseApp` (deferred, SYSTEM, `Return="ignore"`, right after `InstallInitialize`): in
   every session, stops each process started from the install folder, then waits for them to end
   (30 s at most). The app ignores Restart Manager's close request and stays in the notification
   area: without this action, `app.asar` and the exe stayed in use, replaced only at the next
   restart, and the next launch mixed the old `app.asar` with the new files
   (`ERR_MODULE_NOT_FOUND`, reproduced in Sandbox).
4. `OxeegenRemoveAdminFirewallRule` (deferred, SYSTEM, `Return="ignore"`): removes the firewall
   rule on uninstall, never during an upgrade (`REMOVE~="ALL" AND NOT UPGRADINGPRODUCTCODE`).

**Upgrade:** `<MajorUpgrade Schedule="afterInstallExecute">` and `REBOOT=ReallySuppress`
(`withUpgradeAfterInstall`). By default, WiX removes the old version before installing the new
one: the `.hpkg` files (Python archives of the SDKs, held open by the running Python) were scheduled
for deletion at restart, the new version did not rewrite them ("Won't Overwrite", same hash) and the
forced restart (1641) erased them: `No module named 'openai'`. Now the new version installs first,
the old one is removed afterwards, and the `.msi` never restarts the computer (code 3010 at worst).

**Why not the IniFile table:** Windows Installer writes IniFile values in clear into a `/l*v` log,
even when the property is hidden. Here the key, the command line that carries it and both targets
are hidden: no msiexec log holds a key. This is checked by the CI test and in Sandbox.

**The machine file is not a component:** an uninstall, or an upgrade deployed without properties,
leaves it intact, manual edits included.

### The `oxeegen-machine-config.ps1` script

- **Validation:** with an Oxeegen key, a region other than `eu`/`us` gives `exit 1`, that is 1603,
  and nothing is installed. A malformed `HERMES_GATEWAYS` entry fails the same way. The message
  names the entry's number, never its content, which may hold a token.
- **ACLs:**
  - the `C:\ProgramData\Oxee Hermes` folder gets `/inheritance:r` then, by SID so as not to depend
    on the Windows language: SYSTEM (`S-1-5-18`) and Administrators (`S-1-5-32-544`) full control,
    Users (`S-1-5-32-545`) read;
  - the existing file gets `icacls /reset` to inherit from the folder (`/T` would strip every rule
    from it).
- **Merge rules:** lines added by hand are kept.
  - An Oxeegen key replaces `OXEEGEN_REGION` and **every** `OXEEGEN_*API_KEY` line, so that a key
    for another region does not survive.
  - Each web key replaces only its own line.
  - `-Gateways` (entries `Name|URL|token|base64-image|description`) replaces every
    `HERMES_GATEWAY_\d+`, `_DESCRIPTION` and `_IMAGE` line, and the folder's `gateway-N.png|jpg`
    files; `none` removes them all. An image that is neither PNG nor JPEG fails the install.
  - A property not supplied leaves its line as it is.
- **Admin access:** with `-AdminPassword` (other than `none`), the script validates the username,
  computes the hash with `oxeegen-admin-hash.py` (password passed through an environment variable,
  never as an argument), writes `OXEEGEN_ADMIN_USERNAME` and `OXEEGEN_ADMIN_PASSWORD_HASH`, and
  creates the inbound rule "Oxee Hermes administration" (TCP 9119, Domain and Private profiles, the
  port and the app's Python). `none` removes the lines and the rule.
- **Writing:** UTF-8 without BOM, into a `.tmp` file then renamed (`Move-Item -Force`).
- **The script prints nothing:** msiexec logs whatever a custom action prints.

### The machine file `C:\ProgramData\Oxee Hermes\oxeegen.env`

```ini
OXEEGEN_REGION=eu
OXEEGEN_API_KEY=sk-...                # or OXEEGEN_EU_API_KEY / OXEEGEN_US_API_KEY (takes precedence)
BRAVE_SEARCH_API_KEY=...
FIRECRAWL_API_KEY=fc-...
HERMES_GATEWAY_1=Customer support|https://support.client.com|token
HERMES_GATEWAY_1_DESCRIPTION=Answers support questions   # the bot's "Description" field
HERMES_GATEWAY_1_IMAGE=gateway-1.png                     # the bot's icon, a file in the same folder
HERMES_GATEWAY_2=Accounting|https://accounting.client.com   # no token: each user signs in
OXEEGEN_ADMIN_USERNAME=admin
OXEEGEN_ADMIN_PASSWORD_HASH=scrypt$16384$8$1$...$...     # never the password
```

Each line's name is the gateway's **and** its bot's. At startup, `oxeegen-gateways.ts` reads the
image (2 MB at most) and computes a revision (hash of the name, description and image). The
connection row sent to the renderer carries `adminAgent`. The Bots plugin
(`src/plugins/hermes-bots/oxeegen-admin-agents.ts`) then applies that agent to the gateway's own
agent, its `default` profile: one gateway, one bot. It sets the description (`profiles.configure`),
the avatar (`profiles.set_asset`), then the title and the revision in `ui_meta`. That agent's soul,
chats and settings do not change. Another computer or a later start writes nothing as long as the
revision is the same. Users cannot delete the bot.

On macOS, the equivalent path is `/Library/Application Support/Oxee Hermes`, and on Linux
`/etc/oxee-hermes` (`machineConfigDir`). In dev, the app reads
`<checkout>/.dev-home/machine/oxeegen.env`, never the system file.

## 4. How the app reads it

### `oxeegen-managed.ts` (at startup, `applyOxeegenManagedScope`)

- **Parser:** `parseEnv` accepts a BOM, CRLF, `#`, `export` and quotes. `parseMachineConfig`
  requires a region known to `oxeegen.json` and a key. If the connection is invalid, it is ignored
  and logged, and the user gets the sign-in form again.
- **Composed scope:** the app composes a managed scope in `userData/oxeegen-managed` (that is
  `%APPDATA%\Oxee Hermes-oxeegen\oxeegen-managed`), rewritten at every start. It holds:
  - `config.yaml`: the shipped one, plus `oxeegen.managed_region`, which makes Settings show "Set by
    your administrator";
  - `defaults.yaml`: with both web keys, the `search_backend: brave-free` /
    `extract_backend: firecrawl` split (`webSplit`), which users can still change;
  - `.env` (mode 600): region, key, base URL and web keys. This managed `.env` wins over the user's
    `.env` and refuses writes to it.
- **Environment variable:** `HERMES_MANAGED_DIR` points every spawned process at that scope.
  Without a machine file, the shipped scope applies.
- **Admin access:** `parseMachineAdminAccess` reads the username and the hash. When valid, they add
  the web app on `0.0.0.0:9119` and the dashboard's `basic_auth` to the composed scope. When
  invalid, the access stays closed and this is logged.
- **The agent's terminal:** its terminal environment excludes the managed keys. If the agent says
  "no key", that proves nothing: check `agent.log`.

### `oxeegen-gateways.ts` (`adminGateways.sync()` in `app.whenReady`, before the first connection resolution)

- **Format:** `parseMachineGateways` sorts the lines by number and expects `Name|URL[|token]`. The
  URL is normalized, and a duplicate line by URL is ignored and logged without its value.
- **Reconciliation (`reconcileAdminGateways`):**
  - entries the admin removed go first;
  - a gateway the user already had, at the same URL, is **adopted**, then given back as it was
    when the line is removed;
  - the same name at a new URL is the same gateway, moved: the id, which owns the bot chats, is
    kept;
  - the label is made unique (`uniqueLabel`);
  - `authMode` is `token` with a token, otherwise `oauth`.
- **The admin's memory:** `userData/oxeegen-gateways.json` (written with `writeSecretFileAtomic`,
  **before** the registry) remembers which entries belong to the admin.
- **Locks:**
  - `assertSave` refuses any change to the label or the connection fields;
  - `assertRemove` refuses deletion;
  - the IPC exposes `adminManaged: true`, which the renderer shows as "Set by your administrator"
    (`src/oxeegen/strings.ts`).
- **Strict read:** `readStrict()` is used so that an unreadable registry is never rewritten from an
  empty list.
- **Not supported:** SSH and proxy headers (Cloudflare Access).
- **Token:** on the server side it must be fixed (`HERMES_DASHBOARD_SESSION_TOKEN`, at least 32
  characters, for example `openssl rand -hex 32`). Otherwise the remote Hermes generates a new one
  at every start.

## 5. The `.mst` (GPO)

GPO software installation passes no msiexec properties. `new-oxeegen-mst.ps1` therefore builds one
transform per client. It works with PowerShell 5.1, through the `WindowsInstaller.Installer` COM
object, without the Windows SDK.

```powershell
.\new-oxeegen-mst.ps1 -Msi .\OxeeHermesBundled-1.0.7-x64.msi -Region eu -Out .\client-a.mst [-Brave] [-Firecrawl] [-AdminPassword [-AdminUsername support]] [-Gateway @{ Name = '…'; Url = 'https://…'; Image = 'https://…/logo.png'; Description = '…' }, ...]
```

- **Entering keys:** each key is asked for, masked (`Read-Host -AsSecureString`), to stay out of
  the history. **Paste with a right-click**: Ctrl+V corrupts the masked prompt, as seen in Sandbox.
  `-ApiKey`, `-BraveKey`, `-FirecrawlKey` and `-AdminPasswordText` exist for scripts. The admin
  password is asked for twice; `none` removes the access.
- **Constraints:** a key must hold neither a space nor `"`, since the custom action passes it
  between quotes; an admin password must not hold `"`. In a gateway, `"`, `;` and `|` are not allowed, nor spaces in the token.
- **Method:** the script copies the `.msi` into `%TEMP%`, writes (`UPDATE`/`INSERT`) the rows into
  the `Property` table, then `GenerateTransform`. `CreateTransformSummaryInfo` is called with
  errors `0x3F` and validation `0`: **no product or version check**, so the same `.mst` applies to
  the next `.msi` builds. This is verified: a `.mst` made on one build applies to the next.
- **Final check:** the script reapplies the `.mst` to the `.msi` and shows the region and the keys
  **masked** (first 4 characters and length). Of the password, it shows only the length.
- **Declaring it in the GPO:** the `.mst` is declared in the package's Modifications tab, in
  **Advanced** mode from the start. It cannot be added afterwards.
- **Security:** **the key is in clear in the `.mst`.** The share must be restricted to the
  client's computers.

## 6. Release CI (`oxeegen-release.yml`)

1. The `windows` job runs `build-bundle.ps1 -Nsis -Version $version`, then builds the deltas from
   the last `DELTA_RELEASES: 3` releases (for 1.0.7: 0.8.5, 0.8.6 and 1.0.4).
2. The `windows-install-test` job tests the setup.exe install and the delta update.
3. The `windows-msi` job runs `build-bundle.ps1 -Msi -Version $version`. electron-builder downloads
   WiX; `light` takes about 20 minutes. The artifact holds the `.msi` and `new-oxeegen-mst.ps1`.
4. The `windows-msi-test` job runs `windows-msi-test.ps1`, with fake keys and two gateways. It
   checks:
   - the install, the Program Files folder and a single entry in Apps & features;
   - the machine file, and that only SYSTEM and Administrators can write to it;
   - a redeploy with only a new Brave key: that line changes, the others stay;
   - the uninstall: the app goes, the machine file stays;
   - no key and no token in the 3 `/l*v` logs.
5. Release: **a failing `.msi` does not block the release** (no more than macOS). Only an `.msi`
   that passed its test joins the draft; otherwise a `::warning::` reports it.

The `.msi` is not signed.

**Triggers:**
- a push of `main` runs nothing;
- `workflow_dispatch` (input `version`) builds and tests everything without creating a release:
  the "Draft GitHub release" job runs only on a `v*` tag;
- a pushed `vX.Y.Z` tag builds, tests, then creates the release **as a draft**; it is published by
  hand after checking. Push the tag with `git push origin <commit>:refs/tags/vX.Y.Z`: the local tag
  of the same name is often upstream's (it is for `v1.0.4` and `v1.0.7`) and must not move;
- a release file is replaced with `gh release upload vX.Y.Z <file> --clobber` (done for
  `new-oxeegen-mst.ps1` in 1.0.4).

**macOS:** GitHub's arm64 Mac runners are often unavailable ("job was not acquired"). The job is
then cancelled without blocking the release; rerun it later, it adds the `.dmg` to the same draft.

## 7. How to

### Build the `.msi` locally

The build runs on the Windows host, not in WSL:

1. Commit in WSL.
2. In the Windows checkout `C:\Users\herre\dev\oxeegen-build` (remote `origin` = the WSL
   repository): `git fetch origin <branch> && git merge --ff-only FETCH_HEAD`. The checkout must be
   clean.
3. Run `scripts\build-bundle.ps1 -Msi [-Version X.Y.Z]` **detached**, with `Start-Process` on a
   `.ps1`, otherwise the end of the session kills it. Allow about 55 minutes. `HERMES_HOME` is
   `C:\Users\herre\dev\oxeegen-build-home`.
4. The result lands in `apps\desktop\release\`.

### Make a client's `.mst`

See § 5. For a test, use a fake key. Never create a client `.mst` with a real key from the dev
tooling.

### Deploy

- **Command line, Intune or SCCM:** see the `msiexec /i … /qn OXEEGEN_REGION=…` commands in
  `installation-msi.en.md` § 3.
- **With PowerShell:** pass a single `-ArgumentList` string for `HERMES_GATEWAYS`, otherwise
  PowerShell mangles the quotes.
- **With a `.mst`:** `msiexec /i file.msi TRANSFORMS=client.mst /qn`.
- **Same version, new keys:** add `REINSTALL=ALL REINSTALLMODE=vomus`.

### Test in Windows Sandbox

- **Files:** everything is in `C:\Users\herre\dev\msi-sandbox\` (outside the repository).
  - `oxee-msi.wsb` mounts `release\` read-only on `C:\msi` and `msi-sandbox\` writable on
    `C:\test`. It holds **`<vGPU>Disable</vGPU>`**, without which you get "connection lost".
  - `msi\` holds the 0.8.6, 0.9.0, 1.0.4 and 1.0.7 `.msi` files, and the 0.8.6 `setup.exe`;
  - `upgrade-repro.ps1`: installs 0.9.0 with a fake key, lets you open the app and send a
    message, upgrades to 1.0.4 with the app open, then writes `out\upgrade-repro.txt` (UTF-16) and
    both msiexec logs; `upgrade-1.0.7.ps1` runs the same test from 1.0.4 to 1.0.7
    (`out\upgrade-1.0.7.txt`);
  - `install.ps1` (key asked for, masked), `mst-test.ps1` (retries on error 1618: a fresh Sandbox
    runs its own installs during the first minutes), `set-key.ps1` (rewrites the key if the paste
    failed) and `web-keys-diag.ps1` (shows the masked keys, the composed scope and the
    "Web search via" lines of `agent.log`).
- **Copies to refresh:** the scripts in `C:\test` are copies. After changing
  `new-oxeegen-mst.ps1`, copy it again into `msi-sandbox\`.
- **Execution policy:** every new PowerShell window needs `Set-ExecutionPolicy -Scope Process Bypass`.
- **Checks:**
  - no sign-in form at first launch;
  - "Set by your administrator" in Settings;
  - the model answers;
  - a launch as a standard user works;
  - the key is absent from the log.

### Drive Windows from WSL

From WSL, go through `powershell.exe`, logging into `C:\Users\herre\dev\*.log` (UTF-16 encoded).
Builds run detached (`Start-Process` on a `.ps1`), with a guard that refuses a tree different from
the expected commit. **If WSL interop with Windows `.exe` files is broken**, run `wsl --shutdown`
from Windows, then reopen the session.

## 8. Security rules (non-negotiable)

- **Real keys:** never read or display a real key. This covers
  `%LOCALAPPDATA%\hermes-oxeegen\.env`, the Sandbox's `oxeegen.env`, the logs and real `.mst`
  files. Only masked forms (4 characters and length) are allowed.
- **Tests:** CI and test scripts use fake keys only.
- **User paths:** never hardcode `~/.hermes`, nor touch the user's real data.
- **GitHub:** no push and no publishing (tags, releases) without explicit consent, action by
  action.
- **Known exposure:** on the computer, every user of the machine can read the key. This is
  intended, since the app runs under each user's account, and documented. A gateway token gives
  full access to the remote agent.

## 9. Known pitfalls

- **Gateway token:** without a fixed `HERMES_DASHBOARD_SESSION_TOKEN` on the server, the bots lose
  access when the remote Hermes restarts.
- **setup.exe then `.msi`:** the `.msi` version uninstalls the per-user setup.exe at launch. A
  setup.exe installed "for all users" still has to be uninstalled by hand.
- **App open during an upgrade:** the app ignores Restart Manager (notification area icon).
  `OxeegenCloseApp` closes it; do not remove it.
- **"Didn't close normally" notice:** the app shows it when it was not quit normally, and
  `OxeegenCloseApp` stops it by force. `oxeegen-closed-by-installer.ts` drops it when the version
  changed, or when `oxeegen.env` was rewritten since the previous launch. A plain repair, without
  properties, can still show it.
- **Upgrade order:** do not go back to the default `MajorUpgrade`, or the `.hpkg` files in use
  vanish at restart (§ 3).
- **makensis:** cross-spawn 7.1.2 (pinned for security in `pnpm-workspace.yaml`) escapes a `.cmd`'s
  arguments with `""`, and `makensis.cmd` fails ("unterminated string").
  `patch-electron-builder-makensis.mjs` makes it run `windows\makensis.exe` with `NSISDIR`; it
  throws if electron-builder changes the shape of the patched code.
- **Pre-push hook:** on a big upstream merge, `scripts/check` exceeds the hook's 900 s. Run the
  checks by hand, then push with `--no-verify` (with consent).
- **Starting the delta script:** since 1.0.7, `wrapHandoffForDetachedConsole` (upstream) takes the
  script, its named parameters and the working directory, and passes them through the
  `HERMES_UPDATE_HANDOFF` variable. `oxeegen-delta-client.ts` depends on it.
- **Code 1618:** another install is in progress. Common right after a Sandbox starts.
- **Taking a hand-edited key into account:** the user must quit the app, notification area icon
  included. A redeploy through `msiexec` closes the app itself.
- **electron-builder template:** if it changes (no more `<MediaTemplate`), the `.msi` build fails on
  purpose. Adapt `withMachineConfig`.
- **`upgradeCode`:** never change it, or a new `.msi` installs beside the old one instead of
  replacing it.
- **Delta:** the delta applies only to a **per-user** setup.exe install. Otherwise the app falls
  back to the full setup.exe.
- **Build host:** it suffers intermittent 0xC0000005 crashes (python312.dll, Vite/rolldown).
  Resume from the prepared state (`run-nsis-package.ps1`).

## 10. Quick troubleshooting

| Symptom | Lead |
|---|---|
| Code 1603 | Run again with `/l*v` and look for `Return value 3`. Common causes: invalid region, malformed `HERMES_GATEWAYS` entry |
| Code 1925 | The command was not run as administrator |
| The sign-in form shows anyway | Does `oxeegen.env` exist? Is the region `eu`/`us`? Is the key there? See the app log: `[oxeegen] the Oxeegen connection in … is not applied: …` |
| Authentication error | A key for another region (an EU key does not work on the US server), or a key truncated when pasted |
| Gateway missing | Log: `[oxeegen] HERMES_GATEWAY_n is not applied` (format or duplicate URL) or `the administrator's gateway "…" is not applied: …` |
| Bot connected then disconnected | The server token changed: fix `HERMES_DASHBOARD_SESSION_TOKEN` |
| Web search does not use the admin key | `web-keys-diag.ps1` in Sandbox, or the "Web search via" lines of `agent.log` |

## 11. Work in progress and open items

- **Upgrade with the app open:** validated in Sandbox on 18 December 2026, from 1.0.4 to 1.0.7
  (`upgrade-1.0.7.ps1`): code 0 in 11 min 20 s, app closed, `.hpkg` files present, no file waiting for
  a restart.
- **setup.exe delta:** its launch changed with the 1.0.7 merge. Only unit tests cover it: to try on
  Windows, from a 1.0.7 to a later version.
- **`.mst` with an admin password:** the `.mst` is checked on Windows (fake values), not yet a full
  install in Sandbox, nor the twice-masked prompt.
- **macOS:** no `.dmg` in the 1.0.4 release; rerun the job when GitHub has runners.
- **Providers:** the 1.0 Connections page offers "ChatGPT" as a model provider, against the
  "Oxeegen only" rule: to hide.
- **Functional tests:** the "Oxee Hermes got a new look" welcome screen blocks
  `oxeegen/scripts/functional/`: to adapt to 1.0.
- **Agent page:** the Voice row shows "Openai" (the provider, `tts.provider`) instead of the voice.
- **Repository checks:** `oxeegen.css` (design tokens of the settings column), the 1,075 KiB `.icns`
  files (500 KiB limit) and 3 ty errors in `seed-demo-home.py`.
- **Signing:** the `.msi` is not signed. SmartScreen may warn during a manual install, but not
  during a GPO or Intune deployment.
- **Command line:** no `oxee-hermes` command in the PATH with the `.msi`.
- **Option:** hide "Backend update available" for remote gateways.
