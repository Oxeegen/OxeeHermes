/**
 * Oxeegen upstream-hook guard. Each Oxeegen behaviour reaches into an upstream
 * file through a small hook; an upstream merge that resolves a conflict in
 * upstream's favour silently drops it. This test names every hook, so a merge
 * that loses one fails here with the file and the reason — re-apply the hook
 * (oxeegen/README.md, "Hooks dans les fichiers upstream") rather than editing
 * this list.
 *
 * Behaviour is pinned by the fork-behaviour / oxeegen-fork / Python tests; this
 * guard only proves the wiring is still in place, including spots those tests
 * cannot reach (CSS imports, render trees, build scripts).
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, test } from 'vitest'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')

interface Hook {
  file: string
  needs: string[]
  why: string
}

const HOOKS: Hook[] = [
  // Product name
  { file: 'apps/desktop/src/i18n/catalog.ts', needs: ['rebrandTranslations('], why: 'bundled catalogs show "Oxee Hermes"' },
  { file: 'apps/desktop/src/i18n/catalog.ts', needs: ['withOxeegenBootHeadline('], why: 'the loading screen reads "Loading Oxee Hermes..."' },
  { file: 'apps/desktop/src/i18n/registry.ts', needs: ['rebrandTranslations(value)'], why: 'plugin/backend language packs are rebranded' },
  { file: 'apps/desktop/vitest.config.ts', needs: ["setupFiles: ['./vitest.setup.ts', './src/oxeegen/vitest-setup.ts']", "setupFiles: ['./vitest.node-setup.ts', './src/oxeegen/vitest-setup.ts']"], why: 'tests see the rebranded catalogs (jsdom and node projects)' },
  { file: 'apps/desktop/src/app/messaging/platform-copy.ts', needs: ['oxeeTextNow(field.prompt)', 'oxeeTextNow(PLATFORM_INTRO[platform.id] || platform.description)'], why: 'messaging setup copy in the UI language' },
  { file: 'apps/desktop/src/app/discovery/make-it-yours.tsx', needs: ['const ownsArtwork = themeName === PORTAL_SKIN_NAME'], why: 'the Portal artworks follow the Portal skin, not the (Oxeegen) default' },
  { file: 'apps/desktop/src/app/settings/appearance-overview.tsx', needs: ['const ownsArtwork = themeName === PORTAL_SKIN_NAME', 'setTheme(PORTAL_SKIN_NAME)'], why: 'Appearance: the artworks follow the Portal skin, and "Switch to Portal" picks it' },
  { file: 'apps/desktop/src/app/settings/settings-home.tsx', needs: ['oxeegenSettingsHome<HomeRow, HomeSection>(sections, locale, openTab)'], why: 'redesign Settings home: Oxeegen page first, hidden destinations gone' },
  { file: 'apps/desktop/src/app/chat/sidebar/simplified-global-nav.tsx', needs: ["import oxeeMark from '@/oxeegen/oxee-mark.png'", 'className="portal-nav-wing-glyph oxee-nav-mark"'], why: 'redesign rail badge: the Oxee mark, not the Hermes wing' },
  { file: 'apps/desktop/src/lib/pixel-icon-registry.ts', needs: ["export { PIXEL_ICONS, type PixelIconName } from '@/oxeegen/smooth-icons'"], why: 'smooth Lucide icons in place of Pixelarticons' },
  { file: 'apps/desktop/src/app/contrib/wiring.tsx', needs: ['<PortalThemeToggle />'], why: 'rail-foot light/dark switch in place of the free-tier sign-in' },
  { file: 'apps/desktop/src/themes/context.tsx', needs: ['OXEEGEN_DEFAULT_THEME_MODE'], why: 'baseline: a fresh profile opens light' },
  { file: 'apps/desktop/index.html', needs: ["bg = '#fcfcfb'"], why: 'the first paint matches the light default' },
  { file: 'apps/desktop/src/store/portal-density.ts', needs: ['OXEEGEN_DEFAULT_PORTAL_DENSITY'], why: 'baseline: compact spacing' },
  { file: 'apps/desktop/src/store/chat-text-scale.ts', needs: ['OXEEGEN_DEFAULT_CHAT_TEXT_SCALE'], why: 'baseline: chat text at 100%' },
  { file: 'apps/desktop/src/store/layout.ts', needs: ['OXEEGEN_FILE_BROWSER_OPEN'], why: 'baseline: File Browser on' },
  { file: 'apps/desktop/src/oxeegen/oxeegen.css', needs: ["font-family: 'Noto Sans';", 'NotoSans-Latin-Variable.woff2'], why: "baseline chat font, bundled (desktop.font_family default)" },
  { file: 'hermes_cli/config_defaults.py', needs: ['"font_family": "Noto Sans"'], why: 'baseline chat font for new profiles' },
  { file: 'cli-config.yaml.example', needs: ['reasoning_effort: "max"', 'language: "system"'], why: 'the seeded config.yaml keeps the fork defaults (Max reasoning, OS language for speech)' },
  { file: 'apps/desktop/src/oxeegen/oxeegen.css', needs: [".portal-nav-wing-badge:has(.oxee-nav-mark)"], why: 'the transparent Oxee mark outranks the upstream purple badge tile whatever the sheet order' },
  { file: 'apps/desktop/src/store/tool-view.ts', needs: ['OXEEGEN_HIDE_CODE_DIFFS'], why: 'baseline: code diffs hidden by default' },
  { file: 'apps/desktop/src/app/settings/index.tsx', needs: ['<SettingsPageWithSideNav'], why: 'every redesign Settings page keeps the destinations on its left' },
  { file: 'apps/desktop/src/app/settings/settings-home.tsx', needs: ['export function useSettingsHomeSections'], why: 'the side menu lists the same destinations as the home' },
  { file: 'apps/desktop/src/components/onboarding/index.tsx', needs: ['useAccountSignIn(', '<FlowPanel'], why: 'an account sign-in from Providers runs its own flow, never the Oxeegen key form' },
  { file: 'apps/desktop/src/app/settings/providers-settings.tsx', needs: ['oxeegenAccountProviders('], why: 'no Nous Portal account offered' },
  { file: 'apps/desktop/src/app/settings/redesign-navigation.ts', needs: ['OXEEGEN_LANDING_PAGES[view] ?? REDESIGN_LANDING_PAGES[view]'], why: 'Voice: the breadcrumb lands on Speech to text, the conversation page being hidden' },
  { file: 'apps/desktop/src/app/settings/toolset-config-panel.tsx', needs: ['oxeegenToolProviders(fetched.providers)'], why: 'no Nous Subscription rows in the tool provider lists' },
  { file: 'apps/desktop/src/store/global-nav.ts', needs: ['atom<boolean>(OXEEGEN_GLOBAL_NAV_COLLAPSED)'], why: 'the left navigation opens folded to its icons on every launch' },
  { file: 'apps/desktop/src/app/agent-settings/index.tsx', needs: ['<AgentPageWithSideNav go={go} owner={owner}>'], why: 'an agent settings page keeps the agent settings menu on its left' },
  { file: 'apps/desktop/src/app/shell/band-tools.ts', needs: ["'new-browser': portal,"], why: 'the new-browser-tab button has a band slot' },
  // Brand
  { file: 'apps/desktop/src/themes/presets.ts', needs: ['createOxeegenTheme(', 'DEFAULT_SKIN_NAME = OXEEGEN_THEME_NAME', 'export function defaultSkinName(_portalShell: boolean): string {\n  return DEFAULT_SKIN_NAME'], why: 'Oxeegen theme is the default, in the redesign too' },
  { file: 'apps/desktop/src/themes/use-skin-command.ts', needs: ["default: 'oxeegen'"], why: '/skin default lands on the Oxeegen theme' },
  { file: 'apps/desktop/src/styles.css', needs: ["@import './oxeegen/oxeegen.css'"], why: 'Geist font face' },
  { file: 'apps/desktop/src/components/update-status.tsx', needs: ['<OxeeVersionWordmark />', '<div className="sr-only">'], why: 'About / update dialog headed by the wordmark' },
  { file: 'apps/desktop/src/components/update-status.tsx', needs: ['const RELEASE_NOTES_URL = OXEEGEN_RELEASES_URL', 'const INSTALLER_URL = `${OXEEGEN_RELEASES_URL}/latest`'], why: 'release notes / installer links go to the Oxeegen repo' },
  { file: 'apps/desktop/src/app/settings/about-settings.tsx', needs: ['<InstalledReleaseNotes appVersion={version?.appVersion} />'], why: 'About shows the installed release notes' },
  { file: 'apps/desktop/electron/main.ts', needs: ["mechanism === 'electron-updater' && process.platform === 'win32' ? await import('./updater/nsis-client') : null", 'if (nsisMod && !target) {\n        return nsisMod.createNsisStrategy(deps)'], why: 'setup.exe updates through electron-updater' },
  { file: 'apps/desktop/electron/main.ts', needs: ['void retireSetupInstall({'], why: 'the .msi retires the setup.exe install of the user who launches it' },
  { file: 'apps/desktop/electron/updater/mac-client.ts', needs: ['if (deps.feed || deps.feedBaseUrl) {'], why: 'macOS reads the packaged GitHub feed channel' },
  { file: 'apps/desktop/electron/updater/mac.ts', needs: ['const code = classifyFeedError(error)'], why: 'feed failures classified, raw error to the log only' },
  { file: 'apps/desktop/src/components/pane-shell/tree/renderer/tree-group.tsx', needs: ["{wordmark ? <OxeeRailWordmark /> : null}", "wordmark={topEdge && railSide === 'left'}"], why: 'collapsed left drawer carries the upright wordmark' },
  { file: 'apps/desktop/src/app/chat/composer/voice-engine-rows.tsx', needs: ['if (status === null || !OXEEGEN_VOICE_ENGINE_PICKER) {'], why: 'no voice engine chevron / tooltip engine' },
  { file: 'apps/desktop/src/app/chat/composer/voice-menu.tsx', needs: ['{OXEEGEN_VOICE_ENGINE_PICKER ? ('], why: 'no voice engine rows in the voice menu' },
  { file: 'apps/desktop/src/plugins/hermes-bots/i18n.ts', needs: ["import { fr } from './i18n-fr'", '  fr,\n', 'ui: uiEn,'], why: 'Bot Mode in French; ui branch for the hardcoded chrome' },
  { file: 'apps/desktop/src/plugins/hermes-bots/bot-row.tsx', needs: ["bot.connectionLabel === 'This device'", 'botsText().ui.duplicating('], why: 'Bot rows: translated local label and toasts' },
  { file: 'apps/desktop/src/components/update-status.tsx', needs: ['oxeegenUpdateView(derived, status, locale)'], why: 'feed failures worded, never the raw response' },
  { file: 'apps/desktop/scripts/write-build-stamp.mjs', needs: ["{ nsis: 'electron-updater', msi: 'external' }[env.HERMES_DESKTOP_PACKAGE]"], why: 'setup.exe stamped electron-updater, .msi external (the administrator updates)' },
  { file: 'apps/desktop/electron-builder.config.cjs', needs: ["? [{ provider: 'github', owner, repo, channel }]", 'differentialPackage: Boolean(channel)', "{ from: 'scripts/oxeegen-delta-swap.ps1', to: 'oxeegen-delta-swap.ps1' }"], why: 'GitHub Releases feed (mac + setup.exe blockmap), delta swap script' },
  { file: 'scripts/bundles/bytecode.py', needs: ['"-q", "-f"]', '"-s", str(strip), "-p", "agent-payload"', 'strip=root,'], why: 'reproducible pycs: delta updates carry only real changes' },
  { file: 'scripts/bundles/desktop.py', needs: ['env["HERMES_DESKTOP_PACKAGE"] = "nsis"'], why: 'NSIS release builds reach the stamp' },
  { file: 'apps/desktop/src/components/brand-mark.tsx', needs: ['oxeegen-icon-dark.png', 'oxeegen-icon.png'], why: 'in-app logo' },
  { file: 'apps/desktop/src/themes/presets.ts', needs: ['createOxeegenTheme(monoTheme,'], why: 'Oxeegen theme is a Mono retint' },
  { file: 'apps/desktop/src/app/right-sidebar/files/tree.tsx', needs: ["from '@/oxeegen/file-icons/file-icon'", '<FileIcon kind="folder"', '<FileIcon kind="file"'], why: 'files tree shows Material icons' },
  // Forced configuration
  { file: 'apps/desktop/src/components/onboarding/index.tsx', needs: ['<OxeegenOnboarding ctx={ctx} />'], why: 'onboarding is region + key only' },
  { file: 'apps/desktop/src/app/settings/index.tsx', needs: ['oxeegen: OxeegenSettings', '.filter(isVisibleSettingsView)', '.filter(group => isVisibleSettingsView(group.id))', "    OXEEGEN_SETTINGS_VIEW as SettingsViewId"], why: 'Oxeegen settings page, hidden sections, deep-link fallback' },
  { file: 'apps/desktop/src/app/settings/types.ts', needs: ["| 'oxeegen'"], why: 'settings view id' },
  { file: 'apps/desktop/src/app/settings/use-settings-search.ts', needs: ['isVisibleSettingsView(entry.target.view)'], why: 'hidden sections stay out of search' },
  { file: 'apps/desktop/src/app/command-palette/settings-destinations.ts', needs: ['].filter(item => isVisibleSettingsView(item.tab))'], why: 'hidden sections stay out of the palette' },
  { file: 'apps/desktop/src/app/command-palette/index.tsx', needs: ['label: oxeeTextNow(item.label)'], why: 'the app\'s own palette commands in the UI language' },
  { file: 'apps/desktop/src/app/settings/gateway-mode-section.tsx', needs: ["OXEEGEN_HERMES_CLOUD ? order : order.filter(mode => mode !== 'cloud')", 'shownModes(REDESIGN_MODE_ORDER)', 'shownModes(CLASSIC_MODE_ORDER)'], why: 'Gateways: no Hermes Cloud (Nous) connection mode' },
  { file: 'apps/desktop/src/app/settings/connection-editor.tsx', needs: ["filter(kind => OXEEGEN_HERMES_CLOUD || kind !== 'cloud')"], why: 'Gateways: no Hermes Cloud connection kind' },
  { file: 'apps/desktop/src/app/settings/connection-row.tsx', needs: ["conn.kind !== 'local' && (!conn.adminManaged || conn.authMode === 'oauth')", "conn.kind !== 'local' && !conn.adminManaged", '{conn.adminManaged && <AdminManagedPill />}', 'adminEditable(conn) && (', 'adminRemovable(conn) && ('], why: 'an administrator gateway is badged and cannot be removed' },
  { file: 'apps/desktop/src/components/model-picker.tsx', needs: ['openOxeegenProviderSetup(slug)'], why: 'model picker: adding or re-authorising a provider opens Settings > Providers' },
  { file: 'apps/desktop/src/app/settings/model-settings.tsx', needs: ['openOxeegenProviderSetup(slug)'], why: 'Model settings: provider setup opens Settings > Providers' },
  { file: 'apps/desktop/src/app/settings/constants.ts', needs: ["'stt.provider': ['openai']", "'tts.provider': ['openai']", "'voice.voice_chat_mode': ['chained']"], why: 'voice routed to Oxeegen only' },
  { file: 'apps/desktop/src/app/settings/helpers.ts', needs: ['if (!isVisibleSettingField(key) || LIVE_AUTH_KEYS.has(key)) {'], why: 'Voice: pinned STT / conversation rows hidden (page and search)' },
  { file: 'apps/desktop/src/app/settings/subpages.ts', needs: ['.filter(page => isVisibleConfigSubpage(section, page.id))'], why: 'Voice: no Voice conversation page' },
  { file: 'apps/desktop/src/app/settings/config-settings.tsx', needs: ['OXEEGEN_PINNED_SETTING_FIELDS.has(key) ? (', '<OxeegenPinnedField schemaKey={key} value={getNested(config, key)} />'], why: 'Voice: STT/TTS models shown as their managed value' },
  { file: 'apps/desktop/src/app/settings/config-settings.tsx', needs: ["'stt.language': sttLanguageLabels", 'useSttLanguageLabels()'], why: 'Voice: transcription language labels' },
  { file: 'apps/desktop/src/app/settings/voice-desktop-rows.tsx', needs: ["OXEEGEN_VOICE_SHORTCUT_HINT && rows.includes('recordingShortcut')"], why: 'Voice: no shortcut banner' },
  { file: 'apps/desktop/src/app/settings/constants.ts', needs: ["'stt.language': STT_LANGUAGES", "'stt.language',"], why: 'Voice: transcription language row and its options' },
  { file: 'hermes_cli/config_defaults.py', needs: ['"language": "system",'], why: 'STT language defaults to the OS language' },
  { file: 'hermes_cli/config_defaults.py', needs: ['"voice": "fr_chloe",'], why: 'TTS voice defaults to the oxeegen.json voxee voice' },
  { file: 'hermes_cli/config_defaults.py', needs: ['"reasoning_effort": "max",'], why: 'Oxeegen models think at Max by default' },
  { file: 'hermes_cli/config_defaults.py', needs: ['"show_reasoning": False,'], why: 'Reasoning blocks off by default' },
  { file: 'apps/desktop/src/store/reasoning-disclosure.ts', needs: ['export const $showReasoning = atom(false)', "value === true || value === 'true' || value === 1"], why: 'Reasoning blocks off until the config turns them on' },
  { file: 'apps/desktop/src/store/updates.ts', needs: ["|| !OXEEGEN_REMOTE_BACKEND_UPDATES"], why: 'No backend update check: a remote one would update from Nous Research' },
  { file: 'apps/desktop/electron/main.ts', needs: ['adminGateways.agentFor(entry.id)'], why: 'Connection rows carry the bot of an administrator gateway' },
  { file: 'apps/desktop/src/plugins/hermes-bots/plugin.tsx', needs: ['void ensureAdminAgents()'], why: 'Bots of the administrator gateways created at gateway open' },
  { file: 'apps/desktop/src/plugins/hermes-bots/profile-ops.ts', needs: ['if (isAdminAgentBot(bot)) {'], why: 'An administrator bot cannot be deleted' },
  { file: 'apps/desktop/src/app/settings/config-settings.tsx', needs: ['key === OXEEGEN_VOICE_SETTING_FIELD ? (', '<OxeegenVoiceField', "ttsModel={getNested(config, 'tts.openai.model')}"], why: 'Voice: the active region voices, grouped by gender' },
  { file: 'speech/transcription/transcriber.py', needs: ['return _system_stt_language() if chosen == SYSTEM_STT_LANGUAGE else chosen'], why: 'STT "system" resolves to the OS language' },
  { file: 'apps/desktop/src/store/shared-metrics.ts', needs: ['export function sharedMetricsOfferPending(_consent'], why: 'no metrics offer to Nous' },
  { file: 'apps/desktop/src/app/settings/config-settings.tsx', needs: ['showSharedMetrics: false'], why: 'no Nous sharing panel' },
  { file: 'apps/desktop/src/app/contrib/hooks/use-first-run-onboarding.ts', needs: ['|| !OXEEGEN_FIRST_RUN_CHAT'], why: 'first launch opens the region + key form, not the onboarding chat' },
  { file: 'apps/desktop/src/lib/boot-failure.ts', needs: ["import wingUrl from '../oxeegen/oxee-mark.png?inline'", 'backgroundImage: `url("${wingUrl}")`'], why: 'boot failure notice headed by the Oxee mark, not the Hermes wing' },
  { file: 'apps/desktop/electron/main-window-lifecycle.ts', needs: ['deps.handleDeepLink(`${deps.deepLinkSchemes[0]}://close-preview`)'], why: '--close-preview uses the oxee-hermes:// scheme' },
  { file: 'scripts/bundles/native.py', needs: ['# Oxeegen: no uv cache, so no uv-cache.hpkg to pack', 'and payload_cache.is_dir():'], why: 'no uv cache in the payload' },
  // New browser tab
  { file: 'apps/desktop/src/lib/keybinds/actions.ts', needs: ["{ id: 'view.newBrowserTab'"], why: 'new browser tab shortcut' },
  { file: 'apps/desktop/src/app/hooks/use-keybinds.ts', needs: ["'view.newBrowserTab': newBrowserTab"], why: 'new browser tab shortcut handler' },
  { file: 'apps/desktop/src/app/shell/titlebar-controls.tsx', needs: ['newBrowserTabTool(t.keybinds.actions),'], why: 'new browser tab titlebar button' },
  { file: 'apps/desktop/src/app/shell/titlebar-controls.tsx', needs: ['<OxeeTitlebarBrand sidebarOpen={leftEdge.open} />', 'const drawerCluster = useLeftDrawerCluster(leftEdge.open, leftClusterStyle)', 'className={cn(leftClusterClass, drawerCluster.className)}', 'style={drawerCluster.style}'], why: 'wordmark at the far left, sidebar toggle on the open drawer right edge' },
  { file: 'apps/desktop/src/components/chat/intro.tsx', needs: ['<OxeeIntroWordmark />'], why: 'Oxee Hermes wordmark over an empty chat' },
  { file: 'apps/desktop/src/store/titlebar-app-actions.ts', needs: ["'new-browser': {}", "['new-browser', 'settings', 'layout', 'hud']"], why: 'titlebar width reserves the button' },
  { file: 'apps/desktop/src/i18n/en.ts', needs: ["'view.newBrowserTab': 'New browser tab'"], why: 'shortcut label' },
  { file: 'apps/desktop/electron/main.ts', needs: ['expectedStop: previous => closedByInstaller('], why: 'no "did not close normally" notice after the .msi closed the app' },
  { file: 'apps/desktop/electron/crash-recovery-notice.ts', needs: ['!options.expectedStop?.(previous)'], why: 'no "did not close normally" notice after the .msi closed the app' },
  { file: 'apps/shared/src/gateway-failure.ts', needs: ['Could not connect to (?:Oxee )?Hermes gateway', 'Timed out connecting to (?:Oxee )?Hermes backend'], why: 'rebranded connection errors still read as "cannot reach the app"' },
  // Isolation from an installed official Hermes
  { file: 'apps/desktop/electron/main.ts', needs: ['applyOxeegenManagedScope(', "'oxee-hermes'", 'app.setAppUserModelId(PRODUCT_IDENTITY.appId)'], why: 'managed scope, own deep-link scheme, own AUMID' },
  { file: 'apps/desktop/electron/main.ts', needs: ['bundledTicketBackend() ?? ensureRuntime(', 'command: payload.storePython,'], why: 'bundled Windows gateway tickets run on the payload python (upstream bug fix)' },
  { file: 'apps/desktop/electron/notification-linux.ts', needs: ["new Variant('s', PRODUCT_IDENTITY.appId)"], why: 'Linux notifications use our desktop entry' },
  { file: 'apps/desktop/scripts/write-build-stamp.mjs', needs: ['oxeegenBundleEnvironment('], why: 'stamp carries the isolation env (CLI launcher reads it)' },
  { file: 'apps/desktop/scripts/bundle-electron-main.mjs', needs: ['oxeegenBundleEnvironment('], why: 'launch banner applies the isolation env' },
  { file: 'apps/desktop/scripts/before-build.mjs', needs: ['oxee-hermes://copilot-key/'], why: 'MSIX Copilot key uses our scheme' },
  { file: 'apps/desktop/scripts/set-exe-identity.mjs', needs: ["ProductName: 'Oxee Hermes'", 'Portions Copyright (c) 2025 Nous Research (MIT)'], why: 'Windows exe identity, MIT notice kept' },
  { file: 'apps/desktop/src/contrib/plugins-store.ts', needs: ['oxeegenPluginDefault(id, defaultEnabled)'], why: 'Kanban and the other oxeegen.json desktop plugins default on' },
  { file: 'apps/desktop/src/plugins/kanban/i18n.ts', needs: ['{ en, fr, ja,'], why: 'Kanban in French (i18n-fr.ts)' },
  { file: 'apps/desktop/src/api/messaging.ts', needs: ['rebrandPlatformDescriptions'], why: 'messaging platform cards read the product name' },
  { file: 'apps/desktop/src/i18n/fr.ts', needs: ['    ...frCatalog,'], why: 'the Capabilities catalog in French (fr_catalog.ts)' },
  { file: 'apps/desktop/src/app/capabilities/catalog/catalog-card.tsx', needs: ['<OxeeDescription text={entry.description} />'], why: 'catalog cards show translated descriptions' },
  { file: 'apps/desktop/src/main.tsx', needs: ['<OxeegenLibraryWatch />'], why: 'the Oxeegen library is checked from startup' },
  { file: 'apps/desktop/src/app/capabilities/catalog/catalog-list-row.tsx', needs: ['<OxeeDescription text={entry.description} />'], why: 'catalog rows show translated descriptions' },
  { file: 'apps/desktop/src/app/capabilities/catalog/catalog-detail.tsx', needs: ['<OxeeDescription text={entry.description} />', 'text={describe(entry.overview)}', '{describe(entry.overview)}'], why: 'catalog detail shows translated descriptions' },
  { file: 'apps/desktop/src/app/capabilities/plugins/plugins-tab.tsx', needs: ['<OxeeDescription text={pkg.description} />'], why: 'installed plugins show translated descriptions' },
  { file: 'apps/desktop/src/app/capabilities/skills/official-skill-detail.tsx', needs: ['describe(asText(skill.description))'], why: 'official skill detail shows its translated description' },
  { file: 'apps/desktop/src/app/settings/plugin-settings.tsx', needs: ['<OxeeDescription text={row.description} />'], why: 'plugin settings show the translated description' },
  { file: 'apps/desktop/src/app/capabilities/catalog/catalog-browser.tsx', needs: ['const library = useLibraryEntries(kind)', '[...library, ...(feed.data ?? [])]'], why: 'the Oxeegen library joins the catalogs' },
  { file: 'apps/desktop/src/app/capabilities/catalog/catalog-discovery.tsx', needs: ['<OxeegenLibrarySection card={card} entries={library} kind={kind} />'], why: 'the Oxeegen library carousel leads the Discover page' },
  { file: 'apps/desktop/src/app/capabilities/catalog/catalog-card.tsx', needs: ['if (variant === \'hero\' && isLibraryEntry(entry))', '<OxeegenLibraryHero action={action} entry={entry} onOpen={onOpen} style={style} />'], why: 'an Oxeegen library slide sets its copy over its visual' },
  { file: 'apps/desktop/src/app/capabilities/catalog/skill-catalog.tsx', needs: ['libraryInstalled(entry, installedByName)'], why: 'an installed Oxeegen library skill reads as installed' },
  { file: 'tools/skills_guard.py', needs: ['"Oxeegen/OxeeLibrary",'], why: 'Oxeegen library skills install as trusted' },
  { file: 'apps/desktop/src/store/free-tier.ts', needs: ['(status, clear) => Boolean(status?.available) && clear'], why: 'no Nous sign-in chip for a leftover Nous guest' },
  { file: 'apps/desktop/src/store/updates.ts', needs: ['confirmUpdateRestart()'], why: 'an app update asks before closing the window' },
  { file: 'apps/desktop/src/app/updates-overlay.tsx', needs: ['const shown = useUpdatesDialogShown(open)', 'open={shown}'], why: 'the update question replaces the Updates dialog instead of stacking on it' },
  { file: 'apps/desktop/scripts/after-pack.mjs', needs: ['archivePayloadForSetup(path.dirname(payload))'], why: 'the setup.exe carries the payload as one tar' },
  { file: 'hermes_cli/plugins_manifest.py', needs: ['_oxeegen_upstream_version()'], why: 'plugin requires_hermes gates read the upstream base version' },
  { file: 'apps/desktop/src/app/chat/session-draft-title.tsx', needs: ['t.commandCenter.nav.newChat.title'], why: 'a draft tab reads in the UI language' },
  { file: 'apps/desktop/src/lib/update-notes.ts', needs: ["'Oxeegen/OxeeHermes'"], why: 'release notes from the Oxeegen repo' },
  { file: 'scripts/build/launcher_wrapper.py', needs: ['apply_bundle_environment(repo_entry, environ)'], why: 'CLI lands in the isolated data home' },
  { file: 'hermes_cli/_launchers.py', needs: ['link_dir / f"oxee-hermes{name.removeprefix(\'hermes\')}"'], why: 'macOS CLI links never shadow `hermes`' },
  { file: 'hermes_cli/gateway.py', needs: ['def tagged_service_suffix(', 'return tagged_service_suffix("")'], why: 'own gateway service names' },
  { file: 'hermes_cli/gateway_runtime_service.py', needs: ['tagged_service_suffix('], why: 'finds our own gateway services' },
  // Lean bundle (no local engines, no uv cache, opted-out extras)
  { file: 'scripts/bundles/native.py', needs: ['not n.startswith(OXEEGEN_EXCLUDED_PREFIXES)', 'Oxeegen: no uv cache in the payload'], why: 'bundle skips local-model engines and the uv cache' },
  { file: 'scripts/bundles/native_prepared.py', needs: ['Oxeegen: no shipped uv cache'], why: 'prepared payload does not require a uv cache' },
  { file: 'scripts/bundles/desktop.py', needs: ['oxeegen_icons(desktop, icons / "apps/desktop")'], why: 'commit/canary bundles keep the Oxeegen icons (no Nous art)' },
  { file: 'pyproject.toml', needs: ['# Oxeegen: the bundle carries what the shown screens use'], why: 'unneeded extras stay out of the bundle venv' },
  { file: 'apps/desktop/electron/feature-flags.ts', needs: ["localModels: ({ argv }) => argv.includes('--local')"], why: 'Local models UI hidden (no engines shipped)' },
  { file: 'scripts/msix-shared.mjs', needs: ['process.env.OXEEGEN_MSIX_PUBLISHER ||'], why: 'MSIX published by Oxeegen' },
  // Provider allowlist
  { file: 'hermes_cli/inventory.py', needs: ['excluded_by_allowlist(cfg)'], why: 'pickers hide non-Oxeegen providers' },
  { file: 'hermes_cli/runtime_provider.py', needs: ['enforce_allowed_runtime(runtime)'], why: 'runtime refuses non-Oxeegen providers' }
]

describe('Oxeegen hooks in upstream files', () => {
  test.each(HOOKS)('$file — $why', ({ file, needs }) => {
    const source = fs.readFileSync(path.join(ROOT, file), 'utf8')
    const missing = needs.filter(snippet => !source.includes(snippet))

    expect(missing, `${file} lost its Oxeegen hook`).toEqual([])
  })

  test('the managed scope is the one generated from oxeegen.json', () => {
    const managed = fs.readFileSync(path.join(ROOT, 'oxeegen/managed/config.yaml'), 'utf8')

    expect(managed).toContain('api_key: "${OXEEGEN_API_KEY}"')
    expect(managed).toContain('base_url: "${OXEEGEN_BASE_URL}"')
  })
})
