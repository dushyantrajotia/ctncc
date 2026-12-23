const CAPACITOR_FALLBACK_URL = import.meta.env.VITE_API_BASE_URL || 'https://ctncc.onrender.com';

export function getApiBaseUrl() {
  const configured = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/$/, '');
  const isCapacitor = typeof window !== 'undefined' && window.Capacitor;
  if (isCapacitor) {
    return configured || CAPACITOR_FALLBACK_URL;
  }

  if (
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
  ) {
    return '';
  }

  if (configured) {
    return configured;
  }

  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin;
  }

  return CAPACITOR_FALLBACK_URL;
}

export function apiUrl(path) {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${getApiBaseUrl()}${normalizedPath}`;
}

async function apiFetch(path, options) {
  return fetch(apiUrl(path), options);
}

export async function cadetLogin(regNo, password) {
  const res = await apiFetch('/api/cadet/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ regNo, password }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Login failed');
  }

  return res.json();
}

export async function cadetLogout() {
  await apiFetch('/api/cadet/logout', {
    method: 'POST',
    credentials: 'include',
  });
}

export async function adminLogin(username, password) {
  const res = await apiFetch('/api/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ username, password }),
  });

  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.success) {
    throw new Error(json.error || 'Admin login failed');
  }
  return json;
}

export async function adminLogout() {
  await apiFetch('/api/admin/logout', {
    method: 'POST',
    credentials: 'include',
  });
}

export async function coordinatorLogin(username, password) {
  const res = await apiFetch('/api/coordinator/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ username, password }),
  });

  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.success) {
    throw new Error(json.error || 'Coordinator login failed');
  }
  return json;
}

export async function coordinatorLogout() {
  await apiFetch('/api/coordinator/logout', {
    method: 'POST',
    credentials: 'include',
  });
}

export async function fetchCoordinatorCadets(params = {}) {
  const query = new URLSearchParams(params).toString();
  const res = await apiFetch(`/api/coordinator/cadets?${query}`, {
    credentials: 'include',
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to fetch coordinator cadets');
  }
  return res.json();
}

export async function fetchCoordinatorTodayAttendance() {
  const res = await apiFetch('/api/coordinator/today-attendance', {
    credentials: 'include',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || data.message || "Failed to check today's attendance");
  }
  return data;
}

export async function downloadCoordinatorTodayAttendance() {
  const res = await apiFetch('/api/coordinator/today-attendance/download', {
    credentials: 'include',
  });

  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    const error = new Error(errData.message || errData.error || 'No class today');
    error.hasClassToday = false;
    error.date = errData.date || '';
    throw error;
  }

  const blob = await res.blob();
  const disposition = res.headers.get('Content-Disposition') || '';
  const match = disposition.match(/filename="?([^"]+)"?/i);
  const filename = match?.[1] || `today_present_${new Date().toISOString().slice(0, 10)}.xlsx`;

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  return { filename };
}

export async function fetchCoordinatorAccounts() {
  const res = await apiFetch('/api/admin/coordinators', {
    credentials: 'include',
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to fetch coordinator accounts');
  }
  return res.json();
}

export async function resetCoordinatorPassword(username, newPassword) {
  const res = await apiFetch('/api/admin/coordinators/reset-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ username, newPassword }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success) {
    throw new Error(data.error || 'Failed to reset coordinator password');
  }
  return data;
}

export async function fetchSession() {
  const res = await apiFetch('/api/session', {
    credentials: 'include',
  });

  if (!res.ok) {
    throw new Error('Failed to fetch session');
  }

  return res.json();
}

export async function fetchAdminClassAttendance(params = {}) {
  const query = new URLSearchParams(params).toString();
  const res = await apiFetch(`/api/admin/attendance?${query}`, {
    credentials: 'include',
  });
  if (!res.ok) throw new Error('Failed to fetch attendance');
  return res.json();
}

export async function fetchAdminEventAttendance() {
  const res = await apiFetch('/api/admin/event-attendance', {
    credentials: 'include',
  });
  if (!res.ok) throw new Error('Failed to fetch event attendance');
  return res.json();
}

export async function fetchAdminDetained(params = {}) {
  const query = new URLSearchParams(params).toString();
  const res = await apiFetch(`/api/admin/detained?${query}`, {
    credentials: 'include',
  });
  if (!res.ok) throw new Error('Failed to fetch detained cadets');
  return res.json();
}

export async function fetchClassAttendance(params = {}) {
  return fetchAdminClassAttendance(params);
}

export async function fetchAdminDashboard() {
  const res = await apiFetch('/api/admin/dashboard', {
    credentials: 'include',
  });
  if (!res.ok) throw new Error('Failed to fetch dashboard data');
  return res.json();
}

export async function fetchAdminLogs(limit = 100) {
  const params = new URLSearchParams({ limit: String(limit) });
  const res = await apiFetch(`/api/admin/logs?${params.toString()}`, {
    credentials: 'include',
  });
  if (!res.ok) throw new Error('Failed to fetch admin logs');
  return res.json();
}

export async function fetchRankAssignments() {
  const res = await apiFetch('/api/admin/ranks', {
    credentials: 'include',
  });

  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error('Rank API returned non-JSON response. Restart backend server and login again.');
  }

  const json = await res.json();
  if (!res.ok) throw new Error(json.error || 'Failed to fetch rank assignments');
  return json;
}

export async function updateRankAssignment(regNo, rank, is2ic, team) {
  const res = await apiFetch(`/api/admin/ranks/${regNo}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ rank, is2ic, team }),
  });

  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error('Rank update API returned non-JSON response. Restart backend and login again.');
  }

  const json = await res.json();
  if (!res.ok) throw new Error(json.error || 'Failed to update rank assignment');
  return json;
}

// CADET MANAGEMENT
export async function addCadet(cadetData) {
  const res = await apiFetch('/api/admin/cadets', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(cadetData),
  });
  if (!res.ok) throw new Error('Failed to add cadet');
  return res.json();
}

export async function updateCadet(regNo, updateData) {
  const res = await apiFetch(`/api/admin/cadets/${regNo}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(updateData),
  });
  if (!res.ok) throw new Error('Failed to update cadet');
  return res.json();
}

export async function deleteCadet(regNo) {
  const res = await apiFetch(`/api/admin/cadets/${regNo}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  if (!res.ok) throw new Error('Failed to delete cadet');
  return res.json();
}

export async function createCadetCredentials(regNo, password) {
  const res = await apiFetch('/api/admin/create-credentials', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ regNo, password }),
  });
  if (!res.ok) throw new Error('Failed to create credentials');
  return res.json();
}

// ATTENDANCE MANAGEMENT
export async function manualAttendance(regNo, date, status) {
  const res = await apiFetch('/api/admin/attendance/manual', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ regNo, date, status }),
  });
  if (!res.ok) throw new Error('Failed to mark attendance');
  return res.json();
}

export async function deleteAttendanceRecord(regNo, date) {
  const res = await apiFetch('/api/admin/attendance', {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ regNo, date }),
  });
  if (!res.ok) throw new Error('Failed to delete attendance record');
  return res.json();
}

// EVENT MANAGEMENT
export async function createEvent(eventData) {
  const res = await apiFetch('/api/admin/events', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(eventData),
  });
  if (!res.ok) throw new Error('Failed to create event');
  return res.json();
}

export async function deleteEvent(eventName) {
  const res = await apiFetch(`/api/admin/events/${eventName}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  if (!res.ok) throw new Error('Failed to delete event');
  return res.json();
}

// CAMP MANAGEMENT
export async function fetchAdminCampAttendance() {
  const res = await apiFetch('/api/admin/camp-attendance', {
    credentials: 'include',
  });
  if (!res.ok) throw new Error('Failed to fetch camp attendance');
  return res.json();
}

export async function createCamp(campData) {
  const res = await apiFetch('/api/admin/camps', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(campData),
  });
  if (!res.ok) throw new Error('Failed to create camp');
  return res.json();
}

export async function deleteCamp(campName) {
  const res = await apiFetch(`/api/admin/camps/${campName}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  if (!res.ok) throw new Error('Failed to delete camp');
  return res.json();
}

// BULK OPERATIONS
export async function bulkMarkAttendance(attendanceData) {
  const res = await apiFetch('/api/admin/attendance/bulk', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ attendanceData }),
  });
  if (!res.ok) throw new Error('Failed to bulk mark attendance');
  return res.json();
}

export async function bulkRecordEventAttendance(eventAttendanceData) {
  const res = await apiFetch('/api/admin/event-attendance/bulk', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ eventAttendanceData }),
  });
  if (!res.ok) throw new Error('Failed to bulk mark event attendance');
  return res.json();
}

export async function bulkRecordCampAttendance(campAttendanceData) {
  const res = await apiFetch('/api/admin/camp-attendance/bulk', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ campAttendanceData }),
  });
  if (!res.ok) throw new Error('Failed to bulk mark camp attendance');
  return res.json();
}

export async function fetchCredentialEmailList() {
  const res = await apiFetch('/api/admin/credentials/email-list', {
    credentials: 'include',
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to fetch credential email list');
  }
  return res.json();
}

export async function sendTestCredentialEmail(payload) {
  const res = await apiFetch('/api/admin/credentials/send-test-email', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to send test email');
  return data;
}

export async function sendBatchCredentialEmails(payload) {
  const res = await apiFetch('/api/admin/credentials/send-batch-emails', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to send batch emails');
  return data;
}

export async function updateCadetEmail(regNo, email) {
  const res = await apiFetch('/api/admin/credentials/update-cadet-email', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ reg_no: regNo, email }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to update email');
  return data;
}

export async function verifyCadetIdentityForReset(regNo, email, dob) {
  const res = await apiFetch('/api/cadet/forgot-password/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ regNo, email, dob }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to verify details');
  return data;
}

export async function resetCadetPassword(regNo, resetToken, newPassword) {
  const res = await apiFetch('/api/cadet/forgot-password/reset', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ regNo, resetToken, newPassword }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to reset password');
  return data;
}



export async function fetchSemesterPromotionStatus() {
  const res = await apiFetch('/api/admin/semester-promotion/status', {
    credentials: 'include',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to load semester promotion status');
  return data;
}

export async function fetchSessions() {
  const res = await apiFetch('/api/sessions', {
    credentials: 'include',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to load sessions');
  return data;
}

export async function changeAdminPassword(currentPassword, newPassword) {
  const res = await apiFetch('/api/admin/change-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ currentPassword, newPassword }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to change admin password');
  return data;
}

export async function bulkImportCadets(payload) {
  const res = await apiFetch('/api/admin/cadets/bulk-import', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to import cadets');
  return data;
}

export async function bulkDeleteCadets(payload) {
  const res = await apiFetch('/api/admin/cadets/bulk-delete', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to delete cadets');
  return data;
}
