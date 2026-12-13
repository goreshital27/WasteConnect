// Order Tracking with Leaflet + OpenStreetMap
// Styled for WasteConnect Pune paper-and-ledger design system
// File: backend/app/static/tracking.js

(function () {
  const PUNE_ROUTE_POINTS = [
    { lat: 18.598500, lng: 73.763500 }, // 1. Wakad Datta Mandir
    { lat: 18.595200, lng: 73.765100 }, // 2. Wakad Bridge
    { lat: 18.591000, lng: 73.767500 }, // 3. Bhumkar Chowk
    { lat: 18.587000, lng: 73.770200 }, // 4. Sayaji Underpass
    { lat: 18.582500, lng: 73.772500 }, // 5. Wakad Flyover
    { lat: 18.578000, lng: 73.774000 }, // 6. Tathawade Junction
    { lat: 18.574000, lng: 73.775800 }, // 7. Hinjawadi Bypass
    { lat: 18.570000, lng: 73.777000 }, // 8. Highway Corridor
    { lat: 18.566000, lng: 73.778200 }, // 9. Balewadi Stadium
    { lat: 18.563000, lng: 73.779500 }, // 10. Balewadi High Street
    { lat: 18.560500, lng: 73.781000 }, // 11. Baner-Balewadi Link Rd
    { lat: 18.558000, lng: 73.783000 }, // 12. Baner Phata
    { lat: 18.555500, lng: 73.785000 }, // 13. Baner Ganpati Chowk
    { lat: 18.553000, lng: 73.787500 }, // 14. Baner Main Road
    { lat: 18.550500, lng: 73.790000 }  // 15. Baner Recycler Hub
  ];

  // Small inline SVGs (no FontAwesome dependencies)
  const SVG_MAP_PIN = `<svg class="w-4 h-4 shrink-0" style="color:#1F5A3D;" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z"/></svg>`;
  const SVG_ROUTE = `<svg class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7"/></svg>`;
  const SVG_STOP = `<svg class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="1" stroke-width="2"/></svg>`;
  const SVG_CROSSHAIR = `<svg class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 2v4m0 12v4M2 12h4m12 0h4"/><circle cx="12" cy="12" r="5" stroke-width="2"/></svg>`;
  const SVG_TRUCK_MARKER = `<svg width="16" height="16" fill="none" stroke="#FFFFFF" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 17a2 2 0 11-4 0 2 2 0 014 0zM19 17a2 2 0 11-4 0 2 2 0 014 0z"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16V6a1 1 0 00-1-1H4a1 1 0 00-1 1v10a1 1 0 001 1h1m8-1a1 1 0 01-1 1H9m4-1V8a1 1 0 011-1h2.586a1 1 0 01.707.293l3.414 3.414a1 1 0 01.293.707V16a1 1 0 01-1 1h-1m-6-1a1 1 0 001 1h1"/></svg>`;

  let leafletMap = null;
  let mapMarker = null;
  let sellerPollTimer = null;
  let demoRouteTimer = null;
  let currentDemoIndex = 0;
  let selectedOrderId = null;
  let cachedOrders = [];

  function loadLeaflet(callback) {
    if (window.L) {
      callback();
      return;
    }
    if (!document.getElementById("leaflet-css")) {
      const link = document.createElement("link");
      link.id = "leaflet-css";
      link.rel = "stylesheet";
      link.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
      document.head.appendChild(link);
    }
    const existingScript = document.getElementById("leaflet-js");
    if (existingScript) {
      existingScript.addEventListener("load", callback);
    } else {
      const script = document.createElement("script");
      script.id = "leaflet-js";
      script.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
      script.onload = callback;
      document.head.appendChild(script);
    }
  }

  function clearTimers() {
    if (sellerPollTimer) {
      clearInterval(sellerPollTimer);
      sellerPollTimer = null;
    }
    if (demoRouteTimer) {
      clearInterval(demoRouteTimer);
      demoRouteTimer = null;
    }
  }

  function resetTrackingCache() {
    clearTimers();
    selectedOrderId = null;
    cachedOrders = [];
    if (leafletMap) {
      try {
        leafletMap.remove();
      } catch {
        // ignore cleanup error
      }
      leafletMap = null;
      mapMarker = null;
    }
    const panel = document.getElementById("tracking-panel");
    if (panel) panel.innerHTML = "";
  }

  function initMap(containerId, initialLat = 18.57, initialLng = 73.77) {
    loadLeaflet(() => {
      const el = document.getElementById(containerId);
      if (!el) return;

      if (leafletMap) {
        try {
          leafletMap.remove();
        } catch {
          // ignore cleanup error
        }
        leafletMap = null;
        mapMarker = null;
      }

      leafletMap = window.L.map(containerId).setView([initialLat, initialLng], 13);
      window.L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: "&copy; OpenStreetMap contributors"
      }).addTo(leafletMap);

      setTimeout(() => {
        if (leafletMap) leafletMap.invalidateSize();
      }, 250);
    });
  }

  function updateMarker(lat, lng, popupHtml = "Position") {
    if (!leafletMap || !window.L) return;
    const numLat = Number(lat);
    const numLng = Number(lng);
    if (isNaN(numLat) || isNaN(numLng)) return;

    if (!mapMarker) {
      const truckIcon = window.L.divIcon({
        className: "custom-tracking-marker",
        html: `<div style="background:#1F5A3D; color:#FFFFFF; width:32px; height:32px; border-radius:4px; display:flex; align-items:center; justify-content:center; border:2px solid #FFFFFF; box-shadow:0 1px 4px rgba(31,36,33,0.35);">${SVG_TRUCK_MARKER}</div>`,
        iconSize: [32, 32],
        iconAnchor: [16, 16]
      });
      mapMarker = window.L.marker([numLat, numLng], { icon: truckIcon }).addTo(leafletMap);
    } else {
      mapMarker.setLatLng([numLat, numLng]);
    }
    mapMarker.bindPopup(popupHtml).openPopup();
    leafletMap.panTo([numLat, numLng], { animate: true });
  }

  async function pollSeller(orderId) {
    try {
      const res = await api(`/tracking/orders/${orderId}/position`);
      const statusEl = document.getElementById("tracking-status-text");
      if (res && res.data) {
        const pos = res.data;
        updateMarker(
          pos.lat,
          pos.lng,
          `<strong style="color:#1F2421;">Reseller Transit Location</strong><br><span style="font-size:11px;color:#5C645E;">Updated: ${new Date(pos.updated_at).toLocaleTimeString()}</span>`
        );
        if (statusEl) {
          statusEl.innerHTML = `<span class="status-chip"><span class="status-dot green"></span><span class="font-mono tabular" style="text-transform:none;font-weight:600;color:#1F5A3D;">Location updated: [${Number(pos.lat).toFixed(4)}, ${Number(pos.lng).toFixed(4)}] at ${new Date(pos.updated_at).toLocaleTimeString()}</span></span>`;
        }
      } else {
        if (statusEl) {
          statusEl.innerHTML = `<span class="status-chip"><span class="status-dot marigold"></span><span style="text-transform:none;color:#5C645E;">Waiting for buyer to broadcast position...</span></span>`;
        }
      }
    } catch (err) {
      console.warn("Tracking poll stopped:", err);
      clearTimers();
    }
  }

  window.startTrackingDemoRoute = async function (orderId) {
    if (demoRouteTimer) {
      clearInterval(demoRouteTimer);
      demoRouteTimer = null;
    }
    currentDemoIndex = 0;
    const startBtn = document.getElementById("btn-start-demo");
    const stopBtn = document.getElementById("btn-stop-demo");
    if (startBtn) startBtn.classList.add("hidden");
    if (stopBtn) stopBtn.classList.remove("hidden");

    const statusEl = document.getElementById("tracking-status-text");

    async function postStep(idx) {
      const pt = PUNE_ROUTE_POINTS[idx];
      try {
        await api(`/tracking/orders/${orderId}/position`, {
          method: "POST",
          body: JSON.stringify({ lat: pt.lat, lng: pt.lng })
        });
        updateMarker(
          pt.lat,
          pt.lng,
          `<strong style="color:#1F2421;">Demo Route: Step ${idx + 1} of ${PUNE_ROUTE_POINTS.length}</strong><br><span style="font-size:11px;color:#5C645E;">Wakad to Baner Transit</span>`
        );
        if (statusEl) {
          statusEl.innerHTML = `<span class="status-chip"><span class="status-dot green"></span><span class="font-mono tabular" style="text-transform:none;color:#1F5A3D;">Broadcasting: Step ${idx + 1}/${PUNE_ROUTE_POINTS.length} (${pt.lat}, ${pt.lng})</span></span>`;
        }
      } catch (err) {
        console.error("Demo route error:", err);
        if (statusEl) statusEl.innerText = "Error broadcasting point: " + (err.message || err);
      }
    }

    await postStep(0);
    currentDemoIndex = 1;

    demoRouteTimer = setInterval(async () => {
      if (currentDemoIndex >= PUNE_ROUTE_POINTS.length) {
        clearInterval(demoRouteTimer);
        demoRouteTimer = null;
        if (startBtn) startBtn.classList.remove("hidden");
        if (stopBtn) stopBtn.classList.add("hidden");
        if (statusEl) {
          statusEl.innerHTML = `<span class="status-chip"><span class="status-dot green"></span><span style="text-transform:none;font-weight:700;color:#1F5A3D;">Demo route completed: arrived at Baner destination.</span></span>`;
        }
        showToast("Demo route completed. Arrived at destination.");
        return;
      }
      await postStep(currentDemoIndex);
      currentDemoIndex++;
    }, 3000);
  };

  window.stopTrackingDemoRoute = function () {
    if (demoRouteTimer) {
      clearInterval(demoRouteTimer);
      demoRouteTimer = null;
    }
    const startBtn = document.getElementById("btn-start-demo");
    const stopBtn = document.getElementById("btn-stop-demo");
    if (startBtn) startBtn.classList.remove("hidden");
    if (stopBtn) stopBtn.classList.add("hidden");
    const statusEl = document.getElementById("tracking-status-text");
    if (statusEl) statusEl.innerText = "Demo route paused.";
  };

  window.shareTrackingLocation = async function (orderId) {
    const consent = window.confirm(
      `Allow WasteConnect to access and share your live browser GPS location with the seller for Order #${orderId.substring(0, 8)}?`
    );
    if (!consent) return;

    if (!navigator.geolocation) {
      alert("Geolocation is not supported by your browser.");
      return;
    }

    const statusEl = document.getElementById("tracking-status-text");
    if (statusEl) statusEl.innerText = "Requesting device coordinates...";

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        try {
          await api(`/tracking/orders/${orderId}/position`, {
            method: "POST",
            body: JSON.stringify({ lat, lng })
          });
          updateMarker(lat, lng, `<strong style="color:#1F2421;">My GPS Location</strong><br><span style="font-size:11px;color:#5C645E;">Shared live</span>`);
          if (statusEl) {
            statusEl.innerHTML = `<span class="status-chip"><span class="status-dot green"></span><span class="font-mono tabular" style="text-transform:none;color:#1F5A3D;">Live location shared at ${new Date().toLocaleTimeString()} (${lat}, ${lng})</span></span>`;
          }
          showToast("Live location broadcasted.");
        } catch (err) {
          if (statusEl) statusEl.innerText = "Failed to broadcast location: " + (err.message || err);
        }
      },
      (err) => {
        alert("Location error: " + err.message);
        if (statusEl) statusEl.innerText = "GPS permission denied or unavailable.";
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  window.onTrackingOrderChanged = function (newOrderId) {
    selectedOrderId = newOrderId;
    renderTrackingUI();
  };

  async function renderTrackingUI() {
    clearTimers();
    const panel = document.getElementById("tracking-panel");
    if (!panel) return;

    if (!currentUser || !token) {
      panel.innerHTML = "";
      return;
    }

    if (!cachedOrders || !cachedOrders.length) {
      try {
        const res = await api("/orders");
        cachedOrders = res.data || [];
      } catch {
        cachedOrders = [];
      }
    }

    if (!cachedOrders.length) {
      panel.innerHTML = "";
      return;
    }

    let activeOrder = cachedOrders.find((o) => o.id === selectedOrderId);
    if (!activeOrder) {
      activeOrder = cachedOrders.find((o) => o.status === "collected") || cachedOrders[0];
      selectedOrderId = activeOrder ? activeOrder.id : null;
    }

    if (!activeOrder) {
      panel.innerHTML = "";
      return;
    }

    const isBuyer = activeOrder.buyer_id === currentUser.id;
    const isSeller = activeOrder.seller_id === currentUser.id;
    const orderTitle = activeOrder.offer?.listing?.title || `Order #${activeOrder.id.substring(0, 8)}`;
    const isCollected = activeOrder.status === "collected";
    const isDeliveredOrDone = activeOrder.status === "delivered" || activeOrder.status === "completed";

    const orderOptions = cachedOrders.map((o) => {
      const isSel = o.id === selectedOrderId ? "selected" : "";
      return `<option value="${o.id}" ${isSel}>#${o.id.substring(0, 8)} - ${o.offer?.listing?.title || "Scrap"} [${o.status.toUpperCase()}]</option>`;
    }).join("");

    if (!isCollected) {
      let statusMessage = "";
      let dotClass = "grey";
      if (isDeliveredOrDone) {
        statusMessage = `Order #${activeOrder.id.substring(0, 8)} is <strong>${activeOrder.status.toUpperCase()}</strong>. Live transit tracking has finished and is stopped.`;
        dotClass = "green";
      } else {
        statusMessage = `Order #${activeOrder.id.substring(0, 8)} is in <strong>${activeOrder.status.toUpperCase()}</strong> stage. Live transit tracking is only active while the order status is <strong>COLLECTED</strong>.`;
        dotClass = "marigold";
      }

      panel.innerHTML = `
        <div class="paper-card space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-3 border-b pb-2.5" style="border-color: var(--border-card);">
            <div class="flex items-center space-x-2">
              ${SVG_MAP_PIN}
              <h3 class="font-serif font-bold text-base" style="color: var(--text-ink); margin: 0;">Live Order Transit Tracking</h3>
            </div>
            <div class="flex items-center space-x-2 text-xs">
              <label for="trackingOrderSelect" style="margin: 0; white-space: nowrap;">Select Order</label>
              <select id="trackingOrderSelect" onchange="onTrackingOrderChanged(this.value)" style="min-height: 36px; width: auto;">
                ${orderOptions}
              </select>
            </div>
          </div>
          <div class="p-3 rounded border text-xs flex items-center space-x-2.5" style="background-color: var(--card-paper-subtle); border-color: var(--border-card); color: var(--text-ink);">
            <span class="status-dot ${dotClass}"></span>
            <div>${statusMessage}</div>
          </div>
        </div>
      `;
      return;
    }

    let controlsHtml = "";
    if (isBuyer) {
      controlsHtml = `
        <div class="flex flex-wrap items-center gap-2 pt-1">
          <button id="btn-start-demo" onclick="startTrackingDemoRoute('${activeOrder.id}')" class="btn-primary text-xs">
            ${SVG_ROUTE}
            <span>Start demo route</span>
          </button>
          <button id="btn-stop-demo" onclick="stopTrackingDemoRoute()" class="hidden btn-danger text-xs" style="min-height: 40px;">
            ${SVG_STOP}
            <span>Stop demo route</span>
          </button>
          <button id="btn-share-location" onclick="shareTrackingLocation('${activeOrder.id}')" class="btn-secondary text-xs">
            ${SVG_CROSSHAIR}
            <span>Share my location</span>
          </button>
          <span id="tracking-status-text" class="text-xs ml-1" style="color: var(--text-muted);">Broadcast transit location from Wakad to Baner (15 waypoints).</span>
        </div>
      `;
    } else if (isSeller) {
      controlsHtml = `
        <div class="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
          <div id="tracking-status-text" class="flex items-center space-x-2">
            <span class="status-chip"><span class="status-dot green"></span><span style="text-transform:none;color:#1F5A3D;font-weight:600;">Monitoring reseller transit (polling every 5s)...</span></span>
          </div>
          <div class="font-mono text-[11px]" style="color: var(--text-light);">Auto-updates as buyer moves</div>
        </div>
      `;
    } else {
      controlsHtml = `
        <div class="text-xs" style="color: var(--text-light);">Viewing tracking mode.</div>
      `;
    }

    panel.innerHTML = `
      <div class="paper-card space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-3 border-b pb-2.5" style="border-color: var(--border-card);">
          <div class="flex items-center space-x-2.5">
            <div class="w-8 h-8 rounded border flex items-center justify-center" style="background-color: var(--primary-green-light); border-color: var(--primary-green);">
              ${SVG_MAP_PIN}
            </div>
            <div>
              <div class="flex flex-wrap items-center gap-2">
                <h3 class="font-serif font-bold text-sm" style="color: var(--text-ink); margin: 0;">Live Transit Tracking: ${orderTitle}</h3>
                <span class="status-chip"><span class="status-dot green"></span>Collected</span>
              </div>
              <div class="text-[11px] mt-0.5" style="color: var(--text-muted);">
                ${isBuyer ? '<strong style="color:var(--text-ink);">Buyer Mode</strong> &bull; Broadcast transit location to seller' : '<strong style="color:var(--primary-green);">Seller Mode</strong> &bull; Live position polled every 5s'}
              </div>
            </div>
          </div>
          <div class="flex items-center space-x-2 text-xs">
            <label for="trackingOrderSelect" style="margin: 0; white-space: nowrap;">Track Order</label>
            <select id="trackingOrderSelect" onchange="onTrackingOrderChanged(this.value)" style="min-height: 36px; width: auto;">
              ${orderOptions}
            </select>
          </div>
        </div>

        ${controlsHtml}

        <div id="tracking-leaflet-map" style="height: 380px; width: 100%; border-radius: 4px; border: 1px solid #D8D1C2; margin-top: 0.5rem;" class="z-0"></div>
      </div>
    `;

    initMap("tracking-leaflet-map", 18.57, 73.77);

    if (isSeller) {
      pollSeller(activeOrder.id);
      sellerPollTimer = setInterval(() => {
        pollSeller(activeOrder.id);
      }, 5000);
    }
  }

  function hookAppEvents() {
    if (window.loadOrders) {
      const origLoadOrders = window.loadOrders;
      window.loadOrders = async function () {
        await origLoadOrders.apply(this, arguments);
        try {
          if (currentUser && token) {
            const res = await api("/orders");
            cachedOrders = res.data || [];
          } else {
            cachedOrders = [];
          }
        } catch {
          cachedOrders = [];
        }
        renderTrackingUI();
      };
    }

    if (window.switchTab) {
      const origSwitchTab = window.switchTab;
      window.switchTab = function (tab) {
        origSwitchTab.apply(this, arguments);
        if (tab === "myOrders") {
          renderTrackingUI();
        } else {
          clearTimers();
        }
      };
    }

    if (window.demoLogin) {
      const origDemoLogin = window.demoLogin;
      window.demoLogin = async function () {
        resetTrackingCache();
        await origDemoLogin.apply(this, arguments);
        if (window.currentTab === "myOrders") {
          renderTrackingUI();
        }
      };
    }

    if (window.handleLogin) {
      const origHandleLogin = window.handleLogin;
      window.handleLogin = async function () {
        resetTrackingCache();
        await origHandleLogin.apply(this, arguments);
      };
    }

    if (window.handleRegister) {
      const origHandleRegister = window.handleRegister;
      window.handleRegister = async function () {
        resetTrackingCache();
        await origHandleRegister.apply(this, arguments);
      };
    }

    if (window.logout) {
      const origLogout = window.logout;
      window.logout = function () {
        resetTrackingCache();
        return origLogout.apply(this, arguments);
      };
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      hookAppEvents();
      loadLeaflet(() => {});
    });
  } else {
    hookAppEvents();
    loadLeaflet(() => {});
  }
})();
