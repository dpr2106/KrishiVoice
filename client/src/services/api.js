const API_BASE = '/api';

export async function submitVoiceBooking({
  transcript,
  audioPayload = null,
  context = null,
  language = 'en',
  autoLocation = null,
  history = []
}) {
  const response = await fetch(`${API_BASE}/booking`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ transcript, audioPayload, context, language, autoLocation, history })
  });

  const data = await response.json();
  if (!response.ok && response.status >= 500) {
    throw new Error(data.message || 'Server error');
  }
  return data;
}

export async function fetchBookingById(id) {
  const response = await fetch(`${API_BASE}/bookings/${id}`);
  if (!response.ok) {
    throw new Error('Failed to load booking status');
  }
  const data = await response.json();
  return data.booking;
}

export async function fetchRecentBookings(limit = 15) {
  const response = await fetch(`${API_BASE}/bookings?limit=${limit}`);
  if (!response.ok) {
    throw new Error('Failed to load recent bookings');
  }
  const data = await response.json();
  return data.bookings || [];
}

export async function cancelBookingById(id) {
  const response = await fetch(`${API_BASE}/bookings/${id}/cancel`, {
    method: 'PATCH'
  });
  if (!response.ok) {
    throw new Error('Failed to cancel booking');
  }
  return response.json();
}

export async function updateBookingStatus(id, status, eta_minutes = null) {
  const response = await fetch(`${API_BASE}/bookings/${id}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status, eta_minutes })
  });
  if (!response.ok) {
    throw new Error('Failed to update booking status');
  }
  return response.json();
}

export async function partnerAuth(payload) {
  const response = await fetch(`${API_BASE}/partners/auth`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await response.json();
  if (!response.ok) {
    const err = new Error(data.error || 'Partner sign-in failed');
    err.needsRegistration = data.needs_registration;
    throw err;
  }
  return data;
}

export async function fetchPartnerRequests(partnerId) {
  const response = await fetch(`${API_BASE}/partners/${partnerId}/requests`);
  if (!response.ok) {
    throw new Error('Failed to fetch partner requests');
  }
  return response.json();
}

export async function fetchProviders(equipmentType = 'all') {
  const params = equipmentType !== 'all' ? `?equipment_type=${encodeURIComponent(equipmentType)}` : '';
  const response = await fetch(`${API_BASE}/providers${params}`);
  if (!response.ok) {
    throw new Error('Failed to load providers');
  }
  const data = await response.json();
  return data.providers || [];
}

export async function fetchAdvisory(city = null) {
  const query = city ? `?city=${encodeURIComponent(city)}` : '';
  const response = await fetch(`${API_BASE}/advisory${query}`);
  if (!response.ok) {
    throw new Error('Failed to load advisory');
  }
  return response.json();
}
