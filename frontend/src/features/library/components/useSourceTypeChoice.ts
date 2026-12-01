import type { Capability, SourceTypeKey } from '@/shared/api/types'
import { useConnectableSourceTypes, useSourceTypes } from '@/features/connection'
import { capabilityMissingMessage } from '@/shared/utils/labels'
import { registeredSourceTypes, sourceRegistration } from './sources/registry'
import { documentSourceTypeLabel } from './sources/sourceLabels'

/**
 * The source types the creation wizard offers, which of them the person may choose (right,
 * release, lock) and the type actually in effect for `chosenType`.
 */
export function useSourceTypeChoice(
  chosenType: SourceTypeKey,
  isMissing: (capability: Capability) => boolean,
) {
  // The source types the backend has a connector for (ADR-0038), in form order; a type without a
  // form comes last and cannot be selected.
  const {
    sourceTypes,
    error: sourceTypesError,
    loaded: typesLoaded,
    reload: reloadSourceTypes,
  } = useSourceTypes()
  const { types: connectableTypes, loaded: connectableLoaded } = useConnectableSourceTypes()
  // Which types have a way depends on both answers; until then the step shows its loading state,
  // so neither the hint „nothing creatable“ nor a moved choice appears for a moment.
  const sourceTypesLoaded = typesLoaded && connectableLoaded
  const offeredTypes: SourceTypeKey[] = [
    ...registeredSourceTypes.filter((type) => sourceTypes.some((d) => d.type === type)),
    ...sourceTypes.map((d) => d.type).filter((type) => sourceRegistration(type) === undefined),
  ]
  const displayNameOf = (type: SourceTypeKey) =>
    sourceRegistration(type) !== undefined
      ? documentSourceTypeLabel(type)
      : (sourceTypes.find((d) => d.type === type)?.displayName ?? type)
  const acceptsUploads = (type: SourceTypeKey) =>
    sourceTypes.find((d) => d.type === type)?.uploads ?? type === 'UPLOAD'
  const capabilityFor = (type: SourceTypeKey): Capability =>
    acceptsUploads(type) ? 'CREATE_LIBRARY' : 'CREATE_CONNECTOR_LIBRARY'

  /** The reason why this type cannot be chosen here - or `null` when it can. */
  function hasForm(type: SourceTypeKey): boolean {
    const registration = sourceRegistration(type)
    return (
      registration !== undefined && (acceptsUploads(type) || Boolean(registration.configuration))
    )
  }

  function missingFor(type: SourceTypeKey): string | null {
    if (!hasForm(type)) {
      return 'Für diese Quellart gibt es in dieser Oberfläche keine Eingabemaske.'
    }
    const capability = capabilityFor(type)
    if (isMissing(capability)) return capabilityMissingMessage(capability)
    return releaseMissingFor(type)
  }

  /**
   * The connector release applies per type and per profile (ADR-0036): a type with no usable way
   * (neither own address nor profile nor an account to connect, or locked) gets no tile; the
   * backend's notice only explains a choice left without a tile.
   */
  function releaseMissingFor(type: SourceTypeKey): string | null {
    const descriptor = sourceTypes.find((d) => d.type === type)
    if (descriptor === undefined || descriptor.uploads) return null
    if (descriptor.creatableWithOwnAddress) return null
    if (descriptor.creatable && descriptor.profileSupport !== 'FORBIDDEN') return null
    // an account still to connect is a way too: step „Quelle“ connects it
    if (
      !descriptor.locked &&
      descriptor.profileSupport !== 'FORBIDDEN' &&
      connectableTypes.has(type)
    ) {
      return null
    }
    return (
      descriptor.creationNotice ??
      `Die Quellart „${descriptor.displayName}“ ist für Sie nicht freigegeben. Freigaben erteilt die Systemverwaltung.`
    )
  }

  const selectableTypes = offeredTypes.filter((type) => missingFor(type) === null)
  /** Types with a form show only while usable; a type without a form stays as a locked tile. */
  const shownTypes = offeredTypes.filter((type) => !hasForm(type) || missingFor(type) === null)
  /** Nothing the person may create at all: the step shows no tile, only the hint above it. */
  const nothingUsable =
    sourceTypesLoaded && sourceTypesError == null && selectableTypes.length === 0

  /**
   * The effective choice, derived: the creation rights arrive after the first render, and a
   * disabled type must not stay selected, so the choice moves to the first permitted tile. If none
   * is permitted it stays, and the hint above the stepper explains why.
   */
  const sourceType =
    sourceTypesLoaded &&
    (missingFor(chosenType) !== null || !selectableTypes.includes(chosenType)) &&
    selectableTypes.length > 0
      ? selectableTypes[0]
      : chosenType

  return {
    sourceTypes,
    sourceTypesError,
    sourceTypesLoaded,
    reloadSourceTypes,
    displayNameOf,
    acceptsUploads,
    capabilityFor,
    missingFor,
    releaseMissingFor,
    shownTypes,
    nothingUsable,
    sourceType,
  }
}
