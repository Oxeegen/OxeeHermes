#!/usr/bin/env bash
# Oxeegen fork test suite — run after every upstream merge (oxeegen/README.md).
#
#   oxeegen/scripts/test-fork.sh          # Oxeegen tests + hook guard + rebrand check + typecheck
#   oxeegen/scripts/test-fork.sh --full   # + the whole desktop vitest suite
#
# Python runs in the isolated dev environment (.dev-home, provisioned by `source ./activate`).
# Exits non-zero on any failure, including Python collection errors (which the parallel
# runner's summary does not count as failures).
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"
FULL=0
[[ "${1:-}" == "--full" ]] && FULL=1
status=0

fail() {
  echo "✗ $1"
  status=1
}

PY_TESTS=(
  tests/hermes_cli/test_provider_allowlist.py
  tests/hermes_cli/test_oxeegen_managed_scope.py
  tests/hermes_cli/test_gateway_service_tag.py
  tests/hermes_cli/test_oxeegen_launchers.py
  tests/hermes_cli/test_oxeegen_identity.py
  tests/hermes_cli/test_oxeegen_upstream_version.py
  tests/hermes_cli/test_oxeegen_admin_access.py
  tests/plugins/model_providers/test_oxeegen_profile.py
  tests/scripts/test_launcher_bundle_env.py
  tests/scripts/test_desktop_cli_wrapper.py
  tests/scripts/test_baked_bytecode.py
  tests/scripts/test_oxeegen_reproducible_bytecode.py
  tests/scripts/test_oxeegen_descriptions.py
  tests/tools/test_oxeegen_library_trust.py
  tests/scripts/test_oxeegen_bundle_payload.py
  tests/scripts/test_oxeegen_bundle_icons.py
)

DESKTOP_TESTS=(
  src/oxeegen
  electron/oxeegen-fork.test.ts
  electron/oxeegen-upstream-hooks.test.ts
  # Gateways and their bots deployed by the .msi.
  electron/oxeegen-gateways.test.ts
  electron/oxeegen-admin-dashboard.test.ts
  src/plugins/hermes-bots/oxeegen-admin-agents.test.ts
  src/app/shell/hooks/use-statusbar-items.test.tsx
  # setup.exe updates: GitHub feed, delta update, swap.
  electron/updater/nsis-client.test.ts
  electron/updater/oxeegen-delta.test.ts
  electron/updater/oxeegen-delta-client.test.ts
  # Upstream tests adjusted for Oxeegen behaviour (identity, stamps, theme, voice, onboarding).
  electron/product-identity.test.ts
  scripts/commit-stamp-identity.test.mjs
  src/store/titlebar-app-actions.test.ts
  src/themes/classic-skin.test.tsx
  src/themes/persist-accent.test.tsx
  src/themes/backend-sync.test.ts
  src/app/settings/helpers.test.ts
  src/lib/boot-copy.test.ts
  src/components/gateway-connecting-overlay.test.tsx
  src/components/onboarding/skip-gate.test.tsx
  src/lib/keybinds/actions.test.ts
  electron/feature-flags.test.ts
  src/app/settings/connections-registry.test.tsx
  src/app/settings/gateway-settings.test.tsx
  src/app/model-picker-overlay.test.tsx
  src/app/shell/model-catalog-menu.test.tsx
  src/i18n/overlay-completeness.test.ts
  scripts/i18n-keys.test.mjs
  src/components/chat/intro.test.tsx
  src/plugins/hermes-bots/group-transcript-speaker.test.ts
  src/plugins/hermes-bots/i18n-fr.test.ts
  src/app/right-sidebar/terminal/use-terminal-session.test.tsx
  # Adjusted in the v0.23.6 merge.
  scripts/native-quad.test.mjs
  src/app/contrib/hooks/use-first-run-onboarding.test.tsx
  src/components/shared-metrics/consent-strip.test.tsx
  src/components/chat/wing.test.tsx
  src/lib/boot-failure.test.ts
  electron/main-window-lifecycle.test.ts
  src/app/session/hooks/use-message-stream/gateway-event/server-requests.test.ts
  src/oxeegen/update-errors.test.tsx
  # Reasoning blocks off by default (0.8.7).
  src/app/session/hooks/use-hermes-config.test.ts
  src/components/assistant-ui/thread/streaming.test.tsx
  src/components/assistant-ui/thread/assistant-message.test.tsx
  # No backend update check (0.8.7).
  src/store/updates.test.ts
)

echo "== Python (Oxeegen)"
export HERMES_HOME="${HERMES_HOME:-$ROOT/.dev-home}" HERMES_RUNTIME_DIR="${HERMES_RUNTIME_DIR:-$ROOT/.dev-home/tools}"
py_out="$(bash -c "source ./activate >/dev/null 2>&1 && scripts/run_tests.sh ${PY_TESTS[*]}" 2>&1)"
py_rc=$?
echo "$py_out" | grep -E "=== Summary" || echo "$py_out" | tail -20
if [[ $py_rc -ne 0 ]] || echo "$py_out" | grep -qE "^ERROR:|failed\)"; then
  echo "$py_out" | grep -E "^ERROR:|FAILED|^E " | head -20
  fail "Python Oxeegen tests"
fi

echo "== Desktop (Oxeegen + adjusted upstream tests)"
desk_out="$(cd apps/desktop && npx vitest run "${DESKTOP_TESTS[@]}" 2>&1)" || fail "desktop Oxeegen tests"
echo "$desk_out" | grep -E "Test Files|Tests |FAIL|×"

echo "== Product name in hardcoded strings"
node oxeegen/scripts/rebrand-source.mts --check | tail -1 || fail "rebrand check (run: node oxeegen/scripts/rebrand-source.mts)"

echo "== Managed scope is up to date with oxeegen.json"
tmp="$(mktemp)"
cp oxeegen/managed/config.yaml "$tmp"
python3 -I oxeegen/scripts/gen-managed.py >/dev/null
if ! cmp -s "$tmp" oxeegen/managed/config.yaml; then
  fail "oxeegen/managed/config.yaml was stale — regenerated, review and commit it"
fi
rm -f "$tmp"

echo "== Desktop typecheck"
(source ./activate >/dev/null 2>&1 && cd apps/desktop && pnpm run typecheck >/dev/null 2>&1) || fail "typecheck (cd apps/desktop && pnpm run typecheck)"

if [[ $FULL -eq 1 ]]; then
  echo "== Desktop full suite"
  full_out="$(cd apps/desktop && npx vitest run 2>&1)" ||
    fail "desktop full suite (known WSL-only failures: mac-sign, dead-session-prune, voice-prefs)"
  echo "$full_out" | grep -E "Test Files|Tests |FAIL"
fi

if [[ $status -eq 0 ]]; then
  echo "✓ Oxeegen fork tests passed"
fi
exit $status
