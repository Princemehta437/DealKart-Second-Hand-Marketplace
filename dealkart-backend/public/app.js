/* ===========================================
   DEALKART - APP.JS (API-driven core)
   Handles: navigation, auth state, home,
   browse/search, item detail, sell flow,
   and Stripe checkout.
   See app-extra.js for: messages, profile,
   wishlist, dashboard, disputes.
   =========================================== */

// ===== GLOBAL STATE =====
let currentFilters = {};
let currentPage = 1;
let totalPages = 1;
let currentItem = null;
let sellStep = 1;
let uploadedFiles = [];   // File objects for upload
let uploadedPreviews = []; // data URLs for preview

// ===== AUTH HELPERS =====
function requireLogin(actionName) {
  if (!dealkartAuth.isLoggedIn()) {
    showToast(`Please sign in to ${actionName}`, 'error');
    setTimeout(() => window.location.href = 'auth.html', 1000);
    return false;
  }
  return true;
}

function avatarUrl(name, color = '4f46e5') {
  return `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(name || 'User')}&backgroundColor=${color}`;
}

// Updates the navbar to reflect logged-in vs logged-out state
function updateNavbarAuthState() {
  const user = dealkartAuth.getCurrentUser();
  const loginBtn   = document.querySelector('.nav-login-btn');
  const avatarWrap = document.getElementById('avatar-wrap');
  const avatarImg  = document.getElementById('nav-avatar-img');
  const udAvatar   = document.getElementById('ud-avatar');
  const udName     = document.getElementById('ud-name');
  const udEmail    = document.getElementById('ud-email');

  // Mobile menu links
  const mobileSignIn  = document.getElementById('mobile-signin-link');
  const mobileLogout  = document.getElementById('mobile-logout-link');

  if (user) {
    // Logged in — show avatar, hide sign-in button
    if (loginBtn)   loginBtn.style.display   = 'none';
    if (avatarWrap) avatarWrap.style.display  = 'block';
    const url = avatarUrl(user.name, user.avatarColor);
    if (avatarImg) avatarImg.src = url;
    if (udAvatar)  udAvatar.src  = url;
    if (udName)    udName.textContent  = user.name  || 'User';
    if (udEmail)   udEmail.textContent = user.email || user.phone || '';
    if (mobileSignIn) mobileSignIn.style.display = 'none';
    if (mobileLogout) mobileLogout.style.display = 'block';
  } else {
    // Logged out — show sign-in button, hide avatar
    if (loginBtn)   loginBtn.style.display   = 'flex';
    if (avatarWrap) avatarWrap.style.display  = 'none';
    if (mobileSignIn) mobileSignIn.style.display = 'block';
    if (mobileLogout) mobileLogout.style.display = 'none';
  }
}

// Toggle the user dropdown menu
function toggleUserDropdown() {
  const dropdown = document.getElementById('user-dropdown');
  if (!dropdown) return;
  dropdown.classList.toggle('open');
}

// Close the dropdown
function closeUserDropdown() {
  const dropdown = document.getElementById('user-dropdown');
  if (dropdown) dropdown.classList.remove('open');
}

// Log the user out
function logoutUser() {
  closeUserDropdown();
  dealkartAuth.logout();
  wishlistIds = [];
  showToast('👋 You have been logged out.', 'success');
  updateNavbarAuthState();
  showPage('home');
}

// ===== PAGE ROUTING =====
function showPage(name) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  const page = document.getElementById('page-' + name);
  if (page) {
    page.classList.add('active');
    window.scrollTo(0, 0);
  }

  // Pages that require login
  const protectedPages = ['sell', 'messages', 'profile', 'wishlist', 'dashboard'];
  if (protectedPages.includes(name) && !requireLogin('access this page')) {
    document.getElementById('page-home').classList.add('active');
    document.querySelectorAll('.page').forEach(p => { if (p.id !== 'page-home') p.classList.remove('active'); });
    return;
  }
  // Close search suggestions when navigating
  const sugBox = document.getElementById('search-suggestions');
  if (sugBox) sugBox.style.display = 'none';

  if (name === 'home') initHome();
  if (name === 'browse') initBrowse();
  if (name === 'sell') initSell();
  if (name === 'messages' && window.initMessages) window.initMessages();
  if (name === 'profile' && window.initProfile) window.initProfile();
  if (name === 'wishlist' && window.initWishlist) window.initWishlist();
  if (name === 'dashboard' && window.initDashboard) window.initDashboard();
  if (name === 'admin'     && window.initAdmin)     window.initAdmin();
  document.getElementById('mobile-menu').classList.remove('open');
}

function goBack() { showPage('browse'); }

// ===== HOME =====
function initHome() {
  animateCounters();
  renderFeatured('all');
  initTicker();
  init3DCard();
}

function animateCounters() {
  animateCount('counter1', 45000, '');
  animateCount('counter2', 12800, '');
  animateCount('counter3', 2100000, 'k');
}

function animateCount(id, target, suffix) {
  const el = document.getElementById(id);
  if (!el) return;
  let start = 0;
  const duration = 2000;
  const step = target / (duration / 16);
  const timer = setInterval(() => {
    start = Math.min(start + step, target);
    if (suffix === 'k') el.textContent = (start / 1000).toFixed(0) + 'K+';
    else el.textContent = Math.floor(start).toLocaleString('en-IN') + '+';
    if (start >= target) clearInterval(timer);
  }, 16);
}

async function renderFeatured(filter) {
  const grid = document.getElementById('featured-grid');
  if (!grid) return;
  grid.innerHTML = loadingGrid(8);
  try {
    const params = { limit: 8, sort: 'recent' };
    if (filter !== 'all') params.category = filter;
    const { listings } = await dealkartApi.getListings(params);
    grid.innerHTML = listings.length ? listings.map(renderItemCard).join('') : emptyState('📦', 'No items yet', 'Be the first to list an item!');
  } catch (e) {
    grid.innerHTML = emptyState('⚠️', 'Could not load listings', e.message);
  }
}

function filterFeatured(filter, btn) {
  document.querySelectorAll('#home-filter-tabs .ftab').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  renderFeatured(filter);
}

function initTicker() {
  const content = document.getElementById('ticker-content');
  if (!content) return;
  const events = [
    "📱 New listing: iPhone 13 Pro just added",
    "🚲 Trek Mountain Bike sold in 2 hours",
    "💻 MacBook Air M1 just listed",
    "🎧 Sony WH-1000XM4 — getting lots of attention",
    "🛡️ Escrow payment released to seller",
    "🌱 Community saved more CO₂ today",
    "✅ New verified seller joined DealKart",
  ];
  const doubled = [...events, ...events];
  content.innerHTML = doubled.map(e => `<span>${e}</span>`).join('');
}

function init3DCard() {
  const card = document.getElementById('hero3d');
  if (!card) return;
  document.addEventListener('mousemove', (e) => {
    const rect = card.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = (e.clientX - cx) / 30;
    const dy = (e.clientY - cy) / 30;
    card.style.transform = `rotateY(${-8 + dx}deg) rotateX(${5 - dy}deg)`;
  });
}

// ===== SHARED RENDER HELPERS =====
function loadingGrid(n) {
  return Array.from({ length: n }).map(() =>
    `<div class="item-card" style="cursor:default"><div class="item-img" style="background:linear-gradient(90deg,#f1f0fb 25%,#e5e4f0 50%,#f1f0fb 75%);background-size:200% 100%;animation:shimmer 1.4s infinite"></div><div class="item-body"><div style="height:14px;background:#f1f0fb;border-radius:4px;margin-bottom:8px"></div><div style="height:10px;width:60%;background:#f1f0fb;border-radius:4px"></div></div></div>`
  ).join('') + `<style>@keyframes shimmer{0%{background-position:200% 0}100%{background-position:-200% 0}}</style>`;
}

function emptyState(icon, title, sub) {
  return `<div class="empty-state" style="grid-column:1/-1"><div class="es-icon">${icon}</div><h3>${title}</h3><p>${sub}</p></div>`;
}

function condClass(cond) { return 'cond-' + (cond || 'good').toLowerCase().replace(' ', '-'); }

let wishlistIds = [];

function renderItemCard(item) {
  const isWishlisted = wishlistIds.includes(item.id);
  const sellerName = item.seller ? item.seller.name : '';
  const sellerVerified = item.seller && item.seller.verified;
  const co2 = item.co2 || item.co2_estimate || 20;
  const original = item.original || item.original_price;
  const img = item.img || (item.images && item.images[0]) || '';
  const emoji = '📦';
  return `
  <div class="item-card" onclick="openItem(${item.id})">
    <div class="item-img">
      ${img ? `<img class="item-photo" src="${img}" alt="${escapeHtml(item.title)}" loading="lazy" onerror="this.style.display='none';this.nextElementSibling.style.display='flex'">` : ''}
      <div class="item-img-inner" style="${img ? 'display:none' : ''}">${emoji}</div>
      <div class="item-actions">
        <button class="ia-btn ${isWishlisted ? 'wishlisted' : ''}" onclick="toggleWishlist(event,${item.id})" title="${isWishlisted ? 'Remove from wishlist' : 'Add to wishlist'}">${isWishlisted ? '❤️' : '🤍'}</button>
        <button class="ia-btn" onclick="shareItem(event,${item.id})" title="Share">↗</button>
      </div>
      <span class="condition-badge ${condClass(item.condition)}">${item.condition}</span>
    </div>
    <div class="item-body">
      <div class="item-title">${escapeHtml(item.title)}</div>
      <div class="item-meta">
        <span class="item-location">📍 ${escapeHtml(item.location || '')}</span>
        ${sellerName ? `<span class="item-seller">${escapeHtml(sellerName)}${sellerVerified ? ' <span class="item-verified">✅</span>' : ''}</span>` : ''}
      </div>
      <div class="item-footer">
        <div>
          <div class="item-price">₹${Number(item.price).toLocaleString('en-IN')}</div>
          ${original ? `<div class="item-original-price">₹${Number(original).toLocaleString('en-IN')}</div>` : ''}
        </div>
        <div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px">
          <span class="co2-tag">🌱 Saves ${co2}kg CO₂</span>
        </div>
      </div>
    </div>
  </div>`;
}

function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// ===== BROWSE =====
function initBrowse() {
  currentPage = 1;
  loadBrowseListings();
}

async function loadBrowseListings() {
  const grid = document.getElementById('browse-grid');
  const count = document.getElementById('result-count');
  if (!grid) return;
  grid.innerHTML = loadingGrid(12);
  try {
    const params = { ...currentFilters, page: currentPage, limit: 12 };
    const { listings, total, totalPages: tp } = await dealkartApi.getListings(params);
    totalPages = tp || 1;
    grid.innerHTML = listings.length ? listings.map(renderItemCard).join('') : emptyState('🔍', 'No items found', 'Try adjusting your filters');
    if (count) count.textContent = `${total} item${total === 1 ? '' : 's'} found`;
    updatePagination();
  } catch (e) {
    grid.innerHTML = emptyState('⚠️', 'Could not load listings', e.message);
  }
}

function applyFilters() {
  const cat = document.getElementById('f-category').value;
  const priceMin = document.getElementById('f-price-min').value;
  const priceMax = document.getElementById('f-price-max').value;
  const conditions = [...document.querySelectorAll('#f-condition input:checked')].map(i => i.value);
  const loc = document.getElementById('f-location').value;
  const verifiedOnly = document.getElementById('f-verified').checked;
  const localOnly = document.getElementById('f-local').checked;
  const sortSelect = document.getElementById('f-sort').value;

  const sortMap = { 'Most Recent': 'recent', 'Price: Low to High': 'price-asc', 'Price: High to Low': 'price-desc', 'Most Popular': 'popular', recent: 'recent', 'price-asc': 'price-asc', 'price-desc': 'price-desc', popular: 'popular' };

  currentFilters = {
    category: cat || undefined,
    minPrice: priceMin || undefined,
    maxPrice: priceMax || undefined,
    condition: conditions.length ? conditions.join(',') : undefined,
    location: loc || undefined,
    verified: verifiedOnly ? '1' : undefined,
    localPickup: localOnly ? '1' : undefined,
    sort: sortMap[sortSelect] || 'recent'
  };

  currentPage = 1;
  loadBrowseListings();
}

function clearFilters() {
  document.getElementById('f-category').value = '';
  document.getElementById('f-price-min').value = '';
  document.getElementById('f-price-max').value = '';
  document.querySelectorAll('#f-condition input').forEach(i => i.checked = false);
  document.getElementById('f-location').value = '';
  document.getElementById('f-verified').checked = false;
  document.getElementById('f-local').checked = false;
  document.getElementById('f-sort').value = 'Most Recent';
  currentFilters = {};
  currentPage = 1;
  loadBrowseListings();
}

function updatePagination() {
  document.getElementById('page-info').textContent = `Page ${currentPage} of ${totalPages}`;
  document.getElementById('prev-btn').disabled = currentPage <= 1;
  document.getElementById('next-btn').disabled = currentPage >= totalPages;
}

function prevPage() { if (currentPage > 1) { currentPage--; loadBrowseListings(); window.scrollTo(0, 0); } }
function nextPage() { if (currentPage < totalPages) { currentPage++; loadBrowseListings(); window.scrollTo(0, 0); } }

function setView(type, btn) {
  document.querySelectorAll('.vbtn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  const grid = document.getElementById('browse-grid');
  if (grid) grid.classList.toggle('list-view', type === 'list');
}

function toggleSidebar() { document.getElementById('filter-sidebar').classList.toggle('open'); }

function browseCategory(cat) {
  showPage('browse');
  setTimeout(() => {
    document.getElementById('f-category').value = cat;
    document.getElementById('browse-heading').textContent = cat;
    applyFilters();
  }, 50);
}

// ===== SEARCH =====
function heroSearch() {
  const q = document.getElementById('hs-query').value;
  const cat = document.getElementById('hs-category').value;
  showPage('browse');
  setTimeout(() => {
    if (cat) document.getElementById('f-category').value = cat;
    currentFilters = { q: q || undefined, category: cat || undefined };
    document.getElementById('browse-heading').textContent = q ? `Results for "${q}"` : 'All Items';
    currentPage = 1;
    loadBrowseListings();
  }, 50);
}

function triggerSearch() {
  const q = document.getElementById('nav-search-input').value;
  showPage('browse');
  setTimeout(() => {
    currentFilters = { q: q || undefined };
    document.getElementById('browse-heading').textContent = `Results for "${q}"`;
    currentPage = 1;
    loadBrowseListings();
  }, 50);
}

// Live search debounce timer
let _liveSearchTimer = null;

function liveSearch(q) {
  clearTimeout(_liveSearchTimer);
  const box = document.getElementById('search-suggestions');
  if (!q || q.trim().length < 2) {
    if (box) box.style.display = 'none';
    return;
  }
  _liveSearchTimer = setTimeout(async () => {
    try {
      const { suggestions } = await dealkartApi.searchListings(q);
      if (!suggestions || !suggestions.length) {
        if (box) box.style.display = 'none';
        return;
      }
      if (box) {
        box.innerHTML = suggestions.map(s => `
          <div class="suggestion-item" onclick="openItem('${s.id}');document.getElementById('search-suggestions').style.display='none'">
            ${s.img ? `<img src="${s.img}" alt="" class="sug-img">` : '<div class="sug-img-ph">📦</div>'}
            <div class="sug-info">
              <div class="sug-title">${escapeHtml(s.title)}</div>
              <div class="sug-meta">${s.category} · ₹${Number(s.price).toLocaleString('en-IN')}</div>
            </div>
          </div>`).join('');
        box.style.display = 'block';
      }
    } catch(e) {
      if (box) box.style.display = 'none';
    }
  }, 280);
}

// ===== ITEM DETAIL =====
async function openItem(id) {
  showPage('item');
  document.getElementById('item-detail-content').innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:4rem;color:var(--text3)">Loading...</div>`;
  try {
    const { listing } = await dealkartApi.getListing(id);
    currentItem = listing;
    renderItemDetail(listing);
  } catch (e) {
    document.getElementById('item-detail-content').innerHTML = emptyState('⚠️', 'Could not load item', e.message);
  }
}

function renderItemDetail(item) {
  const isWishlisted = wishlistIds.includes(item.id);
  const original = item.original_price;
  const savings = original ? Math.round((1 - item.price / original) * 100) : 0;
  const images = (item.images && item.images.length) ? item.images : [];
  const user = dealkartAuth.getCurrentUser();
  const isOwner = user && item.seller && String(user.id) === String(item.seller.id);

  const html = `
    <div class="detail-gallery">
      <div class="main-photo" id="main-photo">
        ${images[0]
          ? `<img id="main-photo-img" src="${images[0]}" alt="${escapeHtml(item.title)}" style="width:100%;height:100%;object-fit:cover;border-radius:inherit" onerror="this.style.display='none';document.getElementById('main-photo-emoji').style.display='flex'">`
          : ''}
        <span id="main-photo-emoji" style="display:${images[0] ? 'none' : 'flex'};align-items:center;justify-content:center;width:100%;height:100%;font-size:8rem">📦</span>
      </div>
      ${images.length > 1 ? `<div class="thumb-row">
        ${images.map((src, i) => `<div class="thumb ${i === 0 ? 'active' : ''}" onclick="switchPhoto(this,'${src}')"><img src="${src}" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:6px"></div>`).join('')}
      </div>` : ''}
      <div class="share-row">
        <span style="font-size:0.85rem;color:var(--text3)">Share on:</span>
        <button class="share-btn" onclick="shareWhatsApp()">📱 WhatsApp</button>
        <button class="share-btn" onclick="shareItem(event,${item.id})">🔗 Copy Link</button>
      </div>
    </div>
    <div class="detail-sidebar">
      <div class="detail-price-row">
        <div class="detail-price">₹${Number(item.price).toLocaleString('en-IN')}</div>
        ${original ? `<div class="detail-original">₹${Number(original).toLocaleString('en-IN')}</div>
        <span style="background:rgba(16,185,129,0.1);color:#059669;padding:0.25rem 0.6rem;border-radius:100px;font-size:0.8rem;font-weight:700;">${savings}% off</span>` : ''}
      </div>
      <h1 class="detail-title">${escapeHtml(item.title)}</h1>
      <div class="detail-badges">
        <span class="dbadge cond">📊 ${item.condition}</span>
        <span class="dbadge loc">📍 ${escapeHtml(item.location || '')}</span>
        <span class="dbadge pickup">🚚 ${item.pickup_method || 'Delivery + Local Pickup'}</span>
        <span style="font-size:0.8rem;color:var(--text3)">👁 ${item.views || 0} views</span>
      </div>
      <div class="detail-seller" onclick="viewSellerProfile(${item.seller ? item.seller.id : ''})">
        <div class="ds-avatar"><img src="${avatarUrl(item.seller ? item.seller.name : 'User', item.seller ? item.seller.avatar_color : '4f46e5')}" alt=""></div>
        <div class="ds-info">
          <h4>${item.seller ? escapeHtml(item.seller.name) : 'Unknown seller'}</h4>
          <div class="ds-stats">${item.seller && item.seller.city ? escapeHtml(item.seller.city) : ''}</div>
        </div>
        ${item.seller && item.seller.verified ? '<span class="ds-verified">✅ Verified</span>' : ''}
      </div>
      ${isOwner ? `
        <div class="detail-actions">
          <div style="background:var(--surface);border-radius:var(--radius);padding:0.85rem;font-size:0.9rem;color:var(--text2);text-align:center">This is your own listing.</div>
          <button class="btn-outline btn-full" onclick="deleteMyListing('${item.id}')">🗑 Delete Listing</button>
        </div>
      ` : `
        <div class="detail-actions">
          <button class="btn-primary btn-full" style="background:linear-gradient(135deg, #f97316 0%, #ea580c 100%);border:none;font-weight:700;font-size:1.05rem;padding:0.85rem 1.25rem" onclick="buyNow('${item.id}')">⚡ Buy Now — ₹${Number(item.price).toLocaleString('en-IN')}</button>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:0.5rem">
            <button class="btn-outline" onclick="openChat('${item.id}')">💬 Message</button>
            <button class="btn-outline" onclick="${item.acceptOffers ? `makeOffer('${item.id}')` : `showToast('This seller is not accepting offers','error')`}">💰 Make Offer</button>
          </div>
          <button class="btn-outline btn-full" id="item-detail-wishlist-btn" onclick="toggleWishlist(event,'${item.id}')" style="${isWishlisted ? 'background:rgba(239,68,68,0.1);color:#dc2626;border-color:#fca5a5' : ''}">
            ${isWishlisted ? '❤️ Wishlisted (Saved)' : '🤍 Add to Wishlist'}
          </button>
        </div>
      `}
      <div class="detail-info-tabs">
        <div class="dtab-row">
          <button class="dtab active" onclick="switchDetailTab(this,'desc')">Description</button>
          <button class="dtab" onclick="switchDetailTab(this,'details')">Details</button>
          <button class="dtab" onclick="switchDetailTab(this,'safety')">Buyer Safety</button>
        </div>
        <div id="detail-tab-desc" class="detail-desc">
          <p>${escapeHtml(item.description || 'No description provided.')}</p>
          <div class="carbon-box"><div class="cb-icon">🌱</div><p>By buying this instead of new, you're saving approximately <strong>${item.co2_estimate || 20} kg of CO₂</strong> — equivalent to planting ${Math.max(1, Math.round((item.co2_estimate || 20) / 21))} tree(s).</p></div>
        </div>
        <div id="detail-tab-details" class="detail-desc" style="display:none">
          <table style="width:100%;font-size:0.9rem;border-collapse:collapse">
            <tr style="border-bottom:1px solid var(--border)"><td style="padding:0.5rem 0;color:var(--text3)">Category</td><td style="padding:0.5rem 0;font-weight:500">${item.category}</td></tr>
            <tr style="border-bottom:1px solid var(--border)"><td style="padding:0.5rem 0;color:var(--text3)">Condition</td><td style="padding:0.5rem 0;font-weight:500">${item.condition}</td></tr>
            ${item.brand ? `<tr style="border-bottom:1px solid var(--border)"><td style="padding:0.5rem 0;color:var(--text3)">Brand</td><td style="padding:0.5rem 0;font-weight:500">${escapeHtml(item.brand)}</td></tr>` : ''}
            ${item.model ? `<tr style="border-bottom:1px solid var(--border)"><td style="padding:0.5rem 0;color:var(--text3)">Model</td><td style="padding:0.5rem 0;font-weight:500">${escapeHtml(item.model)}</td></tr>` : ''}
            <tr style="border-bottom:1px solid var(--border)"><td style="padding:0.5rem 0;color:var(--text3)">Location</td><td style="padding:0.5rem 0;font-weight:500">${escapeHtml(item.location || '')}</td></tr>
            <tr><td style="padding:0.5rem 0;color:var(--text3)">Listed</td><td style="padding:0.5rem 0;font-weight:500">${new Date(item.created_at).toLocaleDateString()}</td></tr>
          </table>
        </div>
        <div id="detail-tab-safety" class="detail-desc" style="display:none">
          <div style="display:flex;flex-direction:column;gap:0.75rem">
            <div style="display:flex;gap:0.75rem;align-items:flex-start"><span style="font-size:1.3rem">🔒</span><div><strong style="display:block;margin-bottom:0.2rem">Escrow Payment</strong><p style="font-size:0.85rem;color:var(--text2)">Your money is held safely until you confirm receipt of the item.</p></div></div>
            <div style="display:flex;gap:0.75rem;align-items:flex-start"><span style="font-size:1.3rem">🛡️</span><div><strong style="display:block;margin-bottom:0.2rem">Buyer Protection</strong><p style="font-size:0.85rem;color:var(--text2)">Not as described? File a dispute for a full or partial refund.</p></div></div>
            <div style="display:flex;gap:0.75rem;align-items:flex-start"><span style="font-size:1.3rem">⚖️</span><div><strong style="display:block;margin-bottom:0.2rem">Dispute Resolution</strong><p style="font-size:0.85rem;color:var(--text2)">Any dispute is reviewed by our team.</p></div></div>
          </div>
        </div>
      </div>
    </div>`;

  document.getElementById('item-detail-content').innerHTML = html;
}

function switchPhoto(el, src) {
  document.querySelectorAll('.thumb').forEach(t => t.classList.remove('active'));
  el.classList.add('active');
  const img = document.getElementById('main-photo-img');
  const fallback = document.getElementById('main-photo-emoji');
  if (img) { img.style.display = 'block'; img.src = src; }
  if (fallback) fallback.style.display = 'none';
}

function switchDetailTab(btn, tabId) {
  document.querySelectorAll('.dtab').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  ['desc', 'details', 'safety'].forEach(t => {
    const el = document.getElementById('detail-tab-' + t);
    if (el) el.style.display = t === tabId ? 'block' : 'none';
  });
}

function viewSellerProfile(id) {
  // For simplicity in this MVP, link to own profile if it's the current user, else just inform.
  const user = dealkartAuth.getCurrentUser();
  if (user && user.id === id) showPage('profile');
  else showToast('Public seller profiles are coming soon.');
}

async function deleteMyListing(id) {
  if (!confirm('Delete this listing? This cannot be undone.')) return;
  try {
    await dealkartApi.deleteListing(id);
    showToast('Listing deleted.', 'success');
    showPage('profile');
  } catch (e) {
    showToast(e.message || 'Could not delete listing', 'error');
  }
}

// ===== BUY NOW (Stripe Checkout) =====
function buyNow(id) {
  if (!requireLogin('buy this item')) return;
  const item = currentItem;
  const total = Number(item.price) + 150;
  openModal(`
    <div style="text-align:left">
      <h3 style="font-size:1.25rem;margin-bottom:0.25rem">🛒 Amazon / Flipkart Order Summary</h3>
      <p style="margin-bottom:1rem;color:var(--text2);font-size:0.9rem"><strong>${escapeHtml(item.title)}</strong></p>
      
      <div style="background:var(--surface);border-radius:var(--radius);padding:1rem;margin-bottom:1.25rem">
        <div style="display:flex;justify-content:space-between;margin-bottom:0.4rem;font-size:0.9rem"><span>Item Price</span><span>₹${Number(item.price).toLocaleString('en-IN')}</span></div>
        <div style="display:flex;justify-content:space-between;margin-bottom:0.4rem;color:var(--text3);font-size:0.88rem"><span>Shipping & Handling</span><span>₹150</span></div>
        <div style="display:flex;justify-content:space-between;font-size:1.1rem;font-weight:700;border-top:1px solid var(--border);padding-top:0.6rem;margin-top:0.4rem;color:var(--primary)"><span>Total Order Amount</span><span>₹${total.toLocaleString('en-IN')}</span></div>
      </div>

      <div style="background:rgba(16,185,129,0.08);border:1px solid rgba(16,185,129,0.25);border-radius:var(--radius);padding:0.85rem;margin-bottom:1.25rem;font-size:0.85rem;color:#047857;line-height:1.4">
        🔒 <strong>DealKart Escrow Protection:</strong> Funds will be safely locked in MongoDB until you receive the item and click <em>"Confirm Receipt"</em> in your profile.
      </div>

      <div style="display:flex;flex-direction:column;gap:0.65rem">
        <button class="btn-primary btn-full" style="background:linear-gradient(135deg, #10b981 0%, #059669 100%);border:none;font-weight:700;font-size:1rem;padding:0.85rem" id="demo-buy-btn" onclick="confirmDemoBuy('${item.id}')">
          ⚡ Instant Demo Purchase (Teacher Mode)
        </button>
        <button class="btn-outline btn-full" id="checkout-btn" onclick="confirmBuy('${item.id}')">
          💳 Pay with Stripe Test Card
        </button>
      </div>
      <p style="font-size:0.75rem;color:var(--text3);margin-top:0.75rem;text-align:center">Click Instant Demo to create live Escrow record in MongoDB immediately.</p>
    </div>
  `);
}

async function confirmDemoBuy(id) {
  const btn = document.getElementById('demo-buy-btn');
  if (btn) { btn.textContent = 'Processing Escrow...'; btn.disabled = true; }
  try {
    const res = await dealkartApi.demoCheckout(id);
    closeModal();
    showToast('🎉 Purchase complete! Payment held in Escrow in MongoDB.', 'success');
    showPage('profile');
    setTimeout(() => {
      const btnPurchases = document.querySelectorAll('.pnav')[2];
      if (btnPurchases) switchProfileTab('purchases', btnPurchases);
    }, 300);
  } catch (e) {
    if (btn) { btn.textContent = '⚡ Instant Demo Purchase (Teacher Mode)'; btn.disabled = false; }
    showToast(e.message || 'Could not complete demo purchase', 'error');
  }
}

async function confirmBuy(id) {
  const btn = document.getElementById('checkout-btn');
  if (btn) { btn.textContent = 'Redirecting to Stripe...'; btn.disabled = true; }
  try {
    const { checkoutUrl } = await dealkartApi.checkout(id);
    window.location.href = checkoutUrl;
  } catch (e) {
    if (btn) { btn.textContent = '💳 Pay with Stripe Test Card'; btn.disabled = false; }
    showToast(e.message || 'Could not start Stripe. Try Instant Demo Purchase instead!', 'error');
  }
}

// Handle redirect back from Stripe (?payment=success/cancelled&tx=ID)
function handlePaymentRedirect() {
  const params = new URLSearchParams(window.location.search);
  const payment = params.get('payment');
  const tx = params.get('tx');
  if (payment === 'success') {
    showToast('🎉 Payment successful! Funds are held in escrow until you confirm delivery.', 'success');
  } else if (payment === 'cancelled') {
    showToast('Payment was cancelled.', 'error');
  }
  if (payment) {
    // Clean up the URL
    window.history.replaceState({}, '', window.location.pathname);
  }
}

// ===== MAKE OFFER =====
async function makeOffer(id) {
  if (!requireLogin('make an offer')) return;
  const item = currentItem;
  openModal(`
    <h3>💰 Make an Offer</h3>
    <p style="margin:0.5rem 0 1rem;color:var(--text2)">${escapeHtml(item.title)}</p>
    <div style="margin-bottom:1rem">
      <label style="display:block;font-size:0.85rem;font-weight:600;margin-bottom:0.5rem">Asking Price: ₹${Number(item.price).toLocaleString('en-IN')}</label>
      <label style="display:block;font-size:0.85rem;font-weight:600;margin-bottom:0.5rem;color:var(--text2)">Your Offer (₹)</label>
      <input type="number" id="offer-modal-amount" placeholder="${Math.round(item.price * 0.9)}" style="width:100%;padding:0.75rem;border:1.5px solid var(--border);border-radius:var(--radius);font-size:1.1rem;outline:none">
      <p style="font-size:0.78rem;color:var(--text3);margin-top:0.35rem">Suggested: ₹${Math.round(item.price * 0.85).toLocaleString('en-IN')} – ₹${Math.round(item.price * 0.95).toLocaleString('en-IN')}</p>
    </div>
    <div style="margin-bottom:1.25rem">
      <label style="display:block;font-size:0.85rem;font-weight:600;margin-bottom:0.5rem">Message (optional)</label>
      <textarea id="offer-modal-msg" placeholder="Say something to the seller..." rows="2" style="width:100%;padding:0.75rem;border:1.5px solid var(--border);border-radius:var(--radius);font-size:0.9rem;outline:none;resize:none"></textarea>
    </div>
    <button class="btn-primary btn-full" onclick="submitOffer(${item.id})">Send Offer</button>
  `);
}

async function submitOffer(listingId) {
  const amount = Number(document.getElementById('offer-modal-amount').value);
  const message = document.getElementById('offer-modal-msg').value.trim();
  if (!amount || amount <= 0) { showToast('Please enter a valid offer amount', 'error'); return; }
  try {
    const { conversation } = await dealkartApi.startConversation(listingId, message || undefined);
    await dealkartApi.sendOffer(conversation.id, amount);
    closeModal();
    showToast('💰 Offer sent! The seller will respond soon.', 'success');
  } catch (e) {
    showToast(e.message || 'Could not send offer', 'error');
  }
}

// ===== MESSAGE SELLER =====
async function openChat(id) {
  if (!requireLogin('message the seller')) return;
  try {
    const { conversation } = await dealkartApi.startConversation(id);
    showPage('messages');
    setTimeout(() => { if (window.openConversationById) window.openConversationById(conversation.id); }, 200);
  } catch (e) {
    showToast(e.message || 'Could not start conversation', 'error');
  }
}

// ===== WISHLIST (shared toggle used on cards everywhere) =====
async function toggleWishlist(event, id) {
  if (event) event.stopPropagation();
  if (!requireLogin('save items to your wishlist')) return;
  try {
    const targetId = String(id);
    const isSaved = wishlistIds.some(i => String(i) === targetId);
    if (isSaved) {
      await dealkartApi.removeWishlist(targetId);
      wishlistIds = wishlistIds.filter(i => String(i) !== targetId);
      showToast('Removed from wishlist');
    } else {
      await dealkartApi.addWishlist(targetId);
      wishlistIds.push(targetId);
      showToast('❤️ Saved to wishlist!', 'success');
    }
    // Update button on detail page if open
    const detailBtn = document.getElementById('item-detail-wishlist-btn');
    if (detailBtn && currentItem && String(currentItem.id) === targetId) {
      const nowSaved = wishlistIds.some(i => String(i) === targetId);
      detailBtn.innerHTML = nowSaved ? '❤️ Wishlisted (Saved)' : '🤍 Add to Wishlist';
      detailBtn.style.background = nowSaved ? 'rgba(239,68,68,0.1)' : '';
      detailBtn.style.color = nowSaved ? '#dc2626' : '';
      detailBtn.style.borderColor = nowSaved ? '#fca5a5' : '';
    }
    // Refresh active grid
    const active = document.querySelector('.page.active');
    if (active && active.id === 'page-home') renderFeatured(document.querySelector('#home-filter-tabs .ftab.active')?.textContent === 'All' ? 'all' : document.querySelector('#home-filter-tabs .ftab.active')?.textContent);
    if (active && active.id === 'page-browse') loadBrowseListings();
    if (active && active.id === 'page-wishlist' && window.initWishlist) window.initWishlist();
  } catch (e) {
    showToast(e.message || 'Could not update wishlist', 'error');
  }
}

async function loadWishlistIds() {
  if (!dealkartAuth.isLoggedIn()) { wishlistIds = []; return; }
  try {
    const { listings } = await dealkartApi.getWishlist();
    wishlistIds = listings.map(l => l.id);
  } catch (e) { wishlistIds = []; }
}

// ===== SHARE =====
function shareItem(event, id) {
  if (event) event.stopPropagation();
  const url = `${window.location.origin}${window.location.pathname}#item-${id}`;
  if (navigator.share) {
    navigator.share({ title: 'DealKart listing', text: `Check out this item on DealKart!`, url });
  } else {
    navigator.clipboard.writeText(url).then(() => showToast('Link copied! 📋'));
  }
}
function shareWhatsApp() {
  if (currentItem) {
    const text = `Check out ${currentItem.title} for ₹${Number(currentItem.price).toLocaleString('en-IN')} on DealKart!`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
  }
}

// ===== SELL =====
function initSell() {
  goStep(1);
  uploadedFiles = [];
  uploadedPreviews = [];
  const previews = document.getElementById('photo-previews');
  if (previews) previews.innerHTML = '';
  const puz = document.getElementById('puz-content');
  if (puz) puz.style.display = 'block';
  ['item-title','item-desc','item-brand','item-model','item-location','item-price','item-min-price'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
}

function goStep(step) {
  document.querySelectorAll('.form-step').forEach(s => s.classList.remove('active'));
  document.getElementById('step' + step).classList.add('active');
  document.querySelectorAll('.prog-step').forEach((s, i) => {
    s.classList.remove('active', 'completed');
    if (i + 1 === step) s.classList.add('active');
    if (i + 1 < step) s.classList.add('completed');
  });
  sellStep = step;
  if (step === 4) buildListingPreview();
  window.scrollTo(0, 200);
}

function handlePhotoUpload(event) {
  const files = Array.from(event.target.files);
  const previews = document.getElementById('photo-previews');
  const puz = document.getElementById('puz-content');
  if (puz) puz.style.display = 'none';
  files.forEach((file) => {
    if (uploadedFiles.length >= 10) return;
    uploadedFiles.push(file);
    const reader = new FileReader();
    reader.onload = (e) => {
      uploadedPreviews.push(e.target.result);
      const img = document.createElement('img');
      img.className = 'preview-img';
      img.src = e.target.result;
      img.alt = 'Uploaded photo';
      previews.appendChild(img);
    };
    reader.readAsDataURL(file);
  });
  showToast(`📸 ${files.length} photo(s) added!`, 'success');
}

function handleDrop(event) {
  event.preventDefault();
  handlePhotoUpload({ target: { files: event.dataTransfer.files } });
}

function updatePricingCalc() {
  const price = parseFloat(document.getElementById('item-price').value) || 0;
  const fee = Math.round(price * 0.05);
  const payment = Math.round(price * 0.02);
  const total = price - fee - payment;
  document.getElementById('calc-price').textContent = `₹${price.toLocaleString('en-IN')}`;
  document.getElementById('calc-fee').textContent = `-₹${fee.toLocaleString('en-IN')}`;
  document.getElementById('calc-payment').textContent = `-₹${payment.toLocaleString('en-IN')}`;
  document.getElementById('calc-total').textContent = `₹${total.toLocaleString('en-IN')}`;
  const cat = document.getElementById('item-category').value;
  const co2Map = { Electronics: 45, Fashion: 8, 'Home & Garden': 35, Sports: 20, Books: 5, Music: 25, Toys: 15, Vehicles: 200 };
  document.getElementById('co2-estimate').textContent = (co2Map[cat] || 20) + ' kg';
}

function buildListingPreview() {
  const title = document.getElementById('item-title').value || 'Your Item Title';
  const price = document.getElementById('item-price').value || '0';
  const cond = document.getElementById('item-condition').value || 'Good';
  const loc = document.getElementById('item-location').value || 'Your City';
  const photoHtml = uploadedPreviews.length
    ? `<img src="${uploadedPreviews[0]}" alt="" style="width:100%;height:100%;object-fit:cover">`
    : `<div class="item-img-inner">📦</div>`;

  document.getElementById('listing-preview').innerHTML = `
    <div class="item-card" style="max-width:300px;margin:0 auto 1.5rem;cursor:default">
      <div class="item-img">${photoHtml}<span class="condition-badge ${condClass(cond)}">${cond}</span></div>
      <div class="item-body">
        <div class="item-title">${escapeHtml(title)}</div>
        <div class="item-meta"><span class="item-location">📍 ${escapeHtml(loc)}</span></div>
        <div class="item-footer"><div class="item-price">₹${parseInt(price || 0).toLocaleString('en-IN')}</div><span class="co2-tag">🌱 Saves CO₂</span></div>
      </div>
    </div>
    <p style="font-size:0.85rem;color:var(--text3);text-align:center">Preview of your listing</p>
  `;
}

async function publishListing() {
  const title = document.getElementById('item-title').value.trim();
  const category = document.getElementById('item-category').value;
  const condition = document.getElementById('item-condition').value;
  const price = document.getElementById('item-price').value;
  const location = document.getElementById('item-location').value.trim();

  if (!title || !category || !condition || !price || !location) {
    showToast('Please fill in all required fields (title, category, condition, price, location).', 'error');
    goStep(2);
    return;
  }

  const fd = new FormData();
  fd.append('title', title);
  fd.append('description', document.getElementById('item-desc').value);
  fd.append('category', category);
  fd.append('condition', condition);
  fd.append('brand', document.getElementById('item-brand').value);
  fd.append('model', document.getElementById('item-model').value);
  fd.append('price', price);
  fd.append('minPrice', document.getElementById('item-min-price').value || '');
  fd.append('acceptOffers', document.getElementById('item-offers').checked ? 'true' : 'false');
  fd.append('location', location);
  fd.append('pickupMethod', document.getElementById('item-pickup').value);
  uploadedFiles.forEach(file => fd.append('images', file));

  try {
    showToast('Publishing your listing...', '');
    const { listing } = await dealkartApi.createListing(fd);
    showToast('🎉 Your listing is live!', 'success');
    setTimeout(() => { openItem(listing.id); }, 1000);
  } catch (e) {
    showToast(e.message || 'Could not publish listing', 'error');
  }
}

// ===== TOAST =====
function showToast(msg, type = '') {
  const toast = document.getElementById('toast');
  toast.textContent = msg;
  toast.className = 'toast' + (type ? ' ' + type : '');
  toast.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => toast.classList.remove('show'), 3500);
}

// ===== MODAL =====
function openModal(html) {
  document.getElementById('modal-content').innerHTML = html;
  document.getElementById('modal-overlay').classList.add('open');
}
function closeModal() { document.getElementById('modal-overlay').classList.remove('open'); }

// ===== NAV HELPERS =====
function toggleMenu() { document.getElementById('mobile-menu').classList.toggle('open'); }

// ===== INIT =====
window.addEventListener('load', async () => {
  // Load Chart.js (used by dashboard)
  const script = document.createElement('script');
  script.src = 'https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.0/chart.umd.min.js';
  document.head.appendChild(script);

  updateNavbarAuthState();
  await loadWishlistIds();
  handlePaymentRedirect();

  // Hide loader
  setTimeout(() => {
    const loader = document.getElementById('page-loader');
    if (loader) { loader.style.opacity = 0; setTimeout(() => loader.style.display = 'none', 500); }
  }, 600);

  showPage('home');

  // Close user dropdown when clicking outside it
  document.addEventListener('click', (e) => {
    const wrap = document.getElementById('avatar-wrap');
    if (wrap && !wrap.contains(e.target)) {
      closeUserDropdown();
    }
  });

  // Navbar scroll effect
  window.addEventListener('scroll', () => {
    document.getElementById('navbar').classList.toggle('scrolled', window.scrollY > 20);
  });

  // Title char counter
  const titleInput = document.getElementById('item-title');
  if (titleInput) {
    titleInput.addEventListener('input', function () {
      const c = document.getElementById('title-count');
      if (c) c.textContent = `${this.value.length}/100`;
    });
  }
});
