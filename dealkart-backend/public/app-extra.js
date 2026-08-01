/* ===========================================
   DEALKART - APP-EXTRA.JS (API-driven)
   Handles: messaging/offers, profile,
   wishlist & alerts, analytics dashboard,
   dispute resolution.
   =========================================== */

let activeConv = null;
let conversationsCache = [];

// ===========================================
// MESSAGES
// ===========================================
async function initMessages() {
  const list = document.getElementById('conv-list');
  list.innerHTML = `<div style="padding:1rem;text-align:center;color:var(--text3);font-size:0.85rem">Loading conversations...</div>`;
  try {
    const { conversations } = await dealkartApi.getConversations();
    conversationsCache = conversations;
    renderConversations(conversations);
    const unread = conversations.reduce((sum, c) => sum + (c.unread || 0), 0);
    const badge = document.getElementById('msg-badge');
    if (badge) badge.textContent = unread > 0 ? unread : '';
    if (badge) badge.style.display = unread > 0 ? 'flex' : 'none';
    document.querySelector('.unread-count').textContent = `${unread} unread`;
  } catch (e) {
    list.innerHTML = `<div style="padding:1rem;text-align:center;color:var(--text3);font-size:0.85rem">${e.message}</div>`;
  }
}

function renderConversations(conversations) {
  const list = document.getElementById('conv-list');
  if (!conversations.length) {
    list.innerHTML = `<div style="padding:2rem 1rem;text-align:center;color:var(--text3)"><div style="font-size:2rem;margin-bottom:0.5rem">💬</div><p style="font-size:0.85rem">No conversations yet. Message a seller to get started!</p></div>`;
    return;
  }
  list.innerHTML = conversations.map(conv => `
    <div class="conv-item ${conv.unread ? 'unread' : ''} ${activeConv && activeConv.id === conv.id ? 'active' : ''}" onclick="openConversationById(${conv.id})">
      <div class="ci-avatar"><img src="${avatarUrl(conv.withUser ? conv.withUser.name : 'User', conv.withUser ? conv.withUser.avatar_color : '4f46e5')}" alt=""></div>
      <div class="ci-info">
        <div class="ci-top">
          <span class="ci-name">${escapeHtml(conv.withUser ? conv.withUser.name : 'User')} ${conv.unread ? `<span class="ci-badge">${conv.unread}</span>` : ''}</span>
          <span class="ci-time">${formatTime(conv.lastMessageTime)}</span>
        </div>
        <div class="conv-preview">${escapeHtml(conv.listingTitle)}: ${escapeHtml(conv.lastMessage || 'New conversation')}</div>
      </div>
    </div>
  `).join('');
}

function formatTime(iso) {
  if (!iso) return '';
  const d = new Date(iso.replace(' ', 'T') + 'Z');
  const now = new Date();
  const diffMs = now - d;
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return 'now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return d.toLocaleDateString();
}

async function openConversationById(id) {
  try {
    const { conversation, messages } = await dealkartApi.getMessages(id);
    activeConv = conversation;
    renderConversations(conversationsCache.map(c => c.id === id ? { ...c, unread: 0 } : c));
    document.getElementById('chat-placeholder').style.display = 'none';
    document.getElementById('chat-active').style.display = 'flex';
    document.getElementById('chat-panel').classList.add('active');

    document.getElementById('chat-header').innerHTML = `
      <button class="ch-back" onclick="document.getElementById('chat-panel').classList.remove('active')">← Back</button>
      <div class="ch-avatar"><img src="${avatarUrl(conversation.withUser ? conversation.withUser.name : 'User', conversation.withUser ? conversation.withUser.avatar_color : '4f46e5')}" alt=""></div>
      <div class="ch-info"><h4>${escapeHtml(conversation.withUser ? conversation.withUser.name : 'User')}</h4><span>Listing #${conversation.listingId}</span></div>
      <div class="ch-actions">
        <button class="ch-action-btn" onclick="openItem(${conversation.listingId})">View Item</button>
        <button class="ch-action-btn" onclick="showPage('dispute')">Report</button>
      </div>
    `;
    renderMessages(messages);
  } catch (e) {
    showToast(e.message || 'Could not open conversation', 'error');
  }
}
window.openConversationById = openConversationById;

function renderMessages(messages) {
  const container = document.getElementById('chat-messages');
  container.innerHTML = messages.map(msg => {
    if (msg.type === 'offer') {
      const isPending = msg.offerStatus === 'pending';
      const statusLabel = { accepted: '✅ Accepted', declined: '❌ Declined', countered: '↩️ Countered' }[msg.offerStatus] || '';
      return `
      <div class="msg-bubble ${msg.isMe ? 'sent' : 'received'}" style="max-width:280px">
        ${!msg.isMe ? `<div class="msg-avatar-sm"><img src="${avatarUrl(activeConv?.withUser?.name)}" alt=""></div>` : ''}
        <div class="offer-message">
          <div class="om-label">💰 ${msg.isMe ? 'Your offer' : 'Offer from ' + (activeConv?.withUser?.name || 'buyer')}</div>
          <div class="om-amount">₹${Number(msg.offerAmount).toLocaleString('en-IN')}</div>
          ${isPending && !msg.isMe ? `
          <div class="om-actions">
            <button class="om-accept" onclick="acceptOffer(${msg.id})">Accept</button>
            <button class="om-decline" onclick="declineOffer(${msg.id})">Decline</button>
            <button class="om-counter" onclick="counterOffer(${msg.id}, ${msg.offerAmount})">Counter</button>
          </div>` : statusLabel ? `<div style="font-size:0.78rem;margin-top:0.5rem;color:var(--text3)">${statusLabel}</div>` : (isPending ? `<div style="font-size:0.78rem;margin-top:0.5rem;color:var(--text3)">Waiting for response...</div>` : '')}
        </div>
      </div>`;
    }
    return `
      <div class="msg-bubble ${msg.isMe ? 'sent' : 'received'}">
        ${!msg.isMe ? `<div class="msg-avatar-sm"><img src="${avatarUrl(activeConv?.withUser?.name)}" alt=""></div>` : ''}
        <div class="msg-content">
          <div class="msg-text">${escapeHtml(msg.body || '')}</div>
          <div class="msg-time">${formatTime(msg.createdAt)}</div>
        </div>
      </div>`;
  }).join('');
  container.scrollTop = container.scrollHeight;
}

async function sendMessage() {
  const input = document.getElementById('msg-input');
  const text = input.value.trim();
  if (!text || !activeConv) return;
  input.value = '';
  try {
    await dealkartApi.sendMessage(activeConv.id, text);
    const { messages } = await dealkartApi.getMessages(activeConv.id);
    renderMessages(messages);
  } catch (e) {
    showToast(e.message || 'Could not send message', 'error');
  }
}

async function sendOffer() {
  const amount = parseInt(document.getElementById('offer-amount').value);
  if (!amount || !activeConv) return;
  try {
    await dealkartApi.sendOffer(activeConv.id, amount);
    document.getElementById('offer-amount').value = '';
    toggleOfferBar();
    const { messages } = await dealkartApi.getMessages(activeConv.id);
    renderMessages(messages);
    showToast('Offer sent! 💰', 'success');
  } catch (e) {
    showToast(e.message || 'Could not send offer', 'error');
  }
}

function toggleOfferBar() {
  const bar = document.getElementById('offer-bar');
  bar.style.display = bar.style.display === 'none' ? 'block' : 'none';
}

async function acceptOffer(messageId) {
  try {
    const { messages } = await dealkartApi.respondOffer(messageId, 'accept');
    renderMessages(messages);
    showToast('✅ Offer accepted! Buyer can now check out.', 'success');
  } catch (e) { showToast(e.message || 'Could not accept offer', 'error'); }
}
async function declineOffer(messageId) {
  try {
    const { messages } = await dealkartApi.respondOffer(messageId, 'decline');
    renderMessages(messages);
    showToast('Offer declined');
  } catch (e) { showToast(e.message || 'Could not decline offer', 'error'); }
}
async function counterOffer(messageId, originalAmount) {
  const counter = Math.round(originalAmount * 1.05);
  try {
    const { messages } = await dealkartApi.respondOffer(messageId, 'counter', counter);
    renderMessages(messages);
    showToast(`Counter offer of ₹${counter.toLocaleString('en-IN')} sent`);
  } catch (e) { showToast(e.message || 'Could not send counter offer', 'error'); }
}

function searchConvs(q) {
  const filtered = conversationsCache.filter(c =>
    (c.withUser && c.withUser.name.toLowerCase().includes(q.toLowerCase())) ||
    (c.listingTitle && c.listingTitle.toLowerCase().includes(q.toLowerCase()))
  );
  renderConversations(filtered);
}

// ===========================================
// PROFILE
// ===========================================
async function initProfile() {
  applyCurrentUser();
  await Promise.all([
    loadMyListings(),
    loadSoldAndPurchases(),
    loadMyReviews()
  ]);
}

function applyCurrentUser() {
  const user = dealkartAuth.getCurrentUser();
  if (!user) return;
  const navImg = document.getElementById('nav-avatar-img');
  const profImg = document.getElementById('profile-avatar-img');
  const profName = document.getElementById('profile-name');
  const settingsName = document.getElementById('settings-name');
  const url = avatarUrl(user.name, user.avatarColor);
  if (navImg) navImg.src = url;
  if (profImg) profImg.src = url;
  if (profName) profName.textContent = user.name;
  if (settingsName) settingsName.value = user.name;

  // Verified badge
  const badgeWrap = document.querySelector('.seller-badges');
  if (badgeWrap) {
    badgeWrap.innerHTML = user.verified
      ? `<span class="badge-verified">✅ Verified</span>`
      : `<span class="badge-verified" style="background:rgba(245,158,11,0.1);color:#d97706">⏳ Unverified</span>`;
  }

  const memberSince = document.querySelector('.member-since');
  if (memberSince && user.createdAt) {
    memberSince.textContent = 'Member since ' + new Date(user.createdAt).toLocaleDateString('en-IN', { year: 'numeric', month: 'long' });
  }

  // Settings fields
  const emailField = document.querySelector('#ptab-settings input[type=email]');
  const cityField = document.querySelectorAll('#ptab-settings input[type=text]')[1];
  const bioField = document.querySelector('#ptab-settings textarea');
  if (emailField) emailField.value = user.email || '';
  if (cityField) cityField.value = user.city || '';
  if (bioField) bioField.value = user.bio || '';
}

function updateAvatarFromName(name) {
  const url = avatarUrl(name);
  const navImg = document.getElementById('nav-avatar-img');
  const profImg = document.getElementById('profile-avatar-img');
  if (navImg) navImg.src = url;
  if (profImg) profImg.src = url;
}

async function loadMyListings() {
  const grid = document.getElementById('my-listings-grid');
  grid.innerHTML = loadingGrid(4);
  try {
    const { listings } = await dealkartApi.myListings();
    grid.innerHTML = listings.length ? listings.map(renderItemCard).join('') : emptyState('📦', 'No listings yet', 'Click "+ New Listing" to sell your first item!');
    const ps = document.querySelectorAll('.ps-item strong');
    if (ps[1]) ps[1].textContent = listings.filter(l => l.status === 'active').length;
  } catch (e) {
    grid.innerHTML = emptyState('⚠️', 'Could not load listings', e.message);
  }
}

async function loadSoldAndPurchases() {
  const soldList = document.getElementById('sold-list');
  const purchasesList = document.getElementById('purchases-list');
  soldList.innerHTML = purchasesList.innerHTML = `<div style="text-align:center;padding:2rem;color:var(--text3)">Loading...</div>`;
  try {
    const { transactions } = await dealkartApi.getTransactions();
    const sold = transactions.filter(t => t.role === 'seller');
    const purchases = transactions.filter(t => t.role === 'buyer');

    soldList.innerHTML = sold.length ? sold.map(t => `
      <div class="sold-item">
        <div class="si-emoji">📦</div>
        <div class="si-info">
          <h4>${escapeHtml(t.listingTitle)}</h4>
          <p>Buyer: ${escapeHtml(t.buyerName)} · ${new Date(t.createdAt).toLocaleDateString()}</p>
        </div>
        <div style="text-align:right">
          <div class="si-price">₹${Number(t.sellerPayout).toLocaleString('en-IN')}</div>
          <div class="si-status ${t.status === 'completed' ? 'completed' : 'pending'}">${statusLabel(t.status)}</div>
        </div>
      </div>
    `).join('') : emptyState('📦', 'No sales yet', 'Your sold items will appear here.');

    purchasesList.innerHTML = purchases.length ? purchases.map(t => `
      <div class="purchase-item">
        <div class="si-emoji">🛍️</div>
        <div class="si-info">
          <h4>${escapeHtml(t.listingTitle)}</h4>
          <p>Seller: ${escapeHtml(t.sellerName)} · ${new Date(t.createdAt).toLocaleDateString()}</p>
        </div>
        <div style="text-align:right">
          <div class="si-price">₹${Number(t.amount).toLocaleString('en-IN')}</div>
          <div class="si-status ${t.status === 'completed' ? 'completed' : 'pending'}">${statusLabel(t.status)}</div>
          ${t.status === 'escrow' ? `<button class="btn-outline" style="padding:0.35rem 0.75rem;font-size:0.78rem;margin-top:0.4rem" onclick="confirmReceipt(${t.id})">Confirm Receipt</button>` : ''}
          ${t.status === 'escrow' ? `<button class="btn-outline" style="padding:0.35rem 0.75rem;font-size:0.78rem;margin-top:0.4rem;border-color:var(--danger);color:var(--danger)" onclick="openDisputeForTx(${t.id})">Dispute</button>` : ''}
          ${t.status === 'completed' ? `<button class="btn-outline" style="padding:0.35rem 0.75rem;font-size:0.78rem;margin-top:0.4rem" onclick="openReviewModal(${t.id})">Leave Review</button>` : ''}
        </div>
      </div>
    `).join('') : emptyState('🛍️', 'No purchases yet', 'Items you buy will appear here.');
  } catch (e) {
    soldList.innerHTML = purchasesList.innerHTML = emptyState('⚠️', 'Could not load transactions', e.message);
  }
}

function statusLabel(status) {
  return { pending: '⏳ Pending', escrow: '🔒 In Escrow', completed: '✓ Completed', refunded: '↩️ Refunded', disputed: '⚠️ Disputed' }[status] || status;
}

async function confirmReceipt(txId) {
  if (!confirm('Confirm you have received this item? This will release payment to the seller.')) return;
  try {
    await dealkartApi.confirmReceipt(txId);
    showToast('✅ Receipt confirmed! Funds released to seller in MongoDB.', 'success');
    await loadSoldAndPurchases();
    setTimeout(() => openReviewModal(txId), 400);
  } catch (e) {
    showToast(e.message || 'Could not confirm receipt', 'error');
  }
}

function openReviewModal(txId) {
  openModal(`
    <h3>⭐ Leave a Review</h3>
    <p style="margin:0.5rem 0 1rem;color:var(--text2)">How was your experience with this purchase?</p>
    <div style="display:flex;gap:0.5rem;justify-content:center;font-size:2rem;margin-bottom:1rem" id="star-rating">
      ${[1,2,3,4,5].map(n => `<span data-star="${n}" onclick="setStarRating(${n})" style="cursor:pointer;color:var(--border)">★</span>`).join('')}
    </div>
    <textarea id="review-comment" placeholder="Share details about your experience..." rows="3" style="width:100%;padding:0.75rem;border:1.5px solid var(--border);border-radius:var(--radius);font-size:0.9rem;outline:none;resize:none;margin-bottom:1rem"></textarea>
    <button class="btn-primary btn-full" onclick="submitReview(${txId})">Submit Review</button>
  `);
  window._currentRating = 5;
  setStarRating(5);
}
function setStarRating(n) {
  window._currentRating = n;
  document.querySelectorAll('#star-rating span').forEach(s => {
    s.style.color = Number(s.dataset.star) <= n ? '#f59e0b' : 'var(--border)';
  });
}
async function submitReview(txId) {
  const comment = document.getElementById('review-comment').value.trim();
  try {
    await dealkartApi.leaveReview({ transactionId: txId, rating: window._currentRating || 5, comment });
    closeModal();
    showToast('⭐ Thanks for your review!', 'success');
    loadMyReviews();
  } catch (e) {
    showToast(e.message || 'Could not submit review', 'error');
  }
}

async function loadMyReviews() {
  const list = document.getElementById('reviews-list');
  const user = dealkartAuth.getCurrentUser();
  if (!user) return;
  list.innerHTML = `<div style="text-align:center;padding:2rem;color:var(--text3)">Loading...</div>`;
  try {
    const { reviews, averageRating, totalReviews } = await dealkartApi.getUserReviews(user.id);
    const ratingRow = document.querySelector('.rating-row span');
    if (ratingRow) ratingRow.textContent = averageRating ? `${averageRating} (${totalReviews} reviews)` : 'No reviews yet';
    const stars = document.querySelector('.stars');
    if (stars && averageRating) stars.textContent = '★'.repeat(Math.round(averageRating)) + '☆'.repeat(5 - Math.round(averageRating));

    list.innerHTML = reviews.length ? reviews.map(r => `
      <div class="review-item">
        <div class="ri-header">
          <div class="ri-avatar"><img src="${avatarUrl(r.reviewer_name, r.reviewer_avatar_color)}" alt=""></div>
          <div class="ri-info"><h4>${escapeHtml(r.reviewer_name)}</h4><span>${new Date(r.created_at).toLocaleDateString()}</span></div>
          <div class="ri-stars">${'★'.repeat(r.rating)}${'☆'.repeat(5 - r.rating)}</div>
        </div>
        <div class="ri-text">${escapeHtml(r.comment || '(no comment)')}</div>
      </div>
    `).join('') : emptyState('⭐', 'No reviews yet', 'Reviews from buyers and sellers will appear here.');
  } catch (e) {
    list.innerHTML = emptyState('⚠️', 'Could not load reviews', e.message);
  }
}

function switchProfileTab(tab, el) {
  document.querySelectorAll('.pnav').forEach(a => a.classList.remove('active'));
  el.classList.add('active');
  document.querySelectorAll('.profile-tab').forEach(t => t.classList.remove('active'));
  document.getElementById('ptab-' + tab).classList.add('active');
}

// Settings save
async function saveSettings() {
  const name = document.getElementById('settings-name').value.trim();
  const city = document.querySelectorAll('#ptab-settings input[type=text]')[1]?.value.trim();
  const bio = document.querySelector('#ptab-settings textarea')?.value.trim();
  try {
    const { user } = await dealkartApi.updateMe({ name, city, bio });
    dealkartAuth.setCurrentUser(user);
    applyCurrentUser();
    updateNavbarAuthState();
    showToast('Settings saved successfully! ✓', 'success');
  } catch (e) {
    showToast(e.message || 'Could not save settings', 'error');
  }
}

// ===========================================
// WISHLIST
// ===========================================
async function initWishlist() {
  await loadWishlistIds();
  const grid = document.getElementById('wishlist-grid');
  grid.innerHTML = loadingGrid(4);
  try {
    const { listings } = await dealkartApi.getWishlist();
    grid.innerHTML = listings.length ? listings.map(renderItemCard).join('') : emptyState('❤️', 'Your wishlist is empty', 'Save items you love to track them here');
  } catch (e) {
    grid.innerHTML = emptyState('⚠️', 'Could not load wishlist', e.message);
  }
  renderAlerts();
}

async function renderAlerts() {
  const list = document.getElementById('alerts-list');
  list.innerHTML = `<span style="font-size:0.85rem;color:var(--text3)">Loading...</span>`;
  try {
    const { alerts } = await dealkartApi.getAlerts();
    list.innerHTML = alerts.length ? alerts.map(a => `
      <div class="alert-tag">🔔 ${escapeHtml(a.keyword)} <button class="alert-remove" onclick="removeAlert(${a.id})">×</button></div>
    `).join('') : '<p style="font-size:0.85rem;color:var(--text3)">No alerts set. Add keywords to get notified of new listings.</p>';
  } catch (e) {
    list.innerHTML = `<p style="font-size:0.85rem;color:var(--text3)">${e.message}</p>`;
  }
}

async function addAlert() {
  const kw = document.getElementById('alert-keyword').value.trim();
  if (!kw) return;
  try {
    await dealkartApi.addAlert(kw);
    document.getElementById('alert-keyword').value = '';
    renderAlerts();
    showToast(`🔔 Alert set for "${kw}"! You'll be notified of new listings.`, 'success');
  } catch (e) {
    showToast(e.message || 'Could not add alert', 'error');
  }
}

async function removeAlert(id) {
  try {
    await dealkartApi.removeAlert(id);
    renderAlerts();
  } catch (e) {
    showToast(e.message || 'Could not remove alert', 'error');
  }
}

// ===========================================
// DASHBOARD (Analytics)
// ===========================================
let currentPeriod = '7d';

async function initDashboard() {
  setPeriod('7d', document.querySelector('.dperiod'));
}

async function setPeriod(period, btn) {
  currentPeriod = period;
  document.querySelectorAll('.dperiod').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');

  try {
    const stats = await dealkartApi.getDashboardStats(period);
    animateDashVal('kpi-revenue', '₹' + Number(stats.revenue).toLocaleString('en-IN'));
    animateDashVal('kpi-sold', stats.itemsSold);
    animateDashVal('kpi-views', Number(stats.totalViews).toLocaleString('en-IN'));
    animateDashVal('kpi-msgs', stats.messages);
    renderCharts(stats);
    renderDashTables(stats);
  } catch (e) {
    showToast(e.message || 'Could not load dashboard', 'error');
  }
}

function animateDashVal(id, val) {
  const el = document.getElementById(id);
  if (el) { el.style.opacity = 0; setTimeout(() => { el.textContent = val; el.style.opacity = 1; el.style.transition = 'opacity 0.3s'; }, 100); }
}

function renderCharts(stats) {
  const rc = document.getElementById('revenue-chart');
  const cc = document.getElementById('category-chart');
  if (!rc || !cc || !window.Chart) return;

  if (window._revenueChart) window._revenueChart.destroy();
  if (window._categoryChart) window._categoryChart.destroy();

  const labels = stats.dailyRevenue.map(d => new Date(d.day).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' }));
  const data = stats.dailyRevenue.map(d => d.revenue);

  window._revenueChart = new Chart(rc, {
    type: 'line',
    data: {
      labels: labels.length ? labels : ['No data'],
      datasets: [{
        label: 'Revenue (₹)',
        data: data.length ? data : [0],
        borderColor: '#4f46e5',
        backgroundColor: 'rgba(79,70,229,0.08)',
        fill: true, tension: 0.4,
        pointBackgroundColor: '#4f46e5', pointRadius: 4,
      }]
    },
    options: { responsive: true, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, grid: { color: 'rgba(0,0,0,0.05)' } }, x: { grid: { display: false } } } }
  });

  const catLabels = stats.byCategory.map(c => c.category);
  const catData = stats.byCategory.map(c => c.count);
  const colors = ['#4f46e5', '#06b6d4', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6'];

  window._categoryChart = new Chart(cc, {
    type: 'doughnut',
    data: { labels: catLabels.length ? catLabels : ['No sales yet'], datasets: [{ data: catData.length ? catData : [1], backgroundColor: catLabels.length ? colors : ['#e5e4f0'], borderWidth: 0 }] },
    options: { responsive: true, plugins: { legend: { position: 'bottom', labels: { font: { size: 11 } } } }, cutout: '65%' }
  });
}

function renderDashTables(stats) {
  const topListings = document.getElementById('top-listings-table');
  topListings.innerHTML = stats.topListings.length ? stats.topListings.map(item => `
    <tr>
      <td>📦 ${escapeHtml(item.title.substring(0, 25))}${item.title.length > 25 ? '...' : ''}</td>
      <td>${item.views}</td>
      <td>-</td>
      <td><span class="status-pill ${item.status === 'active' ? 'sp-active' : 'sp-sold'}">${item.status === 'active' ? 'Active' : 'Sold'}</span></td>
    </tr>
  `).join('') : `<tr><td colspan="4" style="text-align:center;color:var(--text3)">No listings yet</td></tr>`;

  const txns = document.getElementById('transactions-table');
  txns.innerHTML = stats.recentTransactions.length ? stats.recentTransactions.map(t => `
    <tr>
      <td>📦 ${escapeHtml(t.listing_title.substring(0, 20))}${t.listing_title.length > 20 ? '...' : ''}</td>
      <td>${escapeHtml(t.buyer_name)}</td>
      <td>₹${Number(t.amount).toLocaleString('en-IN')}</td>
      <td><span class="status-pill ${t.status === 'completed' ? 'sp-sold' : t.status === 'escrow' ? 'sp-pending' : 'sp-active'}">${statusLabel(t.status)}</span></td>
    </tr>
  `).join('') : `<tr><td colspan="4" style="text-align:center;color:var(--text3)">No transactions yet</td></tr>`;
}

// ===========================================
// DISPUTES
// ===========================================
let disputeTxId = null;

function openDisputeForTx(txId) {
  disputeTxId = txId;
  showPage('dispute');
  const orderInput = document.querySelector('#page-dispute input[type=text]');
  if (orderInput) orderInput.value = 'Transaction #' + txId;
}

async function submitDispute() {
  const orderInput = document.querySelector('#page-dispute input[type=text]');
  const reasonSelect = document.querySelectorAll('#page-dispute select')[0];
  const descTextarea = document.querySelector('#page-dispute textarea');
  const resolutionSelect = document.querySelectorAll('#page-dispute select')[1];

  let txId = disputeTxId;
  if (!txId && orderInput) {
    const match = orderInput.value.match(/#?(\d+)/);
    if (match) txId = Number(match[1]);
  }
  if (!txId) { showToast('Please select a transaction to dispute (use the Dispute button on a purchase in your profile).', 'error'); return; }

  const resolutionMap = { 'Full Refund': 'full_refund', 'Partial Refund': 'partial_refund', 'Item Replacement': 'replacement', 'Other': 'other' };

  try {
    await dealkartApi.fileDispute({
      transactionId: txId,
      reason: reasonSelect ? reasonSelect.value : 'Other',
      description: descTextarea ? descTextarea.value : '',
      requestedResolution: resolutionSelect ? (resolutionMap[resolutionSelect.value] || resolutionSelect.value) : undefined
    });
    showToast('✅ Dispute filed. Our team will review within 48 hours.', 'success');
    disputeTxId = null;
    if (orderInput) orderInput.value = '';
    if (descTextarea) descTextarea.value = '';
  } catch (e) {
    showToast(e.message || 'Could not file dispute', 'error');
  }
}

// ===========================================
// ADMIN PANEL
// ===========================================
let _adminUsersPage    = 1;
let _adminListingsPage = 1;
let _adminMessagesPage = 1;
let _adminInitialized  = false;

async function initAdmin() {
  // Always reload stats on each visit
  await loadAdminStats();
  if (!_adminInitialized) {
    _adminInitialized = true;
    // Auto-load users tab data
    loadAdminUsers(1);
  }
}
window.initAdmin = initAdmin;

function switchAdminTab(tab, btn) {
  document.querySelectorAll('.admin-tab').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.admin-tab-btn').forEach(b => b.classList.remove('active'));
  const el = document.getElementById('admin-tab-' + tab);
  if (el) el.classList.add('active');
  if (btn) btn.classList.add('active');

  if (tab === 'stats')        loadAdminStats();
  if (tab === 'users')        loadAdminUsers(_adminUsersPage);
  if (tab === 'listings')     loadAdminListings(_adminListingsPage);
  if (tab === 'messages')     loadAdminMessages(_adminMessagesPage);
  if (tab === 'transactions') loadAdminTransactions();
}
window.switchAdminTab = switchAdminTab;

async function loadAdminStats() {
  try {
    const data = await dealkartApi.adminStats();
    const c = data.collections || {};
    const l = data.listings    || {};

    const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v ?? '—'; };
    setVal('ak-users',    c.users    ?? 0);
    setVal('ak-listings', c.listings ?? 0);
    setVal('ak-messages', c.messages ?? 0);
    setVal('ak-tx',       c.transactions ?? 0);
    setVal('ak-reviews',  c.reviews ?? 0);
    setVal('ak-convs',    c.conversations ?? 0);
    setVal('ak-active',   l.active ?? 0);
    setVal('ak-sold',     l.sold   ?? 0);

    const tbody = document.getElementById('admin-collections-body');
    if (tbody) {
      const rows = [
        ['users',         c.users         ?? 0],
        ['listings',      c.listings      ?? 0],
        ['conversations', c.conversations ?? 0],
        ['messages',      c.messages      ?? 0],
        ['transactions',  c.transactions  ?? 0],
        ['reviews',       c.reviews       ?? 0],
        ['disputes',      c.disputes      ?? 0],
        ['alerts',        c.alerts        ?? 0],
      ];
      tbody.innerHTML = rows.map(([name, count], i) => `
        <tr>
          <td><code>dealkart.${name}</code></td>
          <td><strong>${count}</strong></td>
          <td><span style="color:${count > 0 ? 'var(--success)' : 'var(--text3)'};">${count > 0 ? '✅ Has data' : '⬜ Empty'}</span></td>
        </tr>`).join('');
    }
  } catch (e) {
    showToast('Could not load admin stats: ' + e.message, 'error');
  }
}

async function loadAdminUsers(page = 1) {
  _adminUsersPage = page;
  const tbody = document.getElementById('admin-users-body');
  const countEl = document.getElementById('admin-users-count');
  if (!tbody) return;
  tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;padding:2rem;color:var(--text3)">Loading...</td></tr>`;
  try {
    const { users, total, totalPages } = await dealkartApi.adminUsers(page);
    if (countEl) countEl.textContent = `${total} users`;
    tbody.innerHTML = users.map((u, i) => `
      <tr>
        <td>${(page - 1) * 20 + i + 1}</td>
        <td><strong>${escapeHtml(u.name)}</strong></td>
        <td>${escapeHtml(u.email || '—')}</td>
        <td>${escapeHtml(u.phone || '—')}</td>
        <td>${escapeHtml(u.city || '—')}</td>
        <td><span style="background:var(--surface);padding:0.15rem 0.5rem;border-radius:100px;font-size:0.78rem">${u.role}</span></td>
        <td>${u.verified ? '<span style="color:var(--success)">✅ Yes</span>' : '<span style="color:var(--text3)">No</span>'}</td>
        <td style="font-size:0.78rem;color:var(--text3)">${new Date(u.createdAt).toLocaleDateString('en-IN')}</td>
      </tr>`).join('') || `<tr><td colspan="8" style="text-align:center;padding:2rem;color:var(--text3)">No users yet.</td></tr>`;
    renderAdminPagination('admin-users-pagination', page, totalPages, 'loadAdminUsers');
  } catch (e) {
    tbody.innerHTML = `<tr><td colspan="8" style="color:var(--danger);text-align:center;padding:1rem">${e.message}</td></tr>`;
  }
}
window.loadAdminUsers = loadAdminUsers;

async function loadAdminListings(page = 1) {
  _adminListingsPage = page;
  const tbody = document.getElementById('admin-listings-body');
  const countEl = document.getElementById('admin-listings-count');
  if (!tbody) return;
  tbody.innerHTML = `<tr><td colspan="10" style="text-align:center;padding:2rem;color:var(--text3)">Loading...</td></tr>`;
  try {
    const { listings, total, totalPages } = await dealkartApi.adminListings(page);
    if (countEl) countEl.textContent = `${total} listings`;
    const statusColor = { active: 'var(--success)', sold: 'var(--warning)', paused: 'var(--text3)', deleted: 'var(--danger)' };
    tbody.innerHTML = listings.map((l, i) => `
      <tr onclick="openItem('${l.id}')" style="cursor:pointer">
        <td>${(page - 1) * 20 + i + 1}</td>
        <td style="max-width:200px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"><strong>${escapeHtml(l.title)}</strong></td>
        <td>${l.category}</td>
        <td>${l.condition}</td>
        <td>₹${Number(l.price).toLocaleString('en-IN')}</td>
        <td>${escapeHtml(l.location || '—')}</td>
        <td><span style="color:${statusColor[l.status]||'var(--text2)'};font-weight:600">${l.status}</span></td>
        <td>${l.views}</td>
        <td style="font-size:0.82rem">${escapeHtml(l.sellerName || '—')}</td>
        <td style="font-size:0.78rem;color:var(--text3)">${new Date(l.createdAt).toLocaleDateString('en-IN')}</td>
      </tr>`).join('') || `<tr><td colspan="10" style="text-align:center;padding:2rem;color:var(--text3)">No listings yet.</td></tr>`;
    renderAdminPagination('admin-listings-pagination', page, totalPages, 'loadAdminListings');
  } catch (e) {
    tbody.innerHTML = `<tr><td colspan="10" style="color:var(--danger);text-align:center;padding:1rem">${e.message}</td></tr>`;
  }
}
window.loadAdminListings = loadAdminListings;

async function loadAdminMessages(page = 1) {
  _adminMessagesPage = page;
  const tbody = document.getElementById('admin-messages-body');
  const countEl = document.getElementById('admin-messages-count');
  if (!tbody) return;
  tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;padding:2rem;color:var(--text3)">Loading...</td></tr>`;
  try {
    const { messages, total, totalPages } = await dealkartApi.adminMessages(page);
    if (countEl) countEl.textContent = `${total} messages`;
    tbody.innerHTML = messages.map((m, i) => `
      <tr>
        <td>${(page - 1) * 30 + i + 1}</td>
        <td style="font-size:0.85rem"><strong>${escapeHtml(m.senderName || '?')}</strong><br><span style="color:var(--text3);font-size:0.75rem">${escapeHtml(m.senderEmail || '')}</span></td>
        <td><span style="background:${m.type==='offer'?'rgba(245,158,11,0.15)':'var(--surface)'};padding:0.15rem 0.5rem;border-radius:100px;font-size:0.78rem">${m.type}</span></td>
        <td style="max-width:250px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escapeHtml(m.body || '')}</td>
        <td style="font-size:0.82rem;color:var(--text2)">${escapeHtml(m.listingTitle || '—')}</td>
        <td style="font-size:0.78rem;color:var(--text3)">${formatTime(m.createdAt)}</td>
      </tr>`).join('') || `<tr><td colspan="6" style="text-align:center;padding:2rem;color:var(--text3)">No messages yet.</td></tr>`;
    renderAdminPagination('admin-messages-pagination', page, totalPages, 'loadAdminMessages');
  } catch (e) {
    tbody.innerHTML = `<tr><td colspan="6" style="color:var(--danger);text-align:center;padding:1rem">${e.message}</td></tr>`;
  }
}
window.loadAdminMessages = loadAdminMessages;

async function loadAdminTransactions() {
  const tbody = document.getElementById('admin-tx-body');
  if (!tbody) return;
  tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;padding:2rem;color:var(--text3)">Loading...</td></tr>`;
  try {
    const { transactions } = await dealkartApi.adminTransactions();
    const statusColor = { pending: 'var(--text3)', escrow: 'var(--warning)', completed: 'var(--success)', refunded: 'var(--primary)', disputed: 'var(--danger)' };
    tbody.innerHTML = transactions.map((t, i) => `
      <tr>
        <td>${i + 1}</td>
        <td style="font-size:0.85rem">${escapeHtml(t.listingTitle || '—')}</td>
        <td>${escapeHtml(t.buyerName  || '—')}</td>
        <td>${escapeHtml(t.sellerName || '—')}</td>
        <td>₹${Number(t.amount).toLocaleString('en-IN')}</td>
        <td><span style="color:${statusColor[t.status]||'var(--text2)'};font-weight:600">${t.status}</span></td>
        <td style="font-size:0.78rem;color:var(--text3)">${new Date(t.createdAt).toLocaleDateString('en-IN')}</td>
      </tr>`).join('') || `<tr><td colspan="7" style="text-align:center;padding:2rem;color:var(--text3)">No transactions yet.</td></tr>`;
  } catch (e) {
    tbody.innerHTML = `<tr><td colspan="7" style="color:var(--danger);text-align:center;padding:1rem">${e.message}</td></tr>`;
  }
}
window.loadAdminTransactions = loadAdminTransactions;

function renderAdminPagination(containerId, page, totalPages, fnName) {
  const el = document.getElementById(containerId);
  if (!el || totalPages <= 1) { if (el) el.innerHTML = ''; return; }
  el.innerHTML = `
    <button onclick="${fnName}(${page - 1})" ${page <= 1 ? 'disabled' : ''}>← Prev</button>
    <span>Page ${page} of ${totalPages}</span>
    <button onclick="${fnName}(${page + 1})" ${page >= totalPages ? 'disabled' : ''}>Next →</button>`;
}
