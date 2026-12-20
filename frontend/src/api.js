const TOKEN_KEY = 'techdesk_token';

export function getToken() {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function setToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

async function request(path, options = {}) {
  const token = getToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {})
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`/api${path}`, {
    ...options,
    headers
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Error HTTP ${res.status}`);
  }
  return data;
}

export const api = {
  // Auth
  login: (email, password) =>
    request('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  register: (payload) =>
    request('/auth/register', { method: 'POST', body: JSON.stringify(payload) }),
  me: () => request('/auth/me'),

  // Dashboard
  dashboard: () => request('/dashboard'),

  // Tickets
  listTickets: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/tickets${qs ? '?' + qs : ''}`);
  },
  getTicket: (id) => request(`/tickets/${id}`),
  createTicket: (payload) =>
    request('/tickets', { method: 'POST', body: JSON.stringify(payload) }),
  updateTicket: (id, payload) =>
    request(`/tickets/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deleteTicket: (id) => request(`/tickets/${id}`, { method: 'DELETE' }),
  addTicketPart: (id, part_id, quantity) =>
    request(`/tickets/${id}/parts`, { method: 'POST', body: JSON.stringify({ part_id, quantity }) }),
  removeTicketPart: (id, lineId) =>
    request(`/tickets/${id}/parts/${lineId}`, { method: 'DELETE' }),
  addComment: (id, message, is_internal = false) =>
    request(`/tickets/${id}/comments`, { method: 'POST', body: JSON.stringify({ message, is_internal }) }),

  // Inventory
  listInventory: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/inventory${qs ? '?' + qs : ''}`);
  },
  createPart: (payload) =>
    request('/inventory', { method: 'POST', body: JSON.stringify(payload) }),
  updatePart: (id, payload) =>
    request(`/inventory/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deletePart: (id) => request(`/inventory/${id}`, { method: 'DELETE' }),

  // Customers
  listCustomers: (q = '') =>
    request(`/customers${q ? '?q=' + encodeURIComponent(q) : ''}`),
  createCustomer: (payload) =>
    request('/customers', { method: 'POST', body: JSON.stringify(payload) }),
  updateCustomer: (id, payload) =>
    request(`/customers/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deleteCustomer: (id) => request(`/customers/${id}`, { method: 'DELETE' }),

  // Users
  listTechnicians: () => request('/users/technicians'),
  listUsers: () => request('/users'),
  createUser: (payload) =>
    request('/users', { method: 'POST', body: JSON.stringify(payload) }),
  updateUser: (id, payload) =>
    request(`/users/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deleteUser: (id) => request(`/users/${id}`, { method: 'DELETE' })
};
