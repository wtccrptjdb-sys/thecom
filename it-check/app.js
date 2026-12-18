/* IT-Sicherheitscheck „Das Lorebook über dich“ – Selbstcheck in 15 Minuten.
   Läuft komplett im Browser, speichert nichts (kein localStorage, keine Cookies).
   Die frühere lange Fassung mit Ermittlung und Übungsprofil liegt als Reserve in ermittlung.html. */
(function () {
  'use strict';

  const app = document.getElementById('app');
  const stepsNav = document.getElementById('steps');
  const STEPS = ['Start', 'Selbstcheck', 'Gegenschlag', 'Finale'];
  const RUHIG = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const fresh = () => ({
    step: 0,
    apps: new Set(),
    antw: {},          // Frage-id -> 'ja' | 'nein' | 'weiss'
    nr: 0,             // aktuelle Frage
    tasks: {},         // 'f:frage:n' -> 'done' | 'later'
    offen: {},         // aufgeklappte Karten im Gegenschlag
    dirty: false
  });
  let S = fresh();

  const el = (tag, attrs = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'class') n.className = v;
      else if (k === 'style') n.style.cssText = v;
      else if (k === 'html') n.innerHTML = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat()) {
      if (kid == null || kid === false) continue;
      n.appendChild(typeof kid === 'string' || typeof kid === 'number' ? document.createTextNode(String(kid)) : kid);
    }
    return n;
  };
  const Q = id => SELBST.find(q => q.id === id);

  window.addEventListener('beforeunload', e => { if (S.dirty) { e.preventDefault(); e.returnValue = ''; } });

  function go(step) {
    S.step = step;
    render();
    window.scrollTo({ top: 0 });
  }

  function renderSteps() {
    stepsNav.innerHTML = '';
    STEPS.forEach((s, i) => stepsNav.appendChild(el('span', { class: i === S.step ? 'on' : i < S.step ? 'done' : '' }, (i + 1) + ' ' + s)));
  }

  function navRow(back, next, nextLabel = 'Weiter →') {
    return el('div', { class: 'navrow no-print' },
      back != null ? el('button', { class: 'btn ghost', onclick: () => go(back) }, '← Zurück') : el('span'),
      next != null ? el('button', { class: 'btn', onclick: () => go(next) }, nextLabel) : el('span'));
  }

  function render(neu) {
    renderSteps();
    app.innerHTML = '';
    const alt = document.querySelector('.lbk-badge'); if (alt) alt.remove();
    [stepStart, stepSelbst, stepGegenschlag, stepFinale][S.step](neu);
  }

  /* ---------- Daten ---------- */
  const imBuch = q => S.antw[q.id] === 'ja' || S.antw[q.id] === 'weiss';
  const eintraege = () => SELBST.filter(imBuch);
  const nachPrio = qs => qs.slice().sort((a, b) => a.prio - b.prio);
  function schritte(q) {
    const alle = q.fix.map((f, n) => Object.assign({ key: 'f:' + q.id + ':' + n }, f));
    const mitApp = alle.some(f => f.app && S.apps.has(f.app));
    return alle.filter(f => f.sonst ? !mitApp : (!f.app || S.apps.has(f.app)));
  }
  const fertig = q => schritte(q).every(f => S.tasks[f.key] === 'done');
  const spaeter = q => !fertig(q) && schritte(q).some(f => S.tasks[f.key] === 'later');
  function alleSchritte() { return nachPrio(eintraege()).flatMap(q => schritte(q).map(f => f.key)); }
  function schutz() { const a = alleSchritte(); return a.length ? Math.round(100 * a.filter(k => S.tasks[k] === 'done').length / a.length) : 100; }

  /* ---------- Lorebook (eigenes, in vier Farben) ---------- */
  function eintragNode(q, opts = {}) {
    const k = KATS[q.kat], st = opts.gs ? (fertig(q) ? ' weg' : spaeter(q) ? ' spaeter' : '') : '';
    return el('li', { class: 'lbk-e sk-e' + (opts.neu ? ' neu' : '') + st, 'data-q': q.id, style: '--pc:' + k.f + ';--ph:' + k.hell },
      el('span', { class: 'lbk-i', title: k.label }, k.icon),
      el('span', { class: 'lbk-t' }, el('b', {}, q.eintrag),
        el('span', { class: 'sk-kat' }, k.label + (S.antw[q.id] === 'weiss' ? ' · ❓ weißt du nicht – nachschauen!' : ''))),
      opts.gs && spaeter(q) ? el('span', { class: 'lbk-pin', title: 'Später' }, '📌') : null);
  }
  function lorebook(opts = {}) {
    const qs = eintraege();
    const legende = el('div', { class: 'sk-legende' }, Object.entries(KATS).map(([id, k]) => {
      const n = qs.filter(q => q.kat === id).length;
      return el('span', { class: 'sk-lg' + (n ? '' : ' null'), style: '--pc:' + k.f + ';--ph:' + k.hell }, k.icon + ' ' + k.label, el('b', {}, String(n)));
    }));
    const liste = el('ul', { class: 'lbk-liste' }, qs.map(q => eintragNode(q, { gs: opts.gs, neu: opts.neu === q.id })));
    return el('div', { class: 'lbk sk' + (opts.cls ? ' ' + opts.cls : '') },
      el('div', { class: 'lbk-kopf' },
        el('div', {}, el('div', { class: 'lbk-titel' }, '📖 Lorebook'), el('div', { class: 'lbk-ziel' }, 'Ziel: ', el('b', {}, 'Du'))),
        el('div', { class: 'lbk-zaehler' }, el('span', { class: 'lbk-zahl' }, String(qs.length)), el('small', {}, 'Einträge'))),
      legende, liste,
      el('p', { class: 'lbk-leer' + (qs.length ? ' aus' : '') }, opts.leer || 'Noch leer.'));
  }
  function badge() {
    document.body.appendChild(el('div', { class: 'lbk-badge', 'aria-hidden': 'true' }, '📖 ', el('b', {}, String(eintraege().length))));
  }

  /* ---------- 1 Start ---------- */
  function stepStart() {
    const intro = el('div', { class: 'auftakt' },
      el('div', { class: 'auftakt-buch' }, el('span', {}, '📖'), el('b', {}, 'Lorebook'), el('small', {}, 'Ziel: Du')),
      el('div', { class: 'auftakt-text' },
        el('p', { class: 'a1' }, 'In den Chats habt ihr gesehen, wie schnell ein Lorebook voll wird.'),
        el('p', { class: 'a2' }, 'Wie voll wäre deines?'),
        el('p', { class: 'a3' }, 'Zehn Fragen. Nur für dich.')));

    const chips = el('div', { class: 'chips' }, MEINE_APPS.map(a => {
      const on = S.apps.has(a.id);
      return el('button', { class: 'chip' + (on ? ' on' : ''), 'aria-pressed': on ? 'true' : 'false', onclick: () => { on ? S.apps.delete(a.id) : S.apps.add(a.id); S.dirty = true; render(); } }, a.icon + ' ' + a.name);
    }));

    app.append(
      el('h1', {}, 'Das Lorebook über dich'),
      intro,
      el('div', { class: 'notice ok' },
        el('p', { style: 'margin:0' }, '🔒 ', el('strong', {}, 'Nur du siehst deine Antworten.'), ' Niemand sucht nach dir, niemand sieht dein Ergebnis. Die Seite speichert nichts – schließt du das Fenster, ist alles weg.')),
      el('div', { class: 'card', style: 'margin-top:18px' },
        el('h3', {}, 'Welche Apps nutzt du?'),
        el('p', { class: 'muted small', style: 'margin-top:0' }, 'Dann zeigt dir der Gegenschlag genau die Schalter, die du brauchst. Mehrere möglich.'),
        chips),
      el('div', { class: 'navrow no-print' }, el('span'),
        el('button', { class: 'btn', onclick: () => { S.nr = 0; S.dirty = true; go(1); } }, 'Selbstcheck starten →')));
  }

  /* ---------- 2 Selbstcheck ---------- */
  function stepSelbst(neu) {
    const n = SELBST.length;
    const fertigGefragt = S.nr >= n;
    badge();

    const punkte = el('div', { class: 'fr-punkte', 'aria-hidden': 'true' }, SELBST.map((q, i) =>
      el('span', { class: 'fr-p' + (i === S.nr ? ' jetzt' : '') + (S.antw[q.id] ? ' ' + S.antw[q.id] : ''), style: '--pc:' + KATS[q.kat].f })));

    let links;
    if (!fertigGefragt) {
      const q = SELBST[S.nr], k = KATS[q.kat];
      const antworte = a => {
        S.antw[q.id] = a; S.dirty = true;
        S.nr++;
        render(a === 'nein' ? null : q.id);
        if (S.nr >= n) window.scrollTo({ top: 0 });
      };
      links = el('div', { class: 'card fr-karte', style: '--pc:' + k.f + ';--ph:' + k.hell },
        el('div', { class: 'fr-kopf' }, el('span', { class: 'fr-nr' }, 'Frage ' + (S.nr + 1) + ' von ' + n), el('span', { class: 'fr-kat' }, 'wenn ja: ' + k.icon + ' ' + k.label)),
        el('p', { class: 'fr-text' }, q.frage),
        el('div', { class: 'fr-knoepfe' },
          el('button', { class: 'jn ja' + (S.antw[q.id] === 'ja' ? ' on' : ''), onclick: () => antworte('ja') }, 'Ja'),
          el('button', { class: 'jn nein' + (S.antw[q.id] === 'nein' ? ' on' : ''), onclick: () => antworte('nein') }, 'Nein'),
          el('button', { class: 'jn weiss' + (S.antw[q.id] === 'weiss' ? ' on' : ''), onclick: () => antworte('weiss') }, 'Weiß nicht')),
        S.nr > 0 ? el('button', { class: 'btn ghost small', style: 'margin-top:14px', onclick: () => { S.nr--; render(); } }, '← vorige Frage') : null);
    } else {
      const qs = eintraege();
      links = el('div', { class: 'card sk-ergebnis' },
        el('div', { class: 'sk-gross' }, el('b', {}, String(qs.length)), el('span', {}, qs.length === 1 ? 'Eintrag' : 'Einträge')),
        qs.length
          ? el('p', { class: 'gross' }, 'So viel könnte eine fremde Person über dich ins Lorebook schreiben – oder sich damit in deine Konten holen.')
          : el('p', { class: 'gross' }, 'Dein Lorebook bleibt leer. Stark! Schau beim Gegenschlag trotzdem kurz rein.'),
        qs.length ? el('ul', { class: 'sk-auf' }, Object.entries(KATS).map(([id, k]) => {
          const m = qs.filter(q => q.kat === id).length;
          return m ? el('li', { style: '--pc:' + k.f + ';--ph:' + k.hell }, el('b', {}, String(m)), ' ' + k.icon + ' ' + k.label) : null;
        })) : null,
        qs.some(q => q.kat !== 'erzaehlt') ? el('p', { class: 'muted' }, 'Wie bei Patrizia, Stefan und Sabrina: Das meiste davon musst du niemandem erzählen – man findet es, errät es oder holt es sich mit deinem Passwort.') : null,
        el('div', { class: 'navrow no-print', style: 'margin-top:14px' },
          el('button', { class: 'btn ghost', onclick: () => { S.nr = 0; render(); } }, '✏️ Antworten ändern'),
          el('button', { class: 'btn', onclick: () => go(2) }, '🔥 Zum Gegenschlag →')));
    }

    app.append(
      el('h1', {}, 'Selbstcheck'),
      el('p', {}, 'Antworte ehrlich – nur du siehst es. Jedes ', el('strong', {}, '„Ja“'), ' und jedes ', el('strong', {}, '„Weiß nicht“'), ' wird ein Eintrag in deinem Lorebook. Die Farbe zeigt, wie Täter an die Info kommen.'),
      punkte,
      el('div', { class: 'split' }, el('div', {}, links), el('div', { class: 'seite sticky' }, lorebook({ neu, leer: 'Noch leer. Jedes „Ja“ wird ein Eintrag.' }))));
    if (!fertigGefragt) app.append(navRow(0, null));
  }

  /* ---------- 3 Gegenschlag ---------- */
  function setze(key, wert) {
    const q = Q(key.split(':')[1]);
    const vorher = fertig(q);
    S.tasks[key] = S.tasks[key] === wert ? undefined : wert;
    if (!vorher && fertig(q) && !RUHIG) {
      const e = document.querySelector('.seite .lbk-e[data-q="' + q.id + '"]');
      if (e) { e.classList.add('brennt'); setTimeout(() => { if (S.step === 2) render(); }, 650); return; }
    }
    render();
  }

  function schild(prozent, gross) {
    const h = 116 * prozent / 100, id = 'sk' + (gross ? 'g' : 'k');
    const form = 'M50 4 L94 20 V56 C94 84 74 104 50 112 C26 104 6 84 6 56 V20 Z';
    return el('div', { class: 'schild' + (gross ? ' gross' : '') + (prozent >= 100 ? ' voll' : ''), html:
      '<svg viewBox="0 0 100 116" aria-hidden="true"><defs><clipPath id="' + id + '"><path d="' + form + '"/></clipPath></defs>' +
      '<path d="' + form + '" fill="#fff"/>' +
      '<rect clip-path="url(#' + id + ')" x="0" y="' + (116 - h) + '" width="100" height="' + Math.max(h, 0) + '" class="schild-f"/>' +
      '<path d="' + form + '" fill="none" stroke="#151515" stroke-width="5" stroke-linejoin="round"/>' +
      '<text x="50" y="66" text-anchor="middle" font-size="24" font-weight="900" fill="#151515">' + prozent + '%</text></svg>' +
      '<span class="schild-l">Schutzschild</span>' });
  }

  function stepGegenschlag() {
    const qs = nachPrio(eintraege());
    app.append(el('h1', {}, 'Der Gegenschlag'),
      el('p', {}, 'Mach dein Lorebook leer. Stell die Schalter jetzt gleich am Handy um – ', el('strong', {}, 'die mit ⭐ zuerst'), '. Sind alle Schalter eines Eintrags umgestellt, verbrennt er. Was nicht sofort geht, bekommt 📌 und landet auf deiner Notfallkarte.'));

    const links = el('div', {});
    if (!qs.length) {
      links.append(el('div', { class: 'notice ok' }, el('strong', {}, 'Nichts zu löschen. '), 'Schau trotzdem in die Anleitung für deine Apps – dort stehen die wichtigsten Einstellungen.'),
        el('p', {}, el('a', { class: 'btn secondary', href: '../privatsphaere/', target: '_blank', rel: 'noopener' }, '📋 Privatsphäre-Anleitung öffnen')));
    }
    qs.forEach((q, i) => {
      const k = KATS[q.kat], fs = schritte(q);
      const anz = fs.filter(f => S.tasks[f.key] === 'done').length;
      const ok = anz === fs.length;
      const appsDabei = [...new Set(fs.map(f => f.app).filter(a => a && a !== 'gaming'))];
      const d = el('details', { class: 'card gs-app sk-gs' + (ok ? ' ok' : ''), style: '--pc:' + k.f + ';--ph:' + k.hell, open: q.id in S.offen ? S.offen[q.id] : (!ok && i < 3) },
        el('summary', {},
          el('span', { class: 'plakette' }, k.icon),
          el('h3', {}, q.eintrag, q.top ? el('span', { class: 'stern' }, '⭐ zuerst') : null),
          el('span', { class: 'gs-stand' + (ok ? ' ok' : '') }, (ok ? '✔ ' : '') + anz + '/' + fs.length),
          el('span', { class: 'gs-pfeil', 'aria-hidden': 'true' })),
        el('p', { class: 'sk-chat' }, '💡 ' + q.chat),
        el('div', { class: 'gs-schalter' }, fs.map(f => {
          const st = S.tasks[f.key];
          return el('div', { class: 'sw-zeile' + (st === 'done' ? ' an' : '') },
            el('button', { class: 'sw' + (st === 'done' ? ' an' : ''), type: 'button', role: 'switch', 'aria-checked': st === 'done' ? 'true' : 'false', 'aria-label': f.t, onclick: () => setze(f.key, 'done') }, el('i')),
            el('div', { class: 'sw-t' }, el('b', {}, f.t), el('small', {}, f.wo, f.such ? el('span', { class: 'such', title: 'Suchwort für die Suche in den Einstellungen' }, '🔎 ' + f.such) : null)),
            el('button', { class: 'tbtn later-b' + (st === 'later' ? ' on' : ''), title: 'Später', 'aria-label': 'Später', onclick: () => setze(f.key, 'later') }, '📌'));
        })),
        appsDabei.length ? el('a', { class: 'gs-mehr', href: '../privatsphaere/#' + appsDabei[0], target: '_blank', rel: 'noopener' }, '📋 Ganze Anleitung mit allen Schritten →') : null);
      d.addEventListener('toggle', () => { S.offen[q.id] = d.open; });
      links.appendChild(d);
    });

    const rechts = el('div', { class: 'seite sticky' }, lorebook({ gs: true, leer: 'Leer.' }), schild(schutz()));
    app.append(el('div', { class: 'split gegenschlag' }, links, rechts),
      navRow(1, 3, '🛡️ Zum Finale →'));
  }

  /* ---------- 4 Finale + Notfallkarte ---------- */
  function taskText(key) {
    const [, id, n] = key.split(':');
    const f = Q(id).fix[+n];
    return f.t + (f.wo ? ' (' + f.wo + ')' : '');
  }

  function stepFinale() {
    const qs = eintraege();
    const offen = qs.filter(q => !fertig(q)).length;
    const gueltig = new Set(alleSchritte());
    const later = Object.keys(S.tasks).filter(k => S.tasks[k] === 'later' && gueltig.has(k));
    const done = Object.keys(S.tasks).filter(k => S.tasks[k] === 'done' && gueltig.has(k));
    const p = schutz();

    const buch = lorebook({ gs: true, cls: 'zu-buch', leer: 'Leer.' });
    const stempel = el('div', { class: 'stempel' + (offen ? ' halb' : '') }, offen ? '📌 Noch ' + offen + ' offen' : '🔒 Nichts mehr zu finden');
    const finale = el('div', { class: 'finale no-print' },
      el('div', { class: 'fi-buch' }, buch, stempel),
      el('div', { class: 'fi-text' },
        el('h1', {}, offen ? 'Fast geschafft.' : 'Dein Lorebook ist leer.'),
        el('p', { class: 'gross' }, 'In den Chats hieß es: „Gelöscht wird hier nichts.“', el('br'), el('b', {}, 'Hier schon – bevor es jemand benutzen kann.')),
        offen ? el('p', {}, 'Was noch offen ist, steht unten auf deiner Notfallkarte. Stell es heute noch um – am besten gemeinsam mit jemandem, dem du vertraust.') : null,
        el('div', { class: 'fi-schild' }, schild(p, true), el('p', { class: 'hoch' }, '🛡️ Halte dein Schild hoch!'))));

    app.append(finale,
      el('div', { class: 'no-print', style: 'margin-top:28px' }, el('h2', {}, 'Deine Notfallkarte'),
        el('p', {}, 'Speichere die Karte als PDF oder druck sie aus. Danach kannst du alles löschen.')),
      el('div', { class: 'ecard' },
        el('div', { class: 'ek' }, el('span', { class: 'plakette' }, '🛡️'), el('h2', {}, 'Meine Notfallkarte')),
        el('div', { class: 'cols' },
          el('div', {},
            el('h3', {}, '📌 Mein Plan'),
            later.length ? el('ol', {}, later.map(k => el('li', {}, taskText(k)))) : el('p', { class: 'muted' }, 'Keine offenen Punkte.'),
            done.length ? el('p', { class: 'small' }, '✔ Heute schon umgestellt: ' + done.length + ' Schalter · Schutzschild ' + p + ' %') : null,
            el('p', { class: 'small' }, '📋 Alle Einstellungen für Instagram, WhatsApp, Snapchat und TikTok stehen auf der Workshop-Seite unter „Privatsphäre-Anleitung“.'),
            el('h3', { style: 'margin-top:16px' }, '🚨 Erpresst oder bedroht?'),
            el('div', { class: 'mini-schritte' },
              [['🛑', 'Nicht zahlen, nichts mehr schicken', 'var(--rot)'],
               ['📝', 'Nichts löschen – Namen notieren', 'var(--gelb)'],
               ['🗣️', 'Jemandem erzählen', 'var(--gruen)'],
               ['🚓', 'Anzeigen, dann blockieren', 'var(--blau)']].map(([e, t, f], k) =>
                el('div', { class: 'ms', style: '--f:' + f }, el('span', { class: 'ms-e' }, e), el('span', {}, el('b', {}, (k + 1) + ' '), t)))),
            el('p', { class: 'small', style: 'margin-top:8px' }, '🚫 Bilder von dir nie weiterleiten – auch nicht als Beweis.')),
          el('div', {},
            el('h3', {}, '☎️ Hilfe – kostenlos'),
            el('div', { class: 'nums' },
              el('div', {}, el('span', {}, 'Rat auf Draht (anonym, 24/7)'), el('b', {}, '147')),
              el('div', {}, el('span', {}, 'Polizei'), el('b', {}, '133')),
              el('div', {}, el('span', {}, 'Euro-Notruf'), el('b', {}, '112')),
              el('div', {}, el('span', {}, 'Rettung'), el('b', {}, '144')),
              el('div', {}, el('span', {}, 'Telefonseelsorge'), el('b', {}, '142')),
              el('div', {}, el('span', {}, 'Missbrauchsdarstellungen melden'), el('b', {}, 'stopline.at')),
              el('div', {}, el('span', {}, 'Beratungsstelle Extremismus'), el('b', {}, '0800 20 20 44'))),
            el('h3', { style: 'margin-top:16px' }, '✍️ Meine Vertrauensperson'),
            el('p', {}, '______________________________'),
            el('div', { class: 'notice ok', style: 'margin-top:16px' }, el('strong', {}, 'Du bist nicht schuld. '), 'Hilfe holen ist kein Verrat.')))),
      el('div', { class: 'navrow no-print' },
        el('button', { class: 'btn ghost', onclick: () => go(2) }, '← Zurück'),
        el('div', { style: 'display:flex;gap:10px;flex-wrap:wrap' },
          el('button', { class: 'btn secondary', onclick: () => window.print() }, '🖨️ Drucken / als PDF speichern'),
          el('button', { class: 'btn danger', onclick: () => { if (confirm('Alle Antworten löschen und von vorne beginnen?')) { S = fresh(); go(0); } } }, '🗑️ Alles löschen'))));

    if (!RUHIG) setTimeout(() => finale.classList.add('zu'), 500);
    else finale.classList.add('zu');
  }

  render();
})();
