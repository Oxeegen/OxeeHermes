import { useEffect, useRef } from 'react'

import { closeManualOnboarding, type OnboardingFlow, peekPendingProviderOAuth } from '@/store/onboarding'

/**
 * Oxee Hermes: the onboarding overlay shows the Oxeegen form in place of upstream's picker, but a
 * sign-in started from Settings → Providers → Accounts opens the same overlay to drive that one
 * account's flow (browser, device code, model). For that sign-in the overlay keeps upstream's flow
 * screens, never the Oxeegen form, and closes when the flow is dropped (Back, Cancel) rather than
 * falling onto the form.
 */
export function useAccountSignIn(manual: boolean, flow: OnboardingFlow): boolean {
  const signIn = useRef(false)
  const started = useRef(false)

  if (!manual) {
    signIn.current = false
    started.current = false
  } else if (peekPendingProviderOAuth() !== null) {
    signIn.current = true
  }

  if (signIn.current && flow.status !== 'idle') {
    started.current = true
  }

  const dropped = signIn.current && started.current && flow.status === 'idle' && peekPendingProviderOAuth() === null

  useEffect(() => {
    if (dropped) {
      closeManualOnboarding()
    }
  }, [dropped])

  return signIn.current
}
