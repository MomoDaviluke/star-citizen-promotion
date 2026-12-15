type JoinProfile = { playStyle: string[]; timeCommit: string; shipPref: string[]; skillLevel: string }
// Keep the opt-in handoff in this tab, in memory only. Never serialize a profile
// into a route, a history entry, analytics or any persistent browser storage.
let nextProfile: JoinProfile | null = null
let expiry: ReturnType<typeof setTimeout> | undefined
const text = (value: unknown) => typeof value === 'string' ? value.trim() : ''
const strings = (values: unknown) => Array.isArray(values) ? values.map(text).filter(Boolean) : []

export function prepareJoinProfile(profile: Partial<JoinProfile> | null) {
  const snapshot = {
    playStyle: strings(profile?.playStyle),
    timeCommit: text(profile?.timeCommit),
    shipPref: strings(profile?.shipPref),
    skillLevel: text(profile?.skillLevel)
  }
  nextProfile = snapshot
  clearTimeout(expiry)
  function cancel() {
    if (nextProfile === snapshot) consumeJoinProfile()
  }
  expiry = setTimeout(cancel, 60000)
  return cancel
}

export function consumeJoinProfile() {
  clearTimeout(expiry)
  const snapshot = nextProfile
  nextProfile = null
  return snapshot
}
