/* ===========================================
   DealKart API Client
   Wraps fetch() calls to the backend, attaches
   the JWT auth token, and handles errors.
   =========================================== */

const API_BASE = '/api';

function getToken() {
  return localStorage.getItem('dealkart_token');
}

function setToken(token) {
  if (token) localStorage.setItem('dealkart_token', token);
  else localStorage.removeItem('dealkart_token');
}

function isLoggedIn() {
  return !!getToken();
}

function getCurrentUser() {
  const raw = localStorage.getItem('dealkart_user');
  return raw ? JSON.parse(raw) : null;
}

function setCurrentUser(user) {
  if (user) localStorage.setItem('dealkart_user', JSON.stringify(user));
  else localStorage.removeItem('dealkart_user');
}

function logout() {
  setToken(null);
  setCurrentUser(null);
}

/**
 * Core request helper.
 * @param {string} path - e.g. '/listings'
 * @param {object} options - { method, body, isForm }
 */
async function apiRequest(path, options = {}) {
  const { method = 'GET', body, isForm = false } = options;

  const headers = {};
  const token = getToken();
  if (token) headers['Authorization'] = `Bearer ${token}`;
  if (!isForm && body) headers['Content-Type'] = 'application/json';

  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: isForm ? body : (body ? JSON.stringify(body) : undefined)
  });

  let data;
  const text = await res.text();
  try { data = text ? JSON.parse(text) : {}; } catch (e) { data = { raw: text }; }

  if (!res.ok) {
    const err = new Error(data.error || `Request failed with status ${res.status}`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

const api = {
  // ---- Auth ----
  signup: (payload) => apiRequest('/auth/signup', { method: 'POST', body: payload }),
  login: (payload) => apiRequest('/auth/login', { method: 'POST', body: payload }),
  sendOtp: (identifier, purpose) => apiRequest('/auth/send-otp', { method: 'POST', body: { identifier, purpose } }),
  verifyOtp: (payload) => apiRequest('/auth/verify-otp', { method: 'POST', body: payload }),
  forgotPassword: (identifier) => apiRequest('/auth/forgot-password', { method: 'POST', body: { identifier } }),
  resetPassword: (payload) => apiRequest('/auth/reset-password', { method: 'POST', body: payload }),
  me: () => apiRequest('/auth/me'),
  updateMe: (payload) => apiRequest('/auth/me', { method: 'PUT', body: payload }),

  // ---- Listings ----
  getListings: (params = {}) => {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== '' && v !== undefined && v !== null)).toString();
    return apiRequest(`/listings${qs ? '?' + qs : ''}`);
  },
  getListing: (id) => apiRequest(`/listings/${id}`),
  createListing: (formData) => apiRequest('/listings', { method: 'POST', body: formData, isForm: true }),
  updateListing: (id, payload) => apiRequest(`/listings/${id}`, { method: 'PUT', body: payload }),
  deleteListing: (id) => apiRequest(`/listings/${id}`, { method: 'DELETE' }),
  myListings: () => apiRequest('/listings/mine/all'),

  // ---- Wishlist ----
  getWishlist: () => apiRequest('/wishlist'),
  addWishlist: (id) => apiRequest(`/wishlist/${id}`, { method: 'POST' }),
  removeWishlist: (id) => apiRequest(`/wishlist/${id}`, { method: 'DELETE' }),
  getAlerts: () => apiRequest('/wishlist/alerts/all'),
  addAlert: (keyword) => apiRequest('/wishlist/alerts', { method: 'POST', body: { keyword } }),
  removeAlert: (id) => apiRequest(`/wishlist/alerts/${id}`, { method: 'DELETE' }),

  // ---- Conversations / Messaging ----
  getConversations: () => apiRequest('/conversations'),
  startConversation: (listingId, message) => apiRequest('/conversations', { method: 'POST', body: { listingId, message } }),
  getMessages: (convId) => apiRequest(`/conversations/${convId}/messages`),
  sendMessage: (convId, body) => apiRequest(`/conversations/${convId}/messages`, { method: 'POST', body: { body } }),
  sendOffer: (convId, amount) => apiRequest(`/conversations/${convId}/offers`, { method: 'POST', body: { amount } }),
  respondOffer: (messageId, action, counterAmount) => apiRequest(`/conversations/messages/${messageId}/offer`, { method: 'PUT', body: { action, counterAmount } }),

  // ---- Payments ----
  checkout: (listingId) => apiRequest('/payments/checkout', { method: 'POST', body: { listingId } }),
  getTransactions: () => apiRequest('/payments/transactions'),
  confirmReceipt: (txId) => apiRequest(`/payments/transactions/${txId}/confirm-receipt`, { method: 'POST' }),

  // ---- Reviews ----
  leaveReview: (payload) => apiRequest('/reviews', { method: 'POST', body: payload }),
  getUserReviews: (userId) => apiRequest(`/reviews/user/${userId}`),

  // ---- Disputes ----
  fileDispute: (payload) => apiRequest('/disputes', { method: 'POST', body: payload }),
  myDisputes: () => apiRequest('/disputes/mine'),

  // ---- Dashboard ----
  getDashboardStats: (period) => apiRequest(`/dashboard/stats?period=${period}`)
};

window.dealkartApi = api;
window.dealkartAuth = { getToken, setToken, isLoggedIn, getCurrentUser, setCurrentUser, logout };
