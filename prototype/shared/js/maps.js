/* Maps: OpenStreetMap through Leaflet (free, no key). Navigation opens
 * Google Maps (see YaoOrders.navUrl). Address search uses OpenStreetMap's
 * Nominatim service.
 *   YaoMap.picker(el, { lat, lng, onChange }) → pin the customer can drag or set by GPS
 *   YaoMap.show(el, [{ lat, lng, label, kind }]) → map with markers
 */
(function () {
  "use strict";
  const ACCRA = [5.6037, -0.187]; // city centre, used until a pin is set
  const ok = () => !!window.L;
  const has = (x) => x && x.lat != null && x.lng != null && !isNaN(x.lat) && !isNaN(x.lng);
  function base(el, center, zoom) {
    if (!ok()) { el.innerHTML = '<div class="map-off">The map could not load. Type the address instead.</div>'; return null; }
    el.innerHTML = ""; const m = L.map(el, { scrollWheelZoom: false }).setView(center, zoom);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "&copy; OpenStreetMap contributors" }).addTo(m);
    setTimeout(() => m.invalidateSize(), 60);
    return m;
  }
  const dot = (kind) => L.divIcon({ className: "map-pin " + (kind || ""), html: "<span></span>", iconSize: [26, 26], iconAnchor: [13, 26] });

  function picker(el, opts) {
    opts = opts || {}; const start = has(opts) ? [opts.lat, opts.lng] : ACCRA;
    const m = base(el, start, has(opts) ? 16 : 12); if (!m) return { locate() {}, search() {}, set() {} };
    let mk = null;
    const set = (lat, lng, move) => {
      lat = Math.round(lat * 1e6) / 1e6; lng = Math.round(lng * 1e6) / 1e6;
      if (!mk) { mk = L.marker([lat, lng], { draggable: true, icon: dot("home") }).addTo(m); mk.on("dragend", () => { const p = mk.getLatLng(); set(p.lat, p.lng, false); }); }
      else mk.setLatLng([lat, lng]);
      if (move) m.setView([lat, lng], 17);
      if (opts.onChange) opts.onChange({ lat, lng });
    };
    if (has(opts)) set(opts.lat, opts.lng, false);
    m.on("click", (e) => set(e.latlng.lat, e.latlng.lng, false));
    return {
      set,
      locate() {
        return new Promise((resolve, reject) => {
          if (!navigator.geolocation) return reject(new Error("This device cannot share its location. Drag the pin instead."));
          navigator.geolocation.getCurrentPosition((p) => { set(p.coords.latitude, p.coords.longitude, true); resolve(p.coords); },
            () => reject(new Error("We could not get your location. Allow location access, or drag the pin on the map.")), { enableHighAccuracy: true, timeout: 15000 });
        });
      },
      async search(q) {
        if (!String(q || "").trim()) throw new Error("Type an address or landmark first.");
        const r = await fetch("https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=gh&q=" + encodeURIComponent(q));
        const a = await r.json(); if (!a.length) throw new Error("We could not find that place. Drag the pin to your location instead.");
        set(Number(a[0].lat), Number(a[0].lon), true); return a[0];
      },
    };
  }
  function show(el, points) {
    const pts = (points || []).filter(has);
    const m = base(el, pts.length ? [pts[0].lat, pts[0].lng] : ACCRA, 14); if (!m) return null;
    pts.forEach((p) => { const k = L.marker([p.lat, p.lng], { icon: dot(p.kind) }).addTo(m); if (p.label) k.bindPopup(p.label); });
    if (pts.length > 1) m.fitBounds(L.latLngBounds(pts.map((p) => [p.lat, p.lng])), { padding: [30, 30] });
    return m;
  }
  window.YaoMap = { picker, show, has };
})();
