import type {
  PendingSourceConnection,
  SourceTypeDescriptor,
  SourceTypeKey,
} from '@/shared/api/types'
import { useConnectionProfileOptions } from '@/features/connection'
import {
  OWN_ADDRESS,
  effectiveConnection,
  onlyPersons,
  privateProfileOf,
  profileOfChoice,
  selectableConnections,
} from './connectionChoice'
import { connectsSource } from './sourceConsent'
import { ownAddressAllowed, sourceConnectionOf } from './sourceCore/sourceConnection'
import type { SourceRegistration } from './sourceCore/types'

interface UseCreateConnectionChoiceOptions {
  sourceType: SourceTypeKey
  configuration: SourceRegistration['configuration']
  sourceTypes: SourceTypeDescriptor[]
  /** The profile (or OWN_ADDRESS) chosen for `sourceType`, `null` while none is. */
  chosen: string | null
  /** The consent given at the provider, by the profile it was given on. */
  pending: { profileId: string; connection: PendingSourceConnection } | null
}

/**
 * The way the library wizard connects its source: the profile is chosen above the form and hands
 * it address, auth type and defaults; what stands in effect derives from the choice. The private
 * way exists only on a profile with an own connected account (ownAccount).
 */
export function useCreateConnectionChoice({
  sourceType,
  configuration,
  sourceTypes,
  chosen,
  pending,
}: UseCreateConnectionChoiceOptions) {
  const descriptor = sourceTypes.find((d) => d.type === sourceType)
  const admitsProfiles =
    configuration !== null && descriptor !== undefined && descriptor.profileSupport !== 'FORBIDDEN'
  const profileOptions = useConnectionProfileOptions(admitsProfiles ? sourceType : null)
  const selectable =
    admitsProfiles && descriptor
      ? selectableConnections(descriptor, profileOptions.options, true)
      : []
  const connectionChoice =
    admitsProfiles && descriptor
      ? effectiveConnection(chosen, selectable, onlyPersons(descriptor))
      : OWN_ADDRESS
  const privateLibrary = privateProfileOf(connectionChoice) !== null
  const chosenProfile = profileOptions.options.find(
    (option) => option.id === profileOfChoice(connectionChoice),
  )
  const connection = chosenProfile ? sourceConnectionOf(chosenProfile) : undefined
  const consentProfile = connectsSource(chosenProfile, privateLibrary) ? chosenProfile : undefined
  const pendingConnection =
    consentProfile && pending?.profileId === consentProfile.id ? pending.connection : null
  const awaitsConsent = consentProfile !== undefined && pendingConnection === null
  const showConnectionSelect =
    admitsProfiles &&
    descriptor !== undefined &&
    !(
      profileOptions.loaded &&
      profileOptions.error === null &&
      profileOptions.options.length === 0 &&
      ownAddressAllowed(descriptor)
    )
  return {
    descriptor,
    profileOptions,
    selectable,
    connectionChoice,
    privateLibrary,
    chosenProfile,
    connection,
    consentProfile,
    pendingConnection,
    awaitsConsent,
    showConnectionSelect,
  }
}
