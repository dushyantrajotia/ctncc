export async function cadetLogin(regNo, password) {
  const res = await fetch('/api/cadet/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ regNo, password }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Login failed');
  }

  return res.json();
}

export async function adminLogin(username, password) {
  const res = await fetch('/api/admin/login', {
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
  await fetch('/api/admin/logout', {
    method: 'POST',
    credentials: 'include',
  });
}

export async function fetchClassAttendance(params = {}) {
  const query = new URLSearchParams(params).toString();
  const res = await fetch(`/api/admin/attendance?${query}`, {
    credentials: 'include',
  });
  if (!res.ok) throw new Error('Failed to fetch attendance');
  return res.json();
}

export async function fetchEventAttendance() {
  const res = await fetch('/api/admin/event-attendance', {
    credentials: 'include',
  });
  if (!res.ok) throw new Error('Failed to fetch event attendance');
  return res.json();
}

export async function fetchDetained(params = {}) {
  const query = new URLSearchParams(params).toString();
  const res = await fetch(`/api/admin/detained?${query}`, {
    credentials: 'include',
  });
  if (!res.ok) throw new Error('Failed to fetch detained cadets');
  return res.json();
}