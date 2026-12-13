// WasteConnect Pune SPA Application Logic
// Designed for Pune households, kabadiwalas, resellers and recyclers

let token = localStorage.getItem("wasteconnect_token") || null;
let currentUser = null;
let categories = [];
let listings = [];
let currentTab = "browse";

// Formatting Helpers for Indian Currency & Metric Weights
function formatMoney(amount) {
  const num = Number(amount) || 0;
  const isNegative = num < 0;
  const absFormatted = Math.abs(num).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
  return isNegative ? `-₹${absFormatted}` : `₹${absFormatted}`;
}

function formatWeight(kg, precision = 3) {
  const num = Number(kg) || 0;
  return `${num.toFixed(precision)} kg`;
}

// API Request Helper
async function api(endpoint, options = {}) {
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {})
  };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  try {
    const res = await fetch(endpoint, {
      ...options,
      headers
    });
    const body = await res.json();
    if (!res.ok) {
      const msg = body.detail?.detail || body.detail || body.message || "Request failed";
      throw new Error(msg);
    }
    return body;
  } catch (err) {
    showToast(err.message || "Network error", "error");
    throw err;
  }
}

// Toast Notifications (Clean SVGs, no emojis)
function showToast(message, type = "success") {
  const toast = document.getElementById("toast");
  const title = document.getElementById("toastTitle");
  const msg = document.getElementById("toastMessage");
  const icon = document.getElementById("toastIcon");

  title.innerText = type === "success" ? "Success" : "Error";
  msg.innerText = message;
  icon.innerHTML = type === "success"
    ? `<svg class="w-4 h-4 text-[#1F5A3D]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M5 13l4 4L19 7"/></svg>`
    : `<svg class="w-4 h-4 text-[#A23B2A]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>`;

  toast.classList.remove("hidden");
  setTimeout(() => {
    toast.classList.add("hidden");
  }, 4000);
}

function hideToast() {
  document.getElementById("toast").classList.add("hidden");
}

// Dropdown toggle
function toggleDropdown(id) {
  const el = document.getElementById(id);
  el.classList.toggle("hidden");
}

// Close dropdown on outside click
window.addEventListener("click", (e) => {
  if (!e.target.closest("#quickLoginBtn") && !e.target.closest("#quickLoginDropdown")) {
    document.getElementById("quickLoginDropdown")?.classList.add("hidden");
  }
  if (!e.target.closest("#notifBellBtn") && !e.target.closest("#notifDropdown")) {
    document.getElementById("notifDropdown")?.classList.add("hidden");
  }
});

// Modal helpers
function openModal(id) {
  document.getElementById(id).classList.remove("hidden");
}

function closeModal(id) {
  document.getElementById(id).classList.add("hidden");
}

// Navigation Tab Switcher (Desktop tabs & Mobile bottom nav)
function switchTab(tab) {
  currentTab = tab;
  const sections = [
    "browse",
    "create",
    "myListings",
    "requirements",
    "myOrders",
    "rateCard",
    "admin"
  ];
  sections.forEach((s) => {
    const secEl = document.getElementById(`section-${s}`);
    const tabEl = document.getElementById(`tab-${s}`);
    const mobEl = document.getElementById(`mob-${s}`);

    if (s === tab) {
      secEl?.classList.remove("hidden");
      tabEl?.classList.add("active");
      mobEl?.classList.add("active");
    } else {
      secEl?.classList.add("hidden");
      tabEl?.classList.remove("active");
      mobEl?.classList.remove("active");
    }
  });

  // Scroll to top of content area on tab switch for smooth feel
  window.scrollTo({ top: 0, behavior: "smooth" });

  if (tab === "browse") loadListings();
  if (tab === "create") {
    if (currentUser) {
      document.getElementById("postArea").value = currentUser.area || "";
      document.getElementById("postPincode").value = currentUser.pincode || "";
    }
    updateCreateVerificationBanner();
  }
  if (tab === "myListings") loadMyListingsAndOffers();
  if (tab === "requirements") loadRequirements();
  if (tab === "myOrders") loadOrders();
  if (tab === "rateCard") loadRateCardAndImpact();
  if (tab === "admin") loadAdminDashboard();
}

function renderVerifiedBadge(userObj) {
  if (!userObj || userObj.verification_status !== "verified") return "";
  return `<span class="status-chip" style="background-color:#EBF3EE;border-color:#1F5A3D;color:#1F5A3D;" title="Verified Account"><svg class="w-3 h-3 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M5 13l4 4L19 7"/></svg>Verified</span>`;
}

function updateCreateVerificationBanner() {
  const banner = document.getElementById("createVerificationBanner");
  const msgEl = document.getElementById("createVerificationMsg");
  if (!banner) return;
  if (
    currentUser &&
    currentUser.role !== "individual" &&
    currentUser.verification_status !== "verified"
  ) {
    if (msgEl) {
      msgEl.innerText =
        currentUser.verification_status === "pending"
          ? "Your verification request is currently pending admin review. You can post once approved."
          : currentUser.verification_status === "rejected"
          ? `Your verification was rejected (${currentUser.verification_rejection_reason || "No reason provided"}). Resubmit under My Listings & Offers.`
          : "Resellers, businesses, aggregators, recyclers, and processors must verify their account before creating listings or offers.";
    }
    banner.classList.remove("hidden");
  } else {
    banner.classList.add("hidden");
  }
}

// Initialize Application
async function initApp() {
  await loadCategories();
  if (token) {
    try {
      const res = await api("/me");
      currentUser = res.data;
      updateAuthUI();
    } catch {
      logout();
    }
  } else {
    updateAuthUI();
  }
  loadListings();
  loadQuickRateStrip();
}

// Load Categories
async function loadCategories() {
  try {
    const res = await api("/categories");
    categories = res.data;

    // Populate filter dropdown
    const filterCat = document.getElementById("filterCategory");
    if (filterCat) {
      filterCat.innerHTML = '<option value="">All Categories</option>';
      categories.forEach((c) => {
        filterCat.innerHTML += `<option value="${c.code}">${c.name} (${c.stream.toUpperCase()})</option>`;
      });
    }

    // Populate create listing dropdown
    const postCat = document.getElementById("postCategory");
    if (postCat) {
      postCat.innerHTML = "";
      categories.forEach((c) => {
        postCat.innerHTML += `<option value="${c.id}">${c.name} (${c.unit}) - ${c.stream.toUpperCase()}</option>`;
      });
    }

    // Populate post requirement dropdown
    const reqCat = document.getElementById("reqCategory");
    if (reqCat) {
      reqCat.innerHTML = "";
      categories.forEach((c) => {
        reqCat.innerHTML += `<option value="${c.id}">${c.name} (${c.stream.toUpperCase()})</option>`;
      });
    }
  } catch (err) {
    console.error("Failed to load categories:", err);
  }
}

// Update Header User UI
function updateAuthUI() {
  const container = document.getElementById("authContainer");
  const adminTab = document.getElementById("tab-admin");
  const mobAdminTab = document.getElementById("mob-admin");
  const isAdmin = Boolean(currentUser && currentUser.is_platform_admin);

  if (adminTab) adminTab.classList.toggle("hidden", !isAdmin);
  if (mobAdminTab) mobAdminTab.classList.toggle("hidden", !isAdmin);

  if (!isAdmin && currentTab === "admin") {
    switchTab("browse");
  }

  if (currentUser) {
    const roleDotColor = {
      individual: "grey",
      reseller: "blue",
      processor: "marigold",
      business: "marigold",
      aggregator: "green",
      recycler: "green"
    };
    const dotColor = roleDotColor[currentUser.role] || "grey";

    container.innerHTML = `
      <div class="flex items-center space-x-2">
        <div class="text-right hidden sm:block">
          <div class="text-xs font-semibold text-[#1F2421]">${currentUser.name}</div>
          <div class="text-[11px] text-[#5C645E]">${currentUser.area}</div>
        </div>
        <span class="status-chip" title="User Role">
          <span class="status-dot ${dotColor}"></span>
          <span class="capitalize">${currentUser.role}</span>
        </span>
        ${isAdmin ? '<span class="status-chip" style="background-color:#FBF4E6;border-color:#E8BF68;"><span class="status-dot marigold"></span>Admin</span>' : renderVerifiedBadge(currentUser)}
        <button onclick="logout()" title="Logout" class="h-8 w-8 rounded border border-[#D8D1C2] text-[#5C645E] hover:text-[#A23B2A] hover:border-[#A23B2A] flex items-center justify-center transition bg-white" aria-label="Log out">
          <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"/></svg>
        </button>
      </div>
    `;

    // Pre-fill location
    const pArea = document.getElementById("postArea");
    if (pArea) pArea.value = currentUser.area || "";
    const pPin = document.getElementById("postPincode");
    if (pPin) pPin.value = currentUser.pincode || "";
    const rPin = document.getElementById("reqPincode");
    if (rPin) rPin.value = currentUser.pincode || "";

    loadNotifications();
    updateNavBadges();
    updateCreateVerificationBanner();
  } else {
    container.innerHTML = `
      <button onclick="openModal('loginModal')" class="h-9 px-3 py-1 text-xs font-medium text-[#1F2421] hover:bg-[#FAF7F0] border border-transparent rounded transition">Log In</button>
      <button onclick="openModal('registerModal')" class="h-9 px-3 py-1 text-xs font-semibold bg-[#1F5A3D] text-white rounded hover:bg-[#17452E] transition">Sign Up</button>
    `;
    const notifBadge = document.getElementById("notifBadge");
    if (notifBadge) notifBadge.classList.add("hidden");
    const offersBadge = document.getElementById("offersBadge");
    if (offersBadge) offersBadge.classList.add("hidden");
    const ordersBadge = document.getElementById("ordersBadge");
    if (ordersBadge) ordersBadge.classList.add("hidden");
    updateCreateVerificationBanner();
  }
}

function syncOffersBadge(receivedOffers) {
  const badge = document.getElementById("offersBadge");
  if (!badge) return;
  const pendingCount = (receivedOffers || []).filter((o) => o.status === "pending").length;
  if (pendingCount > 0) {
    badge.innerText = pendingCount;
    badge.classList.remove("hidden");
  } else {
    badge.classList.add("hidden");
  }
}

function syncOrdersBadge(orders) {
  const badge = document.getElementById("ordersBadge");
  if (!badge) return;
  const activeCount = (orders || []).filter(
    (o) => o.status !== "completed" && o.status !== "cancelled"
  ).length;
  if (activeCount > 0) {
    badge.innerText = activeCount;
    badge.classList.remove("hidden");
  } else {
    badge.classList.add("hidden");
  }
}

async function updateNavBadges() {
  if (!token || !currentUser) return;
  try {
    const [recRes, ordRes] = await Promise.all([
      api("/offers/received"),
      api("/orders")
    ]);
    syncOffersBadge(recRes.data);
    syncOrdersBadge(ordRes.data);
  } catch (err) {
    console.error("Failed to update navigation badges:", err);
  }
}

// Authentication Handlers
async function handleLogin(e) {
  e.preventDefault();
  const email = document.getElementById("loginEmail").value;
  const password = document.getElementById("loginPassword").value;

  try {
    const res = await api("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password })
    });
    token = res.data.access_token;
    localStorage.setItem("wasteconnect_token", token);
    currentUser = res.data.user;
    updateAuthUI();
    closeModal("loginModal");
    showToast(`Signed in as ${currentUser.name}`);
    switchTab("browse");
  } catch (err) {
    // Handled in api()
  }
}

async function demoLogin(email) {
  try {
    const res = await api("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password: "Password123!" })
    });
    token = res.data.access_token;
    localStorage.setItem("wasteconnect_token", token);
    currentUser = res.data.user;
    updateAuthUI();
    document.getElementById("quickLoginDropdown")?.classList.add("hidden");
    showToast(`Switched account to ${currentUser.name} (${currentUser.role})`);
    if (currentTab === "myListings") loadMyListingsAndOffers();
    else if (currentTab === "myOrders") loadOrders();
    else if (currentTab === "requirements") loadRequirements();
    else if (currentTab === "admin") loadAdminDashboard();
    else loadListings();
  } catch (err) {
    // Handled
  }
}

async function handleRegister(e) {
  e.preventDefault();
  const payload = {
    name: document.getElementById("regName").value,
    email: document.getElementById("regEmail").value,
    phone: document.getElementById("regPhone").value,
    role: document.getElementById("regRole").value,
    password: document.getElementById("regPassword").value,
    area: document.getElementById("regArea").value,
    pincode: document.getElementById("regPincode").value,
  };

  try {
    const res = await api("/auth/register", {
      method: "POST",
      body: JSON.stringify(payload)
    });
    token = res.data.access_token;
    localStorage.setItem("wasteconnect_token", token);
    currentUser = res.data.user;
    updateAuthUI();
    closeModal("registerModal");
    showToast(`Account registered successfully! Welcome, ${currentUser.name}`);
    switchTab("browse");
  } catch (err) {
    // Handled
  }
}

function logout() {
  token = null;
  currentUser = null;
  localStorage.removeItem("wasteconnect_token");
  updateAuthUI();
  showToast("Logged out successfully");
  switchTab("browse");
}

// Load Marketplace Listings
async function loadListings() {
  const cat = document.getElementById("filterCategory")?.value;
  const pin = document.getElementById("filterPincode")?.value;
  const minQty = document.getElementById("filterMinQty")?.value;
  const stream = document.getElementById("filterStream")?.value;

  const params = new URLSearchParams();
  if (cat) params.append("category", cat);
  if (pin) params.append("pincode", pin);
  if (minQty && Number(minQty) > 0) params.append("min_quantity", minQty);
  if (stream) params.append("stream", stream);

  try {
    const res = await api(`/listings?${params.toString()}`);
    listings = res.data;
    const countEl = document.getElementById("listingCount");
    if (countEl) countEl.innerText = listings.length;
    renderListings();
  } catch (err) {
    console.error(err);
  }
}

function resetFilters() {
  const fCat = document.getElementById("filterCategory");
  const fPin = document.getElementById("filterPincode");
  const fQty = document.getElementById("filterMinQty");
  const fStream = document.getElementById("filterStream");

  if (fCat) fCat.value = "";
  if (fPin) fPin.value = "";
  if (fQty) fQty.value = "";
  if (fStream) fStream.value = "";

  loadListings();
}

// Render Listings in Ledger Format
function renderListings() {
  const grid = document.getElementById("listingsGrid");
  if (!grid) return;

  if (!listings.length) {
    grid.innerHTML = `
      <div class="empty-state space-y-2">
        <p class="font-serif font-bold text-sm text-[#1F2421]">No listings match your filter</p>
        <p class="text-xs text-[#5C645E]">Try resetting the category, stream, or Pune locality to see available lots.</p>
        <button onclick="resetFilters()" class="btn-secondary text-xs mt-2">Reset Filters</button>
      </div>
    `;
    return;
  }

  grid.innerHTML = listings.map((l) => {
    const isOwner = currentUser && l.seller_id === currentUser.id;
    const estTotal = Number(l.quantity_kg) * Number(l.price_per_kg);
    const dateStr = new Date(l.created_at).toLocaleDateString("en-IN", { month: "short", day: "numeric" });
    const isWet = l.category?.stream === "wet";
    const isExpired = l.is_expired;
    const matchesCount = l.matches_count || 0;

    let priceDisplay = `${formatMoney(l.price_per_kg)}/kg`;
    if (Number(l.price_per_kg) < 0) {
      priceDisplay = `${formatMoney(l.price_per_kg)}/kg (Disposal Fee)`;
    } else if (Number(l.price_per_kg) === 0) {
      priceDisplay = `₹0.00/kg (Free Disposal)`;
    }

    return `
      <div class="paper-card space-y-3 hover:border-[#B8B0A0] transition ${isExpired ? 'opacity-70 bg-[#FAF7F0]' : ''}">
        <!-- Top Row: Category, Matches, Expiry, Date -->
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[#D8D1C2] pb-2">
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="status-chip">
              <span class="status-dot ${isWet ? 'marigold' : 'green'}"></span>
              ${l.category.name} (${l.category.stream.toUpperCase()})
            </span>
            ${matchesCount > 0 ? `
              <span class="status-chip">
                <span class="status-dot marigold"></span>
                ${matchesCount} Match${matchesCount > 1 ? 'es' : ''}
              </span>
            ` : ''}
            ${isExpired ? `
              <span class="status-chip">
                <span class="status-dot red"></span>
                Expired
              </span>
            ` : `
              <span class="status-chip">
                <span class="status-dot green"></span>
                Open
              </span>
            `}
          </div>
          <span class="text-[11px] text-[#7E8780] font-mono">${dateStr}</span>
        </div>

        <!-- Title & Human Wet Waste Note -->
        <div>
          <h3 class="font-serif font-bold text-base text-[#1F2421]">
            <button type="button" onclick="openListingDetailModal('${l.id}')" class="text-left hover:text-[#1F5A3D] hover:underline focus:outline-none">
              ${l.title}
            </button>
          </h3>
          ${isWet ? `
            <div class="mt-2 py-1.5 px-2.5 bg-[#FAF7F0] border border-[#D99A1E]/40 rounded text-[11px] text-[#1F2421] flex items-center space-x-1.5">
              <span class="status-dot marigold"></span>
              <span>Wet waste is handled by authorised processors only.</span>
            </div>
          ` : ''}
        </div>

        <!-- Ledger Specs Grid -->
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-[#FAF7F0] border border-[#D8D1C2] rounded p-2.5 text-xs">
          <div>
            <span class="text-[10px] uppercase font-mono text-[#5C645E] block">Lot Quantity</span>
            <span class="font-mono font-bold text-sm text-[#1F2421] tabular">${formatWeight(l.quantity_kg, 2)}</span>
          </div>
          <div>
            <span class="text-[10px] uppercase font-mono text-[#5C645E] block">Asking Rate</span>
            <span class="font-mono font-bold text-sm text-[#1F5A3D] tabular">${priceDisplay}</span>
          </div>
          <div>
            <span class="text-[10px] uppercase font-mono text-[#5C645E] block">Est. Contract Total</span>
            <span class="font-mono font-bold text-sm text-[#1F2421] tabular">${formatMoney(estTotal)}</span>
          </div>
          <div>
            <span class="text-[10px] uppercase font-mono text-[#5C645E] block">Terms</span>
            <span class="text-xs font-medium text-[#1F2421]">${l.is_negotiable ? 'Rate Negotiable' : 'Fixed Rate'}</span>
          </div>
        </div>

        <!-- Location & Seller Info + Action Row -->
        <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div class="text-xs text-[#5C645E] flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>Area: <strong class="text-[#1F2421]">${l.area} (${l.pincode})</strong></span>
            <span class="inline-flex items-center gap-1.5">Seller: <strong class="text-[#1F2421]">${l.seller.name}</strong> (<span class="capitalize">${l.seller.role}</span>) ${renderVerifiedBadge(l.seller)}</span>
          </div>

          <div class="flex items-center space-x-2">
            ${
              isOwner
                ? `<span class="status-chip"><span class="status-dot grey"></span>Your listing</span>`
                : isExpired
                ? `<span class="status-chip"><span class="status-dot red"></span>Expired</span>`
                : ''
            }
            <button onclick="openListingDetailModal('${l.id}')" class="btn-secondary text-xs py-1.5 px-3">View details</button>
          </div>
        </div>
      </div>
    `;
  }).join("");
}

let activeDetailListing = null;

// Listing Detail Modal (GET /listings/{id})
async function openListingDetailModal(listingId) {
  const container = document.getElementById("listingDetailContent");
  if (!container) return;
  container.innerHTML = `<div class="p-4 text-center text-[#7E8780] font-mono">Loading lot details...</div>`;
  openModal("listingDetailModal");

  try {
    const res = await api(`/listings/${listingId}`);
    const l = res.data;
    activeDetailListing = l;

    const isOwner = currentUser && l.seller_id === currentUser.id;
    const isWet = l.category?.stream === "wet";
    const isExpired = l.is_expired || l.status !== "open";
    const estTotal = Number(l.quantity_kg) * Number(l.price_per_kg);
    const createdStr = new Date(l.created_at).toLocaleString("en-IN", {
      dateStyle: "medium",
      timeStyle: "short"
    });
    const expiresStr = l.expires_at
      ? new Date(l.expires_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })
      : null;

    let priceDisplay = `${formatMoney(l.price_per_kg)}/kg`;
    if (Number(l.price_per_kg) < 0) {
      priceDisplay = `${formatMoney(l.price_per_kg)}/kg (Disposal Fee)`;
    } else if (Number(l.price_per_kg) === 0) {
      priceDisplay = `₹0.00/kg (Free Disposal)`;
    }

    container.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex flex-wrap items-center gap-1.5">
          <span class="status-chip">
            <span class="status-dot ${isWet ? 'marigold' : 'green'}"></span>
            ${l.category.name} (${l.category.stream.toUpperCase()})
          </span>
          <span class="status-chip">
            <span class="status-dot ${l.is_expired ? 'red' : l.status === 'open' ? 'green' : 'grey'}"></span>
            ${l.is_expired ? 'Expired' : l.status}
          </span>
          ${(l.matches_count || 0) > 0 ? `
            <span class="status-chip"><span class="status-dot marigold"></span>${l.matches_count} Match${l.matches_count > 1 ? 'es' : ''}</span>
          ` : ''}
        </div>
        <span class="text-[11px] font-mono text-[#7E8780]">Posted ${createdStr}</span>
      </div>

      <div>
        <h4 class="font-serif font-bold text-lg text-[#1F2421]">${l.title}</h4>
        ${isWet ? `
          <div class="mt-2 py-1.5 px-2.5 bg-[#FBF4E6] border border-[#E8BF68] rounded text-[11px] text-[#1F2421] flex items-center space-x-1.5">
            <span class="status-dot marigold"></span>
            <span>Wet waste is handled by authorised processors only.</span>
          </div>
        ` : ''}
      </div>

      <div class="grid grid-cols-2 gap-2.5 bg-[#FAF7F0] border border-[#D8D1C2] rounded p-3">
        <div>
          <span class="text-[10px] uppercase font-mono text-[#5C645E] block">Quantity</span>
          <span class="font-mono font-bold text-sm text-[#1F2421] tabular">${formatWeight(l.quantity_kg, 3)}</span>
        </div>
        <div>
          <span class="text-[10px] uppercase font-mono text-[#5C645E] block">Asking Rate</span>
          <span class="font-mono font-bold text-sm text-[#1F5A3D] tabular">${priceDisplay}</span>
        </div>
        <div>
          <span class="text-[10px] uppercase font-mono text-[#5C645E] block">Est. Contract Total</span>
          <span class="font-mono font-bold text-sm text-[#1F2421] tabular">${formatMoney(estTotal)}</span>
        </div>
        <div>
          <span class="text-[10px] uppercase font-mono text-[#5C645E] block">Terms</span>
          <span class="font-medium text-[#1F2421]">${l.is_negotiable ? 'Negotiable' : 'Fixed Rate'}</span>
        </div>
      </div>

      <div class="border border-[#D8D1C2] rounded p-3 space-y-1 bg-white">
        <div class="font-mono text-[10px] uppercase text-[#5C645E]">Seller & Pickup Locality</div>
        <div class="text-xs text-[#1F2421] flex flex-wrap items-center gap-1.5">
          <strong>${l.seller.name}</strong> (<span class="capitalize">${l.seller.role}</span>) ${renderVerifiedBadge(l.seller)} &bull; Phone: <span class="font-mono">${l.seller.phone}</span>
        </div>
        <div class="text-xs text-[#5C645E]">Area: <strong class="text-[#1F2421]">${l.area}</strong> &bull; Pincode: <strong class="font-mono text-[#1F2421]">${l.pincode}</strong></div>
        ${expiresStr ? `<div class="text-[11px] font-mono text-[#5C645E]">Expires: ${expiresStr}</div>` : ''}
      </div>

      <div class="flex items-center justify-end space-x-2 pt-2 border-t border-[#D8D1C2]">
        <button type="button" onclick="closeModal('listingDetailModal')" class="btn-secondary text-xs">Close</button>
        ${
          isOwner
            ? `<span class="status-chip"><span class="status-dot grey"></span>Your listing</span>`
            : isExpired
            ? `<button disabled class="btn-secondary text-xs opacity-60 cursor-not-allowed">Unavailable / Expired</button>`
            : `<button type="button" onclick="closeModal('listingDetailModal'); openOfferModal('${l.id}')" class="btn-primary text-xs">Make an offer</button>`
        }
      </div>
    `;
  } catch (err) {
    container.innerHTML = `<div class="p-4 text-center text-[#A23B2A] text-xs">Could not load listing details.</div>`;
  }
}

// Make Offer Modal Flow
function openOfferModal(listingId) {
  if (!currentUser) {
    showToast("Please log in or select a demo account to make an offer", "error");
    openModal("loginModal");
    return;
  }

  const listing =
    (activeDetailListing && activeDetailListing.id === listingId ? activeDetailListing : null) ||
    listings.find((x) => x.id === listingId);
  if (!listing) return;

  if (listing.seller_id === currentUser.id) {
    showToast("You cannot make an offer on your own listing", "error");
    return;
  }

  document.getElementById("offerListingId").value = listing.id;
  document.getElementById("offerQuantity").value = Number(listing.quantity_kg);
  document.getElementById("offerPrice").value = Number(listing.price_per_kg);

  const summary = document.getElementById("offerModalListingSummary");
  summary.innerHTML = `
    <div class="font-serif font-bold text-[#1F2421]">${listing.title}</div>
    <div class="text-[#5C645E]">${listing.category.name} &bull; Asking: <strong class="text-[#1F5A3D] font-mono">${formatMoney(listing.price_per_kg)}/kg</strong> for ${formatWeight(listing.quantity_kg, 2)}</div>
    <div class="text-[11px] text-[#7E8780]">Seller: ${listing.seller.name} (${listing.area}, ${listing.pincode})</div>
  `;

  updateOfferTotal();
  openModal("offerModal");
}

function updateOfferTotal() {
  const qty = Number(document.getElementById("offerQuantity").value) || 0;
  const price = Number(document.getElementById("offerPrice").value) || 0;
  const total = qty * price;
  const valEl = document.getElementById("offerTotalValue");
  if (valEl) valEl.innerText = formatMoney(total);
}

document.getElementById("offerQuantity")?.addEventListener("input", updateOfferTotal);
document.getElementById("offerPrice")?.addEventListener("input", updateOfferTotal);

async function handleMakeOffer(e) {
  e.preventDefault();
  const listingId = document.getElementById("offerListingId").value;
  const quantity_kg = document.getElementById("offerQuantity").value;
  const price_per_kg = document.getElementById("offerPrice").value;

  try {
    await api(`/listings/${listingId}/offers`, {
      method: "POST",
      body: JSON.stringify({ quantity_kg, price_per_kg })
    });
    closeModal("offerModal");
    showToast("Offer submitted. You can track status under 'My Listings & Offers'.");
    switchTab("myListings");
  } catch (err) {
    // Handled in api()
  }
}

// Create Listing Flow
async function handleCreateListing(e) {
  e.preventDefault();
  if (!currentUser) {
    showToast("Please log in first", "error");
    openModal("loginModal");
    return;
  }

  const payload = {
    title: document.getElementById("postTitle").value,
    category_id: document.getElementById("postCategory").value,
    quantity_kg: document.getElementById("postQuantity").value,
    price_per_kg: document.getElementById("postPrice").value,
    is_negotiable: document.getElementById("postNegotiable").checked,
    area: document.getElementById("postArea").value,
    pincode: document.getElementById("postPincode").value,
  };

  try {
    await api("/listings", {
      method: "POST",
      body: JSON.stringify(payload)
    });
    showToast("Listing published to Pune scrap marketplace.");
    document.getElementById("createListingForm").reset();
    switchTab("myListings");
  } catch (err) {
    // Handled
  }
}

// Cancel Listing Flow
async function cancelListing(id) {
  if (!confirm("Are you sure you want to cancel this listing?")) return;
  try {
    await api(`/listings/${id}/cancel`, { method: "POST" });
    showToast("Listing cancelled");
    loadMyListingsAndOffers();
  } catch (err) {
    // Handled
  }
}

// Render Trader Verification Panel inside My Listings & Offers
function renderVerificationPanel() {
  const panel = document.getElementById("verificationPanel");
  if (!panel) return;
  if (!currentUser || currentUser.role === "individual") {
    panel.classList.add("hidden");
    panel.innerHTML = "";
    return;
  }

  panel.classList.remove("hidden");
  const st = currentUser.verification_status;
  const dotColor = st === "verified" ? "green" : st === "pending" ? "marigold" : st === "rejected" ? "red" : "grey";

  if (st === "verified") {
    panel.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div class="space-y-0.5">
          <div class="font-serif font-bold text-sm text-[#1F2421]">Trader Account Verification</div>
          <div class="text-[#5C645E]">Business: <strong class="text-[#1F2421]">${currentUser.verification_business_name || currentUser.name}</strong> &bull; ID: <span class="font-mono">${currentUser.verification_id_number || "Verified"}</span></div>
        </div>
        ${renderVerifiedBadge(currentUser)}
      </div>
    `;
    return;
  }

  if (st === "pending") {
    panel.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div class="space-y-0.5">
          <div class="font-serif font-bold text-sm text-[#1F2421]">Trader Account Verification</div>
          <div class="text-[#5C645E]">Submitted: <strong class="text-[#1F2421]">${currentUser.verification_business_name || ""}</strong> (<span class="font-mono">${currentUser.verification_id_number || ""}</span>). Awaiting platform admin review.</div>
        </div>
        <span class="status-chip"><span class="status-dot marigold"></span>Pending Review</span>
      </div>
    `;
    return;
  }

  panel.innerHTML = `
    <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[#D8D1C2] pb-2">
      <div>
        <div class="font-serif font-bold text-sm text-[#1F2421]">Account Verification Required (${currentUser.role})</div>
        <p class="text-xs text-[#5C645E]">Submit your business name and registration/ID number to unlock posting listings and making offers.</p>
      </div>
      <span class="status-chip"><span class="status-dot ${dotColor}"></span><span class="uppercase">${st}</span></span>
    </div>
    ${st === "rejected" && currentUser.verification_rejection_reason ? `
      <div class="p-2.5 rounded border border-[#A23B2A] bg-[#FBEBE8] text-xs text-[#A23B2A]">
        <strong>Previous Request Rejected:</strong> ${currentUser.verification_rejection_reason}
      </div>
    ` : ''}
    <form id="verificationSubmitForm" onsubmit="handleVerificationSubmit(event)" class="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end text-xs">
      <div>
        <label for="verifyBusinessName">Registered Business Name *</label>
        <input type="text" id="verifyBusinessName" required value="${currentUser.verification_business_name || ''}" placeholder="e.g. Kothrud Scrap & Metals">
      </div>
      <div>
        <label for="verifyIdNumber">Udyam / GST / License ID *</label>
        <input type="text" id="verifyIdNumber" required value="${currentUser.verification_id_number || ''}" placeholder="e.g. UDYAM-MH-26-0041921">
      </div>
      <div>
        <button type="submit" class="btn-primary w-full text-xs">Submit for Verification</button>
      </div>
    </form>
  `;
}

async function handleVerificationSubmit(e) {
  e.preventDefault();
  const business_name = document.getElementById("verifyBusinessName").value;
  const id_number = document.getElementById("verifyIdNumber").value;
  try {
    const res = await api("/verification/request", {
      method: "POST",
      body: JSON.stringify({ business_name, id_number })
    });
    currentUser = res.data;
    showToast("Verification request submitted for admin review.");
    updateAuthUI();
    renderVerificationPanel();
  } catch {
    // Handled in api()
  }
}

// My Listings & Offers
async function loadMyListingsAndOffers() {
  renderVerificationPanel();
  if (!currentUser) {
    document.getElementById("myListingsContainer").innerHTML = `
      <div class="empty-state">
        Please log in to see your listings and incoming offers.
      </div>
    `;
    return;
  }

  try {
    const [mineRes, receivedRes, sentRes] = await Promise.all([
      api("/listings/mine"),
      api("/offers/received"),
      api("/offers/sent")
    ]);

    const myListings = mineRes.data;
    const receivedOffers = receivedRes.data;
    const sentOffers = sentRes.data;

    document.getElementById("myListingsCount").innerText = myListings.length;
    document.getElementById("receivedOffersCount").innerText = receivedOffers.length;
    document.getElementById("sentOffersCount").innerText = sentOffers.length;
    syncOffersBadge(receivedOffers);

    // 1. Render my listings
    const lContainer = document.getElementById("myListingsContainer");
    if (!myListings.length) {
      lContainer.innerHTML = `
        <div class="empty-state space-y-2">
          <p class="font-serif font-bold text-sm text-[#1F2421]">No listings posted yet</p>
          <p class="text-xs text-[#5C645E]">Post your scrap lot to start receiving buyer offers from Pune resellers and recyclers.</p>
          <button onclick="switchTab('create')" class="btn-primary text-xs mt-1">Post a listing</button>
        </div>
      `;
    } else {
      lContainer.innerHTML = myListings.map((l) => {
        const dotColor = l.status === "open" ? "green" : l.status === "sold" ? "blue" : "grey";
        return `
          <div class="paper-card space-y-2">
            <div class="flex items-center justify-between">
              <span class="font-serif font-bold text-sm text-[#1F2421]">${l.title}</span>
              <span class="status-chip">
                <span class="status-dot ${dotColor}"></span>
                <span class="uppercase">${l.status}</span>
              </span>
            </div>
            <div class="flex flex-wrap items-center justify-between text-xs text-[#5C645E] bg-[#FAF7F0] p-2.5 rounded border border-[#D8D1C2]">
              <span>Category: <strong class="text-[#1F2421]">${l.category.name}</strong></span>
              <span>Quantity: <strong class="text-[#1F2421] font-mono tabular">${formatWeight(l.quantity_kg, 2)}</strong></span>
              <span>Asking Rate: <strong class="text-[#1F5A3D] font-mono tabular">${formatMoney(l.price_per_kg)}/kg</strong></span>
              <span>Location: <strong class="text-[#1F2421]">${l.area} (${l.pincode})</strong></span>
            </div>
            ${l.status === 'open' ? `
              <div class="flex justify-end pt-1">
                <button onclick="cancelListing('${l.id}')" class="btn-danger text-xs py-1">
                  Cancel listing
                </button>
              </div>
            ` : ''}
          </div>
        `;
      }).join("");
    }

    // 2. Render received offers
    const recContainer = document.getElementById("receivedOffersContainer");
    if (!receivedOffers.length) {
      recContainer.innerHTML = `
        <div class="empty-state">
          No offers yet. Share your listing or lower the price.
        </div>
      `;
    } else {
      recContainer.innerHTML = receivedOffers.map((o) => {
        const isPending = o.status === "pending";
        const dotColor = o.status === "accepted" ? "green" : o.status === "pending" ? "marigold" : "red";
        const total = Number(o.quantity_kg) * Number(o.price_per_kg);

        return `
          <div class="paper-card space-y-2.5">
            <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[#D8D1C2] pb-1.5">
              <div class="flex items-center space-x-2">
                <span class="status-chip">
                  <span class="status-dot ${dotColor}"></span>
                  <span class="uppercase">${o.status}</span>
                </span>
                <span class="font-serif font-bold text-sm text-[#1F2421]">Offer for: ${o.listing.title}</span>
              </div>
              <span class="text-xs text-[#5C645E] flex items-center gap-1.5 flex-wrap">Buyer: <strong class="text-[#1F2421]">${o.buyer.name}</strong> (${o.buyer.role} &bull; ${o.buyer.phone}) ${renderVerifiedBadge(o.buyer)}</span>
            </div>

            <div class="bg-[#FAF7F0] p-2.5 rounded border border-[#D8D1C2] flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                Offered: <strong class="font-mono tabular text-[#1F2421]">${formatWeight(o.quantity_kg, 2)}</strong> at <strong class="font-mono tabular text-[#1F5A3D]">${formatMoney(o.price_per_kg)}/kg</strong>
              </div>
              <div>
                Total Contract Value: <strong class="font-mono tabular text-[#1F2421] text-sm">${formatMoney(total)}</strong>
              </div>
            </div>

            <div class="flex items-center justify-end space-x-2 pt-1">
              ${isPending ? `
                <button onclick="rejectOffer('${o.id}')" class="btn-danger text-xs py-1">
                  Reject
                </button>
                <button onclick="acceptOffer('${o.id}')" class="btn-primary text-xs py-1 px-3">
                  Accept & create order
                </button>
              ` : `
                <span class="text-xs text-[#5C645E]">
                  ${o.status === 'accepted' ? '<span class="status-chip"><span class="status-dot green"></span>Order created</span>' : 'Closed'}
                </span>
              `}
            </div>
          </div>
        `;
      }).join("");
    }

    // 3. Render sent offers
    const sentContainer = document.getElementById("sentOffersContainer");
    if (!sentOffers.length) {
      sentContainer.innerHTML = `
        <div class="empty-state">
          You haven't made any offers yet. Browse listings to find recyclable lots.
        </div>
      `;
    } else {
      sentContainer.innerHTML = sentOffers.map((o) => {
        const total = Number(o.quantity_kg) * Number(o.price_per_kg);
        const dotColor = o.status === "accepted" ? "green" : o.status === "pending" ? "marigold" : "grey";

        return `
          <div class="paper-card flex flex-wrap items-center justify-between gap-3 text-xs">
            <div>
              <div class="font-serif font-bold text-sm text-[#1F2421]">${o.listing.title}</div>
              <div class="text-[#5C645E] mt-0.5 flex flex-wrap items-center gap-1.5">
                <span>Offered <span class="font-mono tabular font-semibold text-[#1F2421]">${formatWeight(o.quantity_kg, 2)}</span> @ <span class="font-mono tabular font-semibold text-[#1F5A3D]">${formatMoney(o.price_per_kg)}/kg</span> (Total ${formatMoney(total)})</span>
                ${o.listing?.seller ? `<span class="inline-flex items-center gap-1">&bull; Seller: ${o.listing.seller.name} ${renderVerifiedBadge(o.listing.seller)}</span>` : ''}
              </div>
            </div>
            <span class="status-chip">
              <span class="status-dot ${dotColor}"></span>
              <span class="uppercase">${o.status}</span>
            </span>
          </div>
        `;
      }).join("");
    }
  } catch (err) {
    console.error(err);
  }
}

// Accept / Reject Offer
async function acceptOffer(offerId) {
  try {
    await api(`/offers/${offerId}/accept`, { method: "POST" });
    showToast("Offer accepted. Confirmed order created.");
    loadMyListingsAndOffers();
    setTimeout(() => {
      switchTab("myOrders");
    }, 600);
  } catch (err) {
    // Handled
  }
}

async function rejectOffer(offerId) {
  try {
    await api(`/offers/${offerId}/reject`, { method: "POST" });
    showToast("Offer rejected");
    loadMyListingsAndOffers();
  } catch (err) {
    // Handled
  }
}

// Orders Management
async function loadOrders() {
  if (!currentUser) {
    document.getElementById("ordersContainer").innerHTML = `
      <div class="empty-state">
        Please log in to manage your orders.
      </div>
    `;
    return;
  }

  try {
    const res = await api("/orders");
    const orders = res.data;
    const countEl = document.getElementById("ordersCount");
    if (countEl) countEl.innerText = orders.length;
    syncOrdersBadge(orders);

    const container = document.getElementById("ordersContainer");
    if (!orders.length) {
      container.innerHTML = `
        <div class="empty-state space-y-2">
          <p class="font-serif font-bold text-sm text-[#1F2421]">No orders found</p>
          <p class="text-xs text-[#5C645E]">Accept an incoming offer or have a seller accept your offer to start collection and weighing.</p>
        </div>
      `;
      return;
    }

    container.innerHTML = orders.map((o) => {
      const isBuyer = o.buyer_id === currentUser.id;
      const isSeller = o.seller_id === currentUser.id;
      const roleChip = isBuyer
        ? `<span class="status-chip"><span class="status-dot blue"></span>You are Buyer</span>`
        : `<span class="status-chip"><span class="status-dot green"></span>You are Seller</span>`;

      // Status Stepper
      const stages = ["confirmed", "collected", "delivered", "completed"];
      const isCancelled = o.status === "cancelled";
      const currentIdx = stages.indexOf(o.status);

      const stepperHtml = isCancelled ? `
        <div class="p-2.5 bg-[#FAF7F0] border border-[#A23B2A] rounded text-xs text-[#A23B2A] flex items-center space-x-2">
          <span class="status-dot red"></span>
          <span class="font-semibold uppercase">Order Cancelled</span>
        </div>
      ` : `
        <div class="grid grid-cols-4 gap-1.5 py-2 text-center text-xs">
          ${stages.map((st, idx) => {
            const isDone = currentIdx >= idx;
            const isCurrent = currentIdx === idx;
            return `
              <div class="p-2 rounded border ${isCurrent ? 'bg-[#EBF3EE] border-[#1F5A3D]' : isDone ? 'bg-[#FAF7F0] border-[#D8D1C2]' : 'bg-white border-[#E8E4DA] opacity-50'}">
                <div class="font-mono text-[11px] font-bold ${isCurrent ? 'text-[#1F5A3D]' : isDone ? 'text-[#1F2421]' : 'text-[#7E8780]'}">
                  Step ${idx + 1}
                </div>
                <div class="text-[11px] font-medium capitalize mt-0.5 ${isCurrent ? 'text-[#1F5A3D] font-bold' : 'text-[#1F2421]'}">
                  ${st}
                </div>
              </div>
            `;
          }).join("")}
        </div>
      `;

      // Weight Slip & difference calculation + >5% dispute warning
      const colRec = (o.weight_records || []).find((w) => w.stage === "collection");
      const delRec = (o.weight_records || []).find((w) => w.stage === "delivery");
      const hasCol = o.collection_weight_kg !== null;
      const hasDel = o.delivery_weight_kg !== null;
      const hasDiff = o.weight_difference_kg !== null;
      const diffVal = hasDiff ? Number(o.weight_difference_kg).toFixed(3) : null;
      const diffPctStr =
        o.weight_difference_percent !== null && o.weight_difference_percent !== undefined
          ? `${Number(o.weight_difference_percent).toFixed(2)}%`
          : null;

      const totalContract = Number(o.offer.quantity_kg) * Number(o.offer.price_per_kg);

      // Status History Timeline
      const historyItems = o.status_history || [];
      const historyHtml = historyItems.length ? `
        <div class="border border-[#D8D1C2] rounded p-3 bg-[#FAF7F0] space-y-2">
          <div class="font-mono text-[10px] uppercase font-semibold text-[#5C645E] tracking-wider">Order Status Timeline</div>
          <div class="space-y-1.5">
            ${historyItems.map((h) => {
              const ts = new Date(h.created_at).toLocaleString("en-IN", {
                day: "numeric",
                month: "short",
                hour: "2-digit",
                minute: "2-digit"
              });
              const actor = h.changed_by
                ? `${h.changed_by.name} (${h.changed_by.role})`
                : `User ${String(h.changed_by_id).substring(0, 8)}`;
              const label = h.from_status
                ? `${h.from_status.toUpperCase()} &rarr; ${h.to_status.toUpperCase()}`
                : `${h.to_status.toUpperCase()}`;
              const dotClass =
                h.to_status === "completed"
                  ? "green"
                  : h.to_status === "cancelled"
                  ? "red"
                  : h.to_status === "confirmed"
                  ? "marigold"
                  : "blue";
              return `
                <div class="flex flex-wrap items-center justify-between gap-2 text-xs border-l-2 border-[#D8D1C2] pl-2.5 py-0.5">
                  <div class="flex items-center space-x-2">
                    <span class="status-dot ${dotClass}"></span>
                    <span class="font-mono font-semibold text-[#1F2421]">${label}</span>
                    <span class="text-[#5C645E]">by <strong class="text-[#1F2421]">${actor}</strong></span>
                  </div>
                  <span class="font-mono text-[11px] text-[#7E8780] tabular">${ts}</span>
                </div>
              `;
            }).join("")}
          </div>
        </div>
      ` : '';

      const canRecordCol = !isCancelled && o.status === "confirmed" && !hasCol;
      const canRecordDel = !isCancelled && o.status === "collected" && !hasDel;

      return `
        <div class="paper-card space-y-3.5">
          <!-- Top Row: Order ID, Category, Role Chip -->
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[#D8D1C2] pb-2">
            <div class="flex items-center space-x-2">
              <span class="font-serif font-bold text-sm text-[#1F2421]">Order #${o.id.substring(0, 8)}</span>
              ${roleChip}
            </div>
            <div class="text-xs text-[#5C645E]">
              Listing: <strong class="text-[#1F2421]">${o.offer.listing.title}</strong> (${o.offer.listing.category.name})
            </div>
          </div>

          <!-- Stepper -->
          ${stepperHtml}

          <!-- Transaction Summary -->
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-[#FAF7F0] p-3 rounded border border-[#D8D1C2]">
            <div>
              <div>Seller: <strong class="text-[#1F2421]">${o.seller.name}</strong> (${o.seller.area}, ${o.seller.phone})</div>
              <div class="mt-1">Buyer: <strong class="text-[#1F2421]">${o.buyer.name}</strong> (${o.buyer.area}, ${o.buyer.phone})</div>
            </div>
            <div class="sm:text-right">
              <div>Contracted: <strong class="font-mono tabular text-[#1F2421]">${formatWeight(o.offer.quantity_kg, 2)}</strong> @ <strong class="font-mono tabular text-[#1F5A3D]">${formatMoney(o.offer.price_per_kg)}/kg</strong></div>
              <div class="mt-1 font-mono font-bold text-sm text-[#1F2421]">Total Contract Value: ${formatMoney(totalContract)}</div>
            </div>
          </div>

          ${
            isSeller && o.status === "confirmed" ? `
              <div class="p-3 rounded border border-[#E8BF68] bg-[#FBF4E6] flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <span class="font-semibold text-[#1F2421] block">Pickup Verification Code (Share with buyer at pickup)</span>
                  <span class="text-[11px] text-[#5C645E]">Buyer must enter this 4-digit code to mark the order collected.</span>
                </div>
                <span id="seller-otp-${o.id}" class="font-mono font-bold text-lg tracking-widest px-3 py-1 bg-white border border-[#D8D1C2] rounded text-[#1F2421] tabular">----</span>
              </div>
            ` : ''
          }

          <!-- Dharamkanta Weighing Slip Section -->
          <div class="weighing-slip">
            <div class="weighing-slip-header">
              <span>Dharamkanta Scale Weighing Slip</span>
              <span>Slip ID: WS-${o.id.substring(0, 6).toUpperCase()}</span>
            </div>
            <div class="weighing-slip-row">
              <span>1. Collection Weight${colRec?.recorded_by ? ` (by ${colRec.recorded_by.name})` : ''}:</span>
              <span class="font-bold tabular">${hasCol ? formatWeight(o.collection_weight_kg, 3) : '--- PENDING SCALE ENTRY ---'}</span>
            </div>
            <div class="weighing-slip-row">
              <span>2. Delivery Weight${delRec?.recorded_by ? ` (by ${delRec.recorded_by.name})` : ''}:</span>
              <span class="font-bold tabular">${hasDel ? formatWeight(o.delivery_weight_kg, 3) : '--- PENDING SCALE ENTRY ---'}</span>
            </div>
            ${hasDiff ? `
              <div class="weighing-slip-row divider">
                <span class="font-bold">Stage Weight Difference:</span>
                <span class="font-bold tabular ${o.disputed ? 'text-[#A23B2A]' : Number(diffVal) > 0 ? 'text-[#D99A1E]' : ''}">
                  ${diffVal} kg${diffPctStr ? ` (${diffPctStr})` : ''} ${Number(diffVal) > 0 ? '(Variance)' : ''}
                </span>
              </div>
            ` : ''}
            ${o.disputed ? `
              <div class="mt-2 p-2.5 rounded border border-[#A23B2A] bg-[#FBEBE8] text-[#A23B2A] text-xs font-sans">
                <div class="font-bold flex items-center space-x-1.5">
                  <span class="status-dot red"></span>
                  <span>Weight Discrepancy Warning (&gt; 5% variance)</span>
                </div>
                <div class="mt-1">
                  Collection weight (<strong class="font-mono tabular">${formatWeight(o.collection_weight_kg, 3)}</strong>) vs Delivery weight (<strong class="font-mono tabular">${formatWeight(o.delivery_weight_kg, 3)}</strong>) differs by <strong class="font-mono tabular">${diffPctStr}</strong>. Please review both scale slips.
                </div>
              </div>
            ` : ''}
          </div>

          <!-- Status History Timeline -->
          ${historyHtml}

          <!-- Controls (Weight recording for either party once per stage + Buyer transition controls) -->
          ${
            !isCancelled && o.status !== "completed" ? `
              <div class="pt-2 flex flex-wrap items-center justify-end gap-2 border-t border-[#D8D1C2]">
                ${
                  canRecordCol ? `
                    <button onclick="openWeightModal('${o.id}', 'collection')" class="btn-secondary text-xs">
                      Record collection weight
                    </button>
                  ` : ''
                }
                ${
                  canRecordDel ? `
                    <button onclick="openWeightModal('${o.id}', 'delivery')" class="btn-secondary text-xs">
                      Record delivery weight
                    </button>
                  ` : ''
                }
                ${
                  isBuyer && o.status === "confirmed" ? `
                    <div class="flex items-center space-x-1.5">
                      <label for="pickupOtp-${o.id}" style="margin:0;" class="sr-only">Pickup Code</label>
                      <input type="text" id="pickupOtp-${o.id}" maxlength="4" inputmode="numeric" placeholder="4-digit code" class="font-mono text-center" style="width: 118px; min-height: 40px;">
                      <button onclick="transitionOrder('${o.id}', 'collected')" class="btn-primary text-xs">
                        Mark as Collected &rarr;
                      </button>
                    </div>
                    <button onclick="transitionOrder('${o.id}', 'cancelled')" class="btn-danger text-xs">
                      Cancel order
                    </button>
                  ` : ''
                }
                ${
                  isBuyer && o.status === "collected" ? `
                    <button onclick="transitionOrder('${o.id}', 'delivered')" class="btn-primary text-xs">
                      Mark as Delivered &rarr;
                    </button>
                  ` : ''
                }
                ${
                  isBuyer && o.status === "delivered" ? `
                    <button onclick="transitionOrder('${o.id}', 'completed')" class="btn-primary text-xs">
                      Complete order
                    </button>
                  ` : ''
                }
                ${
                  !isBuyer && !canRecordCol && !canRecordDel ? `
                    <span class="text-xs text-[#7E8780]">Status advances controlled by the buyer.</span>
                  ` : ''
                }
              </div>
            ` : `
              <div class="pt-2 text-right text-xs text-[#7E8780] border-t border-[#D8D1C2]">
                ${isCancelled ? 'Order cancelled.' : 'Order finalized and closed.'}
              </div>
            `
          }
        </div>
      `;
    }).join("");

    // Fetch seller pickup OTPs for confirmed orders where currentUser is seller
    const confirmedSellerOrders = orders.filter(
      (o) => o.seller_id === currentUser.id && o.status === "confirmed"
    );
    confirmedSellerOrders.forEach(async (o) => {
      try {
        const otpRes = await api(`/orders/${o.id}/otp`);
        const el = document.getElementById(`seller-otp-${o.id}`);
        if (el && otpRes?.data?.pickup_otp) {
          el.innerText = otpRes.data.pickup_otp;
        }
      } catch {
        // Ignore if status changed concurrently
      }
    });
  } catch (err) {
    console.error(err);
  }
}

// Weight Modal Flow
function openWeightModal(orderId, stage) {
  document.getElementById("weightOrderId").value = orderId;
  document.getElementById("weightStage").value = stage;
  document.getElementById("weightStageDisplay").value = stage;
  document.getElementById("weightModalTitle").innerText = `Record ${stage.toUpperCase()} Weight`;
  document.getElementById("weightValue").value = "";
  openModal("weightModal");
}

async function handleRecordWeight(e) {
  e.preventDefault();
  const orderId = document.getElementById("weightOrderId").value;
  const stage = document.getElementById("weightStage").value;
  const weight_kg = document.getElementById("weightValue").value;

  try {
    await api(`/orders/${orderId}/weights`, {
      method: "POST",
      body: JSON.stringify({ stage, weight_kg })
    });
    closeModal("weightModal");
    showToast(`Recorded ${stage} weight: ${weight_kg} kg`);
    loadOrders();
  } catch (err) {
    // Handled
  }
}

// Order Status Transition
async function transitionOrder(orderId, targetStatus) {
  const payload = { target_status: targetStatus };
  if (targetStatus === "collected") {
    const otpInput = document.getElementById(`pickupOtp-${orderId}`);
    const otpVal = otpInput ? otpInput.value.trim() : "";
    if (!otpVal) {
      showToast("Enter the 4-digit pickup code from the seller", "error");
      otpInput?.focus();
      return;
    }
    payload.pickup_otp = otpVal;
  }

  try {
    await api(`/orders/${orderId}/transition`, {
      method: "POST",
      body: JSON.stringify(payload)
    });
    showToast(`Order updated to status: ${targetStatus.toUpperCase()}`);
    loadOrders();
  } catch (err) {
    // Handled
  }
}

function renderQuickRateStrip(cards) {
  const quickStrip = document.getElementById("quickRateStrip");
  if (!quickStrip || !cards || !cards.length) return;
  const activeCards = cards.filter((c) => c.listing_count > 0);
  const displayCards = (activeCards.length >= 5 ? activeCards : cards).slice(0, 5);
  quickStrip.innerHTML = displayCards.map((c) => {
    const hasAvg = c.avg_price_per_kg !== null && c.avg_price_per_kg !== undefined;
    return `
      <div class="p-2 border border-[#D8D1C2] rounded bg-white">
        <span class="block text-[11px] text-[#5C645E] truncate">${c.name}</span>
        <span class="font-mono font-bold text-sm text-[#1F5A3D] tabular">${hasAvg ? formatMoney(c.avg_price_per_kg) + '/kg' : '---'}</span>
      </div>
    `;
  }).join("");
}

async function loadQuickRateStrip() {
  try {
    const rateRes = await api("/stats/rate-card");
    renderQuickRateStrip(rateRes.data);
  } catch (err) {
    console.error("Failed to load quick rate strip:", err);
  }
}

// Rate Card & Impact Tab
async function loadRateCardAndImpact() {
  try {
    const [rateRes, impactRes] = await Promise.all([
      api("/stats/rate-card"),
      api("/stats/impact")
    ]);

    const cards = rateRes.data;
    const impact = impactRes.data;

    // Dynamically update quickRateStrip on the home page with top 5 categories
    renderQuickRateStrip(cards);

    // Render Impact metrics
    const statKg = document.getElementById("statTotalKg");
    if (statKg) statKg.innerText = formatWeight(impact.total_diverted_kg, 2);
    const statOrders = document.getElementById("statTotalOrders");
    if (statOrders) statOrders.innerText = impact.orders_diverted_count;
    const statCo2 = document.getElementById("statCo2Saved");
    if (statCo2) statCo2.innerText = formatWeight(impact.estimated_co2_saved_kg, 2);

    const impactCategories = document.getElementById("impactCategoryBreakdown");
    if (impactCategories) {
      if (impact.categories && impact.categories.length) {
        impactCategories.innerHTML = impact.categories.map((c) => `
          <div class="p-3 border border-[#D8D1C2] rounded bg-white text-xs">
            <div class="text-[#5C645E] font-medium truncate">${c.name}</div>
            <div class="font-mono font-bold text-[#1F5A3D] text-sm tabular mt-1">${formatWeight(c.total_kg, 1)}</div>
            <div class="text-[10px] text-[#7E8780] font-mono mt-0.5">${c.order_count} order(s)</div>
          </div>
        `).join("");
      } else {
        impactCategories.innerHTML = `<div class="col-span-full text-xs text-[#7E8780] py-2">Complete delivered orders to see category diversion breakdown.</div>`;
      }
    }

    // Render Rate Card Table
    const tableBody = document.getElementById("rateCardTableBody");
    if (tableBody) {
      tableBody.innerHTML = cards.map((c) => {
        const minP = c.min_price_per_kg !== null && c.min_price_per_kg !== undefined ? formatMoney(c.min_price_per_kg) : "---";
        const avgP = c.avg_price_per_kg !== null && c.avg_price_per_kg !== undefined ? formatMoney(c.avg_price_per_kg) : "---";
        const maxP = c.max_price_per_kg !== null && c.max_price_per_kg !== undefined ? formatMoney(c.max_price_per_kg) : "---";
        const totQty = c.total_quantity_kg !== null && c.total_quantity_kg !== undefined ? formatWeight(c.total_quantity_kg, 1) : "0.0 kg";

        return `
          <tr class="hover:bg-[#FAF7F0] transition">
            <td class="font-semibold text-[#1F2421]">${c.name}</td>
            <td class="text-[#5C645E] uppercase text-xs font-mono">${c.unit}</td>
            <td class="text-right font-mono tabular text-[#1F2421]">${minP}</td>
            <td class="text-right font-mono font-bold tabular text-[#1F5A3D]">${avgP}</td>
            <td class="text-right font-mono tabular text-[#1F2421]">${maxP}</td>
            <td class="text-right font-mono tabular text-[#5C645E]">${c.listing_count}</td>
            <td class="text-right font-mono tabular font-semibold text-[#1F2421]">${totQty}</td>
          </tr>
        `;
      }).join("");
    }
  } catch (err) {
    console.error(err);
  }
}

// Notifications Management
async function loadNotifications() {
  if (!token || !currentUser) {
    const badge = document.getElementById("notifBadge");
    if (badge) badge.classList.add("hidden");
    return;
  }

  try {
    const res = await api("/notifications");
    const { items, unread_count } = res.data;

    const badge = document.getElementById("notifBadge");
    if (badge) {
      if (unread_count > 0) {
        badge.innerText = unread_count;
        badge.classList.remove("hidden");
      } else {
        badge.classList.add("hidden");
      }
    }

    const list = document.getElementById("notifDropdownList");
    if (list) {
      if (!items || !items.length) {
        list.innerHTML = `<div class="p-3 text-center text-xs text-[#7E8780]">No notifications yet</div>`;
      } else {
        list.innerHTML = items.map((n) => {
          const isUnread = !n.read_at;
          const timeStr = new Date(n.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
          return `
            <div onclick="markNotificationRead('${n.id}')" class="p-2.5 hover:bg-[#FAF7F0] cursor-pointer transition flex items-start space-x-2 ${isUnread ? 'bg-[#FAF7F0]' : ''}">
              <span class="status-dot ${isUnread ? 'marigold' : 'grey'} mt-1"></span>
              <div class="flex-1 text-xs">
                <p class="${isUnread ? 'font-semibold text-[#1F2421]' : 'text-[#5C645E]'}">${n.message}</p>
                <span class="text-[10px] text-[#7E8780] font-mono mt-0.5 block">${timeStr}</span>
              </div>
            </div>
          `;
        }).join("");
      }
    }
  } catch (err) {
    console.error("Failed to load notifications:", err);
  }
}

async function markNotificationRead(id) {
  try {
    await api(`/notifications/${id}/read`, { method: "POST" });
    loadNotifications();
  } catch (err) {
    console.error(err);
  }
}

async function markAllNotificationsRead() {
  try {
    await api("/notifications/read-all", { method: "POST" });
    showToast("All notifications marked as read");
    loadNotifications();
  } catch (err) {
    console.error(err);
  }
}

// Requirements Management
async function loadRequirements() {
  try {
    // 1. Load all open requirements
    const openRes = await api("/requirements");
    const openReqs = openRes.data;
    const allCount = document.getElementById("allReqCount");
    if (allCount) allCount.innerText = openReqs.length;

    const allList = document.getElementById("allRequirementsList");
    if (!openReqs.length) {
      allList.innerHTML = `
        <div class="empty-state">
          No open buyer requirements posted yet. Check back soon or post a new listing.
        </div>
      `;
    } else {
      allList.innerHTML = openReqs.map((r) => {
        const estBudget = Number(r.quantity_kg) * Number(r.max_price_per_kg);
        const dateStr = new Date(r.created_at).toLocaleDateString("en-IN", { month: "short", day: "numeric" });
        const isMine = currentUser && r.buyer_id === currentUser.id;

        return `
          <div class="paper-card space-y-2.5">
            <div class="flex items-center justify-between border-b border-[#D8D1C2] pb-1.5">
              <span class="status-chip">
                <span class="status-dot green"></span>
                ${r.category.name}
              </span>
              <span class="text-[11px] font-mono text-[#7E8780]">${dateStr}</span>
            </div>
            <div class="text-xs text-[#5C645E]">
              Buyer: <strong class="text-[#1F2421]">${r.buyer.name}</strong> (<span class="capitalize">${r.buyer.role}</span>)
            </div>
            <div class="bg-[#FAF7F0] p-2.5 rounded border border-[#D8D1C2] flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                Demand: <strong class="font-mono tabular text-[#1F2421]">${formatWeight(r.quantity_kg, 2)}</strong>
              </div>
              <div>
                Max Rate: <strong class="font-mono tabular text-[#1F5A3D]">${formatMoney(r.max_price_per_kg)}/kg</strong>
              </div>
              <div>
                Target Locality: <strong class="font-mono tabular text-[#1F2421]">${r.pincode}</strong>
              </div>
            </div>
            <div class="flex items-center justify-between pt-1 text-xs">
              <span class="text-[#5C645E]">Est. Procurement Budget: <strong class="font-mono tabular text-[#1F2421]">${formatMoney(estBudget)}</strong></span>
              ${isMine ? `
                <button onclick="closeRequirement('${r.id}')" class="btn-danger text-xs py-1">
                  Close requirement
                </button>
              ` : `
                <span class="status-chip"><span class="status-dot green"></span>Open demand</span>
              `}
            </div>
          </div>
        `;
      }).join("");
    }

    // 2. Load my requirements if logged in
    const myList = document.getElementById("myRequirementsList");
    const myCount = document.getElementById("myReqCount");
    if (!currentUser) {
      if (myList) myList.innerHTML = `<div class="empty-state">Log in to view or manage your posted requirements.</div>`;
      if (myCount) myCount.innerText = 0;
      return;
    }

    const myRes = await api("/requirements/mine");
    const myReqs = myRes.data;
    if (myCount) myCount.innerText = myReqs.length;

    if (!myReqs.length) {
      myList.innerHTML = `<div class="empty-state">You haven't posted any procurement requirements yet. Post a demand to alert local sellers.</div>`;
    } else {
      myList.innerHTML = myReqs.map((r) => {
        const isOpen = r.status === "open";
        const dotColor = isOpen ? "green" : "grey";
        return `
          <div class="paper-card space-y-2 text-xs">
            <div class="flex items-center justify-between">
              <span class="font-serif font-bold text-sm text-[#1F2421]">${r.category.name}</span>
              <span class="status-chip">
                <span class="status-dot ${dotColor}"></span>
                <span class="uppercase">${r.status}</span>
              </span>
            </div>
            <div class="bg-[#FAF7F0] p-2.5 rounded border border-[#D8D1C2] flex flex-wrap items-center justify-between gap-2">
              <span>Demand: <strong class="font-mono tabular text-[#1F2421]">${formatWeight(r.quantity_kg, 2)}</strong></span>
              <span>Max Rate: <strong class="font-mono tabular text-[#1F5A3D]">${formatMoney(r.max_price_per_kg)}/kg</strong></span>
              <span>Pincode: <strong class="font-mono tabular text-[#1F2421]">${r.pincode}</strong></span>
            </div>
            ${isOpen ? `
              <div class="flex justify-end pt-1">
                <button onclick="closeRequirement('${r.id}')" class="btn-danger text-xs py-1">
                  Close requirement
                </button>
              </div>
            ` : ''}
          </div>
        `;
      }).join("");
    }
  } catch (err) {
    console.error("Failed to load requirements:", err);
  }
}

async function handleCreateRequirement(e) {
  e.preventDefault();
  if (!currentUser) {
    showToast("Please log in first", "error");
    openModal("loginModal");
    return;
  }

  const payload = {
    category_id: document.getElementById("reqCategory").value,
    quantity_kg: document.getElementById("reqQuantity").value,
    max_price_per_kg: document.getElementById("reqMaxPrice").value,
    pincode: document.getElementById("reqPincode").value,
  };

  try {
    await api("/requirements", {
      method: "POST",
      body: JSON.stringify(payload)
    });
    showToast("Procurement requirement published. Matching sellers will be alerted.");
    document.getElementById("createRequirementForm").reset();
    loadRequirements();
    loadNotifications();
  } catch (err) {
    // Handled
  }
}

async function closeRequirement(id) {
  if (!confirm("Are you sure you want to close this requirement?")) return;
  try {
    await api(`/requirements/${id}/close`, { method: "POST" });
    showToast("Requirement closed");
    loadRequirements();
  } catch (err) {
    // Handled
  }
}

// Admin Dashboard & Verification Queue
async function loadAdminDashboard() {
  if (!currentUser || !currentUser.is_platform_admin) {
    return;
  }

  try {
    const [statsRes, verifRes] = await Promise.all([
      api("/admin/stats"),
      api("/admin/verifications?status_filter=pending")
    ]);

    const stats = statsRes.data;
    const requests = verifRes.data.requests || [];
    const events = verifRes.data.events || [];

    // 1. Render Admin Stats
    const statsEl = document.getElementById("adminStatsGrid");
    if (statsEl) {
      const roleRows = Object.entries(stats.users_by_role || {})
        .map(
          ([r, c]) =>
            `<div class="flex justify-between text-xs py-0.5"><span class="capitalize text-[#5C645E]">${r}</span><strong class="font-mono tabular text-[#1F2421]">${c}</strong></div>`
        )
        .join("");

      const orderRows = Object.entries(stats.orders_by_status || {})
        .map(
          ([st, c]) =>
            `<div class="flex justify-between text-xs py-0.5"><span class="capitalize text-[#5C645E]">${st}</span><strong class="font-mono tabular text-[#1F2421]">${c}</strong></div>`
        )
        .join("");

      statsEl.innerHTML = `
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div class="paper-card space-y-1">
            <span class="font-mono text-[10px] uppercase text-[#5C645E]">Open Active Listings</span>
            <div class="font-mono font-bold text-2xl text-[#1F5A3D] tabular">${stats.open_listings_count}</div>
            <span class="text-[11px] text-[#7E8780]">Unexpired open scrap lots</span>
          </div>
          <div class="paper-card space-y-1">
            <span class="font-mono text-[10px] uppercase text-[#5C645E]">Delivered / Completed</span>
            <div class="font-mono font-bold text-2xl text-[#1F5A3D] tabular">${formatWeight(stats.total_diverted_kg, 2)}</div>
            <span class="text-[11px] text-[#7E8780]">Verified scale diversion</span>
          </div>
          <div class="paper-card space-y-1">
            <span class="font-mono text-[10px] uppercase text-[#5C645E] block border-b border-[#D8D1C2] pb-1 mb-1">Users by Role</span>
            ${roleRows}
          </div>
          <div class="paper-card space-y-1">
            <span class="font-mono text-[10px] uppercase text-[#5C645E] block border-b border-[#D8D1C2] pb-1 mb-1">Orders by Status</span>
            ${orderRows}
          </div>
        </div>
      `;
    }

    // 2. Render Pending Verification Queue
    const pendCount = document.getElementById("adminPendingCount");
    if (pendCount) pendCount.innerText = requests.length;

    const pendList = document.getElementById("adminPendingList");
    if (pendList) {
      if (!requests.length) {
        pendList.innerHTML = `<div class="empty-state">No pending verification requests in the queue.</div>`;
      } else {
        pendList.innerHTML = requests
          .map((u) => {
            return `
              <div class="border border-[#D8D1C2] rounded p-3.5 bg-[#FAF7F0] space-y-2.5 text-xs">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span class="font-serif font-bold text-sm text-[#1F2421]">${u.name}</span>
                    <span class="status-chip ml-1.5"><span class="status-dot marigold"></span>${u.role}</span>
                  </div>
                  <span class="font-mono text-[11px] text-[#5C645E]">${u.email} &bull; ${u.phone}</span>
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-3 gap-2 bg-white border border-[#D8D1C2] rounded p-2.5">
                  <div><span class="text-[#5C645E] block text-[10px] uppercase font-mono">Business Name</span><strong>${u.verification_business_name || "-"}</strong></div>
                  <div><span class="text-[#5C645E] block text-[10px] uppercase font-mono">Registration ID</span><strong class="font-mono">${u.verification_id_number || "-"}</strong></div>
                  <div><span class="text-[#5C645E] block text-[10px] uppercase font-mono">Pune Area</span><strong>${u.area} (${u.pincode})</strong></div>
                </div>
                <div class="flex flex-wrap items-center justify-end gap-2 pt-1">
                  <label for="rejectReason-${u.id}" class="sr-only">Rejection reason</label>
                  <input type="text" id="rejectReason-${u.id}" placeholder="Reason required if rejecting" style="max-width: 260px; min-height: 36px;">
                  <button onclick="rejectVerification('${u.id}')" class="btn-danger text-xs">Reject</button>
                  <button onclick="approveVerification('${u.id}')" class="btn-primary text-xs py-1.5 px-3">Approve</button>
                </div>
              </div>
            `;
          })
          .join("");
      }
    }

    // 3. Render Verification Events Audit Trail
    const evList = document.getElementById("adminEventsList");
    if (evList) {
      if (!events.length) {
        evList.innerHTML = `<div class="empty-state">No verification events recorded yet.</div>`;
      } else {
        evList.innerHTML = events
          .slice(0, 15)
          .map((ev) => {
            const dotClass =
              ev.action === "approve" ? "green" : ev.action === "reject" ? "red" : "marigold";
            const ts = new Date(ev.created_at).toLocaleString("en-IN", {
              day: "numeric",
              month: "short",
              hour: "2-digit",
              minute: "2-digit"
            });
            return `
              <div class="flex flex-wrap items-center justify-between gap-2 text-xs border-b border-[#F0EBE1] py-1.5 last:border-none">
                <div class="flex flex-wrap items-center gap-2">
                  <span class="status-chip"><span class="status-dot ${dotClass}"></span>${ev.action}</span>
                  <strong class="text-[#1F2421]">${ev.user?.name || ev.user_id}</strong>
                  <span class="text-[#5C645E]">by ${ev.actor?.name || ev.actor_id}</span>
                  ${ev.reason ? `<span class="text-[#5C645E] font-mono text-[11px]">(${ev.reason})</span>` : ""}
                </div>
                <span class="font-mono text-[11px] text-[#7E8780] tabular">${ts}</span>
              </div>
            `;
          })
          .join("");
      }
    }
  } catch (err) {
    console.error("Failed to load admin dashboard:", err);
  }
}

async function approveVerification(userId) {
  try {
    await api(`/admin/verifications/${userId}/approve`, {
      method: "POST",
      body: JSON.stringify({ reason: "Verified by platform admin" })
    });
    showToast("User verified and approved.");
    loadAdminDashboard();
  } catch {
    // Handled in api()
  }
}

async function rejectVerification(userId) {
  const input = document.getElementById(`rejectReason-${userId}`);
  const reason = input ? input.value.trim() : "";
  if (reason.length < 3) {
    showToast("Please enter a rejection reason (at least 3 characters).", "error");
    input?.focus();
    return;
  }
  try {
    await api(`/admin/verifications/${userId}/reject`, {
      method: "POST",
      body: JSON.stringify({ reason })
    });
    showToast("Verification request rejected.");
    loadAdminDashboard();
  } catch {
    // Handled in api()
  }
}

// Start Application on DOM Ready
document.addEventListener("DOMContentLoaded", initApp);
