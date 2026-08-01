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
  try { return raw ? JSON.parse(raw) : null; } catch(e) { return null; }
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
  signup:          (payload)              => apiRequest('/auth/signup',         { method: 'POST', body: payload }),
  login:           (payload)              => apiRequest('/auth/login',          { method: 'POST', body: payload }),
  sendOtp:         (identifier, purpose)  => apiRequest('/auth/send-otp',       { method: 'POST', body: { identifier, purpose } }),
  verifyOtp:       (payload)              => apiRequest('/auth/verify-otp',     { method: 'POST', body: payload }),
  forgotPassword:  (identifier)           => apiRequest('/auth/forgot-password', { method: 'POST', body: { identifier } }),
  resetPassword:   (payload)              => apiRequest('/auth/reset-password', { method: 'POST', body: payload }),
  me:              ()                     => apiRequest('/auth/me'),
  updateMe:        (payload)              => apiRequest('/auth/me',             { method: 'PUT',  body: payload }),

  // ---- Listings ----
  getListings:     (params = {}) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== '' && v !== undefined && v !== null)
    ).toString();
    return apiRequest(`/listings${qs ? '?' + qs : ''}`);
  },
  searchListings:  (q) => apiRequest(`/listings/search?q=${encodeURIComponent(q)}`),
  getListing:      (id)     => apiRequest(`/listings/${id}`),
  createListing:   (fd)     => apiRequest('/listings',       { method: 'POST',   body: fd, isForm: true }),
  updateListing:   (id, b)  => apiRequest(`/listings/${id}`, { method: 'PUT',    body: b }),
  deleteListing:   (id)     => apiRequest(`/listings/${id}`, { method: 'DELETE' }),
  myListings:      ()       => apiRequest('/listings/mine/all'),

  // ---- Wishlist ----
  getWishlist:     ()    => apiRequest('/wishlist'),
  addWishlist:     (id)  => apiRequest(`/wishlist/${id}`,        { method: 'POST' }),
  removeWishlist:  (id)  => apiRequest(`/wishlist/${id}`,        { method: 'DELETE' }),
  getAlerts:       ()    => apiRequest('/wishlist/alerts/all'),
  addAlert:        (kw)  => apiRequest('/wishlist/alerts',        { method: 'POST',   body: { keyword: kw } }),
  removeAlert:     (id)  => apiRequest(`/wishlist/alerts/${id}`, { method: 'DELETE' }),

  // ---- Conversations / Messaging ----
  getConversations:  ()                        => apiRequest('/conversations'),
  startConversation: (listingId, message)      => apiRequest('/conversations', { method: 'POST', body: { listingId, message } }),
  getMessages:       (convId)                  => apiRequest(`/conversations/${convId}/messages`),
  sendMessage:       (convId, body)            => apiRequest(`/conversations/${convId}/messages`, { method: 'POST', body: { body } }),
  sendOffer:         (convId, amount)          => apiRequest(`/conversations/${convId}/offers`,   { method: 'POST', body: { amount } }),
  respondOffer:      (msgId, action, counter)  => apiRequest(`/conversations/messages/${msgId}/offer`, { method: 'PUT', body: { action, counterAmount: counter } }),

  // ---- Payments ----
  checkout:          (listingId) => apiRequest('/payments/checkout', { method: 'POST', body: { listingId } }),
  demoCheckout:      (listingId) => apiRequest('/payments/demo-checkout', { method: 'POST', body: { listingId } }),
  getTransactions:   ()          => apiRequest('/payments/transactions'),
  confirmReceipt:    (txId)      => apiRequest(`/payments/transactions/${txId}/confirm-receipt`, { method: 'POST' }),

  // ---- Reviews ----
  leaveReview:       (payload)   => apiRequest('/reviews',              { method: 'POST', body: payload }),
  getUserReviews:    (userId)    => apiRequest(`/reviews/user/${userId}`),

  // ---- Disputes ----
  fileDispute:       (payload)   => apiRequest('/disputes',             { method: 'POST', body: payload }),
  myDisputes:        ()          => apiRequest('/disputes/mine'),

  // ---- Seller Dashboard ----
  getDashboardStats: (period)    => apiRequest(`/dashboard/stats?period=${period}`),

  // ---- Admin (Teacher Demo) ----
  adminStats:        ()          => apiRequest('/admin/stats'),
  adminUsers:        (page = 1)  => apiRequest(`/admin/users?page=${page}`),
  adminListings:     (page = 1)  => apiRequest(`/admin/listings?page=${page}`),
  adminMessages:     (page = 1)  => apiRequest(`/admin/messages?page=${page}`),
  adminTransactions: ()          => apiRequest('/admin/transactions'),
};

window.dealkartApi  = api;
window.dealkartAuth = { getToken, setToken, isLoggedIn, getCurrentUser, setCurrentUser, logout };
