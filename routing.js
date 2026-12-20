/**
 * GreenRoute Daily — Maps, Multi-Source Place Search, Geolocation & Routing
 * ----------------------------------------------------------------------------
 * Place Search combines 3 sources for near-100% coverage of cities, towns,
 * villages, localities, streets, schools, metro stations, malls & pincodes:
 *   1. Photon (Komoot OSM fuzzy autocomplete) — proximity-biased to user
 *   2. Nominatim (OpenStreetMap geocoder) — great for pincodes & full addresses
 *   3. Built-in instant catalog of Indian cities & capitals (works offline)
 * Also supports pasting raw coordinates ("13.0827, 80.2707") or Google Maps URLs!
 *
 * Map opens centered on the user's LIVE position first, then last saved
 * location, then selected city preset — never blindly hardcoded to Bengaluru.
 */
(function () {
  window.GR = window.GR || {};
  const C = window.GR.CONFIG;
  const U = window.GR.utils;
  const S = window.GR.storage;

  function fetchWithTimeout(url, opts, timeoutMs) {
    const controller = new AbortController();
    const id = setTimeout(() => controller.abort(), timeoutMs || C.apiTimeoutMs);
    return fetch(url, { ...(opts || {}), signal: controller.signal })
      .finally(() => clearTimeout(id));
  }

  function parseCoordinatesInput(raw) {
    const q = (raw || '').trim();
    // Plain "lat, lng" or Google Maps links: /@lat,lng  !3dLAT!4dLNG  ?q=lat,lng  ll=lat,lng
    const pats = [
      /@(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/,
      /!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/,
      /[?&](?:q|ll|query|destination|center)=(-?\d{1,2}\.\d+)(?:,|%2C)\s*(-?\d{1,3}\.\d+)/i,
      /^(-?\d{1,2}(?:\.\d+)?)\s*[,\s]\s*(-?\d{1,3}(?:\.\d+)?)$/,
    ];
    let m = null;
    for (const p of pats) { m = q.match(p); if (m) break; }
    if (!m) return null;
    const lat = parseFloat(m[1]);
    const lng = parseFloat(m[2]);
    if (isNaN(lat) || isNaN(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
    let name = '';
    const pm = q.match(/\/place\/([^/@?]+)/);
    if (pm) {
      try { name = decodeURIComponent(pm[1].replace(/\+/g, ' ')); } catch (_) { name = pm[1].replace(/\+/g, ' '); }
    }
    return { lat, lng, name };
  }

  function mapBias() {
    try {
      const m = R._lastMap;
      if (m && m.getCenter && m._container && document.body.contains(m._container)) {
        const c = m.getCenter();
        return { lat: c.lat, lng: c.lng };
      }
    } catch (_) { /* ignore */ }
    return null;
  }

  function prettyType(rawType, rawClass) {
    const t = String(rawType || '').toLowerCase();
    const cl = String(rawClass || '').toLowerCase();
    if (cl === 'building' && ['apartments', 'residential', 'house', 'dormitory', 'detached', 'terrace'].includes(t)) return 'Apartment / Home';
    if (['kindergarten', 'language_school', 'training', 'driving_school'].includes(t)) return 'Education';
    if (t === 'city') return 'City';
    if (t === 'town') return 'Town';
    if (t === 'village' || t === 'hamlet') return 'Village';
    if (t === 'suburb' || t === 'neighbourhood' || t === 'quarter' || t === 'district' || t === 'borough') return 'Area';
    if (t === 'postcode') return 'Pincode';
    if (t === 'state') return 'State';
    if (t === 'station' || t === 'halt' || t === 'bus_stop' || t === 'subway_entrance' || cl === 'railway' || cl === 'public_transport') return 'Transit';
    if (t === 'school' || t === 'college' || t === 'university') return 'Education';
    if (t === 'hospital' || t === 'clinic' || t === 'pharmacy') return 'Health';
    if (cl === 'highway' || t === 'road' || t === 'street' || t === 'residential') return 'Street';
    if (cl === 'shop' || t === 'mall' || t === 'marketplace') return 'Market / Mall';
    if (cl === 'amenity' || cl === 'building' || cl === 'office' || cl === 'tourism' || cl === 'leisure') return 'Landmark';
    return 'Place';
  }

  function searchLocalCatalog(query) {
    const q = query.toLowerCase();
    return (C.majorPlaces || [])
      .filter((p) => p.name.toLowerCase().includes(q) || p.state.toLowerCase().includes(q))
      .map((p) => ({
        name: p.name,
        displayName: `${p.name}, ${p.state}, India`,
        lat: p.lat,
        lng: p.lng,
        type: p.type || 'City',
        source: 'local',
      }));
  }

  async function searchPhoton(query, biasLat, biasLng) {
    let url = `${C.photonBaseUrl}/?q=${encodeURIComponent(query)}&limit=15&lang=en`;
    if (biasLat != null && biasLng != null) {
      url += `&lat=${Number(biasLat).toFixed(4)}&lon=${Number(biasLng).toFixed(4)}`;
    }
    const res = await fetchWithTimeout(url, { headers: { Accept: 'application/json' } }, 6500);
    if (!res.ok) throw new Error(`Photon HTTP ${res.status}`);
    const data = await res.json();
    const features = (data && Array.isArray(data.features)) ? data.features : [];
    return features.map((f) => {
      const p = f.properties || {};
      const [lng, lat] = (f.geometry && f.geometry.coordinates) || [0, 0];
      const parts = [p.name, p.street, p.district || p.suburb, p.locality, p.city || p.town || p.village, p.county, p.state, p.postcode, p.country]
        .filter(Boolean);
      const uniqueParts = Array.from(new Set(parts));
      const mainName = p.name || p.street || p.district || p.city || uniqueParts[0] || query;
      return {
        name: mainName,
        displayName: uniqueParts.join(', '),
        lat: Number(lat),
        lng: Number(lng),
        type: prettyType(p.osm_value || p.type, p.osm_key),
        country: p.country || '',
        source: 'photon',
      };
    }).filter((x) => !isNaN(x.lat) && !isNaN(x.lng));
  }

  async function searchNominatim(query, opts) {
    const scope = (opts && opts.scope) || 'india_first';
    const params = new URLSearchParams({
      format: 'json',
      addressdetails: '1',
      limit: '8',
      dedupe: '1',
      q: query,
    });
    if (scope === 'india_only') {
      params.set('countrycodes', 'in');
    }
    // Softly bias toward user's current area without excluding other cities
    if (opts && opts.biasLat != null && opts.biasLng != null) {
      const d = opts.d || 0.6;
      params.set('viewbox', `${(opts.biasLng - d).toFixed(3)},${(opts.biasLat + d).toFixed(3)},${(opts.biasLng + d).toFixed(3)},${(opts.biasLat - d).toFixed(3)}`);
      if (opts.bounded) params.set('bounded', '1');
    }
    const url = `${C.nominatimBaseUrl}/search?${params.toString()}`;
    const res = await fetchWithTimeout(url, { headers: { Accept: 'application/json' } }, 7000);
    if (!res.ok) throw new Error(`Nominatim HTTP ${res.status}`);
    const data = await res.json();
    return (Array.isArray(data) ? data : []).map((item) => {
      const addr = item.address || {};
      const mainName = item.name || addr.suburb || addr.neighbourhood || addr.village || addr.town || addr.city || (item.display_name || '').split(',')[0];
      return {
        name: mainName,
        displayName: item.display_name,
        lat: parseFloat(item.lat),
        lng: parseFloat(item.lon),
        type: prettyType(item.type || item.addresstype, item.class),
        country: addr.country || '',
        source: 'nominatim',
      };
    }).filter((x) => !isNaN(x.lat) && !isNaN(x.lng));
  }

  const OVERPASS_URLS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];
  const overpassCache = new Map();

  async function searchOverpass(query, lat, lng, radiusM) {
    // Keep only letters, digits and spaces so the regex is always safe, then match words in any gap: "sunrise apartments" -> sunrise.*apartments
    const words = String(query).replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter((w) => w.length > 1).slice(0, 5);
    if (!words.length) return [];
    const rx = words.join('.*');
    const ql = `[out:json][timeout:12];(nwr["name"~"${rx}",i](around:${radiusM},${Number(lat).toFixed(5)},${Number(lng).toFixed(5)}););out center tags 30;`;
    let data = null;
    let lastErr = null;
    for (const base of OVERPASS_URLS) {
      try {
        const res = await fetchWithTimeout(base, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: 'data=' + encodeURIComponent(ql),
        }, 11000);
        if (!res.ok) throw new Error(`Overpass HTTP ${res.status}`);
        data = await res.json();
        break;
      } catch (e) { lastErr = e; }
    }
    if (!data) throw lastErr || new Error('Overpass unavailable');
    const KEYS = ['amenity', 'shop', 'tourism', 'leisure', 'office', 'railway', 'public_transport', 'place', 'building', 'landuse'];
    return (data.elements || []).map((el) => {
      const t = el.tags || {};
      const elat = el.lat != null ? el.lat : (el.center && el.center.lat);
      const elng = el.lon != null ? el.lon : (el.center && el.center.lon);
      const key = KEYS.find((k) => t[k]);
      const addr = [t['addr:housename'], t['addr:street'], t['addr:suburb'] || t['addr:neighbourhood'], t['addr:city'] || t['addr:district'], t['addr:postcode']].filter(Boolean);
      const type = prettyType(key ? t[key] : '', key || '');
      return {
        name: t.name,
        displayName: addr.length ? `${t.name}, ${addr.join(', ')}` : `${t.name} (${type}, from OpenStreetMap)`,
        lat: Number(elat),
        lng: Number(elng),
        type,
        source: 'overpass',
      };
    }).filter((x) => x.name && !isNaN(x.lat) && !isNaN(x.lng));
  }

  function searchOverpassCached(query, lat, lng, radiusM) {
    const key = `${query.toLowerCase()}|${Number(lat).toFixed(2)}|${Number(lng).toFixed(2)}|${radiusM}`;
    if (overpassCache.has(key)) return Promise.resolve(overpassCache.get(key));
    return searchOverpass(query, lat, lng, radiusM).then((r) => { overpassCache.set(key, r); return r; });
  }

  function dedupeAndRank(results, query, biasLat, biasLng, preferIndia) {
    const q = query.toLowerCase().trim();
    const out = [];
    for (const r of results) {
      const key = `${r.name.toLowerCase().trim()}_${r.lat.toFixed(2)}_${r.lng.toFixed(2)}`;
      const isDup = out.some((x) =>
        x._key === key ||
        (x.name.toLowerCase() === r.name.toLowerCase() && U.haversineKm(x.lat, x.lng, r.lat, r.lng) < 0.35)
      );
      if (isDup) continue;

      const nameLow = r.name.toLowerCase();
      let score = 0;
      if (nameLow === q) score += 60;
      else if (nameLow.startsWith(q)) score += 35;
      else if (nameLow.includes(q)) score += 18;
      else if ((r.displayName || '').toLowerCase().includes(q)) score += 8;

      const words = q.split(/\s+/).filter((w) => w.length > 1);
      if (words.length > 1 && words.every((w) => nameLow.includes(w))) score += 16;
      if (r.source === 'overpass') score += 6;
      if (preferIndia && /india/i.test(r.displayName || r.country || '')) score += 14;
      if (r.type === 'City' || r.type === 'Town') score += 6;

      let distKm = null;
      if (biasLat != null && biasLng != null) {
        distKm = U.haversineKm(biasLat, biasLng, r.lat, r.lng);
        if (distKm < 5) score += 26;
        else if (distKm < 25) score += 18;
        else if (distKm < 60) score += 10;
        else if (distKm < 200) score += 4;
      }

      out.push({ ...r, distKm, _score: score, _key: key });
    }
    out.sort((a, b) => b._score - a._score);
    return out.slice(0, 15);
  }

  const R = {
    /**
     * Multi-source place autocomplete search (cities, localities, villages,
     * streets, schools, metro stations, malls, pincodes, coordinates, URLs).
     */
    async searchPlaces(query, opts) {
      const q = (query || '').trim();
      if (q.length < 2) return { results: [], error: null, sources: [] };

      if (/(maps\.app\.goo\.gl|goo\.gl\/maps)/i.test(q)) {
        return { results: [], error: 'Short Google Maps links cannot be opened here. Open the link, copy the long address from the browser bar (it contains @lat,lng) or right-click the place and copy its coordinates, then paste that.', sources: [] };
      }

      // 1. Direct coordinates or Google Maps URL pasted
      const parsedCoords = parseCoordinatesInput(q);
      if (parsedCoords) {
        const pretty = await R.reverseGeocode(parsedCoords.lat, parsedCoords.lng);
        return {
          results: [{
            name: parsedCoords.name || pretty || `Pinned (${parsedCoords.lat.toFixed(4)}, ${parsedCoords.lng.toFixed(4)})`,
            displayName: `${pretty ? pretty + ' • ' : ''}Coordinates ${parsedCoords.lat.toFixed(5)}, ${parsedCoords.lng.toFixed(5)}`,
            lat: parsedCoords.lat,
            lng: parsedCoords.lng,
            type: 'Coordinates',
            distKm: null,
            source: 'coords',
          }],
          error: null,
          sources: ['coords'],
        };
      }

      const lastLoc = S.getLastLocation();
      const mc = mapBias(); // search around where the map is looking right now
      const biasLat = opts && opts.biasLat != null ? opts.biasLat : (mc ? mc.lat : (lastLoc ? lastLoc.lat : null));
      const biasLng = opts && opts.biasLng != null ? opts.biasLng : (mc ? mc.lng : (lastLoc ? lastLoc.lng : null));
      const preferIndia = !(opts && opts.worldwide);

      // 2. Instant local city catalog (zero-latency + offline fallback)
      const localHits = searchLocalCatalog(q);
      const sources = [];
      let combined = [...localHits];
      if (localHits.length) sources.push('catalog');

      // 3. Query Photon & Nominatim in parallel for full OSM coverage
      // Full addresses ("Casa Rio, Katargam, Surat, 395004"): the FIRST part is the place name, the rest only says where it is.
      const parts = q.split(',').map((x) => x.trim()).filter(Boolean);
      const nameQ = parts.length > 1 && parts[0].length >= 3 ? parts[0] : q;
      const areaParts = parts.length > 1 ? parts.slice(1).filter((x) => !/^\d{5,6}$/.test(x) && !/^india$/i.test(x)) : [];
      const areaText = areaParts.join(', ');
      const useOverpass = nameQ.length >= 3 && biasLat != null && biasLng != null;

      // Where is the area? (e.g. "Katargam, Surat"). We then look for the name right there, wherever the map is.
      let areaPt = null;
      if (areaText) {
        try {
          const ar = await searchPhoton(areaText, biasLat, biasLng);
          if (ar && ar[0]) areaPt = ar[0];
        } catch (_) {}
        if (!areaPt) {
          try {
            const an = await searchNominatim(areaText, { biasLat, biasLng, scope: 'india_only' });
            if (an && an[0]) areaPt = an[0];
          } catch (_) {}
        }
      }
      const searchLat = areaPt ? areaPt.lat : biasLat;
      const searchLng = areaPt ? areaPt.lng : biasLng;

      const [photonRes, nomRes, ovRes] = await Promise.allSettled([
        searchPhoton(parts.length > 1 ? `${nameQ} ${areaParts[areaParts.length - 1] || ''}`.trim() : q, searchLat, searchLng),
        searchNominatim(parts.length > 1 ? `${nameQ} ${areaParts[areaParts.length - 1] || ''}`.trim() : q, { biasLat: searchLat, biasLng: searchLng, scope: opts && opts.worldwide ? 'global' : 'india_only' }),
        useOverpass ? searchOverpassCached(nameQ, searchLat, searchLng, areaPt ? 6000 : 15000) : Promise.resolve([]),
      ]);

      if (photonRes.status === 'fulfilled' && photonRes.value.length) {
        combined.push(...photonRes.value);
        sources.push('photon');
      }
      if (nomRes.status === 'fulfilled' && nomRes.value.length) {
        combined.push(...nomRes.value);
        sources.push('nominatim');
      }

      if (ovRes.status === 'fulfilled' && ovRes.value.length) {
        combined.push(...ovRes.value);
        sources.push('nearby-names');
      }

      // Few matches? widen the nearby-name search to ~60 km and try Nominatim inside a box around the map
      if (useOverpass && combined.length < 4) {
        const [wideOv, boxNom] = await Promise.allSettled([
          searchOverpassCached(nameQ, searchLat, searchLng, areaPt ? 25000 : 60000),
          searchNominatim(nameQ, { biasLat: searchLat, biasLng: searchLng, scope: 'india_only', d: 0.5, bounded: true }),
        ]);
        if (wideOv.status === 'fulfilled' && wideOv.value.length) { combined.push(...wideOv.value); sources.push('nearby-names-wide'); }
        if (boxNom.status === 'fulfilled' && boxNom.value.length) { combined.push(...boxNom.value); sources.push('nominatim-nearby'); }
      }

      // If India-filtered Nominatim returned too little and user searched something global, retry worldwide
      if (!opts?.worldwide && combined.length < 3 && (nomRes.status !== 'fulfilled' || nomRes.value.length < 2)) {
        try {
          const globalNom = await searchNominatim(q, { biasLat, biasLng, scope: 'global' });
          if (globalNom.length) {
            combined.push(...globalNom);
            sources.push('nominatim-global');
          }
        } catch (_) {}
      }

      let ranked = dedupeAndRank(combined, nameQ, searchLat, searchLng, preferIndia);
      // Place isn't in the map data at all (new building, small school...). Offer the area itself so the user can still add it.
      if (areaPt && !ranked.some((r) => r.source === 'overpass' || r.source === 'nominatim-nearby')) {
        ranked = ranked.concat([{
          name: parts[0].replace(/\b\w/g, (c) => c.toUpperCase()),
          displayName: `Not on the map - uses the centre of ${areaText} (move the pin later if needed)`,
          lat: areaPt.lat,
          lng: areaPt.lng,
          type: 'Approx. area',
          distKm: null,
          source: 'area-approx',
        }]);
      }
      const bothFailed = photonRes.status === 'rejected' && nomRes.status === 'rejected' && (ovRes.status === 'rejected' || !useOverpass);
      const error = (bothFailed && !ranked.length)
        ? 'Online place search unavailable. Click the map, paste lat,lng coordinates, or try a major Indian city name.'
        : (bothFailed && ranked.length)
          ? 'Showing offline city list — live search is temporarily unreachable.'
          : null;

      return { results: ranked, error, sources };
    },

    /**
     * Reverse geocoding for a map click or GPS lock.
     */
    async reverseGeocode(lat, lng) {
      const url = `${C.nominatimBaseUrl}/reverse?format=json&lat=${lat}&lon=${lng}&zoom=16`;
      try {
        const res = await fetchWithTimeout(url, { headers: { Accept: 'application/json' } }, 5000);
        if (!res.ok) return null;
        const data = await res.json();
        if (!data) return null;
        const addr = data.address || {};
        const primary = addr.suburb || addr.neighbourhood || addr.road || addr.village || addr.town || addr.city_district || addr.city || data.name;
        const city = addr.city || addr.town || addr.state_district || addr.state;
        if (primary && city && primary !== city) return `${primary}, ${city}`;
        return primary || (data.display_name ? data.display_name.split(',').slice(0, 2).join(', ') : null);
      } catch (_) {
        return null;
      }
    },

    /**
     * Gets user's current position via browser Geolocation API, caches it in
     * localStorage so future map loads start at their city immediately.
     */
    locateUser(opts) {
      return new Promise((resolve, reject) => {
        if (!navigator.geolocation) {
          reject(new Error('Geolocation is not supported by this browser. Search your city above instead.'));
          return;
        }
        navigator.geolocation.getCurrentPosition(
          async (pos) => {
            const lat = pos.coords.latitude;
            const lng = pos.coords.longitude;
            const accuracy = pos.coords.accuracy;
            const cached = S.setLastLocation({ lat, lng, accuracy, label: 'Your location', source: 'gps' });
            resolve(cached);
            // Upgrade label asynchronously (non-blocking)
            if (!opts || opts.reverse !== false) {
              const pretty = await R.reverseGeocode(lat, lng);
              if (pretty) S.setLastLocation({ lat, lng, accuracy, label: pretty, source: 'gps' });
            }
          },
          (err) => {
            if (err.code === 1) {
              reject(new Error('Location permission denied. Allow location access or search your city in the box above.'));
            } else {
              reject(new Error('Could not detect your GPS location right now. Search your city or click the map.'));
            }
          },
          { enableHighAccuracy: false, timeout: 10000, maximumAge: 180000 }
        );
      });
    },

    /**
     * Determines the smartest initial center for a NEW map:
     *   1. Cached user location (GPS or last picked place)
     *   2. Selected city preset from Settings (ONLY if user explicitly picked one)
     *   3. India overview fallback
     */
    getSmartInitialCenter() {
      const last = S.getLastLocation();
      if (last) return { center: [last.lat, last.lng], zoom: C.mapCityZoom, label: last.label, source: last.source };
      const settings = S.getSettings();
      const cityKey = settings && settings.city;
      const preset = cityKey && C.cityPresets[cityKey];
      if (preset && settings.pricesLastUpdated) {
        const match = (C.majorPlaces || []).find((p) => p.name.toLowerCase().includes(preset.label.toLowerCase().replace('new ', '')));
        if (match && cityKey !== C.defaultCity) {
          return { center: [match.lat, match.lng], zoom: 12, label: match.name, source: 'settings_city' };
        }
      }
      return { center: C.mapDefaultCenter, zoom: C.mapDefaultZoom, label: 'India', source: 'default' };
    },

    /**
     * Calls OSRM public API with alternatives=true for an ordered list of stops.
     * Falls back cleanly to straight-line × 1.3 if OSRM is unreachable.
     */
    async fetchRoute(stops, modeId, wantAlternatives) {
      if (!Array.isArray(stops) || stops.length < 2) {
        return { routes: [], fallback: false, error: null };
      }
      const mode = C.modes[modeId] || C.modes.petrol_car;
      const profile = mode.osrmProfile || 'car';
      const coords = stops.map((s) => `${Number(s.lng).toFixed(6)},${Number(s.lat).toFixed(6)}`).join(';');
      const altFlag = wantAlternatives !== false ? 'true' : 'false';
      const url = `${C.osrmBaseUrl}/${profile}/${coords}?overview=full&geometries=geojson&alternatives=${altFlag}&steps=false`;

      try {
        const res = await fetchWithTimeout(url, { headers: { Accept: 'application/json' } }, C.apiTimeoutMs);
        if (!res.ok) throw new Error(`OSRM HTTP ${res.status}`);
        const data = await res.json();
        if (data.code !== 'Ok' || !Array.isArray(data.routes) || !data.routes.length) {
          throw new Error(data.message || 'No route found');
        }
        const routes = data.routes.map((rt, idx) => {
          const distanceKm = U.round(rt.distance / 1000, 2);
          let durationMin = Math.round(rt.duration / 60);
          if (profile === 'car' && mode.avgSpeedKmh) {
            const realisticCityMin = Math.round((distanceKm / mode.avgSpeedKmh) * 60 + (mode.waitMinutes || 0));
            durationMin = Math.max(2, Math.round(idx === 0 ? realisticCityMin : (rt.duration / data.routes[0].duration) * realisticCityMin));
          }
          const polyline = (rt.geometry && rt.geometry.coordinates || []).map(([lng, lat]) => [lat, lng]);
          return {
            id: `osrm_${idx}`,
            label: idx === 0 ? 'Primary route' : `Alternative route ${idx}`,
            distanceKm,
            durationMin,
            polyline,
            isFallback: false,
            rawDurationSec: rt.duration,
          };
        });
        return { routes, fallback: false, error: null };
      } catch (err) {
        const estKm = U.estimateRoadDistanceKm(stops, C.straightLineDetourFactor);
        const estMin = Math.max(2, Math.round((estKm / mode.avgSpeedKmh) * 60 + (mode.waitMinutes || 0)));
        const straightPoly = stops.map((s) => [Number(s.lat), Number(s.lng)]);
        return {
          routes: [{
            id: 'fallback_0',
            label: 'Estimated route (straight-line × 1.3)',
            distanceKm: estKm,
            durationMin: estMin,
            polyline: straightPoly,
            isFallback: true,
          }],
          fallback: true,
          error: 'Live routing API unreachable — using straight-line × 1.3 distance estimate.',
        };
      }
    },

    isLeafletReady() {
      return typeof window.L !== 'undefined' && typeof window.L.map === 'function';
    },

    createMap(containerEl, opts) {
      if (!containerEl) return null;
      if (!R.isLeafletReady()) {
        containerEl.innerHTML = `<div class="empty-state" style="height:100%;display:grid;place-content:center;border-radius:12px">
          <div class="muted text-sm">${window.GR.icon('wifiOff', 24)}<br>Map tiles unavailable offline — schematic route preview shown below.</div>
        </div>`;
        return { isFallback: true, renderRoute: (stops, poly) => R.renderSvgSchematic(containerEl, stops, poly), destroy() {} };
      }
      const center = (opts && opts.center) || C.mapDefaultCenter;
      const zoom = (opts && opts.zoom) || C.mapDefaultZoom;
      const map = L.map(containerEl, {
        zoomControl: true,
        attributionControl: true,
        scrollWheelZoom: opts && opts.scrollWheelZoom != null ? opts.scrollWheelZoom : false,
        minZoom: 3,
        maxZoom: 17,
      }).setView(center, zoom);
      R._lastMap = map;

      L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', {
        maxZoom: 17,
        maxNativeZoom: 16,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">Esri</a>',
      }).addTo(map);

      return map;
    },

    drawUserMarker(map, loc) {
      if (!map || map.isFallback || !loc || loc.lat == null || loc.lng == null) return null;
      const icon = L.divIcon({
        className: '',
        html: `<div class="gr-user-dot" title="Your current location"></div>`,
        iconSize: [20, 20],
        iconAnchor: [10, 10],
      });
      const marker = L.marker([loc.lat, loc.lng], { icon, interactive: true }).addTo(map);
      marker.bindPopup(`<strong>You are here</strong><br><span style="font-size:12px;color:#555">${U.escapeHtml(loc.label || 'Current location')}</span>`);
      return marker;
    },

    makePinIcon(label, kind) {
      return L.divIcon({
        className: '',
        html: `<div class="gr-pin ${kind || 'stop'}">${U.escapeHtml(label)}</div>`,
        iconSize: kind === 'stop' ? [26, 26] : [30, 30],
        iconAnchor: kind === 'stop' ? [13, 13] : [15, 15],
        popupAnchor: [0, -14],
      });
    },

    drawRouteOnMap(map, stops, polyline, altPolyline, isFallbackLine) {
      if (!map) return null;
      if (map.isFallback) {
        map.renderRoute(stops, polyline);
        return null;
      }
      const layer = L.layerGroup().addTo(map);
      if (Array.isArray(altPolyline) && altPolyline.length >= 2) {
        L.polyline(altPolyline, {
          color: '#0284c7',
          weight: 5,
          opacity: 0.72,
          dashArray: '8 8',
        }).addTo(layer);
      }
      if (Array.isArray(polyline) && polyline.length >= 2) {
        L.polyline(polyline, {
          color: '#0f8a5f',
          weight: 5,
          opacity: 0.9,
          dashArray: isFallbackLine ? '7 8' : null,
        }).addTo(layer);
      }
      const boundsPts = [];
      (stops || []).forEach((s, idx) => {
        if (s.lat == null || s.lng == null) return;
        const isFirst = idx === 0;
        const isLast = idx === stops.length - 1 && stops.length > 1;
        const kind = isFirst ? 'start' : isLast ? 'end' : 'stop';
        const label = isFirst ? 'S' : isLast ? 'E' : String(idx);
        const marker = L.marker([s.lat, s.lng], { icon: R.makePinIcon(label, kind) }).addTo(layer);
        marker.bindPopup(`<strong>${idx + 1}. ${U.escapeHtml(s.name || 'Stop')}</strong><br><span style="font-size:12px;color:#555">${Number(s.lat).toFixed(4)}, ${Number(s.lng).toFixed(4)}</span>`);
        boundsPts.push([s.lat, s.lng]);
      });
      if (Array.isArray(polyline)) {
        polyline.forEach((pt) => boundsPts.push(pt));
      }
      if (boundsPts.length >= 2) {
        map.fitBounds(L.latLngBounds(boundsPts), { padding: [34, 34], maxZoom: 15 });
      } else if (boundsPts.length === 1) {
        map.setView(boundsPts[0], 14);
      }
      return layer;
    },

    renderSvgSchematic(el, stops, polyline) {
      const pts = (polyline && polyline.length >= 2) ? polyline : (stops || []).map((s) => [s.lat, s.lng]);
      if (!pts.length) {
        el.innerHTML = `<div class="muted text-sm" style="padding:32px;text-align:center">No route coordinates saved yet.</div>`;
        return;
      }
      let minLat = Infinity, maxLat = -Infinity, minLng = Infinity, maxLng = -Infinity;
      pts.forEach(([lat, lng]) => {
        minLat = Math.min(minLat, lat); maxLat = Math.max(maxLat, lat);
        minLng = Math.min(minLng, lng); maxLng = Math.max(maxLng, lng);
      });
      const pad = 32, W = 600, H = 260;
      const dx = Math.max(0.001, maxLng - minLng);
      const dy = Math.max(0.001, maxLat - minLat);
      const proj = ([lat, lng]) => [
        pad + ((lng - minLng) / dx) * (W - pad * 2),
        H - pad - ((lat - minLat) / dy) * (H - pad * 2),
      ];
      const pathD = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${proj(p).map((n) => n.toFixed(1)).join(',')}`).join(' ');
      const circles = (stops || []).map((s, idx) => {
        const [x, y] = proj([s.lat, s.lng]);
        const isFirst = idx === 0;
        const isLast = idx === stops.length - 1 && stops.length > 1;
        const fill = isFirst ? '#0f8a5f' : isLast ? '#dc2626' : '#0d9488';
        const lbl = isFirst ? 'S' : isLast ? 'E' : String(idx);
        return `<g><circle cx="${x}" cy="${y}" r="11" fill="${fill}" stroke="#fff" stroke-width="2"/><text x="${x}" y="${y + 4}" text-anchor="middle" font-size="10" font-weight="700" fill="#fff">${lbl}</text></g>`;
      }).join('');
      el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:100%;background:var(--bg-subtle)" role="img" aria-label="Schematic route map with numbered stops">
        <path d="${pathD}" fill="none" stroke="#0f8a5f" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
        ${circles}
        <text x="12" y="20" font-size="11" fill="var(--text-muted)">Offline schematic preview (OpenStreetMap tiles unavailable)</text>
      </svg>`;
    },
  };

  window.GR.routing = R;
})();
