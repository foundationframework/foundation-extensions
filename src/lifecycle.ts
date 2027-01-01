// @ottili/foundation-extensions — subpath "./lifecycle"
//
// The host's read-only view of chapter 21's lifecycle: which moves an admin may make from the
// state an installation is in, what each of them is called, and which of them are destructive.
//
// This module decides nothing. The service owns the transition and its receipt; a UI that
// computed its own answer would eventually offer a button the service refuses, and the user
// would learn about the disagreement by clicking it.

import {
  checkTransition,
  EXECUTABLE_STATES,
  INSTALLATION_TRANSITIONS,
} from '@ottili/contracts-core/extensions';
import type { ExtensionsInstallationState } from '@ottili/contracts-core/extensions';

export const MODULE_ID = 'ottili.foundation.extensions/lifecycle' as const;
export { checkTransition, EXECUTABLE_STATES, INSTALLATION_TRANSITIONS };

export type LifecycleAction =
  | 'activate'
  | 'enable'
  | 'disable'
  | 'update'
  | 'rollback'
  | 'suspend'
  | 'reinstate'
  | 'uninstall'
  | 'emergency_suspend';

export interface LifecycleOffer {
  readonly action: LifecycleAction;
  readonly to_state: ExtensionsInstallationState;
  readonly label_key: string;
  readonly destructive: boolean;
  readonly required_permission: string;
}

const OFFERS: readonly LifecycleOffer[] = Object.freeze([
  {
    action: 'activate',
    to_state: 'installed_disabled',
    label_key: 'apps.action.activate',
    destructive: false,
    required_permission: 'apps.install',
  },
  {
    action: 'enable',
    to_state: 'enable_pending',
    label_key: 'apps.action.enable',
    destructive: false,
    required_permission: 'apps.enable',
  },
  {
    action: 'disable',
    to_state: 'installed_disabled',
    label_key: 'apps.action.disable',
    destructive: false,
    required_permission: 'apps.enable',
  },
  {
    action: 'update',
    to_state: 'update_pending',
    label_key: 'apps.action.update',
    destructive: false,
    required_permission: 'apps.update',
  },
  {
    action: 'rollback',
    to_state: 'rollback_pending',
    label_key: 'apps.action.rollback',
    destructive: false,
    required_permission: 'apps.update',
  },
  {
    action: 'suspend',
    to_state: 'suspend_pending',
    label_key: 'apps.action.suspend',
    destructive: true,
    required_permission: 'apps.suspend',
  },
  {
    action: 'reinstate',
    to_state: 'reinstatement_review',
    label_key: 'apps.action.reinstate',
    destructive: false,
    required_permission: 'apps.suspend',
  },
  {
    action: 'uninstall',
    to_state: 'uninstall_pending',
    label_key: 'apps.action.uninstall',
    destructive: true,
    required_permission: 'apps.uninstall',
  },
  {
    action: 'emergency_suspend',
    to_state: 'emergency_suspended',
    label_key: 'apps.action.emergency_suspend',
    destructive: true,
    required_permission: 'apps.operate',
  },
]);

/**
 * The moves a surface may offer from this state, given these permissions.
 *
 * Both filters, not either: an action the graph forbids is not offered even to somebody with
 * every permission, and an action the graph allows is not offered to somebody without the
 * permission for it. `disable` and `activate` share a target state, so the state alone is not
 * enough to say which was meant — which is why the action name is what a caller sends.
 */
export function offersFor(
  state: ExtensionsInstallationState,
  permissions: readonly string[],
): readonly LifecycleOffer[] {
  const held = new Set(permissions);
  return Object.freeze(
    OFFERS.filter((offer) => {
      if (!held.has(offer.required_permission)) return false;
      if (!checkTransition(state, offer.to_state).allowed) return false;
      if (offer.action === 'disable' && state !== 'enabled') return false;
      if (offer.action === 'activate' && state !== 'install_pending') return false;
      return true;
    }),
  );
}

/** Whether extension code can run in this state. */
export function isExecutable(state: ExtensionsInstallationState): boolean {
  return EXECUTABLE_STATES.includes(state);
}

export interface ModuleDescriptor {
  readonly module_id: string;
  readonly package: string;
  readonly version: string;
  readonly stage: 'Q';
  readonly declared_dependencies: readonly string[];
}

export function describeModule(): ModuleDescriptor {
  return Object.freeze({
    module_id: MODULE_ID,
    package: '@ottili/foundation-extensions',
    version: '3.0.0-alpha.1',
    stage: 'Q' as const,
    declared_dependencies: Object.freeze(['@ottili/contracts-core']),
  });
}
