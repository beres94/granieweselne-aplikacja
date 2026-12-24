'use strict';
/* Wersja na telefon: zamiast serwera na Macu łączy się wprost z Meta. Reguły muszą być takie same jak w serwer.py. */
const GRAPH = location.hostname === 'localhost' ? '/graph' : 'https://graph.facebook.com/v27.0';
const WIAD = 'onsite_conversion.messaging_conversation_started_7d', PRZED = 'DJ | ';
const STALE = {app_id: '2701962093607648', waluta: 'PLN', strona_id: '477378558795923', ig_id: '17841470983251216', ig_nazwa: 'dj_piotrberesinski', limit_dzienny: 50, platnik: 'Piotr Beresiński', token_do: null, demo: false, ma_token: true, uprawnienia: []};
const CEL_META = {messenger: ['OUTCOME_ENGAGEMENT', 'MESSENGER', 'CONVERSATIONS', ['facebook', 'instagram']], instagram: ['OUTCOME_ENGAGEMENT', 'INSTAGRAM_DIRECT', 'CONVERSATIONS', ['instagram']],
  post: ['OUTCOME_ENGAGEMENT', 'ON_POST', 'POST_ENGAGEMENT', null], rolka: ['OUTCOME_ENGAGEMENT', 'ON_VIDEO', 'THRUPLAY', null], strona: ['OUTCOME_TRAFFIC', 'WEBSITE', 'LINK_CLICKS', ['facebook', 'instagram']]};
const PO_POLSKU = {190: 'Połączenie z Meta wygasło. Połącz telefon ponownie z Maca.', 10: 'Brak potrzebnych uprawnień. Połącz konto ponownie na Macu.', 200: 'Brak uprawnień do tego konta reklamowego lub strony.', 294: 'Brak uprawnienia do reklam. Połącz konto ponownie na Macu.',
  613: 'Meta przyjmuje zmiany co pół minuty. Odczekaj chwilę i spróbuj ponownie.', 4: 'Meta chwilowo ogranicza liczbę zapytań. Spróbuj za kilkanaście minut.', 17: 'Meta chwilowo ogranicza liczbę zapytań. Spróbuj za kilkanaście minut.', 80004: 'Meta chwilowo ogranicza liczbę zapytań. Spróbuj za kilkanaście minut.'};
const pamiec = {czytaj: (k, d) => { try { return JSON.parse(localStorage.getItem('dj-reklamy-' + k)) ?? d; } catch { return d; } }, zapisz: (k, v) => localStorage.setItem('dj-reklamy-' + k, JSON.stringify(v))};
let POL = null; // odszyfrowane połączenie, tylko w pamięci
const GRAPH_FILM = GRAPH.replace('//graph.', '//graph-video.');
const zdjecia = {}, filmy = {}; // filmy: id -> {plik, vid}; vid pojawia się po wgraniu, żeby ponowna próba nie wysyłała go drugi raz
const zle = t => { throw Error(t); };

const bladMeta = e => PO_POLSKU[e.code] || `Meta: ${e.error_user_title ? e.error_user_title + '. ' : ''}${e.error_user_msg || e.message || 'nieznany błąd'} (kod ${e.code ?? '?'})`;
async function g(metoda, sciezka, d = {}, tok) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(d)) if (v !== undefined && v !== null) q.set(k, typeof v === 'object' || typeof v === 'boolean' ? JSON.stringify(v) : String(v));
  let r, o;
  try {
    r = await fetch(`${GRAPH}/${sciezka}${metoda !== 'POST' && [...q].length ? '?' + q : ''}`, {method: metoda, headers: {Authorization: 'Bearer ' + (tok || POL.token)}, body: metoda === 'POST' ? q : undefined, credentials: 'omit', cache: 'no-store'});
    o = await r.json();
  } catch { zle('Nie mogę połączyć się z Meta. Sprawdź internet. Jeśli to była zmiana, odśwież listę przed ponowieniem.'); }
  if (o.error) zle(bladMeta(o.error));
  if (!r.ok) zle(`Meta odpowiedziała błędem ${r.status}.`);
  return o;
}
async function wszystkie(sciezka, d) {
  const w = []; let after;
  for (let i = 0; i < 5; i++) { const o = await g('GET', sciezka, {...d, after}); w.push(...(o.data || [])); after = o.paging?.cursors?.after; if (!o.paging?.next || !after) break; }
  return w;
}
const liczba = (x, od, max, n) => { const v = x === '' || x === null || x === undefined ? NaN : Number(x); if (!Number.isFinite(v)) zle(`${n}: podaj liczbę.`); if (v < od || v > max) zle(`${n}: podaj wartość od ${od} do ${max}.`); return v; };
const zaDni = (dni, minut) => new Date(Date.now() + dni * 864e5 + minut * 6e4).toISOString().slice(0, 19) + '+0000';
const data = x => { const d = new Date(x); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

async function kampanie() {
  const l = await wszystkie(S.konto + '/campaigns', {limit: 50, fields: 'id,name,status,start_time,daily_budget,lifetime_budget,adsets.limit(25){id,daily_budget,lifetime_budget,start_time,end_time,destination_type,status},ads.limit(25){id,effective_status,creative{id,thumbnail_url}}'});
  // konto jest wspólne z zespołem: pokazujemy i zmieniamy tylko reklamy DJ-a
  return l.filter(k => k.name.startsWith(PRZED)).map(k => {
    const zest = k.adsets?.data || [], rek = k.ads?.data || [];
    const zr = +k.daily_budget || +k.lifetime_budget ? [k] : zest.filter(z => z.status !== 'PAUSED' || zest.length === 1);
    const dziennie = zr.reduce((a, z) => { if (+z.daily_budget) return a + z.daily_budget / 100; if (!+z.lifetime_budget) return a;
      const o = z.start_time || k.start_time, d = z.end_time || zest[0]?.end_time; return a + z.lifetime_budget / 100 / (o && d ? Math.max(1, (new Date(d) - new Date(o)) / 864e5) : 1); }, 0);
    const kon = zest.map(z => z.end_time).filter(Boolean), koniec = kon.length && kon.length === zest.length ? new Date(Math.max(...kon.map(x => new Date(x)))) : null;
    const st = new Set(rek.map(r => r.effective_status)), wTrakcie = ['PENDING_REVIEW', 'IN_PROCESS', 'PREAPPROVED'].some(x => st.has(x));
    const stan = koniec && koniec < new Date() ? 'zakonczona' : k.status !== 'ACTIVE' ? 'wstrzymana' : st.size && [...st].every(x => x === 'DISAPPROVED' || x === 'WITH_ISSUES') ? 'odrzucona' : wTrakcie && !st.has('ACTIVE') ? 'sprawdzanie' : rek.length && !wTrakcie && !st.has('ACTIVE') ? 'nieaktywna' : 'aktywna';
    return {id: k.id, nazwa: k.name, wlaczona: k.status === 'ACTIVE', stan, cel: {MESSENGER: 'wiadomosci', INSTAGRAM_DIRECT: 'wiadomosci', WHATSAPP: 'wiadomosci', ON_VIDEO: 'obejrzenia', ON_POST: 'reakcje'}[zest[0]?.destination_type] || 'klikniecia',
      dziennie: Math.round(dziennie * 100) / 100, koniec: koniec ? koniec.toISOString() : null, miniatura: rek.find(r => r.creative?.thumbnail_url)?.creative.thumbnail_url || null, zestaw: zest.length === 1 && +zest[0].daily_budget ? zest[0].id : null};
  });
}
const rozbij = (w = {}) => { const a = Object.fromEntries((w.actions || []).map(x => [x.action_type, +x.value]));
  return {wydano: +(w.spend || 0), wyswietlenia: +(w.impressions || 0), zasieg: +(w.reach || 0), czestosc: +(+(w.frequency || 0)).toFixed(2), klikniecia: +(w.inline_link_clicks || 0), wiadomosci: a[WIAD] || 0, reakcje: a.post_engagement || 0, obejrzenia: (w.video_thruplay_watched_actions || []).reduce((s, x) => s + +x.value, 0)}; };
async function przeglad(ile) {
  const dni = Array.from({length: ile}, (_, i) => { const d = new Date(); d.setDate(d.getDate() - (ile - 1 - i)); return data(d); });
  const pola = 'spend,impressions,reach,frequency,inline_link_clicks,actions,video_thruplay_watched_actions', s = S.konto + '/insights';
  const w = {limit: 200, time_range: {since: dni[0], until: dni[ile - 1]}, filtering: [{field: 'campaign.name', operator: 'CONTAIN', value: PRZED.trim()}]};
  const [lista, per, dz, razem, sal] = await Promise.all([kampanie(), wszystkie(s, {...w, level: 'campaign', fields: 'campaign_id,' + pola}), wszystkie(s, {...w, time_increment: 1, fields: pola}), wszystkie(s, {...w, fields: pola}), saldo()]);
  const rez = pamiec.czytaj('rezerwacje', {});
  for (const k of lista) { k.wyniki = rozbij(per.find(x => x.campaign_id === k.id)); k.rezerwacje = rez[k.id] || {liczba: 0, wartosc: 0}; }
  return {kampanie: lista, saldo: sal, razem: rozbij(razem[0]), seria: dni.map(d => { const r = rozbij(dz.find(x => x.date_start === d)); return {dzien: d, wydano: r.wydano, wiadomosci: r.wiadomosci}; }),
    aktywne_dziennie: lista.filter(k => k.wlaczona && k.stan !== 'zakonczona').reduce((a, k) => a + k.dziennie, 0)};
}
async function saldo() {
  const k = await g('GET', S.konto, {fields: 'amount_spent,spend_cap,balance,is_prepay_account,funding_source_details{display_string}'}), wydano = (k.amount_spent || 0) / 100;
  const m = (k.funding_source_details?.display_string || '').match(/\(\D*(\d[\d\s.,]*[.,]\d\d)(?!\d)/);
  const dostepne = !k.is_prepay_account ? null : m ? m[1].replace(/\D/g, '') / 100 : Math.max(0, (k.spend_cap || 0) / 100 - wydano);
  const wplacono = dostepne === null ? null : (k.spend_cap || 0) / 100 || wydano + dostepne;
  if (wplacono !== null) { // Meta nie podaje listy wpłat, więc notujemy zmiany sumy
    const w = pamiec.czytaj('wplaty', {}), x = w[S.konto] ??= {razem: wplacono, lista: []}, roznica = +(wplacono - x.razem).toFixed(2);
    if (roznica) { x.lista.unshift({kiedy: new Date().toISOString(), kwota: roznica}); x.razem = wplacono; }
    pamiec.zapisz('wplaty', w);
  }
  return {wydano, dostepne, do_zaplaty: (k.balance || 0) / 100, wplacono};
}
async function finanseMeta() {
  const w = {date_preset: 'maximum', time_increment: 'monthly', fields: 'spend', limit: 100}, mies = {};
  const [s, kamp, razem, dj] = await Promise.all([saldo(), kampanie(), wszystkie(S.konto + '/insights', w), wszystkie(S.konto + '/insights', {...w, filtering: [{field: 'campaign.name', operator: 'CONTAIN', value: PRZED.trim()}]})]);
  for (const [pole, l] of [['razem', razem], ['dj', dj]]) for (const x of l) (mies[x.date_start.slice(0, 7)] ??= {razem: 0, dj: 0})[pole] = +(x.spend || 0);
  const l = kamp.filter(k => k.wlaczona && k.stan !== 'zakonczona'), rez = Object.values(pamiec.czytaj('rezerwacje', {}));
  return {saldo: s, wspolne: /granieweselne/i.test(S.konto_nazwa), dj: Object.values(mies).reduce((a, m) => a + m.dj, 0), dziennie: l.reduce((a, k) => a + k.dziennie, 0),
    potrzeba: l.reduce((a, k) => a + k.dziennie * (k.koniec ? Math.max(0, (new Date(k.koniec) - Date.now()) / 864e5) : 30), 0), bez_konca: l.some(k => !k.koniec),
    rezerwacje: {liczba: rez.reduce((a, r) => a + r.liczba, 0), wartosc: rez.reduce((a, r) => a + r.wartosc, 0)},
    miesiace: Object.entries(mies).filter(([, m]) => m.razem).sort((a, b) => b[0].localeCompare(a[0])).map(([miesiac, m]) => ({miesiac, ...m})),
    wplaty: (pamiec.czytaj('wplaty', {})[S.konto]?.lista || []).slice(0, 20)};
}
function limit(lista, id, nowy) {
  const inne = lista.filter(k => k.id !== id && k.wlaczona && k.stan !== 'zakonczona').reduce((a, k) => a + k.dziennie, 0);
  if (inne + nowy > S.limit_dzienny + .001) zle(`To przekroczyłoby Twój limit ${kwota(S.limit_dzienny)} dziennie: działające reklamy mają już ${kwota(inne)}, a ta potrzebuje ${kwota(nowy)}. Zmniejsz budżet, wstrzymaj inną reklamę albo podnieś limit w Ustawieniach.`);
}
async function znajdz(id) { const l = await kampanie(), k = l.find(x => x.id === id) || zle('Nie ma już takiej reklamy. Odśwież listę.'); return [l, k]; }
async function przelacz(d) {
  const [l, k] = await znajdz(d.id);
  if (d.wlacz) {
    if (d.potwierdzam !== true) zle('Uruchomienie reklamy wymaga potwierdzenia.');
    if (k.stan === 'zakonczona') zle('Termin tej reklamy minął. Najpierw ustaw nowy czas trwania.');
    limit(l, k.id, k.dziennie);
  }
  await g('POST', k.id, {status: d.wlacz ? 'ACTIVE' : 'PAUSED'});
}
async function zmien(d) {
  const [l, k] = await znajdz(d.id);
  if (!k.zestaw) zle('Ta kampania ma nietypowy budżet. Zmień ją w Menedżerze reklam.');
  const b = liczba(d.budzet, 5, 1e5, 'Budżet dzienny'), dni = Math.trunc(liczba(d.dni, 1, 90, 'Liczba dni'));
  if (k.wlaczona) limit(l, k.id, b); else if (b > S.limit_dzienny) zle('Budżet jest wyższy niż Twój limit dzienny.');
  await g('POST', k.zestaw, {daily_budget: Math.round(b * 100), end_time: zaDni(dni, 10)});
}
const FORMATY = {aktualnosci: ['feed', 'stream'], relacje: ['story', 'story'], rolki: ['facebook_reels', 'reels']}; // [Facebook, Instagram]
function lokalizacje(l) {
  if (!l?.length) zle('Wybierz co najmniej jedno miasto.');
  const cities = [], custom_locations = [];
  for (const m of l) { const km = Math.trunc(liczba(m.km, 5, 80, 'Promień')); // miasto z wyszukiwarki Meta musi mieć co najmniej 17 km
    if (m.key) cities.push({key: String(m.key), radius: Math.max(17, km), distance_unit: 'kilometer'}); else custom_locations.push({latitude: liczba(m.lat, 48, 56, 'Miasto'), longitude: liczba(m.lon, 13, 25, 'Miasto'), radius: km, distance_unit: 'kilometer'}); }
  return {...(custom_locations.length && {custom_locations}), ...(cities.length && {cities})};
}
function wiek(d) {
  const a = Math.trunc(liczba(d.wiek_od, 18, 65, 'Wiek od')), b = Math.trunc(liczba(d.wiek_do, 18, 65, 'Wiek do'));
  if (a > b) zle('Wiek „od” jest większy niż „do”.');
  return {age_min: a, age_max: b};
}
const plec = p => p === 'kobiety' || p === 'mezczyzni' ? {genders: [p === 'kobiety' ? 2 : 1]} : {};
function tagi(l) { // wystarczy, że osoba pasuje do jednego z nich
  const w = {};
  for (const x of l || []) { const t = x.type || 'interests'; if (!/^[a-z_]+$/.test(t)) zle('Nieznany rodzaj zainteresowania.'); (w[t] ??= []).push({id: String(x.id), name: String(x.name)}); }
  return Object.keys(w).length ? {flexible_spec: [w]} : {};
}
function umiejscowienia(d, doz) {
  const plat = doz.filter(p => (d.platformy?.length ? d.platformy : doz).includes(p)), form = Object.keys(FORMATY).filter(f => d.formaty?.includes(f)), t = {publisher_platforms: plat};
  if (!plat.length) zle('Ten cel nie działa na wybranej platformie.');
  if (form.length === 1 && form[0] === 'relacje' && plat.length === 1 && plat[0] === 'facebook') zle('Meta nie pozwala wybrać samych Relacji na Facebooku. Dodaj Aktualności albo Instagram.');
  ['facebook', 'instagram'].forEach((p, i) => { if (form.length && plat.includes(p)) t[p + '_positions'] = form.map(f => FORMATY[f][i]); });
  return t;
}
const kierowanie = (d, doz) => ({geo_locations: lokalizacje(d.miejsca), ...wiek(d), ...plec(d.plec), ...tagi(d.zainteresowania), ...umiejscowienia(d, doz), targeting_automation: {advantage_audience: 0}});
function sprawdzTresc(cel, tekst, link) {
  if (!tekst) zle('Wpisz tekst reklamy.');
  if (cel === 'strona' && !/^https?:\/\/[^\s/]+\.\S+$/.test(link)) zle('Podaj pełny adres strony, np. https://twojastrona.pl');
}
function trescSpec(cel, tekst, naglowek, adres, film) {
  const [link, call_to_action] = {messenger: ['https://www.facebook.com/' + S.strona_id, {type: 'MESSAGE_PAGE', value: {app_destination: 'MESSENGER'}}], instagram: ['https://www.instagram.com/' + S.ig_nazwa, {type: 'INSTAGRAM_MESSAGE', value: {app_destination: 'INSTAGRAM_DIRECT'}}],
    strona: [adres, {type: 'LEARN_MORE', value: {link: adres}}]}[cel];
  return {page_id: S.strona_id, instagram_user_id: S.ig_id, ...(film ? {video_data: {message: tekst, ...(naglowek && {title: naglowek}), call_to_action}} : {link_data: {message: tekst, ...(naglowek && {name: naglowek}), link, call_to_action}})}; // film ma inny układ pól niż zdjęcie
}
function zbuduj(d) {
  const [objective, dest, opt, plat0] = CEL_META[d.cel] || zle('Wybierz cel reklamy.'), zr = d.zrodlo || {}, typ = zr.typ, nowe = typ === 'nowe';
  const [nazwa0, tekst, naglowek, link] = ['nazwa', 'tekst', 'naglowek', 'link'].map(x => String(d[x] || '').trim());
  if (!nazwa0) zle('Nadaj reklamie nazwę.');
  if (!['nowe', 'fb', 'ig'].includes(typ)) zle('Wybierz zdjęcie, film albo gotowy post.');
  if ((d.cel === 'post' || d.cel === 'rolka') && nowe) zle('Do tego celu wybierz gotowy post lub rolkę.');
  if (d.cel === 'rolka' && !zr.wideo) zle('Do tego celu wybierz post z filmem.');
  if ((d.cel === 'messenger' || d.cel === 'strona') && !nowe || d.cel === 'instagram' && typ === 'fb') zle('Tego celu nie można połączyć z tym postem.');
  if (nowe) sprawdzTresc(d.cel, tekst, link);
  const budzet = liczba(d.budzet, 5, 1e5, 'Budżet dzienny'), dni = Math.trunc(liczba(d.dni, 2, 90, 'Liczba dni'));
  if (budzet > S.limit_dzienny) zle(`Budżet jest wyższy niż Twój limit ${kwota(S.limit_dzienny)} dziennie. Limit zmienisz w Ustawieniach.`);
  const nazwa = nazwa0.startsWith(PRZED) ? nazwa0 : PRZED + nazwa0, platformy = plat0 || (typ === 'ig' ? ['instagram'] : ['facebook']);
  const zestaw = {name: nazwa + ' – odbiorcy', daily_budget: Math.round(budzet * 100), billing_event: 'IMPRESSIONS', optimization_goal: opt, bid_strategy: 'LOWEST_COST_WITHOUT_CAP', destination_type: dest, targeting: kierowanie(d, platformy),
    dsa_beneficiary: S.platnik, dsa_payor: S.platnik, status: 'ACTIVE', end_time: zaDni(dni, 30)};
  if (d.cel !== 'strona') zestaw.promoted_object = {page_id: S.strona_id};
  const kreacja = {name: nazwa};
  if (typ === 'fb') kreacja.object_story_id = zr.id;
  else if (typ === 'ig') { Object.assign(kreacja, {object_id: S.strona_id, instagram_user_id: S.ig_id, source_instagram_media_id: zr.id}); if (d.cel === 'instagram') kreacja.call_to_action = {type: 'INSTAGRAM_MESSAGE', value: {link: 'https://www.instagram.com'}}; }
  else kreacja.object_story_spec = trescSpec(d.cel, tekst, naglowek, link, zr.wideo);
  return [{name: nazwa, objective, status: 'PAUSED', special_ad_categories: [], buying_type: 'AUCTION', is_adset_budget_sharing_enabled: false}, zestaw, kreacja];
}
async function wgrajPlik(sp, zr) { // wysyła zdjęcie lub film i wpisuje je do treści reklamy
  if (zr.wideo) await klatka(zr.id, zr.sek); // dokładnie ta klatka, na której stoi suwak
  const o = await g('POST', S.konto + '/adimages', {bytes: zdjecia[zr.id] || zle('Nie mogę odczytać tego pliku. Dodaj go ponownie.')});
  (sp.video_data || sp.link_data).image_hash = Object.values(o.images)[0].hash;
  if (sp.video_data) sp.video_data.video_id = await wgrajFilm(filmy[zr.id] || zle('Nie mogę odczytać tego pliku. Dodaj go ponownie.'));
}
async function stanReklamy(id) {
  const [, k] = await znajdz(id), r = await g('GET', id, {fields: 'name,adsets.limit(5){id,targeting,destination_type},ads.limit(5){id,creative.thumbnail_width(600).thumbnail_height(600){id,object_story_spec,object_story_id,source_instagram_media_id,image_url,thumbnail_url}}'});
  const zest = r.adsets?.data || [], rek = r.ads?.data || [];
  if (zest.length !== 1) zle('Ta kampania ma nietypową budowę. Zmień ją w Menedżerze reklam.');
  const t = zest[0].targeting || {}, cel = {MESSENGER: 'messenger', INSTAGRAM_DIRECT: 'instagram', ON_POST: 'post', ON_VIDEO: 'rolka'}[zest[0].destination_type] || 'strona', obie = ['facebook', 'instagram'];
  const kr = rek.length === 1 && rek[0].creative || {}, sp = kr.object_story_spec || {}, stare = sp.video_data || sp.link_data;
  const stan = {id, nazwa: r.name, wlaczona: k.wlaczona, cel, dozwolone: cel === 'messenger' || cel === 'strona' ? obie : obie.filter(p => (t.publisher_platforms || obie).includes(p)), targeting: t, tresc: null, obraz: kr.image_url || stare?.image_url || kr.thumbnail_url, wideo: !!sp.video_data || cel === 'rolka'};
  if (stare && ['messenger', 'instagram', 'strona'].includes(cel)) stan.tresc = {tekst: stare.message || '', naglowek: (sp.video_data ? stare.title : stare.name) || '', link: cel === 'strona' ? stare.link || stare.call_to_action?.value?.link || '' : ''};
  return [stan, zest[0].id, rek.length === 1 ? rek[0].id : null, stare];
}
async function edytujWMeta(d) { // zapisuje tylko zmienione grupy, reszta zostaje taka, jaka jest w Meta
  if (d.potwierdzam !== true) zle('Zapisanie zmian wymaga potwierdzenia.');
  const zm = d.zmiany || {}, [s, zid, rid, stare] = await stanReklamy(d.id), t = {...s.targeting};
  const zamien = (pola, nowe) => { for (const p of pola) delete t[p]; Object.assign(t, nowe); };
  if ('miejsca' in zm) { const typy = t.geo_locations?.location_types; zamien(['geo_locations'], {geo_locations: {...lokalizacje(zm.miejsca), ...(typy && {location_types: typy})}}); }
  if ('wiek' in zm) zamien(['age_range'], wiek(zm.wiek));
  if ('plec' in zm) zamien(['genders'], plec(zm.plec));
  if ('tagi' in zm) zamien(['flexible_spec', 'interests', 'behaviors'], tagi(zm.tagi));
  if ('gdzie' in zm) zamien(Object.keys(t).filter(p => p.endsWith('_positions')), umiejscowienia(zm.gdzie, s.dozwolone));
  const kier = ['miejsca', 'wiek', 'plec', 'tagi', 'gdzie'].some(k => k in zm); let nazwa = String(zm.nazwa || '').trim(), sp = null;
  if ('nazwa' in zm && !nazwa) zle('Nadaj reklamie nazwę.');
  if (nazwa && !nazwa.startsWith(PRZED)) nazwa = PRZED + nazwa;
  if (zm.tresc) {
    if (!s.tresc || !rid) zle('Treści tej reklamy nie da się tu zmienić.');
    const [tekst, naglowek, link] = ['tekst', 'naglowek', 'link'].map(x => String(zm.tresc[x] || '').trim()), zr = zm.tresc.zrodlo;
    sprawdzTresc(s.cel, tekst, link);
    if (zr && zr.typ !== 'nowe') zle('Wybierz zdjęcie albo film.');
    sp = trescSpec(s.cel, tekst, naglowek, link, zr ? zr.wideo : !!stare.video_id);
    if (zr) await wgrajPlik(sp, zr);
    else if (stare.image_hash) Object.assign(sp.video_data || sp.link_data, {image_hash: stare.image_hash, ...(stare.video_id && {video_id: stare.video_id})});
    else zle('Meta nie podała pliku tej reklamy. Dodaj zdjęcie lub film jeszcze raz.');
  }
  if (!nazwa && !sp && !kier) zle('Nic się nie zmieniło.');
  // Meta nie pozwala poprawić istniejącej treści: powstaje nowa i zastępuje starą. Podpinamy ją na końcu, gdy reszta się uda.
  const kr = sp && (await g('POST', S.konto + '/adcreatives', {name: nazwa || s.nazwa, object_story_spec: sp})).id, zapisane = [];
  try {
    if (kier) { await g('POST', zid, {targeting: t}); zapisane.push('odbiorcy i miejsca'); }
    if (kr) { await g('POST', rid, {creative: {creative_id: kr}}); zapisane.push('treść'); }
    if (nazwa) await g('POST', s.id, {name: nazwa});
  } catch (e) { zle(`${e.message} ${zapisane.length ? `Zapisane zostało tylko: ${zapisane.join(', ')}.` : 'Nic nie zostało zmienione.'}`); }
}
async function utworzWMeta(d) {
  const [kampania, zestaw, kreacja] = zbuduj(d); let kid;
  if (d.zrodlo.typ === 'nowe') await wgrajPlik(kreacja.object_story_spec, d.zrodlo);
  try {
    const kr = (await g('POST', S.konto + '/adcreatives', kreacja)).id;
    kid = (await g('POST', S.konto + '/campaigns', kampania)).id;
    const z = (await g('POST', S.konto + '/adsets', {campaign_id: kid, ...zestaw})).id;
    await g('POST', S.konto + '/ads', {name: kampania.name, adset_id: z, creative: {creative_id: kr}, status: 'ACTIVE'});
  } catch (e) {
    if (kid) try { await g('DELETE', kid); } catch { zle(`${e.message} Na koncie została wstrzymana, niedokończona kampania „${kampania.name}”; nic nie wydaje, możesz ją usunąć.`); }
    throw e;
  }
}
const napis = t => { const b = $('#okno[open] .btn') || $('#utworz'); if (b) b.textContent = t; };
async function wgrajFilm(f) {
  let ekran; try { ekran = await navigator.wakeLock?.request('screen'); } catch { /* telefon nie pozwala: trudno */ } // wygaszony ekran przerywa wysyłanie
  try {
    f.vid ||= await new Promise((ok, nie) => {
      const x = new XMLHttpRequest(), d = new FormData(), siec = () => nie(Error('Nie udało się wgrać filmu. Sprawdź internet i spróbuj ponownie, nie wychodząc z aplikacji.'));
      d.append('source', f.plik, 'film.mp4');
      x.open('POST', `${GRAPH_FILM}/${S.konto}/advideos`); x.setRequestHeader('Authorization', 'Bearer ' + POL.token);
      x.upload.onprogress = e => e.lengthComputable && napis(e.loaded < e.total ? `Wgrywam film: ${Math.floor(e.loaded / e.total * 100)}%` : 'Meta przetwarza film…');
      x.onerror = x.onabort = siec;
      x.onload = () => { let o; try { o = JSON.parse(x.responseText); } catch { return siec(); } if (o.id) ok(o.id); else nie(Error(bladMeta(o.error || {}))); };
      x.send(d);
    });
    napis('Meta przetwarza film…');
    for (let i = 0; i < 60; i++) {
      const s = (await g('GET', f.vid, {fields: 'status'})).status?.video_status;
      if (s === 'ready') return f.vid;
      if (s === 'error') { f.vid = null; zle('Meta nie umiała przetworzyć tego filmu. Wybierz inny.'); }
      await new Promise(r => setTimeout(r, 5000));
    }
    zle('Meta długo przetwarza film. Spróbuj ponownie za kilka minut, nie zamykając aplikacji.');
  } finally { ekran?.release().catch(() => {}); }
}
let otwarty = null, kolejka = Promise.resolve(); // jeden film naraz zostaje otwarty, żeby suwak szybko pokazywał klatki
function zamknijFilm() { if (!otwarty) return; const {v, url} = otwarty; otwarty = null; v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url); }
async function klatkaFilmu(id, sek) {
  const {plik} = filmy[id] || zle('Nie mogę odczytać tego filmu. Dodaj go ponownie.');
  try {
    if (otwarty?.id !== id) { zamknijFilm(); otwarty = {id, v: document.createElement('video'), url: URL.createObjectURL(plik)}; }
    const {v, url} = otwarty, c = document.createElement('canvas');
    const czekaj = z => new Promise((ok, nie) => { const t = setTimeout(nie, 20000); v.addEventListener(z, () => { clearTimeout(t); ok(); }, {once: true}); v.addEventListener('error', () => { clearTimeout(t); nie(); }, {once: true}); });
    if (!v.src) {
      v.muted = v.playsInline = true; v.preload = 'auto';
      const gotowe = czekaj('loadeddata'); v.src = url; v.play().catch(() => {}); // iPhone wczytuje klatki dopiero po starcie
      await gotowe; v.pause();
    }
    const dlugosc = Number.isFinite(v.duration) ? v.duration : 0; sek = Math.min(sek ?? (dlugosc > 1.1 ? 1 : 0), Math.max(0, dlugosc - .1));
    const jest = czekaj('seeked'); v.currentTime = sek; await jest;
    if (!v.videoWidth) throw 0;
    const s = Math.min(1, 1920 / Math.max(v.videoWidth, v.videoHeight));
    c.width = Math.round(v.videoWidth * s); c.height = Math.round(v.videoHeight * s); c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
    const obraz = c.toDataURL('image/jpeg', .9); zdjecia[id] = obraz.split(',')[1];
    return {obraz, dlugosc, sek};
  } catch { zamknijFilm(); zle('Nie umiem otworzyć tego filmu. Dodaj plik MP4 albo MOV.'); }
}
const klatka = (id, sek) => kolejka = kolejka.catch(() => {}).then(() => klatkaFilmu(id, sek)); // po kolei, bo wszystkie przewijają ten sam film
async function film(plik) {
  if (plik.size > 500 * 1024 ** 2) zle('Film jest za duży (limit 500 MB). Skróć go albo zmniejsz jakość.');
  const id = crypto.randomUUID().replace(/-/g, ''); filmy[id] = {plik};
  return {id, typ: 'nowe', wideo: true, ...await klatka(id)};
}
async function obraz(plik) {
  const url = URL.createObjectURL(plik), im = new Image();
  try { im.src = url; await im.decode(); } catch { zle('Nie umiem otworzyć tego pliku. Dodaj zdjęcie JPG, PNG albo HEIC.'); } finally { URL.revokeObjectURL(url); }
  const s = Math.min(1, 1920 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas');
  c.width = Math.round(im.naturalWidth * s); c.height = Math.round(im.naturalHeight * s); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
  const u = c.toDataURL('image/jpeg', .9), id = crypto.randomUUID().replace(/-/g, ''); zdjecia[id] = u.split(',')[1];
  return {id, typ: 'nowe', obraz: u, wideo: false};
}
async function postyMeta(skad) {
  if (skad === 'ig') return (await g('GET', S.ig_id + '/media', {limit: 24, fields: 'id,caption,media_type,media_url,thumbnail_url,timestamp'})).data.map(m => ({id: m.id, typ: 'ig', tekst: m.caption || '', obraz: m.thumbnail_url || m.media_url, wideo: m.media_type === 'VIDEO', data: m.timestamp.slice(0, 10)}));
  const tok = (await g('GET', S.strona_id, {fields: 'access_token'})).access_token;
  return (await g('GET', S.strona_id + '/published_posts', {limit: 24, fields: 'id,message,full_picture,created_time,attachments{media_type}'}, tok)).data.filter(p => p.full_picture)
    .map(p => ({id: p.id, typ: 'fb', tekst: p.message || '', obraz: p.full_picture, data: p.created_time.slice(0, 10), wideo: String(p.attachments?.data?.[0]?.media_type || '').includes('video')}));
}
const stan = () => ({...STALE, konto: POL.konto, konto_nazwa: POL.konto_nazwa, waluta: POL.waluta || 'PLN', limit_dzienny: POL.limit_dzienny || 50, platnik: POL.platnik || STALE.platnik, ...pamiec.czytaj('ustawienia', {})});

api = async (sciezka, d) => {
  const [s, q] = sciezka.split('?'), p = new URLSearchParams(q);
  return await ({
    stan, przelacz: () => przelacz(d), zmien: () => zmien(d), utworz: () => utworzWMeta(d), klatka: () => klatka(d.id, d.sek), obraz: () => p.has('film') ? film(d) : obraz(d),
    przeglad: () => przeglad(+p.get('dni')), finanse: finanseMeta, posty: () => postyMeta(p.get('skad')),
    zasieg: async () => { const o = (await g('GET', S.konto + '/reachestimate', {targeting_spec: kierowanie(d, ['facebook', 'instagram'])})).data; return {od: o.users_lower_bound, do: o.users_upper_bound}; },
    zainteresowania: async () => (await g('GET', S.konto + '/targetingsearch', {q: p.get('q'), locale: 'pl_PL', limit: 30})).data.map(x => ({id: x.id, name: x.name, type: x.type})),
    miasto: async () => (await g('GET', 'search', {type: 'adgeolocation', location_types: ['city'], country_code: 'PL', q: p.get('q'), locale: 'pl_PL', limit: 10})).data.filter(x => x.type === 'city').slice(0, 6).map(x => ({key: x.key, n: x.name, region: x.region || ''})),
    edycja: async () => (await stanReklamy(p.get('id')))[0], edytuj: () => edytujWMeta(d),
    rezerwacje: () => { const r = pamiec.czytaj('rezerwacje', {}); r[d.id] = {liczba: Math.trunc(liczba(d.liczba, 0, 1000, 'Rezerwacje')), wartosc: liczba(d.wartosc, 0, 1e7, 'Wartość')}; pamiec.zapisz('rezerwacje', r); },
    ustawienia: () => { const pl = String(d.platnik || '').trim() || zle('Wpisz, kto płaci za reklamy.'); pamiec.zapisz('ustawienia', {limit_dzienny: liczba(d.limit_dzienny, 5, 5000, 'Limit dzienny'), platnik: pl.slice(0, 200)}); }
  }[s] || (() => zle('Nieznane polecenie')))() ?? {ok: true};
};

/* ---------- widoki telefonu ---------- */
var auto = async () => { location.replace('#nowa'); }, konkurencja = async () => { location.replace('#wyniki'); };
ustaw = async () => {
  ++nr;
  T.innerHTML = `<h1>Ustawienia</h1><form class="karta" id="bezp"><h2>Bezpieczeństwo budżetu</h2><label class="p">Limit reklam DJ-a dziennie (${esc(S.waluta)})<input name="limit_dzienny" type="number" inputmode="numeric" min="5" max="5000" value="${S.limit_dzienny}" required><small>Ten telefon nie uruchomi reklam ponad tę kwotę. Panel na Macu ma osobny limit.</small></label>
    <label class="p">Kto płaci za reklamy<input name="platnik" value="${esc(S.platnik)}" required><small>Meta pokazuje to przy każdej reklamie.</small></label><p class="blad" role="alert"></p><button class="btn">Zapisz</button></form>
   <section class="karta"><h2>Połączenie</h2><p>Konto reklamowe: <b>${esc(S.konto_nazwa)}</b>. Widać tu tylko reklamy DJ-a.</p><div class="rzad"><button class="btn dr" id="zablokuj">Zablokuj teraz</button><button class="btn dr" id="odlacz">Odłącz ten telefon</button></div></section>`;
  $('#bezp').onsubmit = async e => { e.preventDefault(); try { await api('ustawienia', Object.fromEntries(new FormData(e.target))); info('Zapisano.'); await odnow(); } catch (x) { $('.blad', e.target).textContent = x.message; } };
  $('#zablokuj').onclick = zablokuj;
  $('#odlacz').onclick = () => okno('<h2>Odłączyć ten telefon?</h2><p>Klucz i wpisane tu rezerwacje znikną z tej aplikacji. Usuń też ikonę z ekranu początkowego. Działające reklamy <b>będą dalej wydawać pieniądze</b>.</p>', 'Odłącz', async () => { Object.keys(localStorage).filter(k => k.startsWith('dj-reklamy-') && k !== 'dj-reklamy-ikona').forEach(k => localStorage.removeItem(k)); zablokuj(); });
};
function zablokuj() { POL = null; dane = null; F = null; ++nr; if ($('#okno').open) $('#okno').close(); $('#menu').hidden = true; brama(); }
/* Na iPhonie ikona z ekranu początkowego ma osobną pamięć niż Safari. Dlatego w Safari zaszyfrowany kod zostaje w adresie ekranu blokady: ikona dodana z tego ekranu ma go od razu. */
const IKONA = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const DZIALY = ['#wyniki', '#nowa', '#finanse', '#ustawienia'];
let dzial = '#wyniki';
const kodZ = t => String(t).trim().replace(/^[^]*#k=/, '');
const dobryKod = k => /^[\w-]{80,}$/.test(k);
function przyjmij(t) { const k = kodZ(t); if (!dobryKod(k)) return false; pamiec.zapisz('polaczenie', k); brama(); return true; }
/* Skaner: wbudowany czytnik przeglądarki (Android, Chrome) albo jsQR (iPhone). */
const czytnik = () => {
  if ('BarcodeDetector' in window) { const d = new BarcodeDetector({formats: ['qr_code']}); return async v => (await d.detect(v))[0]?.rawValue; }
  if (typeof jsQR !== 'function') return null;
  const c = document.createElement('canvas'), x = c.getContext('2d', {willReadFrequently: true});
  const rozmiary = [540, 620, 460]; let nr = 0; // przy większych obrazach jsQR gubi gęste, lekko przekrzywione kody
  return async v => { // środkowy kwadrat obrazu, tam gdzie ramka
    const b = Math.min(v.videoWidth, v.videoHeight), r = Math.min(b, rozmiary[nr++ % rozmiary.length]); c.width = c.height = r;
    x.drawImage(v, (v.videoWidth - b) / 2, (v.videoHeight - b) / 2, b, b, 0, 0, r, r);
    return jsQR(x.getImageData(0, 0, r, r).data, r, r, {inversionAttempts: 'dontInvert'})?.data;
  };
};
let kamera = null;
function wylaczKamere() { kamera?.getTracks().forEach(t => t.stop()); kamera = null; $('.skaner')?.remove(); }
async function skanuj() {
  const czytajKod = czytnik(), bl = $('.blad', T); bl.textContent = '';
  let s;
  try { s = await navigator.mediaDevices.getUserMedia({video: {facingMode: 'environment', width: {ideal: 1920}, height: {ideal: 1080}}, audio: false}); }
  catch (e) { return bl.textContent = e.name === 'NotAllowedError' ? 'Aplikacja nie ma dostępu do aparatu. Zezwól na niego i spróbuj ponownie.' : 'Nie udało się włączyć aparatu.'; }
  wylaczKamere(); kamera = s;
  document.body.insertAdjacentHTML('beforeend', '<div class="skaner" role="dialog" aria-label="Skanowanie kodu"><video playsinline muted autoplay></video><i></i><p role="status">Skieruj aparat na kod na Macu</p><button class="btn" type="button">Anuluj</button></div>');
  $('.skaner button').onclick = wylaczKamere;
  const v = $('.skaner video'); v.srcObject = s; await v.play().catch(() => {});
  while (kamera === s) {
    let t; try { if (v.videoWidth) t = await czytajKod(v); } catch { /* następna klatka */ }
    if (kamera !== s) return;
    if (t) { if (dobryKod(kodZ(t))) { wylaczKamere(); przyjmij(t); return; } $('.skaner p').textContent = 'To inny kod QR. Potrzebny jest ten z panelu DJ Reklamy.'; }
    await new Promise(r => setTimeout(r, 80));
  }
}
function brama() {
  const blob = pamiec.czytaj('polaczenie', ''), skaner = !blob && !!czytnik() && !!navigator.mediaDevices;
  if (DZIALY.includes(location.hash)) dzial = location.hash;
  if (!IKONA) history.replaceState(null, '', blob ? '#k=' + blob : location.pathname);
  T.innerHTML = blob ? `<form class="karta brama"><h1>Odblokuj</h1><input type="text" name="u" autocomplete="username" value="DJ Reklamy" hidden><label class="p">Hasło ustawione na Macu<input type="password" name="h" autocomplete="current-password" required></label><p class="blad" role="alert"></p><button class="btn">Odblokuj</button></form>
    ${IKONA ? '' : `<section class="karta brama druga"><h2>Chcesz mieć ikonę na telefonie?</h2><p>Dodaj ją teraz, zanim się odblokujesz: „Udostępnij”, potem „Do ekranu początkowego”.</p><p class="mgla">Gdyby ikona prosiła o połączenie, skopiuj tu kod i wklej go w niej.</p><button type="button" class="btn dr" id="kopiuj">Kopiuj kod połączenia</button></section>`}`
    : `<form class="karta brama"><h1>Połącz telefon</h1>${skaner ? '' : '<p>Kod skanujesz zwykłym <b>Aparatem</b> w telefonie, nie w tej aplikacji.</p>'}<ol class="kroki"><li>Na Macu otwórz DJ Reklamy, potem Ustawienia i „Połącz telefon”.</li><li>Ustaw hasło. Pojawi się kod QR.</li><li>${skaner ? 'Kliknij „Zeskanuj kod” i skieruj telefon na ekran Maca.' : IKONA ? 'Wyjdź do Aparatu, zeskanuj kod i otwórz link. Kliknij tam „Kopiuj kod połączenia”.</li><li>Wróć tutaj i kliknij „Wklej kod”.' : 'Zeskanuj kod Aparatem i otwórz link.'}</li></ol>${skaner ? '<button type="button" class="btn" id="skanuj">Zeskanuj kod</button>' : ''}<button type="button" class="btn${skaner ? ' dr' : ''}" id="wklej">Wklej kod</button><details><summary>Wklej ręcznie</summary><label class="p">Kod połączenia<textarea name="kod" rows="3" autocapitalize="off" autocorrect="off" spellcheck="false"></textarea></label><button class="btn dr">Dalej</button></details><p class="blad" role="alert"></p></form>`;
  if ($('#kopiuj')) $('#kopiuj').onclick = async () => { try { await navigator.clipboard.writeText(blob); info('Kod skopiowany.'); } catch { info('Nie udało się skopiować.'); } };
  if ($('#skanuj')) $('#skanuj').onclick = skanuj;
  if ($('#wklej')) $('#wklej').onclick = async () => {
    const bl = $('.blad', T); bl.textContent = '';
    try { if (!przyjmij(await navigator.clipboard.readText())) bl.textContent = 'W schowku nie ma kodu połączenia. Skopiuj go i spróbuj ponownie.'; }
    catch { $('details', T).open = true; $('[name=kod]').focus(); bl.textContent = 'Telefon nie pozwolił odczytać schowka. Przytrzymaj palec w polu i wybierz „Wklej”.'; }
  };
  $('form', T).onsubmit = async e => {
    e.preventDefault(); const f = new FormData(e.target), b = $('.btn', e.target), bl = $('.blad', e.target); bl.textContent = '';
    if (!blob) { if (!przyjmij(f.get('kod'))) bl.textContent = 'To nie wygląda na kod połączenia.'; return; }
    b.disabled = true; b.textContent = 'Odblokowuję…';
    try { POL = await Szyfr.otworz(blob, f.get('h')); } catch { bl.textContent = 'Nieprawidłowe hasło.'; b.disabled = false; b.textContent = 'Odblokuj'; return; }
    $('#menu').hidden = false; history.replaceState(null, '', dzial); await odnow();
  };
}
const pokazOdblokowane = pokaz; pokaz = async () => { if (POL) await pokazOdblokowane(); };
function start() {
  const k = kodZ(location.hash), znak = k.slice(0, 20); // ikona ma stale ten sam adres, więc jej kod przyjmujemy tylko raz
  if (location.hash.startsWith('#k=') && dobryKod(k) && !(IKONA && pamiec.czytaj('ikona', '') === znak)) { pamiec.zapisz('polaczenie', k); if (IKONA) pamiec.zapisz('ikona', znak); POL = null; }
  if (!POL) zablokuj();
}
addEventListener('hashchange', () => { if (location.hash.startsWith('#k=')) start(); });
let ukryto = 0;
document.addEventListener('visibilitychange', () => { if (document.hidden) { ukryto = Date.now(); wylaczKamere(); } else if (POL && Date.now() - ukryto > 15 * 6e4) zablokuj(); });
start();
