// Compteurs agrégés : conserver les données A/B/C historiques et étendre la liste sans migration.
const LANDING_VARIANT_COUNT = 4;
function landingCounts_() {
  const totals = JSON.parse(
    PropertiesService.getScriptProperties().getProperty('landing_abc') || '[[0,0],[0,0],[0,0]]',
  );
  while (totals.length < LANDING_VARIANT_COUNT) totals.push([0, 0]);
  return totals;
}

function countLanding_(variant, index) {
  const totals = landingCounts_();
  totals[variant - 1][index]++;
  PropertiesService.getScriptProperties().setProperty('landing_abc', JSON.stringify(totals));
}

function landingLimit_(key, max) {
  const cache = CacheService.getScriptCache();
  const bucket = key + Math.floor(Date.now() / 60000);
  const n = Number(cache.get(bucket) || 0);
  if (n >= max) throw new Error('Trop de demandes. Réessayez dans une minute.');
  cache.put(bucket, String(n + 1), 120);
}

// Identifiant de session éphémère par onglet, sans IP ni profil.
function landingVisit(id, variant) {
  if (typeof id !== 'string' || !/^[a-f0-9-]{36}$/.test(id) || !Number.isInteger(variant) || variant < 1 || variant > LANDING_VARIANT_COUNT) return false;
  const key = 'abc|' + id,
    cache = CacheService.getScriptCache();
  if (!cache.get(key)) {
    landingLimit_('visites|', 120);
    cache.put(key, String(variant), 1800);
    countLanding_(variant, 0);
  }
  return true;
}

function applications_() {
  const cache = CacheService.getScriptCache();
  return JSON.parse(cache.get('requests') || '[]')
    .map((id) => JSON.parse(cache.get('request|' + id) || 'null'))
    .filter(Boolean);
}

function requestAdmission(email, trap, visit) {
  if (
    trap !== '' ||
    typeof email !== 'string' ||
    email.length > 160 ||
    !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email)
  )
    throw new Error('Vérifiez votre adresse e-mail.');
  landingLimit_('admissions|', 10);
  const cache = CacheService.getScriptCache(),
    rows = applications_();
  email = email.toLowerCase();
  if (rows.some((r) => r.email === email)) return true;
  if (rows.length >= 100) throw new Error('Les demandes sont momentanément fermées.');
  const id = Utilities.getUuid(),
    created = Date.now();
  cache.put('request|' + id, JSON.stringify({ id, email, created }), 604800);
  cache.put('requests', JSON.stringify(rows.map((r) => r.id).concat(id)), 604800);
  if (typeof visit === 'string' && /^[a-f0-9-]{36}$/.test(visit)) {
    const variant = Number(cache.get('abc|' + visit));
    if (variant) {
      countLanding_(variant, 1);
      cache.put('abc|' + visit, '0', 1800);
    }
  }
  return true;
}

function decideAdmission(cred, id, action) {
  ownerOnly_(cred);
  const row = applications_().find((r) => r.id === id);
  if (!row) throw new Error('Demande expirée.');
  const cache = CacheService.getScriptCache();
  if (action === 'reject') {
    cache.remove('request|' + id);
    return true;
  }
  if (action !== 'accept' || row.code) throw new Error('Décision invalide.');
  row.code = 'A' + Utilities.getUuid().replace(/-/g, '').toUpperCase();
  row.expires = Math.min(row.created + 604800000, Date.now() + 48 * 3600000);
  cache.put('request|' + id, JSON.stringify(row), Math.ceil((row.expires - Date.now()) / 1000));
  return true;
}
