# Deploying Oxee Hermes on Windows VDI

*Version française : [deploiement-windows-vdi.md](deploiement-windows-vdi.md).*

> **Update of 18 October 2026**: the NSIS `.exe` setup now exists (`scripts\build-bundle.ps1 -Nsis`,
> see `oxeegen/README.md`). It covers the `perMachine` install, the PATH, signing of the setup and
> the absence of built-in updates. It is still limited to commit builds.

Analysis of 16 October 2026 on commit `dc241b33`. "Inference" marks what was not proven by the
code or by a test.

## In short

- **For VDI, MSIX is the best-suited format.** The major platforms can mount it without
  installing it in each machine: *MSIX App Attach* on Azure Virtual Desktop, MSIX App Attach and
  App Layering at Citrix, App Volumes at VMware. The app lives in the image or in an attached disk,
  and stays read-only. It needs an MSIX signed with a certificate the desktops trust (an enterprise
  certificate pushed by GPO or Intune).
- **An `.exe` installer (NSIS) is feasible**, but the build chain only accepts MSIX today. It has
  to be opened up, the setup signed, the PATH handled and the built-in updates turned off.
  Estimate: 2 to 4 days of development and testing, plus a maintenance cost at each upstream
  upgrade.
- **MSI is not recommended**: about 37,000 files become 37,000 components, with a risk on the 2 GB
  CAB limit, and the model handles neither the PATH nor the protocol.
- **Whatever the format**, a "VDI" build variant without built-in updates is needed (the image is
  the reference), and persistent profiles (FSLogix) to avoid redoing the first launch at every
  sign-in.

## 1. What depends on MSIX today

| Item | Current state | Without MSIX |
|---|---|---|
| Build target | `win.target: ['msix']` only (`electron-builder.config.cjs:237`, `scripts/bundles/desktop.py:99`) | Add `nsis` |
| Format allow-list | `prepare-packaging-tools.mjs:62-65` (`dir`, `msix`, `zip`), `run-electron-builder.mjs:43-45, 170-174` | To open up, and add the NSIS tools to the prepared tools (`prepared-packaging.mjs`) |
| Signing | `batch-sign-binaries.mjs:404-431` signs only `.msix` and the produced exe | The `setup.exe` and the uninstaller would come out **unsigned without any error**: to fix |
| `oxee-hermes` commands | MSIX execution aliases (`before-build.mjs:143-182`) | No more command: the installer must add `…\resources\agent-payload\bin` to the PATH (machine, so admin) |
| Updates | `app-installer` fixed for the bundled Windows build (`write-build-stamp.mjs:251-256`) | The check answers "up to date". But if `updates.desktop_feed_base_url` is set, "Apply" would install an MSIX beside it. The `external` stamp is needed |
| Copilot key | MSIX extension (`before-build.mjs:84-120`) | Lost (irrelevant in VDI) |
| `oxee-hermes://` link | Registered at launch in HKCU (`deep-link-protocol.ts`) | Also works outside MSIX |
| Notifications | AUMID `com.oxeegen.*` (`main.ts:1858`) | NSIS shortcuts reuse the same AUMID, so it works |
| Python payload | User copy of python, node and npm in `%LOCALAPPDATA%\hermes-oxeegen\tools` (`pm/user_facing.py`) | Same behavior (useless outside MSIX but harmless) |

Traces of an old NSIS support exist upstream (`desktop-uninstall.ts:296-303`,
`hermes_cli/gui_uninstall.py:62-66`), but no Windows build or update path outside MSIX is wired
yet.

**NSIS, what electron-builder offers** (27.0.0-alpha.6):
- `perMachine` (install into Program Files), silent install `/S`, folder `/D=`, scope `/allusers`
  or `/currentuser`;
- custom `.nsh` scripts, for example for the PATH;
- 7z compression. After trimming, the payload is 2.1 GB uncompressed and the MSIX 1.0 GB
  compressed; the setup should fit under the NSIS limit of about 2 GB (inference, to be measured).
- At install time, NSIS unpacks 37,000 files; with Defender it is slow but one-off (in the image).

## 2. VDI-specific points, whatever the format

**Multi-session (several users on the same machine)**: compatible.
- Ephemeral ports for the backend and the gateway.
- Per-user control pipe (`\\.\pipe\hermes-gateway-<hash of HERMES_HOME>`), restricted by SID to its
  owner.
- Single-instance lock, data and gateway: everything is per user.
- Only fixed port: 8642, for the API server, which is not enabled by default.

**Data written per user**:

| Location | Content | Persistence |
|---|---|---|
| `%LOCALAPPDATA%\hermes-oxeegen` | Config, `.env` (Oxeegen region and keys), sessions, logs, tool copies, cache | Local: persisted only with a profile container (FSLogix) |
| `%APPDATA%\Oxee Hermes-oxeegen` | Electron app state, Chromium caches | Roaming |
| `%USERPROFILE%\.local\state\hermes\gateway-locks` | Gateway locks | Profile |

**First launch** (inference):
- the data folder is created and the skills are copied;
- the gateway starts (up to 60 s);
- at the first use of the terminal or of an MCP server, python, node and npm are copied into the
  profile: a few hundred MB per user.

**Without FSLogix, all of this starts over at every sign-in**, including entering the API key. The
key could also be pre-provisioned by IT: the region's `OXEEGEN_API_KEY` variable, or a `.env` file
dropped at logon.

**Updates**: in VDI, the image cycle carries them. A build variant with the
`updateMechanism: 'external'` stamp is needed (`write-build-stamp.mjs:251-269`). Today, no option
forces it for a bundled build.

**Configuration**: the Oxeegen managed scope comes from the payload, so it is fixed by the image,
and users cannot bypass it. Region and keys stay per user.

**On-demand installs**: a feature removed from the payload (a messaging connector, for example)
installs over the network into the profile. `HERMES_DISABLE_LAZY_INSTALLS=1` prevents it, but also
blocks the first-launch tool copies: to avoid.

**Isolation gaps found** (minor):
- the `gateway-locks` folder is shared with an official Hermes of the same user; coexistence is
  handled ("starting this home's gateway beside it");
- the gateway autostart (scheduled task) is created only by the `hermes gateway install` command,
  never by the desktop.

## 3. Recommendation

1. **Aim for MSIX with App Attach** if the platform allows it (recent AVD, Citrix, Horizon):
   - no format work;
   - it needs an Oxeegen or enterprise signing certificate, and the "VDI" variant without
     built-in updates (point 3).
2. **Plan the `perMachine` NSIS `.exe` only if IT tooling requires it** (dropped into an existing
   image, a deployment tool without MSIX). Work:
   - allowed formats and tools;
   - signing of the setup;
   - PATH script;
   - `external` stamp;
   - silent install and uninstall tests.
3. **In both cases**:
   - "VDI" build variant: `external` stamp, no update feed;
   - FSLogix (or equivalent) for `%LOCALAPPDATA%\hermes-oxeegen`;
   - optional pre-provisioning of the region and key by IT.

**To clarify on the infrastructure side**:
- the platform (AVD, Citrix, Horizon) and its version;
- multi-session or not;
- persistent profiles or not (FSLogix?);
- the deployment tool (Intune, SCCM, GPO, golden image);
- the certificate policy.
