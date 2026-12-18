# Handoff : le système d'installation Windows d'Oxee Hermes

*English version: [handoff-installation.en.md](handoff-installation.en.md).*

Ce document sert de passation technique. Il décrit ce qui a été mis en place pour installer Oxee
Hermes sur Windows (`setup.exe`, `.msi`, `.mst` et scripts PowerShell), où se trouve chaque pièce,
comment les faire tourner et ce qui reste ouvert. Le guide destiné aux administrateurs clients est
[installation-msi.md](installation-msi.md) : il fait foi pour l'usage, et ce handoff ne le répète
pas.

État au 18/12/2026 : `main` (branche locale `wip/1.0.7-merge`), sur la base upstream v1.0.7. La
1.0.7 est en préparation : ni tag ni release. Oxee Hermes suit les numéros de version de l'upstream,
builds de test compris. La dernière release publiée est la 1.0.4 (15/12/2026), sans
`.dmg` macOS faute de machine Mac chez GitHub.

## 1. Vue d'ensemble

Il existe deux installeurs Windows, qui ne se voient pas l'un l'autre.

| | `setup.exe` (NSIS) | `.msi` (WiX) |
|---|---|---|
| Fichier | `OxeeHermesBundled-Setup-X.Y.Z-x64.exe` | `OxeeHermesBundled-X.Y.Z-x64.msi` (~850 Mo, ~38 000 fichiers, 2,5 Go installés) |
| Public | Utilisateur final, ou poste VDI | Administrateur : GPO, Intune, SCCM |
| Portée | Choix à la 1ʳᵉ page : « pour moi » (sans admin, `%LOCALAPPDATA%\Programs`) ou « pour tous » (Program Files). En silencieux : `/S [/allusers]` | Toujours par machine, dans `C:\Program Files\Oxee Hermes`, silencieux (`oneClick`) |
| Mises à jour | electron-updater, depuis les releases GitHub Oxeegen, plus un **delta** (seuls les fichiers modifiés) | Aucune dans l'app (`updateMechanism: 'external'`) : l'admin déploie le `.msi` suivant |
| Clé Oxeegen | Saisie par l'utilisateur au 1ᵉʳ lancement | Optionnelle à l'installation (propriétés MSI), écrite dans le fichier machine |
| Commande `oxee-hermes` | Shims `.cmd` dans `$INSTDIR\cli`, ajoutés au PATH | Non (limite connue) |
| Accès admin par le réseau | Non | Optionnel : webapp sur le port 9119, derrière un identifiant et un mot de passe |

Les données utilisateur sont toujours dans `%LOCALAPPDATA%\hermes-oxeegen` et ne sont jamais
supprimées par une désinstallation. Quand un utilisateur lance la version `.msi`, elle désinstalle
sans rien demander sa version `setup.exe` par utilisateur (`oxeegen-retire-setup.ts`).

**Le backend local ne se met jamais à jour depuis Nous Research.** Trois verrous l'empêchent :

- le `checkBackendUpdates` du desktop ne s'exécute qu'en mode connexion distante ;
- `source_check._unsupported_reason` refuse un payload embarqué sans `.git` ;
- `update_contract.evaluate_update_admission` refuse aussi, car le payload est le steward scellé
  de l'app desktop.

En revanche, le bouton « Backend update available » d'une gateway **distante** lance
`hermes update` sur ce serveur, depuis son origine.

## 2. Carte des fichiers

| Chemin | Rôle |
|---|---|
| `scripts/build-bundle.ps1` | Point d'entrée du build Windows. Sans option, il produit le MSIX ; `-Nsis` le setup.exe ; `-Msi` le .msi. `-Version X.Y.Z` fait un build de release (sans cette option, c'est un build de commit). |
| `apps/desktop/electron-builder.config.cjs` | Blocs `nsis` (assisté, `perMachine: false`, `allowElevation`, `differentialPackage` sur un channel), `msi` (`perMachine`, `oneClick`, `upgradeCode` **fixe à vie** `63071DFB-63AD-4268-8D9A-7EE6770418ED`, `-ext WixUtilExtension`), `msiProjectCreated` et `extraResources` (copie `oxeegen-machine-config.ps1` dans `resources\`) |
| `apps/desktop/scripts/oxeegen-msi-project.mjs` | Hook `msiProjectCreated` : il injecte dans le `.wxs` d'electron-builder les propriétés et les custom actions, en s'ancrant avant `<MediaTemplate` (le build échoue si le template change) |
| `apps/desktop/scripts/oxeegen-machine-config.ps1` | Custom action différée exécutée en SYSTEM : elle écrit `C:\ProgramData\Oxee Hermes\oxeegen.env` et gère la règle de pare-feu de l'accès admin |
| `apps/desktop/scripts/oxeegen-admin-hash.py` | Calcule l'empreinte scrypt du mot de passe admin avec le Python de l'app |
| `apps/desktop/electron/oxeegen-retire-setup.ts` | Au lancement d'une version `.msi`, désinstalle le `setup.exe` par utilisateur de cet utilisateur |
| `apps/desktop/scripts/patch-electron-builder-makensis.mjs` (+ `.test.mjs`) | Fait lancer `makensis.exe` au lieu de `makensis.cmd` par electron-builder (§ 9) |
| `apps/desktop/electron/oxeegen-managed.ts` | Lit le fichier machine à chaque démarrage (région + clé, clés web) et compose la portée managée |
| `apps/desktop/electron/oxeegen-gateways.ts` (+ `.test.ts`) | Lignes `HERMES_GATEWAY_n` : réconciliation avec le registre des connexions de l'utilisateur, et verrous |
| `apps/desktop/scripts/write-build-stamp.mjs` | Tampon de build : `win32: { nsis: 'electron-updater', msi: 'external' }` |
| `apps/desktop/electron/updater/oxeegen-msi-updates.test.ts` | Vérifie qu'un `.msi` ne cherche ni ne télécharge de mise à jour |
| `apps/desktop/electron/updater/oxeegen-delta-*.ts`, `oxeegen-delta.mjs` | Côté app de la mise à jour delta du setup.exe |
| `apps/desktop/scripts/oxeegen-delta-swap.ps1` | Échange des dossiers ancien et nouveau après un delta, puis relance |
| `oxeegen/scripts/packaged/build-deltas.mjs`, `apply-delta.mjs` | Fabrication en CI des deltas depuis les 3 dernières releases, et application |
| `apps/desktop/packaging/oxeegen-installer.nsh`, `oxeegen-cli.ps1` | Inclusion NSIS : shims `oxee-hermes*`, PATH utilisateur ou machine, archive du payload, progression d'une mise à jour |
| `oxeegen/scripts/new-oxeegen-mst.ps1` | Fabrique la transformation `.mst` d'un client (pour la GPO) |
| `oxeegen/scripts/packaged/windows-msi-test.ps1` | Test CI du `.msi` : installation, redéploiement, désinstallation, aucune clé dans les journaux |
| `oxeegen/scripts/packaged/windows-install-test.ps1` | Test CI du setup.exe (installation et mise à jour delta) |
| `oxeegen/scripts/github-workflows.sh` | Laisse actif sur GitHub le seul workflow `oxeegen-*.yml` (les 58 workflows upstream sont désactivés) |
| `.github/workflows/oxeegen-release.yml` | Jobs `windows` (setup.exe + deltas), `windows-install-test`, `windows-msi`, `windows-msi-test`, `macos`, puis le brouillon de release |
| `oxeegen/docs/installation-msi.md`, `.en.md` | Guide administrateur, en français et en anglais |

## 3. Le `.msi`

### Propriétés publiques (WiX, injectées par `oxeegen-msi-project.mjs`)

| Propriété | Attributs | Défaut |
|---|---|---|
| `OXEEGEN_REGION` | `Secure` | `eu` |
| `OXEEGEN_API_KEY` | `Secure Hidden` | — |
| `BRAVE_SEARCH_API_KEY` | `Secure Hidden` | — |
| `FIRECRAWL_API_KEY` | `Secure Hidden` | — |
| `HERMES_GATEWAYS` | `Secure Hidden` (pour les jetons qu'elle contient) | — |
| `OXEEGEN_ADMIN_PASSWORD` | `Secure Hidden` | — |
| `OXEEGEN_ADMIN_USERNAME` | `Secure` | `admin` (appliqué par le script) |

### Custom actions

1. `OxeegenSetMachineConfig` (immédiate, `HideTarget`) : elle range dans la propriété cachée
   `OxeegenWriteMachineConfig` la ligne de commande
   `powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "[APPLICATIONFOLDER]resources\oxeegen-machine-config.ps1" -Region … -ApiKey … -BraveKey … -FirecrawlKey … -Gateways … -AdminUsername … -AdminPassword …`.
2. `OxeegenWriteMachineConfig` (différée, `WixQuietExec64`, `Impersonate="no"` donc SYSTEM,
   `Return="check"`, `HideTarget`) : elle s'exécute après `InstallFiles`.

Elles ne s'exécutent que si l'une des propriétés (clés, gateways, mot de passe admin) est fournie,
et jamais pendant une désinstallation (`(… OR OXEEGEN_ADMIN_PASSWORD) AND NOT (REMOVE~="ALL")`).

3. `OxeegenCloseApp` (différée, SYSTEM, `Return="ignore"`, juste après `InstallInitialize`) : elle
   arrête, dans toutes les sessions, chaque processus lancé depuis le dossier d'installation, puis
   attend leur fin (30 s au plus). L'app ignore la demande de fermeture du Restart Manager et reste
   dans la zone de notification : sans cette action, `app.asar` et l'exe restaient en cours
   d'utilisation, remplacés seulement au redémarrage suivant, et le lancement d'après mêlait
   l'ancien `app.asar` aux nouveaux fichiers (`ERR_MODULE_NOT_FOUND`, reproduit en Sandbox).
4. `OxeegenRemoveAdminFirewallRule` (différée, SYSTEM, `Return="ignore"`) : retire la règle de
   pare-feu à la désinstallation, jamais pendant une mise à niveau
   (`REMOVE~="ALL" AND NOT UPGRADINGPRODUCTCODE`).

**Mise à niveau :** `<MajorUpgrade Schedule="afterInstallExecute">` et `REBOOT=ReallySuppress`
(`withUpgradeAfterInstall`). Par défaut, WiX retire l'ancienne version avant d'installer la
nouvelle : les `.hpkg` (archives Python des SDK, ouvertes par le Python en cours d'exécution) étaient
programmés pour suppression au redémarrage, la nouvelle version ne les réécrivait pas (« Won't
Overwrite », même hash) et le redémarrage forcé (1641) les effaçait : `No module named 'openai'`.
Désormais la nouvelle version s'installe d'abord, l'ancienne est retirée ensuite, et le poste n'est
jamais redémarré par le `.msi` (au pire code 3010).

**Pourquoi pas la table IniFile :** Windows Installer écrit en clair dans un journal `/l*v` les
valeurs IniFile, même quand la propriété est cachée. Ici, la clé, la ligne de commande qui la
transporte et les deux cibles sont cachées : aucun journal msiexec ne contient de clé. C'est
vérifié par le test CI et en Sandbox.

**Le fichier machine n'est pas un composant :** une désinstallation, ou une mise à niveau déployée
sans propriétés, le laisse intact, modifications à la main comprises.

### Le script `oxeegen-machine-config.ps1`

- **Validation :** avec une clé Oxeegen, une région autre que `eu`/`us` donne `exit 1`, soit 1603,
  et rien n'est installé. Une entrée `HERMES_GATEWAYS` mal formée échoue de la même façon. Le
  message cite le numéro de l'entrée, jamais son contenu, qui peut contenir un jeton.
- **ACL :**
  - le dossier `C:\ProgramData\Oxee Hermes` reçoit `/inheritance:r` puis, par SID pour ne pas
    dépendre de la langue de Windows : SYSTEM (`S-1-5-18`) et Administrateurs (`S-1-5-32-544`) en
    contrôle total, Utilisateurs (`S-1-5-32-545`) en lecture ;
  - le fichier existant reçoit `icacls /reset` pour hériter du dossier (`/T` lui retirerait toute
    règle).
- **Règles de fusion :** les lignes ajoutées à la main sont conservées.
  - Une clé Oxeegen remplace `OXEEGEN_REGION` et **toutes** les lignes `OXEEGEN_*API_KEY`, pour
    qu'une clé d'une autre région ne survive pas.
  - Chaque clé web remplace sa seule ligne.
  - `-Gateways` (entrées `Nom|URL|jeton|image-base64|description`) remplace toutes les lignes
    `HERMES_GATEWAY_\d+`, `_DESCRIPTION` et `_IMAGE`, ainsi que les fichiers `gateway-N.png|jpg` du
    dossier ; `none` les supprime toutes. Une image qui n'est ni un PNG ni un JPEG fait échouer
    l'installation.
  - Une propriété non fournie laisse sa ligne telle quelle.
- **Accès admin :** avec `-AdminPassword` (autre que `none`), le script valide l'identifiant,
  calcule l'empreinte avec `oxeegen-admin-hash.py` (mot de passe passé par variable
  d'environnement, jamais en argument), écrit `OXEEGEN_ADMIN_USERNAME` et
  `OXEEGEN_ADMIN_PASSWORD_HASH`, et crée la règle entrante « Oxee Hermes administration » (TCP 9119,
  profils Domaine et Privé, port et Python de l'app). `none` retire les lignes et la règle.
- **Écriture :** en UTF-8 sans BOM, dans un fichier `.tmp` renommé ensuite (`Move-Item -Force`).
- **Le script n'affiche rien :** msiexec journalise ce qu'une custom action imprime.

### Le fichier machine `C:\ProgramData\Oxee Hermes\oxeegen.env`

```ini
OXEEGEN_REGION=eu
OXEEGEN_API_KEY=sk-...                # ou OXEEGEN_EU_API_KEY / OXEEGEN_US_API_KEY (prioritaire)
BRAVE_SEARCH_API_KEY=...
FIRECRAWL_API_KEY=fc-...
HERMES_GATEWAY_1=Support client|https://support.client.com|jeton
HERMES_GATEWAY_1_DESCRIPTION=Répond aux questions du support   # champ « Description » du bot
HERMES_GATEWAY_1_IMAGE=gateway-1.png                   # icône du bot, fichier du même dossier
HERMES_GATEWAY_2=Compta|https://compta.client.com       # sans jeton : chaque utilisateur se connecte
OXEEGEN_ADMIN_USERNAME=admin
OXEEGEN_ADMIN_PASSWORD_HASH=scrypt$16384$8$1$...$...     # jamais le mot de passe
```

Le nom de chaque ligne est celui de la gateway **et** de son bot. Au démarrage, `oxeegen-gateways.ts`
lit l'image (2 Mo au plus) et calcule une révision (hash du nom, de la description et de l'image).
La ligne de connexion envoyée au renderer porte `adminAgent`. Le plugin Bots
(`src/plugins/hermes-bots/oxeegen-admin-agents.ts`) applique alors l'agent à l'agent propre de la
gateway, son profil `default` : une gateway, un bot. Il pose la description (`profiles.configure`),
l'avatar (`profiles.set_asset`), puis le titre et la révision dans `ui_meta`. L'âme, les discussions
et les réglages de cet agent ne changent pas. Un autre poste ou un démarrage suivant n'écrit rien tant que la révision
est la même. Le bot ne peut pas être supprimé par l'utilisateur.

Sous macOS, le chemin équivalent est `/Library/Application Support/Oxee Hermes`, et sous Linux
`/etc/oxee-hermes` (`machineConfigDir`). En dev, l'app lit `<checkout>/.dev-home/machine/oxeegen.env`,
jamais le fichier système.

## 4. Lecture par l'app

### `oxeegen-managed.ts` (au démarrage, `applyOxeegenManagedScope`)

- **Parseur :** `parseEnv` accepte un BOM, CRLF, `#`, `export` et les guillemets.
  `parseMachineConfig` exige une région connue de `oxeegen.json` et une clé. Si la connexion est
  invalide, elle est ignorée et journalisée, et l'utilisateur retrouve le formulaire de connexion.
- **Portée composée :** l'app compose une portée managée dans `userData/oxeegen-managed` (soit
  `%APPDATA%\Oxee Hermes-oxeegen\oxeegen-managed`), réécrite à chaque démarrage. Elle contient :
  - `config.yaml` : celui livré, plus `oxeegen.managed_region`, qui fait afficher « Définie par
    votre administrateur » dans Réglages ;
  - `defaults.yaml` : avec les deux clés web, le split `search_backend: brave-free` /
    `extract_backend: firecrawl` (`webSplit`), que l'utilisateur peut encore changer ;
  - `.env` (mode 600) : région, clé, base URL et clés web. Ce `.env` managé l'emporte sur le `.env`
    de l'utilisateur et en refuse l'écriture.
- **Variable d'environnement :** `HERMES_MANAGED_DIR` pointe chaque processus lancé vers cette
  portée. Sans fichier machine, c'est la portée livrée qui s'applique.
- **Accès admin :** `parseMachineAdminAccess` lit l'identifiant et l'empreinte. Valides, ils
  ajoutent à la portée composée la webapp sur `0.0.0.0:9119` et l'authentification `basic_auth` du
  tableau de bord. Invalides, l'accès reste fermé et c'est journalisé.
- **Terminal de l'agent :** l'environnement de son terminal exclut les clés managées. Si l'agent
  dit « pas de clé », ce n'est pas une preuve : vérifiez dans `agent.log`.

### `oxeegen-gateways.ts` (`adminGateways.sync()` dans `app.whenReady`, avant la 1ʳᵉ résolution de connexion)

- **Format :** `parseMachineGateways` trie les lignes par numéro et attend `Nom|URL[|jeton]`. L'URL
  est normalisée, et une ligne en double par URL est ignorée et journalisée sans sa valeur.
- **Réconciliation (`reconcileAdminGateways`) :**
  - les entrées que l'admin a retirées partent en premier ;
  - une gateway que l'utilisateur avait déjà, à la même URL, est **adoptée**, puis rendue telle
    quelle au retrait de la ligne ;
  - le même nom à une nouvelle URL est la même gateway, déplacée : l'id, propriétaire des chats de
    bots, est conservé ;
  - le libellé est rendu unique (`uniqueLabel`) ;
  - `authMode` vaut `token` avec un jeton, sinon `oauth`.
- **Mémoire de l'admin :** `userData/oxeegen-gateways.json` (écrit avec `writeSecretFileAtomic`,
  **avant** le registre) retient quelles entrées appartiennent à l'admin.
- **Verrous :**
  - `assertSave` refuse toute modification du libellé ou des champs de connexion ;
  - `assertRemove` refuse la suppression ;
  - l'IPC expose `adminManaged: true`, que le renderer affiche comme « Définie par votre
    administrateur » (`src/oxeegen/strings.ts`).
- **Lecture stricte :** `readStrict()` est utilisé pour qu'un registre illisible ne soit jamais
  réécrit à partir d'une liste vide.
- **Non pris en charge :** SSH et les en-têtes de proxy (Cloudflare Access).
- **Jeton :** côté serveur, il doit être fixe (`HERMES_DASHBOARD_SESSION_TOKEN`, au moins 32
  caractères, par exemple `openssl rand -hex 32`). Sinon, le Hermes distant en génère un nouveau à
  chaque démarrage.

## 5. Le `.mst` (GPO)

L'installation logicielle par GPO ne transmet pas de propriétés msiexec. `new-oxeegen-mst.ps1`
fabrique donc une transformation par client. Il fonctionne avec PowerShell 5.1, par COM
`WindowsInstaller.Installer`, sans Windows SDK.

```powershell
.\new-oxeegen-mst.ps1 -Msi .\OxeeHermesBundled-1.0.7-x64.msi -Region eu -Out .\client-a.mst [-Brave] [-Firecrawl] [-AdminPassword [-AdminUsername support]] [-Gateway @{ Name = '…'; Url = 'https://…'; Image = 'https://…/logo.png'; Description = '…' }, ...]
```

- **Saisie des clés :** chaque clé est demandée masquée (`Read-Host -AsSecureString`) pour rester
  hors de l'historique. **Collez par clic droit** : Ctrl+V corrompt la saisie masquée, comme
  constaté en Sandbox. `-ApiKey`, `-BraveKey`, `-FirecrawlKey` et `-AdminPasswordText` existent
  pour les scripts. Le mot de passe admin est demandé deux fois ; `none` retire l'accès.
- **Contraintes :** une clé ne doit contenir ni espace ni `"`, car la custom action la passe entre
  guillemets ; un mot de passe admin ne doit pas contenir `"`. Dans une gateway, `"`, `;` et `|` sont interdits, ainsi que les espaces dans le
  jeton.
- **Méthode :** le script copie le `.msi` dans `%TEMP%`, écrit (`UPDATE`/`INSERT`) les lignes dans
  la table `Property`, puis `GenerateTransform`. `CreateTransformSummaryInfo` est appelé avec des
  erreurs `0x3F` et une validation `0` : **pas de contrôle de produit ni de version**, donc le même
  `.mst` s'applique aux `.msi` suivants. C'est vérifié : un `.mst` fait sur un build précédent
  s'applique au suivant.
- **Contrôle final :** le script réapplique le `.mst` sur le `.msi` et affiche la région et les clés
  **masquées** (4 premiers caractères et longueur). Du mot de passe, il n'affiche que la longueur.
- **Déclaration dans la GPO :** le `.mst` se déclare dans l'onglet Modifications du package, en mode
  **Avancé** dès la création. On ne peut pas l'ajouter après coup.
- **Sécurité :** **la clé est en clair dans le `.mst`.** Il faut restreindre le partage aux
  ordinateurs du client.

## 6. CI de release (`oxeegen-release.yml`)

1. Le job `windows` lance `build-bundle.ps1 -Nsis -Version $version`, puis construit les deltas
   depuis les `DELTA_RELEASES: 3` dernières releases (pour la 1.0.7 : 0.8.5, 0.8.6 et 1.0.4).
2. Le job `windows-install-test` teste l'installation du setup.exe et la mise à jour delta.
3. Le job `windows-msi` lance `build-bundle.ps1 -Msi -Version $version`. electron-builder
   télécharge WiX ; `light` prend environ 20 minutes. L'artifact contient le `.msi` et
   `new-oxeegen-mst.ps1`.
4. Le job `windows-msi-test` lance `windows-msi-test.ps1`, avec de fausses clés et deux gateways.
   Il vérifie :
   - l'installation, le dossier Program Files et une seule entrée dans Apps & features ;
   - le fichier machine, et que seuls SYSTEM et Administrateurs peuvent y écrire ;
   - le redéploiement avec seulement une nouvelle clé Brave : cette ligne change, les autres
     restent ;
   - la désinstallation : l'app part, le fichier machine reste ;
   - aucune clé ni aucun jeton dans les 3 journaux `/l*v`.
5. Release : **un `.msi` qui échoue ne bloque pas la release** (pas plus que macOS). Seul un `.msi`
   qui a passé son test rejoint le brouillon ; sinon un `::warning::` le signale.

Le `.msi` n'est pas signé.

**Déclenchement :**
- un push de `main` ne lance rien ;
- `workflow_dispatch` (entrée `version`) construit et teste tout sans créer de release : le job
  « Draft GitHub release » ne tourne que sur un tag `v*` ;
- un tag `vX.Y.Z` poussé construit, teste, puis crée la release **en brouillon** ; on la publie à la
  main après vérification. Poussez le tag par `git push origin <commit>:refs/tags/vX.Y.Z` : le tag
  local de même nom est souvent celui de l'upstream (c'est le cas de `v1.0.4` et `v1.0.7`) et ne doit pas
  bouger ;
- un fichier de la release se remplace par `gh release upload vX.Y.Z <fichier> --clobber` (fait pour
  `new-oxeegen-mst.ps1` en 1.0.4).

**macOS :** les machines Mac arm64 de GitHub manquent souvent (« job was not acquired »). Le job est
alors annulé sans bloquer la release ; relancez-le plus tard, il ajoute le `.dmg` au même brouillon.

## 7. Comment faire

### Construire le `.msi` en local

Le build se fait sur l'hôte Windows, pas dans WSL :

1. Commit dans WSL.
2. Dans le checkout Windows `C:\Users\herre\dev\oxeegen-build` (remote `origin` = le dépôt WSL) :
   `git fetch origin <branche> && git merge --ff-only FETCH_HEAD`. Le checkout doit être propre.
3. Lancer `scripts\build-bundle.ps1 -Msi [-Version X.Y.Z]` **détaché**, avec `Start-Process` sur un
   `.ps1`, sinon la fin de session le tue. Prévoir environ 55 minutes. `HERMES_HOME` vaut
   `C:\Users\herre\dev\oxeegen-build-home`.
4. Le résultat arrive dans `apps\desktop\release\`.

### Fabriquer le `.mst` d'un client

Voir § 5. Pour un test, utilisez une fausse clé. Ne créez jamais de `.mst` client avec une vraie
clé depuis l'outillage de dev.

### Déployer

- **En ligne de commande, Intune ou SCCM :** voir les commandes `msiexec /i … /qn OXEEGEN_REGION=…`
  dans `installation-msi.md` § 3.
- **Avec PowerShell :** passez une seule chaîne `-ArgumentList` pour `HERMES_GATEWAYS`, sinon
  PowerShell déforme les guillemets.
- **Avec un `.mst` :** `msiexec /i fichier.msi TRANSFORMS=client.mst /qn`.
- **Même version, nouvelles clés :** ajoutez `REINSTALL=ALL REINSTALLMODE=vomus`.

### Tester en Windows Sandbox

- **Fichiers :** tout est dans `C:\Users\herre\dev\msi-sandbox\` (hors dépôt).
  - `oxee-msi.wsb` monte `release\` en lecture seule sur `C:\msi` et `msi-sandbox\` en écriture
    sur `C:\test`. Il contient **`<vGPU>Disable</vGPU>`**, sans quoi on obtient « connexion
    perdue ».
  - `msi\` contient les `.msi` 0.8.6, 0.9.0, 1.0.4 et 1.0.7, et le `setup.exe` 0.8.6 ;
  - `upgrade-repro.ps1` : installe la 0.9.0 avec une fausse clé, vous laisse ouvrir l'app et envoyer
    un message, met à niveau en 1.0.4 app ouverte, puis écrit `out\upgrade-repro.txt` (UTF-16) et
    les deux journaux msiexec ; `upgrade-1.0.7.ps1` fait le même test de la 1.0.4 à la 1.0.7
    (`out\upgrade-1.0.7.txt`) ;
  - `install.ps1` (clé demandée masquée), `mst-test.ps1` (réessaie sur une erreur 1618 : une
    Sandbox neuve lance ses propres installations pendant les premières minutes),
    `set-key.ps1` (réécrit la clé si le collage a échoué) et `web-keys-diag.ps1` (affiche les clés
    masquées, la portée composée et les lignes « Web search via » de `agent.log`).
- **Copies à rafraîchir :** les scripts dans `C:\test` sont des copies. Après une modification de
  `new-oxeegen-mst.ps1`, recopiez-le dans `msi-sandbox\`.
- **Politique d'exécution :** chaque nouvelle fenêtre PowerShell demande
  `Set-ExecutionPolicy -Scope Process Bypass`.
- **Vérifications :**
  - aucun formulaire de connexion au premier lancement ;
  - « Définie par votre administrateur » dans Réglages ;
  - le modèle répond ;
  - un lancement en utilisateur standard fonctionne ;
  - la clé est absente du journal.

### Piloter Windows depuis WSL

Depuis WSL, on passe par `powershell.exe`, en journalisant dans `C:\Users\herre\dev\*.log`
(encodés en UTF-16). Les builds se lancent détachés (`Start-Process` sur un `.ps1`), avec un
garde-fou qui refuse un arbre différent du commit attendu. **Si l'interop WSL vers les `.exe`
Windows est cassée**, lancez `wsl --shutdown` depuis Windows, puis rouvrez la session.

## 8. Règles de sécurité (non négociables)

- **Clés réelles :** ne jamais lire ni afficher une vraie clé. Cela vise
  `%LOCALAPPDATA%\hermes-oxeegen\.env`, le `oxeegen.env` de la Sandbox, les journaux et les vrais
  `.mst`. Seules les formes masquées (4 caractères et longueur) sont autorisées.
- **Tests :** CI et scripts de test utilisent uniquement de fausses clés.
- **Chemins utilisateur :** ne jamais coder `~/.hermes` en dur, ni toucher aux données réelles de
  l'utilisateur.
- **GitHub :** pas de push ni de publication (tags, releases) sans accord explicite, action par
  action.
- **Exposition connue :** côté poste, la clé est lisible par tous les utilisateurs de la machine.
  C'est voulu, puisque l'app tourne sous le compte de chacun, et documenté. Un jeton de gateway
  donne l'accès complet à l'agent distant.

## 9. Pièges connus

- **Jeton de gateway :** sans `HERMES_DASHBOARD_SESSION_TOKEN` fixe côté serveur, les bots perdent
  l'accès au redémarrage du Hermes distant.
- **setup.exe puis `.msi` :** la version `.msi` désinstalle le setup.exe par utilisateur au
  lancement. Un setup.exe installé « pour tous les utilisateurs » reste à désinstaller à la main.
- **App ouverte pendant une mise à niveau :** l'app ignore le Restart Manager (icône de la zone de
  notification). C'est `OxeegenCloseApp` qui la ferme ; ne la retirez pas.
- **Avis « ne s'est pas fermé normalement » :** l'app l'affiche quand elle n'a pas été quittée
  normalement, or `OxeegenCloseApp` l'arrête de force. `oxeegen-closed-by-installer.ts` le supprime si
  la version a changé, ou si `oxeegen.env` a été réécrit depuis le lancement précédent. Une simple
  réparation, sans propriété, peut encore l'afficher.
- **Ordre de la mise à niveau :** ne revenez pas au `MajorUpgrade` par défaut, sinon les `.hpkg`
  en cours d'utilisation disparaissent au redémarrage (§ 3).
- **makensis :** cross-spawn 7.1.2 (épinglé pour la sécurité dans `pnpm-workspace.yaml`) échappe
  les arguments d'un `.cmd` avec `""`, et `makensis.cmd` échoue (« unterminated string »).
  `patch-electron-builder-makensis.mjs` fait lancer `windows\makensis.exe` avec `NSISDIR` ; il lève
  une erreur si electron-builder change la forme du code visé.
- **Hook pre-push :** sur une grosse fusion upstream, `scripts/check` dépasse les 900 s du hook.
  Lancez les contrôles à la main, puis poussez avec `--no-verify` (avec accord).
- **Lancement du script de delta :** depuis la 1.0.7, `wrapHandoffForDetachedConsole` (upstream)
  reçoit le script, ses paramètres nommés et le dossier de travail, et les passe par la variable
  `HERMES_UPDATE_HANDOFF`. `oxeegen-delta-client.ts` en dépend.
- **Code 1618 :** une autre installation est en cours. C'est fréquent juste après le démarrage
  d'une Sandbox.
- **Prise en compte d'une clé modifiée à la main :** l'utilisateur doit quitter l'app, icône de la
  zone de notification comprise. Un redéploiement par `msiexec` ferme l'app lui-même.
- **Template electron-builder :** s'il change (plus de `<MediaTemplate`), le build `.msi` échoue
  volontairement. Adaptez `withMachineConfig`.
- **`upgradeCode` :** ne jamais le changer, sinon un nouveau `.msi` s'installe à côté de l'ancien
  au lieu de le remplacer.
- **Delta :** le delta ne s'applique qu'à une installation setup.exe **par utilisateur**. Sinon,
  l'app retombe sur le setup.exe complet.
- **Hôte de build :** il subit des plantages intermittents 0xC0000005 (python312.dll,
  Vite/rolldown). Reprenez depuis l'état préparé (`run-nsis-package.ps1`).

## 10. Dépannage rapide

| Symptôme | Piste |
|---|---|
| Code 1603 | Relancez avec `/l*v` et cherchez `Return value 3`. Causes fréquentes : région invalide, entrée `HERMES_GATEWAYS` mal formée |
| Code 1925 | La commande n'est pas lancée en administrateur |
| Le formulaire de connexion s'affiche quand même | `oxeegen.env` existe-t-il ? La région est-elle `eu`/`us` ? La clé est-elle présente ? Voir le journal app : `[oxeegen] the Oxeegen connection in … is not applied: …` |
| Erreur d'authentification | Clé d'une autre région (une clé EU ne marche pas sur le serveur US), ou clé tronquée au collage |
| Gateway absente | Journal : `[oxeegen] HERMES_GATEWAY_n is not applied` (format ou URL en double) ou `the administrator's gateway "…" is not applied: …` |
| Bot connecté puis déconnecté | Le jeton serveur a changé : fixez `HERMES_DASHBOARD_SESSION_TOKEN` |
| La recherche web n'utilise pas la clé admin | `web-keys-diag.ps1` en Sandbox, ou les lignes « Web search via » de `agent.log` |

## 11. Travaux en cours et ouverts

- **Mise à niveau app ouverte :** validée en Sandbox le 18/12/2026, de la 1.0.4 à la 1.0.7
  (`upgrade-1.0.7.ps1`) : code 0 en 11 min 20, app fermée, `.hpkg` présents, aucun fichier en attente
  de redémarrage.
- **Delta du setup.exe :** son lancement a changé avec la fusion 1.0.7. Il n'est vérifié que par des
  tests unitaires : à essayer sur Windows, d'une 1.0.7 vers une version suivante.
- **`.mst` avec mot de passe admin :** le `.mst` est vérifié sur Windows (fausses valeurs), pas
  encore une installation complète en Sandbox, ni la double saisie masquée.
- **macOS :** pas de `.dmg` dans la release 1.0.4 ; relancer le job quand GitHub a des machines.
- **Fournisseurs :** la page Connections de la 1.0 propose « ChatGPT » comme fournisseur de modèles,
  contraire au principe « Oxeegen uniquement » : à masquer.
- **Tests fonctionnels :** l'écran d'accueil « Oxee Hermes got a new look » bloque
  `oxeegen/scripts/functional/` : à adapter à la 1.0.
- **Page de l'agent :** la ligne Voix affiche « Openai » (le fournisseur, `tts.provider`) au lieu
  de la voix.
- **Contrôles du dépôt :** `oxeegen.css` (jetons de design de la colonne de réglages), les `.icns`
  de 1 075 Kio (limite 500 Kio) et 3 erreurs ty dans `seed-demo-home.py`.
- **Signature :** le `.msi` n'est pas signé. SmartScreen peut avertir lors d'une installation
  manuelle, mais pas pendant un déploiement GPO ou Intune.
- **Ligne de commande :** pas de commande `oxee-hermes` dans le PATH avec le `.msi`.
- **Option :** masquer « Backend update available » pour les gateways distantes.
