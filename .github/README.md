<p align="center">
  <img src="/oxeegen/assets/generated/icon-256.png" width="96" alt="Oxee Hermes">
</p>

<h1 align="center">Oxee Hermes</h1>

<p align="center">
  <b>Oxeegen's desktop AI agent.</b><br>
  Give it a task in plain words: it reads your files, uses its tools, explains its plan<br>
  and asks before acting, on Oxeegen's models hosted in Europe or the US.
</p>

<p align="center">
  <a href="https://github.com/Oxeegen/OxeeHermes/releases/latest"><img src="https://img.shields.io/github/v/release/Oxeegen/OxeeHermes?label=release&color=5E4AF5" alt="Latest release"></a>
  <a href="/LICENSE"><img src="https://img.shields.io/badge/license-MIT-5E4AF5" alt="MIT"></a>
  <img src="https://img.shields.io/badge/Windows-setup.exe%20%C2%B7%20.msi-5E4AF5" alt="Windows setup.exe and .msi">
  <a href="https://github.com/NousResearch/hermes-agent"><img src="https://img.shields.io/badge/based%20on-Hermes%20Agent%201.0.7-5E4AF5" alt="Based on Hermes Agent 1.0.7"></a>
</p>

<p align="center">
  <img src="/oxeegen/assets/screenshots/hero.gif" width="900" alt="Ask a task, then browse a finished conversation">
</p>

---

## Highlights

- **One provider, nothing to configure.** Pick your region (EU or US), paste your Oxeegen key: the
  agent, its auxiliary tasks, speech-to-text and voice all run on Oxeegen. No other provider can be
  selected, even by accident.
- **An agent, not a chat box.** It reads and writes files, runs commands, browses, schedules jobs and
  delegates to sub-agents, and shows each step it takes.
- **Talk to it.** Dictate with Oxeegen speech-to-text, transcribed as you speak, and hear the answers
  in French voices in Europe or English voices in the US.
- **Works where you are.** The same agent answers on Telegram, Slack, Discord, WhatsApp, email and
  ~20 other platforms, and runs scheduled tasks while you are away: their results land in an Inbox.
- **Bots.** Long-lived agents with their own profile, memory and chat, alone or in group rooms, on
  this computer or on a remote Hermes gateway.
- **In French.** The whole interface, Bot Mode included, follows the system language.
- **It suggests the next step.** After a reply, the message box can offer your next message in grey;
  accept it with one key, or turn it off in Settings › Appearance.
- **Kept up to date.** Settings › About shows what is new in the installed version and installs the
  next release from GitHub in one click.
- **Ready for IT.** An `.msi` installs it for every user of a computer, with the region, key, remote
  gateways and an optional administration web page set by the administrator.

## Features

### Ask, follow, review

Describe the task; Oxee Hermes explores, acts, and keeps a readable record of what it did: files read,
commands run, results as text and tables.

<img src="/oxeegen/assets/screenshots/02-conversation.png" alt="A report summarised into five points and a table">

<img src="/oxeegen/assets/screenshots/04-invoices.png" alt="Overdue invoices found and a reminder drafted">

<details>
<summary>Dark theme</summary>

<img src="/oxeegen/assets/screenshots/03-conversation-dark.png" alt="The same conversation in the dark theme">
</details>

### Oxeegen models

The model menu lists Oxeegen's chat models only (Max, Pro, Ultra, Flash, Instant), with the reasoning
effort next to it. Region, key and models live in a managed configuration shipped with the app;
background tasks (titles, compression, image analysis…) run on the same model.

<img src="/oxeegen/assets/screenshots/05-model-picker.png" alt="Model menu limited to Oxeegen models">

### Routines

Weekly sales summary, invoice reminders, competitive watch: write the instruction, pick when, choose
where the result is delivered. Results land in the Inbox, where you can carry on the conversation.

<img src="/oxeegen/assets/screenshots/06-cron.png" alt="A routine with its instruction, frequency, next run and history">

### Skills and plugins

The Market lists the skills and plugins the agent can use, starting with those published and reviewed
by Oxeegen; turn them on or off for each agent.

<img src="/oxeegen/assets/screenshots/07-capabilities.png" alt="The Market's skills, Oxeegen's first">

### Messaging

Under Connections, link the agent to Telegram, Slack, Discord, WhatsApp, Signal, email, SMS and more.

<img src="/oxeegen/assets/screenshots/08-messaging.png" alt="Messaging platforms to set up">

### Voice

A fixed chain: Oxeegen speech-to-text, the agent, Oxeegen voice. Each agent has its own voice, picked
on its Voice page; the models are shown, not chosen.

<img src="/oxeegen/assets/screenshots/09-settings-voice.png" alt="An agent's voice page with the French voices">

### A workspace that gets out of the way

One navigation rail (chats, agents, connections, market, library, routines, inbox, settings) and a
chats panel, grouped by agent, that folds away to leave the whole window to the conversation.

<img src="/oxeegen/assets/screenshots/sidebar.gif" width="900" alt="The chats panel folds away and opens again">

## Install

**Windows 10 / 11 (x64):** download `OxeeHermesBundled-Setup-<version>-x64.exe` from the
[latest release](https://github.com/Oxeegen/OxeeHermes/releases/latest) and run it.

- Install **for me** (no admin rights) or **for all users** (Program Files, admin). Silent install:
  `/S`, plus `/allusers` for the machine.
- The installer is not signed yet: SmartScreen shows a warning, click **More info**, then
  **Run anyway**.
- On first launch, choose your region and enter your Oxeegen API key.
- The `oxee-hermes` command is added to the PATH.

**For IT:** deploy `OxeeHermesBundled-<version>-x64.msi` from the same release to install it for every
user of a computer (GPO, Intune, SCCM). The region, the key and the rest of the configuration come from
a transform (`.mst`) made with `new-oxeegen-mst.ps1`. Guide:
[installation-msi.en.md](/oxeegen/docs/installation-msi.en.md) (French:
[installation-msi.md](/oxeegen/docs/installation-msi.md)).

Oxee Hermes keeps its own data folder (`%LOCALAPPDATA%\hermes-oxeegen`) and runs side by side with an
official Hermes install.

- [What the fork changes, and how it is built](/oxeegen/README.md)
- [Security policy](/.github/SECURITY.md)

## Based on Hermes Agent

Oxee Hermes is a fork of [Hermes Agent](https://github.com/NousResearch/hermes-agent) (MIT,
© 2025 Nous Research) by [Oxeegen](https://github.com/Oxeegen), based on Hermes Agent v1.0.7 (18 December 2026).
Everything Oxee Hermes changes lives in
a small, regenerable layer (`oxeegen/`, `apps/desktop/src/oxeegen/`, the Oxeegen model provider plugin
and a few guarded hooks), so upstream releases can still be merged. Thanks to the Nous Research team
for the agent this is built on.

License: [MIT](/LICENSE).
