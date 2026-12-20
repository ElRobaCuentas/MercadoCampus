export type AccessView =
  | { kind: 'anonymous'; entry: '/acceso' }
  | { kind: 'registration_required'; entry: '/registro' }
  | { kind: 'institutional_access_unavailable'; entry: null }
  | { kind: 'deactivated'; entry: '/cuenta/reactivar' }
  | { kind: 'suspended'; entry: '/cuenta/suspendida' }
  | { kind: 'marketplace'; entry: '/inicio'; canCreateOrPublishNewOffer: boolean }

export type AccessViewResult = { ok: true; access: AccessView } | { ok: false }
