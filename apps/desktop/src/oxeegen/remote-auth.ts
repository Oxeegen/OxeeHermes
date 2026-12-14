/**
 * Remote gateway sign-in choice (use-remote-setup.ts). A gateway that takes a session token
 * beside its sign-in keeps the token the user picked, or the one already saved for it, when the
 * probe reports the sign-in.
 */
type AuthMode = 'oauth' | 'token'

interface ProbedAuth {
  probed: AuthMode
  tokenAccepted: boolean | undefined
  picked: AuthMode | null
  current: { authMode: AuthMode; tokenSet?: boolean }
}

export function oxeegenProbedAuthMode({ probed, tokenAccepted, picked, current }: ProbedAuth): AuthMode {
  const savedToken = picked === null && current.authMode === 'token' && Boolean(current.tokenSet)
  const keepsToken = probed === 'oauth' && tokenAccepted === true && (picked === 'token' || savedToken)

  return keepsToken ? 'token' : probed
}

/** The user picks the auth: always in the registry, and where the gateway takes both. */
export function oxeegenAuthChoice(
  manualAuth: boolean,
  probe: { authMode?: string; tokenAccepted?: boolean } | null | undefined
): boolean {
  return manualAuth || (probe?.authMode === 'oauth' && probe.tokenAccepted === true)
}
