import { useI18n } from '@/i18n'

/**
 * Copy for the Oxeegen-only surfaces. Kept out of the upstream catalogs so a
 * merge never conflicts on them; French and English, English for every other
 * locale.
 */
const EN = {
  apiKey: 'API key',
  apiKeyHint: 'Each region has its own API key. It is stored on this computer only.',
  apiKeyKeep: 'Leave empty to keep the saved key.',
  apiKeyManaged: 'Set by your administrator',
  apiKeyMissing: 'Enter your API key for this region.',
  apiKeySaved: 'A key is saved for this region.',
  connect: 'Connect',
  connected: 'Connected to Oxeegen',
  continue: 'Continue',
  gatewayManaged: 'Set by your administrator',
  getKey: 'Get an API key',
  intro: 'Oxee Hermes runs on Oxeegen models. Choose your server region and enter your API key.',
  managedNotice: 'Your administrator set the server region and API key for this computer.',
  model: 'Model',
  navLabel: 'Oxeegen',
  modelsLabel: 'Model',
  modelsRow: 'The model new chats start with, fallback models, and how hard it thinks',
  settingsSideNav: 'Settings destinations',
  notConfigured: 'Not configured',
  region: 'Server region',
  regionHint: 'Where your requests are processed.',
  save: 'Save',
  saveFailed: 'Could not save the Oxeegen settings.',
  saved: 'Oxeegen settings saved.',
  saving: 'Saving…',
  sttModel: 'Oxeegen STT model',
  ttsModel: 'Oxeegen TTS model',
  releaseNotesEmpty: 'This release has no notes.',
  releaseNotesMissing: 'The notes of this version are not available (no GitHub release, or GitHub cannot be reached).',
  releaseNotesOnGithub: 'View on GitHub',
  releaseNotesTitle: (version: string) => `What's new in ${version}`,
  ttsVoice: 'Voice',
  updateNoRelease: 'No Oxee Hermes version is published on GitHub yet.',
  updateUnreachable: 'GitHub cannot be reached. Check your connection and try again.',
  updateByAdministrator: 'Updates are installed by your administrator.',
  updateRestartTitle: 'Install the update now?',
  updateRestartBody:
    'Oxee Hermes will close to install the update. It can take a few minutes; the installer shows its progress, then Oxee Hermes restarts by itself.',
  updateRestartConfirm: 'Install and restart',
  updateRestartLater: 'Later',
  ttsVoicesFemale: 'Female voices',
  ttsVoicesMale: 'Male voices',
  systemLanguage: 'System language',
  title: 'Connect to Oxeegen',
  libraryTitle: (kind: 'plugins' | 'skills'): string => (kind === 'plugins' ? 'Oxeegen plugins' : 'Oxeegen skills'),
  libraryBlurb: 'Published and reviewed by Oxeegen.',
  libraryInstalled: (_kind: 'plugins' | 'skills'): string => 'Installed',
  libraryShelf: (kind: 'plugins' | 'skills'): string => (kind === 'plugins' ? 'Plugin library' : 'Skill library'),
  libraryUpdateTitle: 'Oxeegen skill update',
  libraryUpdateMessage: (name: string, available: string, installed: string): string =>
    `${name} ${available} is available (installed: ${installed}).`,
  libraryUpdateAction: 'Update',
  libraryUpdateFailed: 'The skill update failed',
  librarySource: 'Oxeegen'
}

type OxeegenStrings = typeof EN

const FR: OxeegenStrings = {
  apiKey: 'Clé API',
  apiKeyHint: 'Chaque région a sa propre clé API. Elle reste enregistrée sur cet ordinateur.',
  apiKeyKeep: 'Laisser vide pour conserver la clé enregistrée.',
  apiKeyManaged: 'Définie par votre administrateur',
  apiKeyMissing: 'Saisissez votre clé API pour cette région.',
  apiKeySaved: 'Une clé est enregistrée pour cette région.',
  connect: 'Se connecter',
  connected: 'Connecté à Oxeegen',
  continue: 'Continuer',
  gatewayManaged: 'Définie par votre administrateur',
  getKey: 'Obtenir une clé API',
  intro: 'Oxee Hermes fonctionne avec les modèles Oxeegen. Choisissez la région du serveur et saisissez votre clé API.',
  managedNotice: 'Votre administrateur a défini la région du serveur et la clé API de cet ordinateur.',
  model: 'Modèle',
  navLabel: 'Oxeegen',
  modelsLabel: 'Modèle',
  modelsRow: 'Le modèle des nouvelles conversations, les modèles de secours et l’effort de réflexion',
  settingsSideNav: 'Rubriques des paramètres',
  notConfigured: 'Non configuré',
  region: 'Région du serveur',
  regionHint: 'Là où vos requêtes sont traitées.',
  save: 'Enregistrer',
  saveFailed: "Impossible d'enregistrer les réglages Oxeegen.",
  saved: 'Réglages Oxeegen enregistrés.',
  saving: 'Enregistrement…',
  sttModel: 'Modèle STT Oxeegen',
  ttsModel: 'Modèle TTS Oxeegen',
  releaseNotesEmpty: 'Cette version n’a pas de notes.',
  releaseNotesMissing:
    'Les notes de cette version ne sont pas disponibles (pas de release GitHub, ou GitHub est injoignable).',
  releaseNotesOnGithub: 'Voir sur GitHub',
  releaseNotesTitle: (version: string) => `Nouveautés de la version ${version}`,
  ttsVoice: 'Voix',
  updateNoRelease: 'Aucune version d’Oxee Hermes n’est encore publiée sur GitHub.',
  updateUnreachable: 'GitHub est injoignable. Vérifiez votre connexion, puis réessayez.',
  updateByAdministrator: 'Les mises à jour sont installées par votre administrateur.',
  updateRestartTitle: 'Installer la mise à jour maintenant ?',
  updateRestartBody:
    'Oxee Hermes va se fermer pour installer la mise à jour. Cela peut prendre quelques minutes : l’installeur affiche sa progression, puis Oxee Hermes redémarre tout seul.',
  updateRestartConfirm: 'Installer et redémarrer',
  updateRestartLater: 'Plus tard',
  ttsVoicesFemale: 'Voix féminines',
  ttsVoicesMale: 'Voix masculines',
  systemLanguage: 'Langue du système',
  title: 'Connexion à Oxeegen',
  libraryTitle: (kind: 'plugins' | 'skills') => (kind === 'plugins' ? 'Plugins Oxeegen' : 'Skills Oxeegen'),
  libraryBlurb: 'Publiés et vérifiés par Oxeegen.',
  libraryInstalled: (kind: 'plugins' | 'skills') => (kind === 'plugins' ? 'Installé' : 'Installée'),
  libraryShelf: (kind: 'plugins' | 'skills') =>
    kind === 'plugins' ? 'Bibliothèque de plugins' : 'Bibliothèque de skills',
  libraryUpdateTitle: 'Mise à jour d’une skill Oxeegen',
  libraryUpdateMessage: (name: string, available: string, installed: string) =>
    `${name} ${available} est disponible (installée : ${installed}).`,
  libraryUpdateAction: 'Mettre à jour',
  libraryUpdateFailed: 'La mise à jour de la skill a échoué',
  librarySource: 'Oxeegen'
}

const REGION_LABELS: Record<string, Record<string, string>> = {
  fr: { eu: 'Europe', us: 'États-Unis' }
}

export function oxeegenStrings(locale: string): OxeegenStrings {
  return locale.startsWith('fr') ? FR : EN
}

export function useOxeegenStrings(): OxeegenStrings & { regionLabel: (id: string, fallback: string) => string } {
  const { locale } = useI18n()
  const lang = locale.split('-')[0]

  return {
    ...oxeegenStrings(locale),
    regionLabel: (id, fallback) => REGION_LABELS[lang]?.[id] ?? fallback
  }
}
