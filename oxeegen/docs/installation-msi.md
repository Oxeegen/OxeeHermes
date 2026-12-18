# Installer Oxee Hermes avec le `.msi` (par machine)

*English version: [installation-msi.en.md](installation-msi.en.md).*

Guide pour les administrateurs : installation silencieuse dans Program Files, pour tous les
utilisateurs de l'ordinateur, par GPO, Intune, SCCM ou à la main. La région et la clé API Oxeegen
peuvent être fournies à l'installation : les utilisateurs n'ont alors rien à saisir. Les clés de
recherche web Brave et Firecrawl, et les gateways distantes (les bots), peuvent l'être aussi, en
option.

Validé dans Windows Sandbox (Windows 11) avec la 0.8.6 le 17/11/2026, avec la 1.0.4 le
15/12/2026 (accès administrateur par le réseau), puis avec la 1.0.7 le 18/12/2026 (mise à jour depuis
la 1.0.4, application ouverte). Chaque release est aussi installée,
redéployée et désinstallée automatiquement avant publication.

## En bref

```powershell
msiexec /i OxeeHermesBundled-1.0.7-x64.msi /qn OXEEGEN_REGION=eu OXEEGEN_API_KEY=sk-...
```

Avec, en option, les clés de recherche web :

```powershell
msiexec /i OxeeHermesBundled-1.0.7-x64.msi /qn OXEEGEN_REGION=eu OXEEGEN_API_KEY=sk-... BRAVE_SEARCH_API_KEY=... FIRECRAWL_API_KEY=fc-...
```

- Installation silencieuse, en 5 à 10 minutes environ. Si Oxee Hermes est ouvert, dans n'importe
  quelle session, le `.msi` le ferme avant de remplacer ses fichiers : l'utilisateur le relance
  ensuite. Le `.msi` ne redémarre jamais le poste de lui-même. Le fichier contient environ
  38 000 fichiers, qui occupent 2,5 Go une fois installés.
- L'application s'installe dans `C:\Program Files\Oxee Hermes`, avec un raccourci dans le menu
  Démarrer et sur le bureau pour tous les utilisateurs.
- La région et la clé sont écrites dans `C:\ProgramData\Oxee Hermes\oxeegen.env`, que l'application
  relit à chaque démarrage.

## 1. Prérequis

| | |
|---|---|
| Système | Windows 10 ou 11, 64 bits (x64) |
| Droits | Administrateur (installation par machine) |
| Disque | Environ 3 Go libres sur le disque système |
| Fichier | `OxeeHermesBundled-X.Y.Z-x64.msi`, environ 850 Mo, joint à chaque release GitHub d'Oxee Hermes avec le script `new-oxeegen-mst.ps1`. Il contient tout : l'installation ne télécharge rien. |

## 2. Propriétés de l'installation

| Propriété | Valeurs | Défaut | Rôle |
|---|---|---|---|
| `OXEEGEN_REGION` | `eu` ou `us` | `eu` | Serveur Oxeegen utilisé : Europe ou États-Unis |
| `OXEEGEN_API_KEY` | La clé Oxeegen de cette région | aucune | Clé API pour tous les utilisateurs de l'ordinateur |
| `BRAVE_SEARCH_API_KEY` | Une clé Brave Search | aucune | Optionnel : recherche web par Brave pour tous les utilisateurs |
| `FIRECRAWL_API_KEY` | Une clé Firecrawl | aucune | Optionnel : recherche et lecture de pages web par Firecrawl pour tous les utilisateurs |
| `HERMES_GATEWAYS` | `"Nom\|URL\|jeton\|image\|description;…"`, ou `none` | aucune | Optionnel : Hermes distants, chacun avec son bot (nom, image, description), présents chez chaque utilisateur dès le premier lancement |
| `OXEEGEN_ADMIN_PASSWORD` | Un mot de passe, ou `none` | aucune | Optionnel : ouvre la webapp de chaque poste au réseau local (port 9119) pour l'administration, masqué dans les journaux |
| `OXEEGEN_ADMIN_USERNAME` | Un identifiant (lettres, chiffres, `.` `@` `_` `-`) | `admin` | Optionnel : identifiant de cet accès |

- **Sans aucune de ces clés**, l'installeur n'écrit pas de configuration machine. Chaque utilisateur
  saisit alors sa région et sa clé au premier lancement.
- **Les clés de recherche web sont indépendantes** de la clé Oxeegen : on peut fournir l'une sans
  l'autre. Elles sont masquées dans les journaux comme la clé Oxeegen.
- **Choix du service** : avec les deux clés, la recherche passe par Brave et la lecture de pages par
  Firecrawl, ce qui économise les crédits Firecrawl. Avec une seule clé, Firecrawl fait la recherche
  et la lecture, ou Brave la recherche seule. L'utilisateur peut changer ce choix dans
  Réglages › Avancé › Outils › Recherche web. Le même partage s'applique quand un utilisateur saisit
  lui-même les deux clés (installation classique), tant qu'il n'a pas choisi de service.
- **Avec une clé Oxeegen, une région autre que `eu` ou `us`** fait échouer l'installation
  (code 1603) : rien n'est installé.
- Les noms de propriétés s'écrivent en majuscules.

### Gateways distantes (bots)

Dans une invite de commandes, Intune ou SCCM :

```bat
msiexec /i OxeeHermesBundled-X.Y.Z-x64.msi /qn OXEEGEN_REGION=eu OXEEGEN_API_KEY=sk-... HERMES_GATEWAYS="Support client|https://support.client.com|jeton1;Compta|https://compta.client.com|jeton2"
```

Dans PowerShell, qui déforme les guillemets d'une telle propriété, passez par une seule chaîne :

```powershell
Start-Process msiexec.exe -Wait -ArgumentList '/i "C:\chemin\fichier.msi" /qn OXEEGEN_REGION=eu OXEEGEN_API_KEY=sk-... HERMES_GATEWAYS="Support client|https://support.client.com|jeton1"'
```

- **Chaque entrée : `Nom|URL|jeton|image|description`**, seuls le nom et l'URL sont obligatoires
  (`Nom|URL`, `Nom|URL|jeton`, `Nom|URL||image|description`…). Le nom est celui de la gateway et de
  son agent.
- **Un bot par gateway** : au premier lancement, l'application crée sur le Hermes distant un bot
  (un profil) de ce nom, avec la description dans son champ « Description » et l'image comme icône.
  S'il existe déjà (un autre utilisateur l'a créé), il est mis à jour seulement si vous avez changé le
  nom, l'image ou la description. L'utilisateur ne peut pas supprimer ce bot.
- **L'image** est un PNG ou un JPEG en base64 : `new-oxeegen-mst.ps1` (§ 3) la lit depuis son URL ou
  un fichier du poste, la recadre en carré et la réduit pour vous. Elle passe par la ligne de commande de
  l'installeur : environ 30 000 caractères en tout, soit quelques gateways avec image. La
  description ne contient ni `;`, ni `|`, ni `"`.
- **Avec un jeton** (le jeton de session du Hermes distant), le bot est connecté sans rien saisir.
  **Sans jeton** (`Nom|URL`), le bot est présent, et chaque utilisateur se connecte avec son compte :
  Paramètres › Gateway › Connexions enregistrées, crayon de la connexion.
- **Le jeton doit être fixe côté serveur** : définissez `HERMES_DASHBOARD_SESSION_TOKEN` dans
  l'environnement du Hermes distant. Sans elle, il en crée un nouveau à chaque démarrage et les bots
  perdraient leur accès.
- Les autres profils du Hermes distant apparaissent aussi comme bots. L'URL doit être joignable
  depuis les postes.
- **Ces connexions sont verrouillées** : mention « Définie par votre administrateur », ni suppression
  ni modification. L'utilisateur peut en ajouter d'autres, qui restent à lui.
- `HERMES_GATEWAYS` remplace toute la liste ; `none` la vide ; absente, la liste est conservée.
- Une gateway que l'utilisateur avait déjà (même URL) est reprise sous le même identifiant, et lui
  est rendue telle quelle si vous la retirez.
- Une entrée mal formée fait échouer l'installation (code 1603). `;`, `|` et `"` sont interdits dans
  les noms, les URL et les jetons.
- Connexions SSH et en-têtes de proxy (Cloudflare Access) : non prises en charge ici.

> **Un jeton donne l'accès complet à l'agent distant**, et tous les utilisateurs du poste peuvent le
> lire (§ 6). Utilisez HTTPS, un Hermes dédié au client, et le mode sans jeton si les personnes ne
> doivent pas partager le même accès.

### Accès administrateur par le réseau local

Pour le support et l'administration (postes VDI par exemple), la webapp de chaque poste peut être
joignable depuis le réseau local, derrière un identifiant et un mot de passe :

```powershell
msiexec /i OxeeHermesBundled-X.Y.Z-x64.msi /qn OXEEGEN_REGION=eu OXEEGEN_API_KEY=sk-... OXEEGEN_ADMIN_PASSWORD=...
```

L'identifiant est `admin`, sauf si `OXEEGEN_ADMIN_USERNAME` en donne un autre. Le port est
toujours 9119. Par GPO, ces deux propriétés passent par le `.mst` : options `-AdminPassword` et
`-AdminUsername` de `new-oxeegen-mst.ps1` (§ 3).

- L'administrateur ouvre `http://<adresse-du-poste>:9119` dans un navigateur, se connecte, et
  retrouve l'Oxee Hermes de l'utilisateur : conversations, agents, réglages. C'est la webapp que
  sert la gateway de l'application.
- **La webapp écoute sur toutes les adresses du poste** (`0.0.0.0`) : inutile de connaître l'IP à
  l'installation. Elle n'est joignable que **pendant que l'application est ouverte**.
- **Le mot de passe n'est jamais stocké en clair** : l'installeur en calcule l'empreinte (scrypt)
  avec le Python de l'application et n'écrit qu'elle dans le fichier machine (§ 4), lisible par
  tous les utilisateurs du poste. La propriété est masquée dans les journaux msiexec.
- **Pare-feu** : l'installeur ajoute la règle entrante « Oxee Hermes administration » (TCP 9119, profils Domaine et Privé), pour ce port et pour le Python de l'application :
  Windows ne demande donc pas aux utilisateurs d'autoriser Python. Sur un réseau classé « Public »,
  l'accès reste fermé. La désinstallation la retire.
- **Sans mot de passe valide, pas d'accès** : sans session, l'API répond 401 et la page renvoie
  vers la connexion. Un identifiant ou une empreinte invalide dans le fichier machine
  laisse l'accès fermé (journal de l'application).
- `OXEEGEN_ADMIN_PASSWORD=none` retire l'accès et la règle de pare-feu ; absente, la configuration
  en place est conservée.

> **Cet accès ouvre l'agent complet du poste**, y compris l'exécution de commandes. Réservez-le à un
> réseau local de confiance ou à un VPN, jamais à Internet. Le trafic est en HTTP : le mot de
> passe circule en clair sur le réseau. Un même mot de passe pour tout le parc ouvre tous les postes
> s'il fuit : préférez un mot de passe par poste ou par groupe de postes. Le micro, le
> presse-papiers et les notifications ne fonctionnent pas dans le navigateur sur une adresse
> `http://` autre que `localhost`.

> **Un seul port par poste** : sur un serveur partagé par plusieurs sessions (RDS, Citrix en mode
> session), seule la première application ouverte obtient le port.

## 3. Installer

### À la main (test, poste isolé)

Dans un PowerShell **administrateur** :

```powershell
msiexec /i "C:\chemin\OxeeHermesBundled-1.0.7-x64.msi" /qn OXEEGEN_REGION=eu OXEEGEN_API_KEY=sk-... /l*v "C:\Temp\oxee-install.log"
```

- `/qn` : aucune fenêtre. `msiexec` rend la main tout de suite et installe en arrière-plan.
  L'installation est finie quand Oxee Hermes apparaît dans le menu Démarrer.
- `/l*v` : journal détaillé, facultatif. La clé n'y apparaît pas (voir § 6).
- Pour attendre la fin et récupérer le code de retour :
  `Start-Process msiexec.exe -Wait -PassThru -ArgumentList '/i', '"C:\chemin\fichier.msi"', '/qn', 'OXEEGEN_REGION=eu', 'OXEEGEN_API_KEY=sk-...'`

> La clé tapée dans une commande reste dans l'historique de PowerShell
> (`%APPDATA%\Microsoft\Windows\PowerShell\PSReadLine\ConsoleHost_history.txt`). Sur un poste partagé,
> supprimez la ligne après coup.

### Intune

Ajoutez une application **Windows (Win32)**, c'est-à-dire le `.msi` empaqueté en `.intunewin`, ou une
application **métier (LOB)** `.msi` :

- Commande d'installation : `msiexec /i "OxeeHermesBundled-1.0.7-x64.msi" /qn OXEEGEN_REGION=eu OXEEGEN_API_KEY=sk-...`
  (pour une application LOB, ne mettez que les propriétés dans « Arguments de ligne de commande »).
- Contexte d'installation : **appareil**.
- Commande de désinstallation : `msiexec /x {ProductCode} /qn`. Intune la remplit lui-même à partir du `.msi`.
- Règle de détection : le code produit MSI, rempli automatiquement.

### GPO (affectation à l'ordinateur)

L'installation logicielle par GPO **ne transmet pas de propriétés en ligne de commande** : la
région, la clé et les options passent par une **transformation `.mst`**, une par client, que prépare
le script `new-oxeegen-mst.ps1`. Le `.msi` et ce script sont joints à chaque release GitHub
d'Oxee Hermes.

**1. Télécharger**, depuis la release (`https://github.com/Oxeegen/OxeeHermes/releases/latest`) :
`OxeeHermesBundled-1.0.7-x64.msi` et `new-oxeegen-mst.ps1`.

**2. Préparer le `.mst` du client**, sur n'importe quel poste Windows, dans un PowerShell 5.1 ou
plus récent, sans droits administrateur ni Windows SDK, dans le dossier des deux fichiers :

```powershell
Unblock-File .\new-oxeegen-mst.ps1
Set-ExecutionPolicy -Scope Process Bypass
.\new-oxeegen-mst.ps1 -Msi .\OxeeHermesBundled-1.0.7-x64.msi -Region eu -Out .\client-a.mst
```

- **Chaque clé est demandée masquée**, pour rester hors de l'historique. Collez-la par clic droit :
  Ctrl+V peut l'altérer dans une saisie masquée.
- **Le script affiche la région et le début de chaque clé** lus à travers la transformation, pour
  vérifier.
- **Le `.mst` ne vérifie ni le produit ni la version** : le même fichier sert pour les versions
  suivantes du `.msi`.

Options, à ajouter à la même commande :

| Option | Effet |
|---|---|
| `-Brave`, `-Firecrawl` | Clés de recherche web, demandées masquées |
| `-AdminPassword` | Accès administrateur par le réseau local (§ 2) : le mot de passe est demandé deux fois, masqué. Taper `none` retire cet accès |
| `-AdminUsername support` | Identifiant de cet accès, `admin` par défaut |
| `-Gateway` | Gateways distantes et leurs bots, une table par gateway (ci-dessous) |

`-Gateway` prend une table par gateway : `Name` (nom de la gateway et du bot), `Url`, et en option
`Image` (une image PNG, JPEG, GIF ou BMP : URL http(s), ou chemin d'un fichier du poste, absolu ou
relatif au dossier courant ; lue et réduite au moment de la préparation), `Description` et `Token`.
Sans `Token`, le jeton est demandé masqué (vide = connexion par l'utilisateur) :

```powershell
.\new-oxeegen-mst.ps1 -Msi .\OxeeHermesBundled-1.0.7-x64.msi -Region eu -Out .\client-a.mst -Gateway @{
  Name = 'Support client'; Url = 'https://support.client.com'
  Image = 'https://www.client.com/logo-support.png'; Description = 'Répond aux questions du support'
}, @{ Name = 'Compta'; Url = 'https://compta.client.com' }
```

Le script indique la taille retenue pour chaque image : un logo reste en PNG s'il est léger,
sinon il passe en JPEG sur fond blanc, et une photo est réduite jusqu'à 128 px au besoin.

Pour essayer le `.mst` avant de le déployer, sur un poste de test ou dans Windows Sandbox, en
administrateur :

```powershell
msiexec /i .\OxeeHermesBundled-1.0.7-x64.msi TRANSFORMS=.\client-a.mst /qn /l*v C:\Temp\oxee.log
```

**3. Déposer les fichiers sur un partage**, un dossier par version, par exemple
`\\serveur\deploy\OxeeHermes\1.0.7\` avec le `.msi` et le `.mst`. Les comptes ordinateurs doivent
pouvoir les lire (droits du partage et NTFS). Avec un `.mst` par client, limitez chaque `.mst` aux
ordinateurs de ce client, pas à tous les « Ordinateurs du domaine » : la clé y est lisible.

**4. Créer la GPO**, liée à l'unité d'organisation des ordinateurs du client :

1. Configuration ordinateur › Stratégies › Paramètres du logiciel › Installation de logiciel ›
   Nouveau › Package.
2. Choisissez le `.msi` **par son chemin réseau** (`\\serveur\...`), jamais par un chemin local.
3. Choisissez **Avancé**, pas « Attribué » : une transformation ne s'ajoute plus après coup.
4. Dans l'onglet **Modifications**, ajoutez le `.mst`, puis validez.
5. Pour un pilote, limitez le filtrage de sécurité de la GPO à un groupe de quelques ordinateurs.

**5. Déclencher et vérifier.** L'installation par GPO a lieu au démarrage de l'ordinateur :
`gpupdate /force` puis redémarrage. Ce premier démarrage dure 5 à 10 minutes de plus. Ensuite,
Oxee Hermes est dans le menu Démarrer de tous les utilisateurs et
`C:\ProgramData\Oxee Hermes\oxeegen.env` existe. En cas de doute : `gpresult /r`, et l'Observateur
d'événements (journal Application, source `MsiInstaller`).

**Nouvelle version** : ajoutez le nouveau `.msi`, dans son propre dossier, comme nouveau package de
la même GPO, avec **le même `.mst`** dans l'onglet Modifications. Dans son onglet **Mises à
niveau**, ajoutez l'ancien package avec « Le package peut mettre à niveau le package existant ».
Si l'application est ouverte, le `.msi` la ferme avant de remplacer ses fichiers et ne redémarre
jamais le poste.

Variantes : un **script de démarrage ordinateur** qui lance la commande `msiexec` du § 3 avec ses
propriétés, ou le `.msi` déployé **sans clé** puis le fichier de configuration machine (§ 4) déposé
par une préférence de stratégie de groupe (Fichiers). Dans tous les cas, la clé est lisible dans le
`.mst`, le script ou le fichier : restreignez l'accès au partage.

### SCCM / Configuration Manager

Créez un type de déploiement **Windows Installer (\*.msi)** avec la commande d'installation du § 3 et
le comportement d'installation **Installer pour le système**.

## 4. Le fichier de configuration machine

`C:\ProgramData\Oxee Hermes\oxeegen.env` est écrit par l'installeur quand une des clés du § 2 est
fournie. Vous pouvez aussi l'écrire ou le modifier à la main :

```ini
# Oxee Hermes : région et clé Oxeegen pour tous les utilisateurs de cet ordinateur
OXEEGEN_REGION=eu
OXEEGEN_API_KEY=sk-...
# Optionnel : recherche web
BRAVE_SEARCH_API_KEY=...
FIRECRAWL_API_KEY=fc-...
# Optionnel : gateways, une par ligne numérotée (jeton facultatif), et le bot de chacune
HERMES_GATEWAY_1=Support client|https://support.client.com|jeton1
HERMES_GATEWAY_1_DESCRIPTION=Répond aux questions du support
HERMES_GATEWAY_1_IMAGE=gateway-1.png
HERMES_GATEWAY_2=Compta|https://compta.client.com
# Optionnel : accès administrateur par le réseau local (l'installeur écrit l'empreinte du mot de passe)
OXEEGEN_ADMIN_USERNAME=admin
OXEEGEN_ADMIN_PASSWORD_HASH=scrypt$16384$8$1$...$...
```

- `HERMES_GATEWAY_n_IMAGE` : un fichier `.png` ou `.jpg` de 2 Mo au plus, dans le même dossier
  (l'installeur l'y écrit). Sans image, le bot a l'avatar par défaut.

- `OXEEGEN_REGION` : `eu` ou `us`, obligatoire.
- La clé : `OXEEGEN_API_KEY`, ou la variante propre à la région, `OXEEGEN_EU_API_KEY` ou
  `OXEEGEN_US_API_KEY`. Quand les deux sont présentes, la variante propre à la région l'emporte.
- Lignes vides, commentaires `#`, guillemets autour des valeurs, fins de ligne Windows et
  encodage UTF-8 avec ou sans BOM sont acceptés.
- **Le fichier est relu à chaque démarrage de l'application** : une modification s'applique au
  prochain lancement, sans réinstaller.
- **Une connexion Oxeegen invalide est ignorée** : région inconnue, ou clé absente. L'utilisateur
  retrouve alors le formulaire de connexion habituel. Les clés de recherche web du fichier
  s'appliquent quand même.

Droits posés par l'installeur sur le dossier `C:\ProgramData\Oxee Hermes` (et hérités par le fichier) :

| Compte | Droits |
|---|---|
| Système | Contrôle total |
| Administrateurs | Contrôle total |
| Utilisateurs | Lecture seule |

## 5. Ce que voit l'utilisateur

- Au premier lancement, **pas de formulaire de connexion** : Oxee Hermes est prêt.
- Dans **Réglages › Oxeegen**, la région s'affiche avec la mention « Définie par votre
  administrateur ». La clé n'est jamais affichée, et l'utilisateur ne peut ni la voir ni la changer.
- Les clés de recherche web fournies par l'administrateur s'appliquent sans réglage : l'utilisateur
  ne peut pas les remplacer par les siennes.
- Les données de chaque utilisateur (conversations, réglages, journaux) restent dans son profil :
  `%LOCALAPPDATA%\hermes-oxeegen`.
- **Pas de mise à jour dans l'application** : c'est l'administrateur qui déploie les nouvelles
  versions. L'application ne cherche ni ne télécharge aucune mise à jour sur GitHub. Dans
  **Réglages › À propos**, elle affiche « Les mises à jour sont installées par votre
  administrateur », sans bouton de vérification. L'utilisateur ne peut pas non plus désinstaller
  depuis l'application.

## 6. Sécurité de la clé

- Ce qui suit vaut aussi pour les clés Brave et Firecrawl et pour les jetons des gateways.
- **Journaux d'installation** : la clé est masquée (`OXEEGEN_API_KEY = **********`), même dans un
  journal détaillé `/l*v`. C'est vérifié sur les journaux d'installation, de mise à jour, de
  redéploiement et de désinstallation.
- **Sur le poste, la clé est lisible par tous les utilisateurs de l'ordinateur.** C'est nécessaire,
  puisque l'application s'exécute avec le compte de chaque utilisateur. Seuls les administrateurs
  peuvent la modifier. Sur une machine partagée, tous les utilisateurs partagent donc la même clé
  et sa consommation. Si chaque personne doit avoir sa propre clé, ne fournissez pas
  `OXEEGEN_API_KEY` : chacun saisira la sienne au premier lancement.
- **Dans la ligne de commande**, la clé est visible le temps de l'installation par un
  administrateur qui liste les processus, et dans la configuration de l'outil de déploiement
  (Intune, `.mst`, script). Restreignez l'accès à ces outils.

## 7. Mettre à jour, changer la clé

| Situation | Commande | Effet sur la configuration machine |
|---|---|---|
| Nouvelle version, même clé | `msiexec /i OxeeHermesBundled-<nouvelle>-x64.msi /qn` | Conservée telle quelle, y compris vos modifications à la main |
| Nouvelle version et nouvelle clé ou région | `msiexec /i OxeeHermesBundled-<nouvelle>-x64.msi /qn OXEEGEN_REGION=us OXEEGEN_API_KEY=sk-...` | Région et clé remplacées, vos autres lignes conservées |
| Même version, nouvelle clé ou région | `msiexec /i OxeeHermesBundled-1.0.7-x64.msi /qn REINSTALL=ALL REINSTALLMODE=vomus OXEEGEN_REGION=us OXEEGEN_API_KEY=sk-...` | Région et clé remplacées |
| Ajouter ou changer une clé de recherche web | Une des deux commandes ci-dessus, avec seulement `BRAVE_SEARCH_API_KEY=...` ou `FIRECRAWL_API_KEY=...` | Cette clé remplacée ; région, clé Oxeegen et autres lignes conservées |
| Ajouter, changer ou retirer des bots | Une des commandes ci-dessus, avec seulement `HERMES_GATEWAYS="..."` (la liste complète, ou `none`) | Liste remplacée, autres lignes conservées |
| Changer la clé sans réinstaller | Modifier `C:\ProgramData\Oxee Hermes\oxeegen.env` en administrateur | Appliqué au prochain lancement |

- Une nouvelle version remplace l'ancienne : une seule entrée reste dans « Applications installées ».
- Quand la région change, les anciennes clés Oxeegen du fichier sont toutes retirées, pour qu'une
  clé d'une autre région ne reste pas en place.
- Avec une commande `msiexec`, rien à faire côté utilisateurs : le `.msi` ferme Oxee Hermes avant
  de remplacer ses fichiers, ils le rouvrent. Après une modification à la main du fichier, ils
  doivent quitter Oxee Hermes, y compris son icône près de l'horloge, puis le relancer.
- Par GPO, une nouvelle version passe par l'onglet Mises à niveau (§ 3, GPO), avec le même `.mst`.

## 8. Désinstaller

```powershell
msiexec /x "C:\chemin\OxeeHermesBundled-1.0.7-x64.msi" /qn
```

Ou, sans le fichier, en retrouvant l'installation par son nom :

```powershell
$app = Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\*' | Where-Object { $_.DisplayName -eq 'Oxee Hermes' -and $_.WindowsInstaller -eq 1 }
msiexec /x $app.PSChildName /qn
```

- L'application, les raccourcis et l'entrée « Applications installées » sont supprimés, ainsi que la
  règle de pare-feu « Oxee Hermes administration ».
- **La configuration machine est conservée** (`C:\ProgramData\Oxee Hermes`), pour qu'une
  réinstallation retrouve la clé. Pour l'effacer : `Remove-Item 'C:\ProgramData\Oxee Hermes' -Recurse -Force`
  en administrateur.
- Les données des utilisateurs (`%LOCALAPPDATA%\hermes-oxeegen`) sont conservées.

## 9. Cohabitation avec l'installeur `setup.exe`

Oxee Hermes existe aussi en installeur `setup.exe`, qui installe pour **un seul utilisateur**, dans
son profil, et se met à jour lui-même. Le `.msi` ne voit pas ces installations : un déploiement
s'exécute sous le compte système et n'atteint pas les profils des utilisateurs.

C'est donc la version `.msi` qui fait le ménage : **quand un utilisateur la lance, elle désinstalle
sans rien demander sa version `setup.exe`**. Ses raccourcis disparaissent, l'entrée
« Oxee Hermes » de son compte quitte « Applications installées », et ses données
(`%LOCALAPPDATA%\hermes-oxeegen`), communes aux deux versions, sont conservées et reprises par la
version `.msi`. Une version `setup.exe` installée « pour tous les utilisateurs » demande des droits
administrateur : désinstallez-la à la main.

## 10. Dépannage

| Code de retour | Signification |
|---|---|
| `0` | Installation réussie |
| `3010` | Réussie, mais un fichier était encore utilisé par un autre programme : il sera remplacé au prochain redémarrage du poste, que le `.msi` ne lance jamais lui-même. Redémarrez le poste avant de relancer Oxee Hermes |
| `1603` | Échec : relancez avec `/l*v` et cherchez `Return value 3` dans le journal. Cause fréquente : `OXEEGEN_REGION` invalide |
| `1618` | Une autre installation est en cours : réessayez plus tard |
| `1925` | Droits insuffisants : la commande doit être lancée en administrateur |

| Symptôme | À vérifier |
|---|---|
| Le formulaire de connexion s'affiche quand même | Le fichier `oxeegen.env` existe-t-il ? La région est-elle `eu` ou `us` ? La clé est-elle présente ? |
| « Clé invalide » ou erreur d'authentification | La clé correspond-elle à la région ? Une clé EU ne fonctionne pas sur le serveur US. Vérifiez qu'elle n'a pas été tronquée au copier-coller. |
| La nouvelle clé n'est pas prise en compte | L'utilisateur a-t-il complètement quitté Oxee Hermes, icône près de l'horloge comprise ? |

## Limites connues

- **Commande `oxee-hermes` en terminal** : la version `.msi` ne l'ajoute pas au PATH.
- **Signature** : le `.msi` n'est pas encore signé, même celui des releases. SmartScreen et
  certains antivirus peuvent l'avertir ou le bloquer lors d'une installation manuelle ; un
  déploiement par GPO ou Intune n'affiche pas SmartScreen.
