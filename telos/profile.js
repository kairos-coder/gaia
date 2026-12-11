// ═══ profile.js — the house profile & journal, on this phone only ═══
// The profile lives in browser localStorage on the web (native SharedPreferences in the app) behind the
// DivinationStore bridge RoomActivity/MainActivity attach. It is never
// written to WebView storage, never synced, never transmitted. When the
// bridge is absent (a page opened outside the app), everything degrades
// to page memory — nothing persists, nothing breaks.
// Profile shape: { name, birthDate, birthTime, placeName, lat, lon, tz,
//                  sunSign, moonSign, ascSign,
//                  currentPlaceName, currentLat, currentLon, currentAt }
// Either surface may write it part by part — Classic Draw on enter,
// Telos in conversation, any room when location is shared — and partial
// saves MERGE into the one profile. Delete-wholly is the only erase.
// ONE profile for the whole house: Telos asks and writes it, the daily
// horoscope features its Sun sign, every draw opens under its chart,
// the sky panel and zodiac room read it. The derived signs are computed
// on-device at save time and stored with it, so every room reads the
// same three signs without recomputing — change it once, everywhere sees.
// Journal entries are appended natively; rooms only ever ask for the count.
window.HouseProfile = (() => {
  const bridge = () => (typeof window !== 'undefined' && window.DivinationStore) ? window.DivinationStore : null;
  let memProfile = null;      // fallback when no bridge (outside the app)
  const LS_KEY = 'ealdforn-house-profile-v1';
  function lsGet(){ try{ const r=localStorage.getItem(LS_KEY); return r?JSON.parse(r):null; }catch(e){ return null; } }
  function lsSet(v){ try{ if(v) localStorage.setItem(LS_KEY, JSON.stringify(v)); else localStorage.removeItem(LS_KEY); }catch(e){} }
  let memJournal = 0;

  function get() {
    const b = bridge();
    if (b) {
      try {
        const raw = b.getProfile();
        if (!raw) return null;
        const p = JSON.parse(raw);
        return p && (p.birthDate || p.name || p.placeName || p.currentPlaceName) ? p : null;
      } catch (e) { return null; }
    }
    return memProfile || lsGet();
  }
  // Merge-save: only the fields present in p are written; everything
  // else in the one profile stands. Entering a birth date in Classic
  // and a birth place to Telos completes one chart, never two profiles.
  function save(p) {
    const cur = get() || {};
    const clean = {
      name: cur.name || '', birthDate: cur.birthDate || '', birthTime: cur.birthTime || '',
      placeName: cur.placeName || '', lat: cur.lat != null ? cur.lat : null,
      lon: cur.lon != null ? cur.lon : null, tz: cur.tz || '',
      sunSign: cur.sunSign || '', moonSign: cur.moonSign || '', ascSign: cur.ascSign || '',
      currentPlaceName: cur.currentPlaceName || '',
      currentLat: cur.currentLat != null ? cur.currentLat : null,
      currentLon: cur.currentLon != null ? cur.currentLon : null,
      currentAt: cur.currentAt || ''
    };
    const has = k => Object.prototype.hasOwnProperty.call(p, k);
    if (has('name')) clean.name = (p.name || '').trim();
    if (has('birthDate')) clean.birthDate = p.birthDate || '';
    if (has('birthTime')) clean.birthTime = p.birthTime || '';
    if (has('placeName')) clean.placeName = (p.placeName || '').trim();
    if (has('lat')) clean.lat = (p.lat === null || p.lat === undefined || p.lat === '') ? null : Number(p.lat);
    if (has('lon')) clean.lon = (p.lon === null || p.lon === undefined || p.lon === '') ? null : Number(p.lon);
    if (has('tz')) clean.tz = p.tz || '';
    if (has('currentPlaceName')) clean.currentPlaceName = (p.currentPlaceName || '').trim();
    if (has('currentLat')) clean.currentLat = (p.currentLat === null || p.currentLat === '') ? null : Number(p.currentLat);
    if (has('currentLon')) clean.currentLon = (p.currentLon === null || p.currentLon === '') ? null : Number(p.currentLon);
    if (has('currentAt')) clean.currentAt = p.currentAt || '';
    // Derive the three signs from the house ephemeris and store them
    // with the profile — the single source every room reads.
    const chart = natalChart(clean);
    if (chart) {
      clean.sunSign = chart.sun.sign;
      clean.moonSign = chart.moon.sign;
      clean.ascSign = chart.asc ? chart.asc.sign : '';
    } else if (!clean.birthDate) {
      clean.sunSign = ''; clean.moonSign = ''; clean.ascSign = '';
    }
    const b = bridge();
    if (b) { try { b.saveProfile(JSON.stringify(clean)); } catch (e) {} }
    memProfile = clean; if(!b) lsSet(clean);
    return clean;
  }
  // Current place, saved when location is shared so rooms don't re-ask
  // every time; refreshed on the next share. On-device only, always.
  function saveCurrentPlace(lat, lon, name) {
    return save({ currentLat: lat, currentLon: lon,
                  currentPlaceName: name || '',
                  currentAt: new Date().toISOString() });
  }
  function currentPlace() {
    const p = get();
    if (p && p.currentLat != null && p.currentLon != null)
      return { lat: p.currentLat, lon: p.currentLon, name: p.currentPlaceName || '', at: p.currentAt || '' };
    return null;
  }
  function clear() {
    const b = bridge();
    if (b) { try { b.clearProfile(); } catch (e) {} }
    memProfile = null; lsSet(null);
  }
  function addJournalEntry(entry) {
    const b = bridge();
    if (b) { try { b.addJournalEntry(JSON.stringify(entry)); } catch (e) {} }
    memJournal++;
  }
  function journalCount() {
    const b = bridge();
    if (b) { try { return b.journalCount(); } catch (e) {} }
    return memJournal;
  }
  // Export is the seeker's own hand: the native side opens the share sheet.
  function exportOut() {
    const b = bridge();
    if (b && b.exportProfile) { try { b.exportProfile(); return true; } catch (e) {} }
    return false;
  }
  // The natal chart, cast for the birthplace and staying there. Needs
  // sky.js (Astro) loaded; returns null without a birth date. The chart
  // sets the scene for every draw and reading in the house.
  function natalChart(p) {
    p = p || get();
    if (!p || !p.birthDate || typeof Astro === 'undefined') return null;
    try {
      const bp = p.birthDate.split('-').map(Number);
      let utcMs;
      if (p.birthTime && p.lat != null && p.lon != null) {
        const th = p.birthTime.split(':').map(Number);
        if (p.tz) { try { utcMs = Astro.zonedTimeToUtc(p.tz, bp[0], bp[1], bp[2], th[0], th[1]); } catch (e) { utcMs = null; } }
        if (utcMs == null) { try { utcMs = Astro.deviceZonedTimeToUtc(bp[0], bp[1], bp[2], th[0], th[1]); } catch (e) { utcMs = Date.UTC(bp[0], bp[1] - 1, bp[2], 12); } }
      } else utcMs = Date.UTC(bp[0], bp[1] - 1, bp[2], 12);
      const dt = new Date(utcMs);
      const canAsc = !!(p.birthTime && p.lat != null && p.lon != null);
      return Astro.chart(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate(),
                         dt.getUTCHours() + dt.getUTCMinutes() / 60,
                         canAsc ? p.lat : null, canAsc ? p.lon : null);
    } catch (e) { return null; }
  }
  // One line of scene: Sun, Moon, Rising, and the ground it was cast on.
  function sceneLine(p) {
    p = p || get();
    const c = natalChart(p);
    if (!c) return '';
    const parts = ['☉ ' + c.sun.sign, '☽ ' + c.moon.sign];
    if (c.asc) parts.push('↑ ' + c.asc.sign + ' rising');
    let born = '';
    if (p.placeName) {
      let hit = null;
      try { hit = HouseGazetteer.find(p.placeName); } catch (e) {}
      born = ' — born under ' + (hit ? hit.name + ', ' + hit.region.replace(/, USA$/, '') : p.placeName);
    }
    return parts.join(' · ') + born;
  }
  return { get, save, clear, addJournalEntry, journalCount, exportOut, natalChart, sceneLine, saveCurrentPlace, currentPlace, hasBridge: () => !!bridge() };
})();
