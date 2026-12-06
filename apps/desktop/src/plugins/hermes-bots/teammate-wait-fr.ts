/**
 * Oxee Hermes: the French "Waiting on teammates" strip (`teammate-waits.tsx`), kept beside
 * upstream's `teammate-wait-locales.ts` so a merge never touches it. Wired into `i18n-fr.ts`.
 */
import type { TeammateWaitMessages } from './teammate-wait-locales'

export const TEAMMATE_WAIT_FR: TeammateWaitMessages = {
  title: 'En attente des coéquipiers',
  queued: 'En file d’attente',
  claimed: 'Pris en charge',
  working: 'En cours',
  waitingClarify: 'Attend votre réponse : répondez à sa question',
  waitingApproval: 'Attend votre décision : approuvez ou refusez',
  failed: reason => `Échec : ${reason}`,
  reasons: {
    provider_auth_or_access: 'son fournisseur de modèle a refusé la clé',
    provider_quota_limit: 'son fournisseur n’a plus de crédits',
    provider_rate_limit: 'son fournisseur limite le débit',
    provider_server_error: 'son fournisseur est injoignable',
    missing_config: 'aucun modèle n’est configuré',
    model_unavailable: 'son modèle est indisponible',
    context_overflow: 'son contexte est plein',
    runtime_offline: 'il est hors ligne',
    queued_expired: 'il ne l’a jamais pris en charge',
    delivery_timeout: 'délai dépassé',
    agent_blocked: 'il est bloqué',
    cancelled: 'annulé',
    unknown: 'erreur inconnue'
  },
  unknownOutcome: 'Résultat inconnu',
  open: 'Ouvrir',
  dismiss: 'Ignorer',
  neverResent:
    'Rien n’est jamais renvoyé automatiquement. Un résultat inconnu signifie que le coéquipier a peut-être déjà agi : ouvrez sa discussion avant de redemander.',
  stale: 'Actualisation impossible : affichage du dernier état connu.'
}
