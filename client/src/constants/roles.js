export const ROLES = Object.freeze({
  ADMIN: 'admin',
  CADET: 'cadet',
  COORDINATOR: 'coordinator',
});

export function isAdminRole(role) {
  return role === ROLES.ADMIN;
}

export function isCadetRole(role) {
  return role === ROLES.CADET;
}

export function isCoordinatorRole(role) {
  return role === ROLES.COORDINATOR;
}
