'use strict';
const $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)], T = $('#tresc');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
let S = {}, dni = 30, dane = null, nr = 0;
const ile = (n, m = 0) => Number(n).toLocaleString('pl-PL', {minimumFractionDigits: m, maximumFractionDigits: m});
const kwota = n => ile(n, Number.isInteger(+n) ? 0 : 2) + ' ' + (S.waluta === 'PLN' ? 'zł' : S.waluta);
const dzien = s => new Date(s).toLocaleDateString('pl-PL', {day: 'numeric', month: 'long'});
const odm = (n, a, b, c) => n === 1 ? a : n % 10 > 1 && n % 10 < 5 && (n % 100 < 12 || n % 100 > 14) ? b : c;

async function api(sciezka, d, surowe) {
  let r;
  try {
    r = await fetch('/api/' + sciezka, d === undefined ? {} : {method: 'POST', headers: {'X-DJ': '1'}, body: surowe ? d : JSON.stringify(d)});
  } catch { throw Error('Panel nie odpowiada. Uruchom ponownie „Uruchom DJ Reklamy”.'); }
  const o = await r.json();
  if (!r.ok) throw Error(o.blad || 'Coś poszło nie tak.');
  return o;
}
let zegar;
const info = t => { $('#info').textContent = t; clearTimeout(zegar); zegar = setTimeout(() => $('#info').textContent = '', 5000); };

/* ---------- okno z potwierdzeniem ---------- */
function okno(html, przycisk, akcja) {
  const o = $('#okno');
  o.innerHTML = `<form>${html}<p class="blad" role="alert"></p><div class="rzad"><button class="btn">${przycisk}</button><button type="button" class="btn dr">Anuluj</button></div></form>`;
  $('.dr', o).onclick = () => o.close(); o.oncancel = e => $('.btn', o)?.disabled && e.preventDefault();
  $('form', o).onsubmit = async e => {
    e.preventDefault();
    const b = $('.btn', o), n = b.textContent; b.disabled = $('.dr', o).disabled = true; $('.blad', o).textContent = '';
    try { await akcja(new FormData(e.target)); o.close(); } catch (x) { $('.blad', o).textContent = x.message; b.disabled = $('.dr', o).disabled = false; b.textContent = n; }
  };
  o.showModal();
}

/* ---------- wyniki ---------- */
const CEL = {wiadomosci: ['Wiadomości', 'Koszt wiadomości'], obejrzenia: ['Obejrzenia filmu', 'Koszt obejrzenia'], reakcje: ['Reakcje', 'Koszt reakcji'], klikniecia: ['Kliknięcia', 'Koszt kliknięcia']};
const STAN = {aktywna: 'Działa', wstrzymana: 'Wstrzymana', zakonczona: 'Zakończona', odrzucona: 'Odrzucona przez Meta', sprawdzanie: 'Meta sprawdza reklamę', nieaktywna: 'Włączona, ale nie wyświetla się'};

function wykres(seria, pole, fmt) {
  const W = 560, H = 170, L = 38, D = 22, max0 = Math.max(...seria.map(x => x[pole]), 1);
  const p = 10 ** Math.floor(Math.log10(max0)), max = [1, 2, 4, 5, 10].map(x => x * p).find(x => x >= max0), k = max < 2 ? [0, 1] : [0, max / 2, max];
  const y = v => H - D - v / max * (H - D - 10), sz = (W - L) / seria.length, gr = Math.min(24, Math.max(2, sz - 2));
  const slupek = (x, i) => { const v = x[pole], a = L + i * sz + (sz - gr) / 2, g = y(v), r = Math.min(4, gr / 2, H - D - g);
    return v ? `<path fill="#ffb000" d="M${a} ${H - D}V${g + r}q0 ${-r} ${r} ${-r}h${gr - 2 * r}q${r} 0 ${r} ${r}V${H - D}z"/>` : ''; };
  const co = Math.ceil(seria.length / 5);
  return `<div class="wykres" data-pole="${pole}"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Wykres dzienny, dane w tabeli poniżej">
   ${k.map(v => `<line x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}" stroke="#36312c"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${ile(v)}</text>`).join('')}
   ${seria.map(slupek).join('')}
   ${seria.map((x, i) => i % co ? '' : `<text x="${L + i * sz + sz / 2}" y="${H - 4}" text-anchor="${i ? 'middle' : 'start'}">${x.dzien.slice(8)}.${x.dzien.slice(5, 7)}</text>`).join('')}
   ${seria.map((x, i) => `<rect data-i="${i}" x="${L + i * sz}" y="0" width="${sz}" height="${H - D}" fill="transparent"/>`).join('')}</svg><div class="dymek" hidden></div></div>
   <details><summary>Pokaż w tabeli</summary><div class="przew"><table>${[...seria].reverse().map(x => `<tr><th>${dzien(x.dzien)}</th><td>${fmt(x[pole])}</td></tr>`).join('')}</table></div></details>`;
}
function dymki(seria, fmt) {
  $$('.wykres').forEach(w => {
    const d = $('.dymek', w);
    w.onpointermove = e => { const i = e.target.dataset?.i; if (i === undefined) return d.hidden = true;
      const r = e.target.getBoundingClientRect(), o = w.getBoundingClientRect();
      d.hidden = false; d.textContent = `${dzien(seria[i].dzien)}: ${fmt[w.dataset.pole](seria[i][w.dataset.pole])}`;
      d.style.left = Math.min(o.width - 80, Math.max(80, r.left - o.left + r.width / 2)) + 'px'; };
    w.onpointerleave = () => d.hidden = true;
  });
}

function rady(d) {
  const r = [], wiad = d.kampanie.filter(k => k.cel === 'wiadomosci' && k.wyniki.wiadomosci > 2), sred = wiad.reduce((a, k) => a + k.wyniki.wydano, 0) / (wiad.reduce((a, k) => a + k.wyniki.wiadomosci, 0) || 1);
  for (const k of d.kampanie) {
    const w = k.wyniki, n = `<b>${esc(k.nazwa)}</b>`;
    if (k.stan === 'odrzucona') r.push(`${n}: Meta odrzuciła reklamę. Powód zobaczysz w Menedżerze reklam.`);
    if (k.stan !== 'aktywna') continue;
    if (k.cel === 'wiadomosci' && w.wydano >= 60 && !w.wiadomosci) r.push(`${n}: wydano ${kwota(w.wydano)} i nikt nie napisał. Wstrzymaj ją i spróbuj innego zdjęcia lub tekstu.`);
    else if (wiad.length > 1 && w.wiadomosci > 2 && w.wydano / w.wiadomosci > 1.6 * sred) r.push(`${n}: wiadomość kosztuje tu ${kwota((w.wydano / w.wiadomosci).toFixed(2))}, a średnio ${kwota(sred.toFixed(2))}. Przesuń budżet do lepszej reklamy.`);
    if (w.czestosc > 3.5) r.push(`${n}: ta sama osoba widziała reklamę średnio ${ile(w.czestosc, 1)} razy. Czas na nowe zdjęcie albo większy obszar.`);
  }
  return r;
}

function kampania(k) {
  const w = k.wyniki, [co, koszt] = CEL[k.cel], n = w[k.cel], z = k.rezerwacje;
  return `<article class="kamp" data-id="${esc(k.id)}">${k.miniatura ? `<img src="${esc(k.miniatura)}" alt="">` : '<div class="puste"></div>'}
   <div><h3>${esc(k.nazwa)}</h3><span class="stan ${k.stan}">${STAN[k.stan]}</span><p class="mgla">${k.dziennie ? kwota(k.dziennie) + ' dziennie' : 'Budżet ustawiony w Menedżerze'}${k.koniec ? (k.stan === 'zakonczona' ? ', zakończona ' : ', do ') + dzien(k.koniec) : ''}</p></div>
   <div class="rzad">${k.stan === 'zakonczona' ? '' : '<button class="btn dr" data-a="edyt">Edytuj</button>'}${k.zestaw ? '<button class="btn dr" data-a="zmien">Budżet i czas</button>' : ''}<button class="btn dr" data-a="rez">Rezerwacje</button>${k.stan === 'zakonczona' ? '' : `<button class="btn ${k.wlaczona ? 'dr' : ''}" data-a="przel">${k.wlaczona ? 'Wstrzymaj' : 'Uruchom'}</button>`}</div>
   <dl><div><dt>Wydano</dt><dd>${kwota(w.wydano)}</dd></div><div><dt>${co}</dt><dd>${ile(n)}</dd></div><div><dt>${koszt}</dt><dd>${n ? kwota((w.wydano / n).toFixed(2)) : 'brak'}</dd></div><div><dt>Zobaczyło osób</dt><dd>${ile(w.zasieg)}</dd></div>
   <div><dt>Rezerwacje</dt><dd>${z.liczba ? `${z.liczba}, ${kwota(z.wartosc)}` : 'nie wpisano'}</dd></div></dl></article>`;
}

async function wyniki() {
  const ja = ++nr;
  if (!dane) T.innerHTML = '<p class="mgla">Pobieram wyniki…</p>';
  const d = await api('przeglad?dni=' + dni);
  if (ja !== nr) return;
  dane = d;
  // koszt wiadomości liczony tylko z reklam nastawionych na wiadomości
  const naWiad = d.kampanie.filter(k => k.cel === 'wiadomosci'), wydW = naWiad.reduce((a, k) => a + k.wyniki.wydano, 0), wW = naWiad.reduce((a, k) => a + k.wyniki.wiadomosci, 0);
  const rez = d.kampanie.reduce((a, k) => [a[0] + k.rezerwacje.liczba, a[1] + k.rezerwacje.wartosc], [0, 0]), r = d.razem, rad = rady(d);
  T.innerHTML = `<div class="gora"><div><h1>Wyniki reklam</h1><p>${d.aktywne_dziennie ? `Działające reklamy wydają do ${kwota(d.aktywne_dziennie)} dziennie. Twój limit: ${kwota(S.limit_dzienny)}.` : 'Żadna reklama teraz nie działa.'}</p></div>
   <div class="chipy" role="group" aria-label="Okres">${[7, 14, 30, 90].map(x => `<button aria-pressed="${x === dni}" data-dni="${x}">${x} dni</button>`).join('')}</div></div>
   ${alarmSrodki(d.saldo, d.aktywne_dziennie)}
   <dl class="liczby"><div><dt>Wydano</dt><dd>${kwota(r.wydano)}</dd></div><div><dt>Rozpoczęte rozmowy</dt><dd>${ile(r.wiadomosci)}</dd><small>${wW ? kwota((wydW / wW).toFixed(2)) + ' za rozmowę' : ''}</small></div>
   <div><dt>Zobaczyło osób</dt><dd>${ile(r.zasieg)}</dd></div><div><dt>Rezerwacje z reklam</dt><dd>${rez[0]}</dd><small>${rez[0] ? 'o wartości ' + kwota(rez[1]) : 'Wpisujesz je sam przy reklamie'}, od początku</small></div></dl>
   ${rad.length ? `<section class="karta" style="background:none;padding:0"><h2>Co warto poprawić</h2><ul class="rady">${rad.map(x => `<li>${x}</li>`).join('')}</ul></section>` : ''}
   <div class="dwa"><section class="karta"><h2>Wydatki dziennie (${S.waluta === 'PLN' ? 'zł' : esc(S.waluta)})</h2>${wykres(d.seria, 'wydano', x => kwota(x.toFixed(2)))}</section>
   <section class="karta"><h2>Rozmowy dziennie</h2>${wykres(d.seria, 'wiadomosci', ile)}</section></div>
   <section style="display:grid;gap:14px"><div class="gora"><h2>Twoje reklamy</h2><a class="btn" href="#auto">Nowa reklama</a></div>${d.kampanie.map(kampania).join('') || '<p class="mgla">Nie masz jeszcze żadnej reklamy.</p>'}</section>`;
  dymki(d.seria, {wydano: x => kwota(x.toFixed(2)), wiadomosci: x => `${x} ${odm(x, 'rozmowa', 'rozmowy', 'rozmów')}`});
  $$('[data-dni]').forEach(b => b.onclick = () => { dni = +b.dataset.dni; pokaz(); });
  $$('[data-a]').forEach(b => b.onclick = () => {
    const k = d.kampanie.find(x => x.id === b.closest('article').dataset.id);
    if (b.dataset.a === 'przel') return k.wlaczona ? wstrzymaj(k, b) : uruchom(k);
    if (b.dataset.a === 'edyt') return edytuj(k.id, b);
    if (b.dataset.a === 'zmien') okno(`<h2>Budżet i czas</h2><p class="mgla">${esc(k.nazwa)}</p><label class="p">Budżet dzienny (${esc(S.waluta)})<input name="budzet" type="number" min="5" step="1" value="${k.dziennie}" required></label><label class="p">Ma działać jeszcze przez (dni)<input name="dni" type="number" min="1" max="90" value="${Math.max(1, Math.round((new Date(k.koniec) - Date.now()) / 864e5)) || 7}" required></label>`, 'Zapisz', async f => {
      await api('zmien', {id: k.id, budzet: f.get('budzet'), dni: f.get('dni')}); info('Zapisano.'); pokaz(); });
    if (b.dataset.a === 'rez') okno(`<h2>Rezerwacje z tej reklamy</h2><p class="mgla">Zapytaj klienta, skąd o Tobie wie, i wpisz sumę. Zobaczysz, czy reklama się zwraca.</p><label class="p">Liczba rezerwacji<input name="liczba" type="number" min="0" value="${k.rezerwacje.liczba}" required></label><label class="p">Łączna wartość (${esc(S.waluta)})<input name="wartosc" type="number" min="0" step="any" value="${k.rezerwacje.wartosc}" required></label>`, 'Zapisz', async f => {
      await api('rezerwacje', {id: k.id, liczba: f.get('liczba'), wartosc: f.get('wartosc')}); pokaz(); });
  });
}
async function wstrzymaj(k, b) {
  b.disabled = true;
  try { await api('przelacz', {id: k.id, wlacz: false}); info('Reklama wstrzymana.'); } catch (e) { info(e.message); }
  pokaz();
}
function uruchom(k) {
  const zost = k.koniec ? Math.max(1, Math.round((new Date(k.koniec) - Date.now()) / 864e5)) : 0;
  okno(`<h2>Uruchomić reklamę?</h2><p>${esc(k.nazwa)}</p><p class="suma">${kwota(k.dziennie)} dziennie</p><p>${k.koniec ? `Do ${dzien(k.koniec)}, razem około ${kwota(Math.round(k.dziennie * zost))}.` : 'Bez daty końca: będzie wydawać, dopóki jej nie wstrzymasz.'} ${S.demo ? 'To demo, nic nie zapłacisz.' : 'Meta pobierze pieniądze ze środków lub karty na koncie reklamowym.'}</p>`, 'Uruchom', async () => {
    await api('przelacz', {id: k.id, wlacz: true, potwierdzam: true}); info('Reklama włączona. Meta najpierw ją sprawdzi, zwykle do 24 godzin.'); pokaz(); });
}

/* ---------- nowa reklama ---------- */
const MIASTA = [['Radom', 51.4027, 21.1471], ['Warszawa', 52.2297, 21.0122], ['Kielce', 50.8661, 20.6286], ['Lublin', 51.2465, 22.5684], ['Łódź', 51.7592, 19.456], ['Puławy', 51.4164, 21.9693], ['Grójec', 51.8656, 20.8675], ['Ostrowiec Świętokrzyski', 50.9294, 21.3853], ['Skarżysko-Kamienna', 51.1131, 20.8716]];
const CELE = {messenger: ['Wiadomości na Messengerze', 'Para klika i od razu pisze do Ciebie.'], instagram: ['Wiadomości na Instagramie', 'Rozmowa zaczyna się w DM.'], rolka: ['Obejrzenia rolki', 'Więcej osób zobaczy Cię w akcji.'], post: ['Reakcje pod postem', 'Polubienia, komentarze, udostępnienia.'], strona: ['Wejścia na stronę', 'Potrzebny adres działającej strony.']};
const WZORY = [
  {n: 'Wesela 2027', o: 'Zapytania od par młodych', cel: 'messenger', m: ['Radom'], km: 60, w: [23, 38], b: 25, d: 14, h: 'Zapytajcie o wolny termin', t: 'Planujecie wesele w 2027 roku?\n\nPoprowadzę Wasz wieczór za konsolą i zagram na akordeonie na żywo przy stołach. Własne nagłośnienie i światło przywożę ze sobą.\n\nNapiszcie datę i miejsce. Sprawdzę, czy termin jest wolny.'},
  {n: 'Live Act', o: 'DJ i akordeon na żywo', cel: 'instagram', m: ['Radom', 'Warszawa', 'Kielce'], km: 40, w: [23, 40], b: 25, d: 14, h: 'Live Act na Waszym weselu', t: 'Konsola i akordeon na żywo w jednym występie.\n\nLive Act łączy taneczny set z instrumentem, a na życzenie dołącza saksofonista.\n\nNapiszcie wiadomość, a opowiem, jak może wyglądać Wasz wieczór.'},
  {n: 'Impreza firmowa', o: 'Firmy z Warszawy i Radomia', cel: 'messenger', m: ['Warszawa', 'Radom'], km: 30, w: [28, 60], b: 30, d: 10, h: 'Muzyka na imprezę firmową', t: 'Organizujesz imprezę firmową?\n\nZapewniam muzykę w tle podczas części oficjalnej, a później pełny parkiet. Do tego akordeon na żywo, nagłośnienie i światło.\n\nNapisz termin i liczbę gości, a przygotuję wycenę.'},
  {n: 'Urodziny i jubileusz', o: 'Starsza grupa, mniejszy obszar', cel: 'messenger', m: ['Radom'], km: 35, w: [35, 65], b: 15, d: 10, h: 'Akordeon na żywo na jubileuszu', t: 'Okrągłe urodziny albo rocznica ślubu?\n\nZagram na akordeonie przy stołach, a potem poprowadzę zabawę z przebojami dla każdego pokolenia.\n\nNapisz datę i miejsce przyjęcia.'},
  {n: 'Promuj rolkę', o: 'Gotowy film z profilu', cel: 'rolka', m: ['Radom', 'Warszawa', 'Kielce'], km: 40, w: [22, 40], b: 15, d: 7, h: '', t: ''}];
let F = null;
const pusty = w => ({wzor: w.n, cel: w.cel, zrodlo: null, nazwa: `DJ | ${w.n} – ${w.m.join(', ')}`, tekst: w.t, naglowek: w.h, link: '', miasta: [...w.m], km: w.km, wiek_od: w.w[0], wiek_do: w.w[1], plec: 'wszyscy', budzet: Math.min(w.b, S.limit_dzienny), dni: w.d, zain: [], dodane: [], platformy: null, formaty: []});
const wlasny = z => z?.typ === 'nowe' || z?.typ === 'material';
const gotowy = () => F.cel === 'rolka' || F.cel === 'post';
// dodane: miasta spoza stałej listy, {n, key} z wyszukiwarki Meta albo {n, lat, lon} odczytane z gotowej reklamy
const miejsca = f => f.miasta.map(n => { const m = MIASTA.find(x => x[0] === n); return m ? {lat: m[1], lon: m[2], km: +f.km} : {...f.dodane.find(x => x.n === n), km: +f.km}; });
const PLATF = {facebook: 'Facebook', instagram: 'Instagram'}, FORM = {aktualnosci: ['Aktualności', 'feed', 'stream'], relacje: ['Relacje', 'story', 'story'], rolki: ['Rolki', 'facebook_reels', 'reels']};
const dozwolone = () => F.edycja ? F.edycja.dozwolone : F.cel === 'messenger' || F.cel === 'strona' ? ['facebook', 'instagram'] : F.cel === 'instagram' || F.zrodlo?.typ === 'ig' ? ['instagram'] : F.zrodlo ? ['facebook'] : ['facebook', 'instagram'];
const platformy = () => { const d = dozwolone(), w = d.filter(p => !F.platformy || F.platformy.includes(p)); return w.length ? w : d; };
const wyslij = () => ({...F, edycja: undefined, zainteresowania: F.zain, miejsca: miejsca(F), platformy: platformy()});
// podpowiedzi do grupy odbiorców; identyfikatory sprawdzone w Meta
const TAGI = [['6003050210972', 'Niedawno zaręczeni (1 rok)', 'life_events'], ['6002714398772', 'Niedawno zaręczeni (6 miesięcy)', 'life_events'], ['6003409392877', 'Wesela (koncepcja społeczna)', 'interests'], ['6003402319418', 'Suknia ślubna (wesela)', 'interests'], ['6003494619027', 'Obrączka (wesela)', 'interests'], ['6003349071605', 'Fotografia ślubna (fotografia)', 'interests']].map(([id, name, type]) => ({id, name, type}));
const PLEC = {wszyscy: 'Wszyscy', kobiety: 'Tylko kobiety', mezczyzni: 'Tylko mężczyźni'};
const RODZAJ = {interests: 'zainteresowanie', life_events: 'wydarzenie z życia', behaviors: 'zachowanie', work_positions: 'stanowisko', family_statuses: 'rodzina', industries: 'branża'};
const WOJ = {'Greater Poland': 'wielkopolskie', 'Kuyavian-Pomeranian': 'kujawsko-pomorskie', 'Lesser Poland': 'małopolskie', 'Łódź': 'łódzkie', 'Lower Silesian': 'dolnośląskie', 'Lublin': 'lubelskie', 'Lubusz': 'lubuskie', 'Masovian': 'mazowieckie', 'Opole': 'opolskie', 'Podkarpackie': 'podkarpackie', 'Podlaskie': 'podlaskie', 'Pomeranian': 'pomorskie', 'Silesian': 'śląskie', 'Świętokrzyskie': 'świętokrzyskie', 'Warmian-Masurian': 'warmińsko-mazurskie', 'West Pomeranian': 'zachodniopomorskie'};
const prosto = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l');

/* ---------- edycja gotowej reklamy ---------- */
function zMeta(e) { // ustawienia z Meta -> pola formularza
  const t = e.targeting, g = t.geo_locations || {}, dodane = [], miasta = [];
  for (const m of g.custom_locations || []) {
    const s = MIASTA.find(x => Math.abs(x[1] - m.latitude) < .001 && Math.abs(x[2] - m.longitude) < .001), n = s ? s[0] : m.name || `${m.latitude.toFixed(2)}, ${m.longitude.toFixed(2)}`;
    if (!s) dodane.push({n, lat: m.latitude, lon: m.longitude}); miasta.push(n);
  }
  for (const c of g.cities || []) { const n = c.name || `Miasto ${c.key}`; dodane.push({n, key: c.key}); miasta.push(n); }
  const punkty = [...g.custom_locations || [], ...g.cities || []], km = punkty.map(p => p.radius || 0), spec = t.flexible_spec || [];
  return {miasta: MIASTA.map(m => m[0]).filter(n => miasta.includes(n)).concat(dodane.map(x => x.n)), dodane, km: km[0] || 40, wiek_od: t.age_min || 18, wiek_do: t.age_max || 65,
    plec: t.genders?.length === 1 ? (t.genders[0] === 2 ? 'kobiety' : 'mezczyzni') : 'wszyscy',
    zain: Object.entries(spec[0] || {}).flatMap(([type, l]) => Array.isArray(l) ? l.filter(x => x?.id).map(x => ({id: String(x.id), name: x.name || String(x.id), type})) : []),
    platformy: e.dozwolone.filter(p => (t.publisher_platforms || e.dozwolone).includes(p)),
    formaty: Object.keys(FORM).filter(f => t.facebook_positions?.includes(FORM[f][1]) || t.instagram_positions?.includes(FORM[f][2])),
    geoInne: Object.keys(g).some(k => !['custom_locations', 'cities', 'location_types'].includes(k)) || new Set(km).size > 1 || punkty.some(p => p.distance_unit && p.distance_unit !== 'kilometer'), tagiInne: spec.length > 1};
}
async function edytuj(id, b) {
  b.disabled = true; b.textContent = 'Wczytuję…';
  try {
    const e = await api('edycja?id=' + encodeURIComponent(id)), f = {...pusty(WZORY[0]), ...zMeta(e), cel: e.cel, nazwa: e.nazwa, zrodlo: null, tekst: '', naglowek: '', link: '', ...e.tresc};
    F = {...f, edycja: {...e, start: structuredClone(f)}}; location.hash = 'edycja';
  } catch (x) { info(x.message); b.disabled = false; b.textContent = 'Edytuj'; }
}
function zmiany() { // tylko to, co Piotr zmienił: [dane dla Meta, opis do potwierdzenia]
  const s = F.edycja.start, d = {}, l = [], zakres = f => `${f.miasta.join(', ') || 'brak'} +${f.km} km`, ma = x => x.length ? x.join(', ') : 'brak';
  const inne = (a, b) => JSON.stringify(a) !== JSON.stringify(b), dodaj = (k, w, n, a, b) => { d[k] = w; l.push([n, a, b]); };
  const gdzie = f => `${f.platformy.map(p => PLATF[p]).join(', ')}: ${f.formaty.length ? Object.keys(FORM).filter(x => f.formaty.includes(x)).map(x => FORM[x][0]).join(', ') : 'automatycznie'}`, tag = f => f.zain.map(z => z.id).sort();
  if (inne([[...F.miasta].sort(), +F.km], [[...s.miasta].sort(), +s.km])) dodaj('miejsca', miejsca(F), 'Miasta', zakres(s), zakres(F));
  if (+F.wiek_od !== s.wiek_od || +F.wiek_do !== s.wiek_do) dodaj('wiek', {wiek_od: F.wiek_od, wiek_do: F.wiek_do}, 'Wiek', `${s.wiek_od}–${s.wiek_do}`, `${F.wiek_od}–${F.wiek_do}`);
  if (F.plec !== s.plec) dodaj('plec', F.plec, 'Kto', PLEC[s.plec], PLEC[F.plec]);
  if (inne(tag(F), tag(s))) dodaj('tagi', F.zain, 'Zainteresowania', ma(s.zain.map(z => z.name)), ma(F.zain.map(z => z.name)));
  if (inne([platformy(), [...F.formaty].sort()], [s.platformy, [...s.formaty].sort()])) dodaj('gdzie', {platformy: platformy(), formaty: F.formaty}, 'Gdzie', gdzie(s), gdzie({...F, platformy: platformy()}));
  if (F.edycja.tresc) {
    const z = F.zrodlo && {typ: F.zrodlo.typ, id: F.zrodlo.id, wideo: F.zrodlo.wideo, sek: F.zrodlo.sek}, tekst = ['tekst', 'naglowek', 'link'].filter(k => F[k].trim() !== s[k].trim());
    if (z || tekst.length) d.tresc = {tekst: F.tekst, naglowek: F.naglowek, link: F.link, ...(z && {zrodlo: z})};
    for (const k of tekst) l.push([{tekst: 'Tekst', naglowek: 'Nagłówek', link: 'Adres strony'}[k], s[k] || 'brak', F[k] || 'brak']);
    if (z) l.push(['Plik', F.edycja.wideo ? 'obecny film' : 'obecne zdjęcie', z.wideo ? 'nowy film' : 'nowe zdjęcie']);
  }
  if (F.nazwa.trim() !== s.nazwa) dodaj('nazwa', F.nazwa, 'Nazwa w panelu', s.nazwa, F.nazwa);
  return [d, l];
}
function zapiszEdycje() {
  const [d, l] = zmiany(), e = F.edycja, wazne = Object.keys(d).some(k => k !== 'nazwa'), bl = $('#blad');
  if (!l.length) return bl.textContent = 'Nie ma jeszcze żadnych zmian.';
  if (d.miejsca && !d.miejsca.length) return bl.textContent = 'Wybierz co najmniej jedno miasto.';
  okno(`<h2>Zapisać zmiany?</h2><dl class="zmiany">${l.map(([n, a, b]) => `<div><dt>${n}</dt><dd><s>${esc(a)}</s><b>${esc(b)}</b></dd></div>`).join('')}</dl>${wazne ? `<p class="mgla">${e.wlaczona ? 'Ta reklama teraz działa. ' : ''}Meta może sprawdzić ją od nowa i ponownie uczyć się, komu ją pokazywać.</p>` : ''}`, 'Zapisz zmiany', async () => {
    $('#okno .btn').textContent = d.tresc?.zrodlo?.wideo ? 'Wgrywam film, to może potrwać…' : 'Zapisuję…';
    await api('edytuj', {id: e.id, zmiany: d, potwierdzam: true}); clearTimeout(zas); zasNr++; F = null; dane = null; location.hash = 'wyniki'; info('Zmiany zapisane.');
  });
}

function nowa() {
  F = F || pusty(WZORY[0]);
  const E = F.edycja, plat = platformy(), doz = dozwolone(), postem = !E && gotowy();
  T.innerHTML = `<div><h1>${E ? 'Edytuj reklamę' : 'Własna reklama'}</h1><p class="mgla" style="margin-top:6px">${E ? `${esc(E.nazwa)}. Budżet i czas zmienisz osobnym przyciskiem w Wynikach.` : 'Wybierz szablon i dopasuj szczegóły. Reklama zapisze się jako wstrzymana, uruchomisz ją osobno.'}</p></div>
  <div class="wzory"${E ? ' hidden' : ''} role="group" aria-label="Szablony">${WZORY.map((w, i) => `<button class="wybor" data-w="${i}" aria-pressed="${w.n === F.wzor}"><b>${w.n}</b><span>${w.o}</span></button>`).join('')}</div>
  <div class="tworz"><form novalidate>
   <section class="karta"${E && F.cel !== 'strona' ? ' hidden' : ''}><h2>${E ? 'Dokąd prowadzi reklama?' : 'Co ma dać reklama?'}</h2><div class="cele"${E ? ' hidden' : ''}>${Object.entries(CELE).map(([k, [a, b]]) => `<button type="button" class="wybor" data-cel="${k}" aria-pressed="${k === F.cel}"><b>${a}</b><span>${b}</span></button>`).join('')}</div>
    ${F.cel === 'strona' ? `<label class="p">Adres strony<input name="link" type="url" placeholder="https://" value="${esc(F.link)}"></label>` : ''}</section>
   ${E && !E.tresc ? '<section class="karta"><h2>Treść</h2><p class="mgla">Ta reklama pokazuje post z Twojego profilu, więc tekstu i filmu tu nie zmienisz. Możesz zmienić odbiorców i miejsca.</p></section>' : `<section class="karta"><h2>${postem ? 'Który post promować?' : 'Zdjęcie lub film i tekst'}</h2>
    ${postem ? '' : '<div class="rzad"><label class="btn dr">' + (E ? 'Zmień zdjęcie lub film' : 'Dodaj zdjęcie lub film') + '<input type="file" id="foto" accept="image/*,video/*" class="ukryj"></label><button type="button" class="btn dr" id="zmoich">Wybierz z moich materiałów</button></div><div id="moje"></div><div id="okladka" hidden></div>'}
    ${!E && (gotowy() || F.cel === 'instagram') ? `<div class="chipy" role="group" aria-label="Skąd post">${gotowy() ? '<button type="button" data-skad="fb">Posty z Facebooka</button>' : ''}<button type="button" data-skad="ig">${gotowy() ? 'Posty z Instagrama' : 'albo wybierz post z Instagrama'}</button></div><div id="posty"></div>` : ''}
    <div id="teksty" style="display:grid;gap:16px"><label class="p">Tekst reklamy<textarea name="tekst">${esc(F.tekst)}</textarea></label><label class="p">Nagłówek pod zdjęciem lub filmem<input name="naglowek" maxlength="60" value="${esc(F.naglowek)}"></label></div></section>`}
   <section class="karta"><h2>Gdzie ma się pokazać?</h2>${doz.length > 1 && !(postem && !F.zrodlo) ? `<div class="chipy" role="group" aria-label="Platformy">${doz.map(p => `<button type="button" data-pl="${p}" aria-pressed="${plat.includes(p)}">${PLATF[p]}</button>`).join('')}</div>` : `<p class="mgla">${postem && !F.zrodlo ? 'Platforma zależy od posta, który wybierzesz.' : `Ta reklama działa tylko na: ${PLATF[doz[0]]}.`}</p>`}
    <div class="chipy" role="group" aria-label="Miejsca w aplikacji"><button type="button" data-fo="" aria-pressed="${!F.formaty.length}">Automatycznie</button>${Object.entries(FORM).map(([k, [n]]) => `<button type="button" data-fo="${k}" aria-pressed="${F.formaty.includes(k)}">${n}</button>`).join('')}</div>
    <p class="mgla">Automatycznie: Meta sama wybiera najtańsze miejsca. To zwykle najlepszy wybór na start.</p></section>
   <section class="karta"><h2>Kto ma ją zobaczyć?</h2>${F.geoInne ? '<p class="mgla">Miasta mają ustawienia z Menedżera reklam, np. różne promienie. Zmiana tutaj je zastąpi.</p>' : ''}<div class="chipy" role="group" aria-label="Miasta">${[...MIASTA.map(m => m[0]), ...F.dodane.map(m => m.n)].map(n => `<button type="button" data-m="${esc(n)}" aria-pressed="${F.miasta.includes(n)}">${esc(n)}</button>`).join('')}</div>
    <div class="grupa"><label for="miasto">Inne miasto</label><input id="miasto" placeholder="Wpisz np. Radomsko" autocomplete="off"><div class="chipy" id="mw"></div><small>Dla dopisanych miast promień to co najmniej 17 km.</small></div>
    <label class="p"><span>Promień wokół każdego miasta: <output id="km">${F.km}</output> km</span><input type="range" name="km" min="5" max="80" step="5" value="${F.km}"></label>
    <div class="dwa"><label class="p">Wiek od<input type="number" name="wiek_od" min="18" max="65" value="${F.wiek_od}"></label><label class="p">Wiek do<input type="number" name="wiek_do" min="18" max="65" value="${F.wiek_do}"></label></div>
    <label class="p">Kto<select name="plec">${Object.entries(PLEC).map(([a, b]) => `<option value="${a}"${F.plec === a ? ' selected' : ''}>${b}</option>`).join('')}</select></label>
    <div class="grupa"><label for="zain">Zainteresowania i cechy (opcjonalnie)</label><small>${F.tagiInne ? 'Są tu złożone ustawienia z Menedżera reklam. Zmiana tutaj je zastąpi. ' : ''}Wystarczy, że osoba pasuje do jednej z wybranych cech. Przy małym obszarze lepiej zostawić puste.</small><input id="zain" placeholder="Wpisz np. ślub" autocomplete="off"><div class="chipy" id="zl"></div></div></section>
   <section class="karta"><h2>${E ? 'Nazwa' : 'Budżet i czas'}</h2><div class="dwa"${E ? ' hidden' : ''}><label class="p">Dziennie (${esc(S.waluta)})<input type="number" name="budzet" min="5" step="1" value="${F.budzet}"><small>Twój limit: ${kwota(S.limit_dzienny)}</small></label><label class="p">Liczba dni<input type="number" name="dni" min="2" max="90" value="${F.dni}"><small>Licząc od utworzenia reklamy</small></label></div>
    <label class="p">Nazwa w panelu<input name="nazwa" maxlength="120" value="${esc(F.nazwa)}"><small>Klienci jej nie widzą</small></label></section>
  </form><aside class="bok"><div class="reklama" id="podglad" aria-label="Podgląd reklamy"></div><div class="karta"><div><span class="mgla"${E ? ' hidden' : ''}>Razem najwyżej około</span><p class="suma" id="suma"${E ? ' hidden' : ''}></p><p class="mgla" id="zasieg"></p></div><p class="blad" role="alert" id="blad"></p><button class="btn" id="utworz">${E ? 'Sprawdź i zapisz zmiany' : 'Utwórz wstrzymaną reklamę'}</button>${E ? '<a class="btn dr" href="#wyniki">Wróć bez zapisywania</a>' : ''}</div></aside></div>`;
  $$('[data-w]').forEach(b => b.onclick = () => { const z = F.zrodlo; F = pusty(WZORY[b.dataset.w]); if (wlasny(z) && !gotowy()) F.zrodlo = z; nowa(); });
  $$('[data-cel]').forEach(b => b.onclick = () => { F.cel = b.dataset.cel; const z = F.zrodlo; if (z && (gotowy() ? wlasny(z) || F.cel === 'rolka' && !z.wideo : z.typ === 'fb' || z.typ === 'ig' && F.cel !== 'instagram')) F.zrodlo = null; F.platformy = null; nowa(); });
  $$('[data-pl]').forEach(b => b.onclick = () => { const p = b.dataset.pl, w = platformy(), n = w.includes(p) ? w.filter(x => x !== p) : [...w, p]; if (!n.length) return info('Zostaw co najmniej jedną platformę.'); F.platformy = n; b.setAttribute('aria-pressed', n.includes(p)); odswiez(true); });
  $$('[data-fo]').forEach(b => b.onclick = () => { const f = b.dataset.fo; F.formaty = !f ? [] : F.formaty.includes(f) ? F.formaty.filter(x => x !== f) : [...F.formaty, f]; $$('[data-fo]').forEach(x => x.setAttribute('aria-pressed', x.dataset.fo ? F.formaty.includes(x.dataset.fo) : !F.formaty.length)); odswiez(true); });
  $$('[data-m]').forEach(b => b.onclick = () => { const m = b.dataset.m, jest = F.miasta.includes(m); F.miasta = jest ? F.miasta.filter(x => x !== m) : [...F.miasta, m]; b.setAttribute('aria-pressed', !jest); odswiez(true); });
  $('form', T).onsubmit = e => e.preventDefault();
  $('form', T).oninput = e => { const {name, value} = e.target; if (!name) return; F[name] = name === 'km' ? +value : value; if (name === 'km') $('#km').textContent = value; odswiez(['km', 'wiek_od', 'wiek_do', 'plec'].includes(name)); };
  if ($('#foto')) $('#foto').onchange = async e => { const p = e.target.files[0]; if (!p) return; const film = p.type.startsWith('video/') || /\.(mp4|mov|m4v)$/i.test(p.name); info(film ? 'Wczytuję film…' : 'Wczytuję zdjęcie…');
    try { F.zrodlo = await api('obraz' + (film ? '?film=1' : ''), p, true); info(film ? 'Film dodany.' : 'Zdjęcie dodane.'); $$('#posty [aria-pressed]').forEach(x => x.setAttribute('aria-pressed', false)); odswiez(); } catch (x) { info(x.message); } };
  if ($('#zmoich')) $('#zmoich').onclick = () => zMoich();
  $$('[data-skad]').forEach(b => b.onclick = () => posty(b.dataset.skad));
  if (postem) posty(F.zrodlo?.typ || 'fb');
  let zm; $('#miasto').oninput = e => { e.stopPropagation(); clearTimeout(zm); const q = e.target.value.trim(), w = $('#mw'); w.innerHTML = ''; if (q.length < 2) return;
    zm = setTimeout(async () => { try {
      const l = await api('miasto?q=' + encodeURIComponent(q)); if (!w.isConnected || $('#miasto').value.trim() !== q) return;
      w.innerHTML = l.map((m, i) => `<button type="button" data-i="${i}">+ ${esc(m.n)}, ${esc(WOJ[m.region.replace(' Voivodeship', '')] || m.region)}</button>`).join('') || '<span class="mgla">Meta nie zna takiego miasta.</span>';
      $$('button', w).forEach(b => b.onclick = () => { const m = l[b.dataset.i], stale = MIASTA.some(x => x[0] === m.n), jest = F.dodane.find(x => x.key === m.key);
        const n = jest ? jest.n : stale || !F.dodane.some(x => x.n === m.n) ? m.n : `${m.n} (${WOJ[m.region.replace(' Voivodeship', '')] || m.region})`;
        if (!stale && !jest) F.dodane.push({n, key: m.key}); if (!F.miasta.includes(n)) F.miasta.push(n); const y = scrollY; nowa(); scrollTo(0, y); });
    } catch (x) { info(x.message); } }, 350); };
  let zz; $('#zain').oninput = e => { clearTimeout(zz); const q = e.target.value.trim(); zz = setTimeout(async () => { if (q.length < 2) return zainteresowania(TAGI);
    try { const t = prosto(q).slice(0, 4), o = [...TAGI, ...await api('zainteresowania?q=' + encodeURIComponent(q))].filter((x, i, l) => prosto(x.name).includes(t) && l.findIndex(y => y.id === x.id) === i).slice(0, 10); if ($('#zain')?.value.trim() !== q) return; zainteresowania(o); if (!o.length) info('Meta nie zna takiego zainteresowania.'); } catch (x) { info(x.message); } }, 350); };
  zainteresowania(TAGI); $('#utworz').onclick = E ? zapiszEdycje : utworz; odswiez(true);
}
function zainteresowania(prop) {
  const l = $('#zl'); if (!l) return;
  const nowe = prop.filter(p => !F.zain.some(z => z.id === p.id));
  l.innerHTML = [...F.zain.map(z => [z, true]), ...nowe.map(z => [z, false])].map(([z, w]) => `<button type="button" aria-pressed="${w}" data-z="${esc(z.id)}">${esc(z.name)}${z.type && z.type !== 'interests' ? `<small>${RODZAJ[z.type] || 'inna cecha'}</small>` : ''}</button>`).join('');
  $$('button', l).forEach(b => b.onclick = () => { const j = F.zain.find(z => z.id === b.dataset.z); F.zain = j ? F.zain.filter(z => z !== j) : [...F.zain, nowe.find(z => z.id === b.dataset.z)]; zainteresowania(nowe); odswiez(true); });
}
async function posty(skad) {
  const m = $('#posty'); m.innerHTML = '<p class="mgla">Pobieram posty…</p>';
  $$('[data-skad]').forEach(b => b.setAttribute('aria-pressed', b.dataset.skad === skad));
  try {
    const l = (await api('posty?skad=' + skad)).filter(p => F.cel !== 'rolka' || p.wideo);
    if (!m.isConnected || $(`[data-skad=${skad}]`).getAttribute('aria-pressed') !== 'true') return;
    m.innerHTML = l.length ? `<div class="posty">${l.map((p, i) => `<button type="button" data-p="${i}" aria-pressed="${F.zrodlo?.id === p.id}"><img src="${esc(p.obraz)}" alt="" loading="lazy"><span>${p.wideo ? '▶ ' : ''}${dzien(p.data)}. ${esc(p.tekst)}</span></button>`).join('')}</div>` : '<p class="mgla">Nie ma tu pasujących postów.</p>';
    $$('[data-p]', m).forEach(b => b.onclick = () => { F.zrodlo = l[b.dataset.p]; $$('[data-p]', m).forEach(x => x.setAttribute('aria-pressed', x === b)); F.platformy = null; odswiez(true); });
  } catch (e) { m.innerHTML = `<p class="blad">${esc(e.message)}</p>`; }
}
/* wybór klatki, od której zaczyna się film w reklamie */
let zk;
async function okladka() {
  const m = $('#okladka'), z = F.zrodlo; if (!m) return;
  if (!z?.wideo || !wlasny(z)) { m.hidden = true; m.dataset.id = ''; return; }
  if (m.dataset.id === z.id) return;
  m.dataset.id = z.id; m.hidden = true;
  const czas = s => ile(s, 1) + ' s';
  if (z.dlugosc === undefined) try { z.dlugosc = (await api('klatka', {typ: z.typ, id: z.id})).dlugosc; } catch (e) { m.dataset.id = ''; return info(e.message); }
  if (!m.isConnected || F?.zrodlo !== z || !(z.dlugosc > .2)) return;
  m.innerHTML = `<img src="${esc(z.obraz)}" alt="Wybrane zdjęcie początkowe"><label class="p"><span>Zdjęcie początkowe filmu: <output>${z.sek === undefined ? 'gotowa okładka' : czas(z.sek)}</output></span><input type="range" min="0" max="${(z.dlugosc - .1).toFixed(1)}" step="0.1" value="${z.sek ?? 0}"><small>Przesuń suwak, żeby wybrać kadr z filmu.</small></label>`;
  m.hidden = false;
  $('input', m).oninput = e => { e.stopPropagation(); const s = z.sek = +e.target.value; $('output', m).textContent = czas(s); clearTimeout(zk);
    zk = setTimeout(async () => { try { const o = await api('klatka', {typ: z.typ, id: z.id, sek: s}); if (z.sek !== s || F?.zrodlo !== z) return; z.obraz = o.obraz; if (m.isConnected) $('img', m).src = o.obraz; odswiez(); } catch (x) { info(x.message); } }, 120); };
}
let zas, zasNr = 0;
function odswiez(odbiorcy) {
  const E = F.edycja, z = F.zrodlo || (E?.obraz ? {typ: 'obecne', obraz: E.obraz, wideo: E.wideo} : null), zPostu = E ? !E.tresc : z && !wlasny(z), cta = {messenger: 'Wyślij wiadomość', instagram: 'Wyślij wiadomość', strona: 'Dowiedz się więcej'}[F.cel];
  if ($('#teksty')) $('#teksty').hidden = gotowy() || !!zPostu;
  $('#podglad').innerHTML = `<div class="kto"><img src="ikona.svg" alt=""><div><b>Piotr Beresiński DJ Akordeonista</b><small>Sponsorowane</small></div></div><div class="txt">${esc(E && zPostu ? 'Tekst z Twojego posta.' : zPostu ? z.tekst : gotowy() ? 'Wybierz post z listy.' : F.tekst)}</div>${z ? `<div${z.wideo ? ' class="kadr"' : ''}><img class="foto" src="${esc(z.obraz)}" alt="">${z.wideo ? '<span>▶ Film</span>' : ''}</div>` : '<div class="foto"></div>'}${cta ? `<div class="dol"><b>${esc(zPostu ? '' : F.naglowek)}</b><span>${cta}</span></div>` : ''}`;
  okladka();
  $('#suma').textContent = kwota((F.budzet || 0) * (F.dni || 0));
  $('#blad').textContent = '';
  if (!odbiorcy) return;
  clearTimeout(zas); const ja = ++zasNr;
  zas = setTimeout(async () => { let t = ''; try { const o = await api('zasieg', wyslij()); if (o.od > 0) t = `W tej grupie jest ${ile(o.od)}–${ile(o.do)} osób.`; } catch (e) { t = F?.miasta.length || F?.edycja ? '' : e.message; }
    if (ja === zasNr && $('#zasieg')) $('#zasieg').textContent = t; }, 500);
}
async function utworz() {
  const b = $('#utworz'); b.disabled = true; b.textContent = F.zrodlo?.wideo && wlasny(F.zrodlo) ? 'Wgrywam film, to może potrwać…' : 'Tworzę…'; $('#blad').textContent = '';
  try { await api('utworz', wyslij()); clearTimeout(zas); zasNr++; F = null; dane = null; location.hash = 'wyniki'; info('Reklama utworzona i wstrzymana. Sprawdź ją i kliknij „Uruchom”.'); }
  catch (e) { $('#blad').textContent = e.message; b.disabled = false; b.textContent = 'Utwórz wstrzymaną reklamę'; }
}

/* ---------- ustawienia ---------- */
async function ustaw() {
  const ja = ++nr;
  let konta = [], bladKont = '';
  if (S.ma_token) try { konta = await api('konta'); } catch (e) { bladKont = e.message; }
  if (ja !== nr) return;
  const zost = S.token_do ? Math.ceil((new Date(S.token_do) - Date.now()) / 864e5) : null;
  T.innerHTML = `<h1>Ustawienia</h1><div class="dwa">
   <form class="karta" id="bezp"><h2>Bezpieczeństwo budżetu</h2><label class="p">Limit wszystkich reklam dziennie (${esc(S.waluta)})<input name="limit_dzienny" type="number" min="5" max="5000" value="${S.limit_dzienny}" required><small>Panel nie uruchomi reklam ponad tę kwotę. Nie obejmuje zmian robionych w Menedżerze reklam. Ustaw też limit wydatków konta w Meta.</small></label>
    <label class="p">Kto płaci za reklamy<input name="platnik" value="${esc(S.platnik)}" required><small>Imię i nazwisko lub firma. W UE Meta pokazuje to przy każdej reklamie.</small></label><p class="blad" role="alert"></p><button class="btn">Zapisz</button></form>
   <section class="karta"><h2>Konto Meta</h2>${S.ma_token ? `<p>${S.konto ? `Połączono z kontem reklamowym <b>${esc(S.konto_nazwa)}</b>.` : 'Wybierz konto reklamowe dla DJ-a.'}</p>${bladKont ? `<p class="blad">${esc(bladKont)}</p>` : ''}
     <div class="chipy">${konta.map(k => `<button data-konto="${esc(k.id)}" aria-pressed="${k.id === S.konto}">${esc(k.nazwa)} (${esc(k.waluta)})${k.aktywne ? '' : ', nieaktywne'}</button>`).join('')}</div>
     ${zost !== null ? `<p class="${zost < 10 ? 'blad' : 'mgla'}">Połączenie ważne do ${dzien(S.token_do)}. Potem powtórz łączenie poniżej.</p>` : ''}<button class="btn dr" id="rozlacz">Rozłącz konto</button>` : '<p>Panel nie jest jeszcze połączony z Twoim kontem reklamowym, dlatego pokazuje dane przykładowe.</p>'}</section></div>
  ${S.konto && !S.demo ? '<section class="karta"><h2>Telefon</h2><p>Steruj reklamami z telefonu, także gdy Mac jest wyłączony.</p><div><button class="btn" id="telefon">Połącz telefon</button></div></section>' : ''}
  <section class="karta"><h2>${S.ma_token ? 'Odnów połączenie' : 'Połącz konto reklamowe'}</h2><div class="dwa"><ol class="kroki">
    <li>W <a href="https://adsmanager.facebook.com/" target="_blank" rel="noopener">Menedżerze reklam</a> sprawdź, czy masz konto reklamowe i podpiętą kartę.</li>
    <li>W <a href="https://developers.facebook.com/apps/${esc(S.app_id)}/" target="_blank" rel="noopener">aplikacji „Content DJ”</a> dodaj przypadek użycia <b>Marketing API</b> (reklamy).</li>
    <li>W ustawieniach podstawowych aplikacji wpisz adres polityki prywatności i przełącz tryb na <b>Live</b>. Bez tego Meta blokuje tworzenie reklam.</li>
    <li>W <a href="https://developers.facebook.com/tools/explorer/" target="_blank" rel="noopener">Graph API Explorer</a> wybierz „Content DJ” i wygeneruj token użytkownika z uprawnieniami: ${S.uprawnienia.map(x => `<code>${x}</code>`).join(' ')}. Zaznacz stronę DJ-a i jej Instagram.</li>
    <li>Wklej dane obok. App Secret posłuży tylko raz, a token trafi do pęku kluczy Maca.</li></ol>
   <form id="lacz" autocomplete="off" style="display:grid;gap:16px;align-content:start"><label class="p">App ID<input name="app_id" inputmode="numeric" value="${esc(S.app_id)}" required></label><label class="p">App Secret<input name="sekret" type="password" autocomplete="off" required></label><label class="p">Token użytkownika<input name="token" type="password" autocomplete="off" required></label><p class="blad" role="alert"></p><button class="btn">Połącz</button></form></div></section>`;
  const formularz = (id, sciezka, po) => $(id).onsubmit = async e => { e.preventDefault(); const f = e.target, b = $('.btn', f), bl = $('.blad', f); b.disabled = true; bl.textContent = '';
    try { await api(sciezka, Object.fromEntries(new FormData(f))); info(po); await odnow(); } catch (x) { bl.textContent = x.message; b.disabled = false; } };
  formularz('#bezp', 'ustawienia', 'Zapisano.'); formularz('#lacz', 'polacz', 'Konto połączone.');
  $$('[data-konto]').forEach(b => b.onclick = async () => { try { await api('konto', {id: b.dataset.konto}); await odnow(); } catch (e) { info(e.message); } });
  if ($('#telefon')) $('#telefon').onclick = telefon;
  if ($('#rozlacz')) $('#rozlacz').onclick = () => okno('<h2>Rozłączyć konto?</h2><p>Panel straci dostęp do Meta. Działające reklamy <b>będą dalej wydawać pieniądze</b>, więc najpierw je wstrzymaj.</p>', 'Rozłącz', async () => { await api('rozlacz', {}); await odnow(); });
}

const ADRES_TEL = 'https://beres94.github.io/granieweselne-aplikacja/dj-reklamy/';
function telefon() {
  okno('<h2>Połącz telefon</h2><p>Ustaw hasło do aplikacji w telefonie. Chroni ono dostęp do Twoich reklam.</p><label class="p">Hasło (co najmniej 8 znaków)<input name="a" type="password" minlength="8" autocomplete="new-password" required></label><label class="p">Powtórz hasło<input name="b" type="password" autocomplete="new-password" required></label>', 'Pokaż kod', async f => {
    if (f.get('a') !== f.get('b')) throw Error('Hasła się różnią.');
    const kod = await Szyfr.zamknij(await api('paruj', {}), f.get('a')), q = await api('qr', {tekst: ADRES_TEL + '#k=' + kod});
    setTimeout(() => { okno(`<h2>Zeskanuj aparatem telefonu</h2><img class="qr" src="data:image/png;base64,${q.png}" alt="Kod QR do połączenia telefonu"><p>Otwórz link, który pokaże aparat, i wpisz swoje hasło. Nie wysyłaj nikomu tego kodu.</p><button type="button" class="btn dr" id="kodtekst">Kopiuj kod</button><p class="mgla">Masz iPhone’a z tym samym kontem Apple? Kliknij „Kopiuj kod” na Macu, a w telefonie „Wklej kod”.</p>`, 'Gotowe', async () => {}); $('#okno .dr:not(#kodtekst)').hidden = true; $('#kodtekst').onclick = async () => { try { await navigator.clipboard.writeText(kod); info('Kod skopiowany.'); } catch { info('Przeglądarka nie pozwoliła skopiować kodu.'); } }; }, 50);
  });
}

/* ---------- nawigacja ---------- */
async function odnow() { S = await api('stan'); dane = null; $('#demo').hidden = !S.demo; await pokaz(); }
async function pokaz() {
  const s = location.hash.slice(1) || 'wyniki';
  $$('#menu a').forEach(a => a.hash === '#' + s ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  try { if (s === 'nowa' || s === 'edycja') { ++nr; if (s === 'nowa' && F?.edycja) F = null; if (s === 'edycja' && !F?.edycja) return location.replace('#wyniki'); nowa(); } else await ({ustawienia: ustaw, auto, konkurencja, finanse}[s] || wyniki)(); }
  catch (e) { T.innerHTML = `<div class="karta"><h1>Nie udało się pobrać danych</h1><p>${esc(e.message)}</p><div class="rzad"><button class="btn" id="jeszcze">Spróbuj ponownie</button><a class="btn dr" href="#ustawienia">Ustawienia</a></div></div>`; $('#jeszcze').onclick = pokaz; }
}
addEventListener('hashchange', () => { pokaz(); scrollTo(0, 0); T.focus({preventScroll: true}); });
