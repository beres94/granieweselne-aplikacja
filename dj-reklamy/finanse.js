'use strict';
/* ---------- finanse: wspólne dla Maca i telefonu ---------- */
const WPLATA = {funding_event_successful: 'Wpłata', ad_account_billing_charge: 'Obciążenie karty', ad_account_billing_charge_failed: 'Nieudana płatność', ad_account_billing_decline: 'Odrzucona płatność', ad_account_billing_refund: 'Zwrot', add_funding_source: 'Dodano metodę płatności', remove_funding_source: 'Usunięto metodę płatności'};
const zl = n => kwota((+n || 0).toFixed(2));
const rozliczenia = co => `https://business.facebook.com/latest/billing_hub/${co}/?asset_id=${S.konto.slice(4)}&payment_account_id=${S.konto.slice(4)}`;
const guzikiFin = () => S.konto ? `<div class="rzad"><a class="btn" href="${rozliczenia('payment_settings')}" target="_blank" rel="noopener">Wpłać środki w Meta</a><a class="btn dr" href="${rozliczenia('payment_activity')}" target="_blank" rel="noopener">Historia płatności</a></div>` : '';

function alarmSrodki(s, dziennie) {
  if (!s || s.dostepne === null || !dziennie || s.dostepne >= 2 * dziennie) return '';
  return `<div class="alarm" role="status"><p><b>${s.dostepne < 1 ? 'Brak środków na koncie.' : `Zostało tylko ${zl(s.dostepne)}.`}</b> ${s.dostepne < 1 ? 'Włączone reklamy nie będą się wyświetlać, dopóki nie wpłacisz środków.' : 'Starczy na mniej niż 2 dni.'}</p><a href="#finanse">Finanse</a></div>`;
}
async function finanse() {
  const ja = ++nr;
  T.innerHTML = '<p class="mgla">Pobieram finanse…</p>';
  const d = await api('finanse');
  if (ja !== nr) return;
  const s = d.saldo, pre = s.dostepne !== null, naDni = pre && d.dziennie ? Math.floor(s.dostepne / d.dziennie) : null, brak = pre ? Math.max(0, d.potrzeba - s.dostepne) : 0;
  T.innerHTML = `<div class="gora"><div><h1>Finanse</h1><p>Konto reklamowe: ${esc(S.konto_nazwa || 'demo')}.</p></div>${guzikiFin()}</div>
   <dl class="liczby"><div><dt>${pre ? 'Dostępne środki' : 'Do zapłaty'}</dt><dd>${zl(pre ? s.dostepne : s.do_zaplaty)}</dd><small>${naDni ? `starczy na około ${naDni} ${odm(naDni, 'dzień', 'dni', 'dni')}` : ''}</small></div>
    <div><dt>${pre ? 'Wpłacono łącznie' : 'Wydano łącznie'}</dt><dd>${zl(pre ? s.wydano + s.dostepne : s.wydano)}</dd><small>${pre ? 'wydatki plus saldo' : 'od założenia konta'}</small></div>
    <div><dt>Reklamy DJ-a</dt><dd>${zl(d.dj)}</dd><small>wydano łącznie</small></div>
    ${d.wspolne ? `<div><dt>Reklamy zespołu i inne</dt><dd>${zl(Math.max(0, s.wydano - d.dj))}</dd><small>wydano łącznie</small></div>` : `<div><dt>Rezerwacje z reklam</dt><dd>${zl(d.rezerwacje.wartosc)}</dd><small>wpisane przez Ciebie</small></div>`}</dl>
   <section class="karta"><h2>Włączone reklamy DJ-a</h2>${d.dziennie ? `<p>Kosztują do <b>${zl(d.dziennie)}</b> dziennie. Do końca ustawionych terminów potrzebują około <b>${zl(d.potrzeba)}</b>.</p>${!pre ? '' : brak >= 1 ? `<p class="blad">Brakuje około ${zl(brak)}.</p>` : '<p class="mgla">Środków wystarczy do końca.</p>'}` : '<p class="mgla">Żadna reklama teraz nie działa.</p>'}
    ${d.bez_konca ? '<p class="mgla">Co najmniej jedna reklama nie ma daty końca, liczę dla niej 30 dni.</p>' : ''}</section>
   <section class="karta"><h2>Czy reklamy się zwracają?</h2><p>${d.rezerwacje.liczba ? `${d.rezerwacje.liczba} ${odm(d.rezerwacje.liczba, 'rezerwacja', 'rezerwacje', 'rezerwacji')} o wartości <b>${zl(d.rezerwacje.wartosc)}</b> przy wydatkach <b>${zl(d.dj)}</b>.${d.dj ? ` Jedna kosztowała średnio ${zl(d.dj / d.rezerwacje.liczba)}.` : ''}` : 'Wpisz rezerwacje przy reklamach w Wynikach, a zobaczysz tu porównanie z wydatkami.'}</p></section>
   <section class="karta"><h2>Wydatki miesięczne</h2>${d.miesiace.length ? `<div class="przew"><table class="fin"><thead><tr><th>Miesiąc</th><th>DJ</th>${d.wspolne ? '<th>Zespół i inne</th>' : ''}</tr></thead><tbody>${d.miesiace.map(m => `<tr><th scope="row">${new Date(m.miesiac + '-15').toLocaleDateString('pl-PL', {month: 'long', year: 'numeric'})}</th><td>${zl(m.dj)}</td>${d.wspolne ? `<td>${zl(Math.max(0, m.razem - m.dj))}</td>` : ''}</tr>`).join('')}</tbody></table></div><p class="mgla">Meta podaje podział na miesiące z około 3 ostatnich lat.</p>` : '<p class="mgla">Nie ma jeszcze wydatków.</p>'}</section>
   <section class="karta"><h2>Ostatnie wpłaty i płatności</h2>${d.wplaty.length ? `<table class="fin"><tbody>${d.wplaty.map(w => `<tr><th scope="row">${new Date(w.kiedy).toLocaleDateString('pl-PL')}</th><td>${esc(WPLATA[w.typ] || w.opis || w.typ)}</td><td>${w.kwota === null ? '' : zl(w.kwota)}</td></tr>`).join('')}</tbody></table>` : '<p class="mgla">Meta nie przekazała tu żadnych wpłat z ostatniego roku.</p>'}<p class="mgla">Pełną listę z fakturami znajdziesz w Meta pod „Historia płatności”.</p></section>`;
}
