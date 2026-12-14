const recruiter = ['applications:read', 'applications:review', 'members:write'] as const
const operator = ['events:write', 'fleet:write', 'projects:write', 'pilots:write', 'monitor:read', 'stats:write'] as const
export const permissions = [...recruiter, ...operator, 'monitor:write', 'audit:read', 'audit:export', 'settings:write', 'system:admin'] as const
export type Permission = typeof permissions[number]
export function permissionsFor(role?: string): readonly Permission[] {
  switch (role) {
    case 'admin':
    case 'super_admin': return permissions
    case 'recruiter': return recruiter
    case 'operator': return operator
    default: return []
  }
}
