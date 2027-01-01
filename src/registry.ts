// @ottili/foundation-extensions — subpath "./registry"
//
// The host side of chapter 21's transactional contribution registration. Seven registries, one
// prepare/commit/compensate protocol, and a vocabulary that is closed at the type level: the
// handler table is `Record<ExtensionsContributionType, ...>`, so a contribution type added to
// the contract stops this file compiling until somebody says which registry owns it.
//
// The protocol is two-phase on purpose. A registry that could only "register" would leave the
// host choosing between registering into some registries and failing into others — and the
// choice it would make is whichever order the manifest happened to list them in.

import { CONTRIBUTION_OWNERS, normaliseContributions } from '@ottili/contracts-core/extensions';
import type {
  ExtensionsContribution,
  ExtensionsContributionOwner,
  ExtensionsContributionType,
} from '@ottili/contracts-core/extensions';

export const MODULE_ID = 'ottili.foundation.extensions/registry' as const;

export { CONTRIBUTION_OWNERS };
export type { ExtensionsContribution, ExtensionsContributionOwner, ExtensionsContributionType };

/**
 * One registry's half of the protocol.
 *
 * `prepare` may throw; that is how a registry refuses. `commit` may not — anything a registry
 * needs to check has to be checked in `prepare`, because a commit that can fail turns the
 * two-phase protocol back into the one-phase one it replaced.
 */
export interface ContributionHandler {
  readonly owner: ExtensionsContributionOwner;
  readonly types: readonly ExtensionsContributionType[];
  prepare(contribution: ExtensionsContribution, context: RegistrationContext): void;
  commit(contribution: ExtensionsContribution, context: RegistrationContext): void;
  compensate(contribution: ExtensionsContribution, context: RegistrationContext): void;
}

export interface RegistrationContext {
  readonly installation_id: string;
  readonly company_id: string;
  readonly revision_id: string;
}

export interface RegistrationOutcome {
  readonly committed: boolean;
  readonly registered: readonly ExtensionsContribution[];
  readonly compensated: readonly ExtensionsContribution[];
  readonly reason_code:
    | 'committed'
    | 'contribution_invalid'
    | 'handler_missing'
    | 'prepare_failed'
    | 'activation_crashed';
  readonly detail: string | null;
}

export class ContributionRegistry {
  readonly #handlers = new Map<string, ContributionHandler>();

  /** Register one registry's handler. A second handler for the same (owner, type) is refused. */
  register(handler: ContributionHandler): this {
    for (const type of handler.types) {
      if (CONTRIBUTION_OWNERS[type] !== handler.owner) {
        throw new Error(
          `${handler.owner} cannot own "${type}": the contract assigns it to ${CONTRIBUTION_OWNERS[type]}`,
        );
      }
      const key = `${handler.owner}:${type}`;
      if (this.#handlers.has(key)) {
        throw new Error(`${key} already has a handler; one contribution type has one owner`);
      }
      this.#handlers.set(key, handler);
    }
    return this;
  }

  handlerFor(type: ExtensionsContributionType): ContributionHandler | null {
    return this.#handlers.get(`${CONTRIBUTION_OWNERS[type]}:${type}`) ?? null;
  }

  /** Every contribution type this host can register right now. */
  get supportedTypes(): readonly ExtensionsContributionType[] {
    return Object.freeze(
      [...this.#handlers.values()]
        .flatMap((h) => h.types)
        .filter((t, i, all) => all.indexOf(t) === i)
        .sort(),
    );
  }

  /**
   * Register every contribution a manifest declares, or none of them.
   *
   * Prepare all, then commit all. A throw in either phase compensates everything already
   * prepared, in reverse order, and the outcome says which phase failed — because "activation
   * crashed" and "a registry refused" are different incidents with different owners.
   */
  activate(manifest: unknown, context: RegistrationContext): RegistrationOutcome {
    const { contributions, findings } = normaliseContributions(manifest);
    if (findings.length > 0) {
      return Object.freeze({
        committed: false,
        registered: Object.freeze([]),
        compensated: Object.freeze([]),
        reason_code: 'contribution_invalid' as const,
        detail: findings.map((f) => `${f.code} at ${f.path}`).join('; '),
      });
    }

    const missing = contributions.filter((c) => this.handlerFor(c.type) === null);
    if (missing.length > 0) {
      return Object.freeze({
        committed: false,
        registered: Object.freeze([]),
        compensated: Object.freeze([]),
        reason_code: 'handler_missing' as const,
        detail: missing.map((c) => `${c.type}:${c.contribution_id}`).join(', '),
      });
    }

    const prepared: ExtensionsContribution[] = [];
    // What `undo()` could not take back, as text. This exists because the two halves of "or none
    // of them" are not the same promise: a handler whose `compensate` throws leaves that registry
    // holding prepared state, and an outcome that lists only the registries it DID undo tells the
    // caller "11 of 13 are clean" without saying which two are not -- or that there were two.
    //
    // It is reported through `detail` because that field already exists and already names the
    // failure that caused the undo; a `compensated` array that included something which was not
    // undone would be a lie, and a new member on the closed `reason_code` union would be a
    // breaking change for every TypeScript consumer that switches on it exhaustively. So the
    // union is untouched, the array stays truthful, and `detail` carries the sentence the
    // comment above always claimed it carried.
    const stranded: string[] = [];
    const undo = (): readonly ExtensionsContribution[] => {
      const done: ExtensionsContribution[] = [];
      for (const contribution of [...prepared].reverse()) {
        try {
          this.handlerFor(contribution.type)?.compensate(contribution, context);
          done.push(contribution);
        } catch (error) {
          stranded.push(`${contribution.type}:${contribution.contribution_id}: ${String(error)}`);
        }
      }
      return Object.freeze(done);
    };

    /** The failure that caused the undo, plus anything the undo could not take back. */
    const detail = (error: unknown): string => {
      const cause = String(error);
      return stranded.length === 0 ? cause : `${cause}; NOT COMPENSATED: ${stranded.join('; ')}`;
    };

    for (const contribution of contributions) {
      try {
        this.handlerFor(contribution.type)?.prepare(contribution, context);
        prepared.push(contribution);
      } catch (error) {
        // `undo()` first, then `detail()`: the detail sentence can only name what the undo
        // failed to take back, so it is written from the undo's own result rather than from an
        // evaluation order a reader would have to notice to be sure of.
        const compensated = undo();
        return Object.freeze({
          committed: false,
          registered: Object.freeze([]),
          compensated,
          reason_code: 'prepare_failed' as const,
          detail: detail(`${contribution.type}:${contribution.contribution_id}: ${String(error)}`),
        });
      }
    }

    for (const contribution of contributions) {
      try {
        this.handlerFor(contribution.type)?.commit(contribution, context);
      } catch (error) {
        // `undo()` first, then `detail()`: the detail sentence can only name what the undo
        // failed to take back, so it is written from the undo's own result rather than from an
        // evaluation order a reader would have to notice to be sure of.
        const compensated = undo();
        return Object.freeze({
          committed: false,
          registered: Object.freeze([]),
          compensated,
          reason_code: 'activation_crashed' as const,
          detail: detail(`${contribution.type}:${contribution.contribution_id}: ${String(error)}`),
        });
      }
    }

    return Object.freeze({
      committed: true,
      registered: Object.freeze([...contributions]),
      compensated: Object.freeze([]),
      reason_code: 'committed' as const,
      detail: null,
    });
  }
}

// ------------------------------------------------------------------------- product-owned points

/**
 * One point's half of the same protocol, for a slot no Platform registry owns.
 *
 * A product-owned point is not a contribution type: the product publishes what the slot means
 * and the host only routes a binding to it. That is why this table is keyed by a point id
 * rather than by `ExtensionsContributionType` and why `record`/`types` are absent: the closed
 * thirteen stay a `Record<ExtensionsContributionType, ...>` with no default branch, and a point
 * a host has no handler for is refused by name instead of quietly routing somewhere.
 *
 * The bindings arrive already normalised — the service resolved them against the contract's
 * vocabulary, the owning product's declaration and the company's live claims. This class owns
 * only the transactional guarantee, so the vocabulary has exactly one place it can be wrong.
 */
export interface PointBindingHandler {
  readonly point: string;
  /**
   * The product whose point this handler serves, for a point the OWNING PRODUCT named.
   *
   * Optional because the four Platform-named points have exactly one possible owner and need no
   * assertion; required in effect for a namespaced point, because `one.ld3.channel_renderer` is
   * LD3's by construction and a host that answers for it while calling itself `one.rooke` is the
   * second-authority failure chapter 12 forbids, caught at the last hop where nobody was left to
   * check. The service already refuses such a declaration; this is the same rule from the other
   * side of the wire, for a host assembled in JavaScript rather than from a declaration.
   */
  readonly owner_module?: string;
  prepare(binding: PointBinding, context: RegistrationContext): void;
  commit(binding: PointBinding, context: RegistrationContext): void;
  compensate(binding: PointBinding, context: RegistrationContext): void;
}

/**
 * The module a point id belongs to, or `null` for a point Platform named.
 *
 * The same rule the service applies, written out once more because a host has to be able to
 * check it without importing the service: a product point's owner is its id minus the last
 * segment, and a point id with no dot in it is one of the four Platform names.
 */
export function pointOwnerModule(point: string): string | null {
  if (typeof point !== 'string') return null;
  const cut = point.lastIndexOf('.');
  return cut < 1 ? null : point.slice(0, cut);
}

/** A resolved binding, exactly as `normalisePointBindings` freezes one. */
export interface PointBinding {
  readonly point: string;
  readonly binding_ref: string;
  readonly handler_key: string;
  readonly owner_module: string;
  readonly handler_contract: string;
  readonly data_class: string;
  readonly slot: string;
  readonly claim: string | null;
  /**
   * The four the declaring product published, absent on the four Platform-named slots.
   *
   * Optional rather than nullable, and there is a difference worth keeping: `undefined` means
   * "there is nothing to carry" and is what the four get, while a `null` would read as a value
   * somebody cleared. A host reads `binding.failure_isolation ?? this.#defaultIsolation` and gets
   * the honest answer for both.
   *
   *   `scope`             the owning product's own namespaced name for what this binding serves.
   *   `exclusivity`       `company_unique` or `shared` -- the declaring product's decision.
   *   `failure_isolation` the boundary the product promised (LD3 29.3); the host is what keeps it.
   *   `compatibility`     the range the declaration states, already checked against the App.
   */
  readonly scope?: string;
  readonly exclusivity?: 'company_unique' | 'shared';
  readonly failure_isolation?: 'installation_scoped' | 'company_scoped';
  readonly compatibility?: string | null;
  readonly required_permissions: readonly string[];
  readonly config_digest: string;
  readonly spec_digest: string;
}

export type PointBindingOutcomeReason =
  | 'committed'
  | 'binding_invalid'
  | 'handler_missing'
  | 'prepare_failed'
  | 'activation_crashed';

export interface PointBindingOutcome {
  readonly committed: boolean;
  readonly registered: readonly PointBinding[];
  readonly compensated: readonly PointBinding[];
  readonly reason_code: PointBindingOutcomeReason;
  readonly detail: string | null;
}

export class PointBindingRegistry {
  readonly #handlers = new Map<string, PointBindingHandler>();

  /** A second handler for the same point is refused: one point has one host implementation. */
  register(handler: PointBindingHandler): this {
    if (typeof handler.point !== 'string' || handler.point.length === 0) {
      throw new Error('a point handler must name the point it implements');
    }
    const owner = pointOwnerModule(handler.point);
    if (owner !== null && handler.owner_module !== undefined && handler.owner_module !== owner) {
      // The point id carries its owner, so this is not a policy the host is applying -- it is
      // arithmetic. `one.ld3.channel_renderer` belongs to `one.ld3`, and a handler calling
      // itself `one.rooke` would be rendering LD3's surface under Rooke's authority.
      throw new Error(
        `${handler.point} belongs to ${owner}; a handler may not claim it as ${String(handler.owner_module)}`,
      );
    }
    if (this.#handlers.has(handler.point)) {
      throw new Error(`${handler.point} already has a handler; one point has one host handler`);
    }
    this.#handlers.set(handler.point, handler);
    return this;
  }

  handlerFor(point: string): PointBindingHandler | null {
    return this.#handlers.get(point) ?? null;
  }

  get supportedPoints(): readonly string[] {
    return Object.freeze([...this.#handlers.keys()].sort());
  }

  /**
   * Register every binding, or none of them.
   *
   * The same shape and the same order as `activate` above, and for the same reason: a host that
   * could register into one point and fail into another would be choosing an order the manifest
   * happened to list. A binding whose point has no handler is refused before anything is
   * prepared, so the refusal costs the installation nothing.
   */
  activate(bindings: readonly PointBinding[], context: RegistrationContext): PointBindingOutcome {
    if (!Array.isArray(bindings)) {
      return Object.freeze({
        committed: false,
        registered: Object.freeze([]),
        compensated: Object.freeze([]),
        reason_code: 'binding_invalid' as const,
        detail: 'bindings must be an array',
      });
    }
    for (const binding of bindings) {
      if (typeof binding?.point !== 'string' || typeof binding?.binding_ref !== 'string') {
        return Object.freeze({
          committed: false,
          registered: Object.freeze([]),
          compensated: Object.freeze([]),
          reason_code: 'binding_invalid' as const,
          detail: 'a binding must carry a point and a binding_ref',
        });
      }
    }
    const missing = bindings.filter((b) => this.handlerFor(b.point) === null);
    if (missing.length > 0) {
      return Object.freeze({
        committed: false,
        registered: Object.freeze([]),
        compensated: Object.freeze([]),
        reason_code: 'handler_missing' as const,
        detail: [...new Set(missing.map((b) => b.point))].sort().join(', '),
      });
    }

    const prepared: PointBinding[] = [];
    // The same rule as `ContributionRegistry.activate` above, and for the same reason: a point
    // handler whose `compensate` throws leaves that handler holding prepared state, and an
    // outcome naming only the bindings that WERE undone is not a statement about the ones that
    // were not. `detail` is where the sentence goes -- it already carries the failure that caused
    // the undo, and the closed `reason_code` union is not a place to add a member for this.
    const stranded: string[] = [];
    const undo = (): readonly PointBinding[] => {
      const done: PointBinding[] = [];
      for (const binding of [...prepared].reverse()) {
        try {
          this.handlerFor(binding.point)?.compensate(binding, context);
          done.push(binding);
        } catch (error) {
          stranded.push(`${binding.point}:${binding.binding_ref}: ${String(error)}`);
        }
      }
      return Object.freeze(done);
    };

    /** The failure that caused the undo, plus anything the undo could not take back. */
    const detail = (cause: string): string =>
      stranded.length === 0 ? cause : `${cause}; NOT COMPENSATED: ${stranded.join('; ')}`;

    for (const binding of bindings) {
      try {
        this.handlerFor(binding.point)?.prepare(binding, context);
        prepared.push(binding);
      } catch (error) {
        // `undo()` first, then `detail()` -- the detail can only name what the undo failed to
        // take back, so it is written from the undo's own result.
        const compensated = undo();
        return Object.freeze({
          committed: false,
          registered: Object.freeze([]),
          compensated,
          reason_code: 'prepare_failed' as const,
          detail: detail(`${binding.point}:${binding.binding_ref}: ${String(error)}`),
        });
      }
    }
    for (const binding of bindings) {
      try {
        this.handlerFor(binding.point)?.commit(binding, context);
      } catch (error) {
        const compensated = undo();
        return Object.freeze({
          committed: false,
          registered: Object.freeze([]),
          compensated,
          reason_code: 'activation_crashed' as const,
          detail: detail(`${binding.point}:${binding.binding_ref}: ${String(error)}`),
        });
      }
    }
    return Object.freeze({
      committed: true,
      registered: Object.freeze([...bindings]),
      compensated: Object.freeze([]),
      reason_code: 'committed' as const,
      detail: null,
    });
  }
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
