/* RESERVE – die frühere lange Fassung des IT-Sicherheitschecks (Ermittlung, Übungsprofil Sarah, Enthüllung). Läuft auf ermittlung.html. Speichert nichts. */
(function () {
  'use strict';

  const app = document.getElementById('app');
  const stepsNav = document.getElementById('steps');
  const STEPS = ['Start', 'Regeln', 'Ermittlung', 'Enthüllung', 'Dein Lorebook', 'Gegenschlag', 'Finale'];
  const RUHIG = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const fresh = () => ({
    step: 0,
    mode: null,              // 'real' | 'practice'
    rules: {},
    found: new Set(),        // Kategorien im Lorebook (Ermittlung)
    hs: new Set(),           // angeklickte Spuren im Übungsprofil
    timer: { total: 600, left: 600, running: false, handle: null },
    about: new Set(),        // Kategorien im eigenen Lorebook
    myPlatforms: new Set(),
    tasks: {},               // key -> 'done' | 'later'
    gesehen: false,          // Enthüllung einmal ganz abgespielt
    dirty: false
  });
  let S = fresh();
  let lauf = 0;              // bricht laufende Animationen ab, wenn der Schritt wechselt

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
      n.appendChild(typeof kid === 'string' ? document.createTextNode(kid) : kid);
    }
    return n;
  };
  const P = id => PLATFORMS.find(p => p.id === id);
  const C = id => CATEGORIES.find(c => c.id === id);
  const practice = () => S.mode === 'practice';
  const ordne = ids => CATEGORIES.map(c => c.id).filter(id => ids.has ? ids.has(id) : ids.includes(id));
  const warte = ms => new Promise(r => setTimeout(r, RUHIG ? 0 : ms));

  window.addEventListener('beforeunload', e => { if (S.dirty) { e.preventDefault(); e.returnValue = ''; } });

  function go(step) {
    if (S.step === 2 && step !== 2) stopTimer();
    lauf++;
    S.step = step;
    render();
    window.scrollTo({ top: 0 });
  }

  function renderSteps() {
    stepsNav.innerHTML = '';
    const namen = STEPS.slice(); if (practice()) namen[4] = 'Sarahs Lorebook';
    namen.forEach((s, i) => stepsNav.appendChild(el('span', { class: i === S.step ? 'on' : i < S.step ? 'done' : '' }, (i + 1) + ' ' + s)));
  }

  function navRow(back, next, nextLabel = 'Weiter →', nextDisabled = false) {
    return el('div', { class: 'navrow no-print' },
      back != null ? el('button', { class: 'btn ghost', onclick: () => go(back) }, '← Zurück') : el('span'),
      next != null ? el('button', { class: 'btn', disabled: nextDisabled, onclick: () => go(next) }, nextLabel) : el('span'));
  }

  function render() {
    renderSteps();
    app.innerHTML = '';
    const alt = document.querySelector('.lbk-badge'); if (alt) alt.remove();
    [stepStart, stepRules, stepErmittlung, stepEnthuellung, stepMeinLorebook, stepGegenschlag, stepFinale][S.step]();
  }

  /* ---------- Lorebook (gemeinsames Bauteil) ---------- */
  function balken(text) {
    return el('span', { class: 'balken', style: 'width:' + Math.max(2.2, text.length * .55) + 'em', 'aria-label': 'geschwärzt' });
  }
  function eintragDetail(id) {
    if (practice()) return el('span', { class: 'lbk-d' }, PRACTICE.eintrag[id] || '');
    return el('span', { class: 'lbk-d' }, balken('xxxxxxxxxxxx'), ' ', balken('xxxxxxx'));
  }
  function eintragNode(id, neu) {
    const c = C(id), st = S.step >= 5 ? S.tasks['cat:' + id] : null;
    return el('li', { class: 'lbk-e' + (neu ? ' neu' : '') + (st === 'done' ? ' weg' : '') + (st === 'later' ? ' spaeter' : ''), 'data-cat': id },
      el('span', { class: 'lbk-i' }, c.icon),
      el('span', { class: 'lbk-t' }, el('b', {}, c.label), eintragDetail(id)),
      st === 'later' ? el('span', { class: 'lbk-pin', title: 'Später' }, '📌') : null);
  }
  function lorebook(ids, opts = {}) {
    const ziel = practice() ? 'Sarah K.' : (opts.ich ? 'Du' : null);
    const liste = el('ul', { class: 'lbk-liste' }, ids.map(id => eintragNode(id)));
    const zahl = el('span', { class: 'lbk-zahl' }, String(ids.length));
    const box = el('div', { class: 'lbk' + (opts.cls ? ' ' + opts.cls : '') },
      el('div', { class: 'lbk-kopf' },
        el('div', {}, el('div', { class: 'lbk-titel' }, '📖 Lorebook'),
          el('div', { class: 'lbk-ziel' }, 'Ziel: ', ziel ? el('b', {}, ziel) : balken('xxxxxxxxx'))),
        el('div', { class: 'lbk-zaehler' }, zahl, el('small', {}, 'Einträge'))),
      liste,
      el('p', { class: 'lbk-leer' + (ids.length ? ' aus' : '') }, opts.leer || 'Noch leer. Jeder Fund landet hier.'));
    box._liste = liste; box._zahl = zahl;
    return box;
  }

  /* Fund ins Lorebook fliegen lassen */
  function fliege(vonEl, id, buch) {
    const neu = !S.found.has(id);
    S.found.add(id); S.dirty = true;
    if (!neu) { const e = buch._liste.querySelector('[data-cat="' + id + '"]'); if (e) { e.classList.remove('blink'); void e.offsetWidth; e.classList.add('blink'); } return; }
    const ziel = ordne(S.found);
    const node = eintragNode(id, true);
    const nach = ziel.slice(ziel.indexOf(id) + 1).map(x => buch._liste.querySelector('[data-cat="' + x + '"]')).find(Boolean);
    buch._liste.insertBefore(node, nach || null);
    buch._zahl.textContent = String(S.found.size);
    buch.querySelector('.lbk-leer').classList.add('aus');
    const badge = document.querySelector('.lbk-badge b'); if (badge) badge.textContent = String(S.found.size);
    if (RUHIG || !vonEl) return;
    const a = vonEl.getBoundingClientRect();
    let b = node.getBoundingClientRect();
    if (b.top > innerHeight || b.bottom < 0) { const bd = document.querySelector('.lbk-badge'); if (bd) b = bd.getBoundingClientRect(); }
    const f = el('div', { class: 'flieger' }, C(id).icon + ' ' + C(id).label);
    document.body.appendChild(f);
    f.style.left = (a.left + a.width / 2) + 'px'; f.style.top = (a.top + a.height / 2) + 'px';
    node.style.visibility = 'hidden';
    const dx = b.left + Math.min(80, b.width / 2) - a.left - a.width / 2, dy = b.top + b.height / 2 - a.top - a.height / 2;
    const an = f.animate([
      { transform: 'translate(-50%,-50%) scale(1)', opacity: 1 },
      { transform: 'translate(-50%,-50%) translate(' + dx * .5 + 'px,' + (dy * .5 - 60) + 'px) scale(1.15)', opacity: 1, offset: .5 },
      { transform: 'translate(-50%,-50%) translate(' + dx + 'px,' + dy + 'px) scale(.8)', opacity: .2 }
    ], { duration: 750, easing: 'cubic-bezier(.4,0,.2,1)' });
    an.onfinish = () => { f.remove(); node.style.visibility = ''; };
  }

  /* ---------- 1 Start ---------- */
  function stepStart() {
    let left = 60, h = null;
    const t = el('strong', {}, '1:00');
    const b = el('button', { class: 'btn secondary small', onclick: () => {
      if (h) return;
      h = setInterval(() => { left--; t.textContent = '0:' + String(Math.max(left, 0)).padStart(2, '0'); if (left <= 0) { clearInterval(h); h = null; t.textContent = 'Zeit ist um'; } }, 1000);
    } }, '▶ 1 Minute starten');

    const intro = el('div', { class: 'auftakt' },
      el('div', { class: 'auftakt-buch' }, el('span', {}, '📖'), el('b', {}, 'Lorebook'), el('small', {}, 'Ziel: ?')),
      el('div', { class: 'auftakt-text' },
        el('p', { class: 'a1' }, 'In den Chats habt ihr gesehen, wie Täter ein Lorebook anlegen.'),
        el('p', { class: 'a2' }, 'Jetzt legt ihr selbst eines an.'),
        el('p', { class: 'a3' }, 'Über jemanden aus eurer Klasse.')));

    app.append(
      el('h1', {}, 'Das Lorebook über dich'),
      intro,
      el('div', { class: 'notice warn' },
        el('h3', {}, '⏸️ Vorher: eine Minute nur für dich'),
        el('p', {}, 'Gleich sucht jemand nach dir. Gibt es irgendetwas online, von dem du auf keinen Fall willst, dass es jemand aus der Klasse sieht? Dann stell es jetzt auf privat oder lösche es.'),
        el('p', { style: 'margin:0' }, b, ' ', t)),
      el('h2', { style: 'margin-top:24px' }, 'Wie machst du mit?'),
      el('div', { class: 'mode-grid' },
        el('button', { class: 'card', onclick: () => { S.mode = 'real'; S.dirty = true; go(1); } },
          el('div', { class: 'mk', style: '--f:var(--lila)' }, el('span', { class: 'plakette' }, '🤝'), el('h3', {}, 'Gegenseitige Ermittlung')),
          el('div', { class: 'mb' }, el('p', { class: 'muted', style: 'margin:0' }, 'Ich habe zugestimmt und eine Person aus der Klasse gezogen. Sie ermittelt gleichzeitig über mich.'))),
        el('button', { class: 'card', onclick: () => { S.mode = 'practice'; S.dirty = true; go(1); } },
          el('div', { class: 'mk', style: '--f:var(--oliv)' }, el('span', { class: 'plakette foto' }, el('img', { src: 'bilder/sarah-profil.jpg', alt: '' })), el('h3', {}, 'Übungsprofil: Sarah, 14')),
          el('div', { class: 'mb' }, el('p', { class: 'muted', style: 'margin:0' }, 'Ich ermittle über ein erfundenes Mädchen aus Linz. Du hast 10 Minuten. Finde heraus, wann Sarah allein ist.')))
      ),
      el('p', { class: 'muted small' }, '🔒 Diese Seite speichert nichts. Alles bleibt in diesem Browserfenster und ist weg, sobald du es schließt.')
    );
  }

  /* ---------- 2 Regeln ---------- */
  const RULES = [
    { id: 'face', big: true, text: '🚫 Ich führe keine Gesichtssuche und keine Bildersuche mit Fotos durch – kein Google Lens, kein Hochladen von Profilbildern oder anderen Fotos in Suchmaschinen oder Apps. Google Bilder nur mit Text (Namen) durchsuchen.' },
    { id: 'public', text: 'Ich schaue nur öffentlich sichtbare Inhalte an – keine Fake-Accounts, keine Tricks.' },
    { id: 'contact', text: 'Ich schreibe die Person nicht an, folge ihr nicht, like nichts und schicke keine Freundschaftsanfragen.' },
    { id: 'screens', text: 'Ich mache keine Screenshots, speichere nichts und leite nichts weiter.' },
    { id: 'cats', text: 'Ich kreuze nur an, WAS ich gefunden habe – ich schreibe keine Inhalte auf.' },
    { id: 'secret', text: 'Was ich finde, bleibt zwischen uns beiden.' },
    { id: 'help', text: 'Wenn ich auf etwas stoße, das mich beunruhigt, gehe ich sofort zu einer Lehrkraft – und spreche mit niemand anderem darüber.' }
  ];

  function stepRules() {
    if (practice()) {
      app.append(el('h1', {}, 'Die Regeln'),
        el('p', {}, 'Sarah gibt es nicht wirklich – du ermittelst nur auf dieser Seite. Bei einer echten Ermittlung würden diese Regeln gelten:'),
        el('div', { class: 'card' }, el('ul', { class: 'regel-liste' }, RULES.map(r => el('li', { class: r.big ? 'big' : '' }, r.text)))),
        navRow(0, 2, 'Ermittlung starten →'));
      return;
    }
    const all = () => RULES.every(r => S.rules[r.id]);
    const next = navRow(0, 2, 'Regeln bestätigt – Ermittlung starten →', !all());
    const box = el('div', { class: 'card' },
      RULES.map(r => el('label', { class: 'rule' + (r.big ? ' big' : '') },
        el('input', { type: 'checkbox', checked: !!S.rules[r.id], onchange: e => { S.rules[r.id] = e.target.checked; next.querySelector('.btn:not(.ghost)').disabled = !all(); } }),
        r.big ? el('strong', {}, r.text) : el('span', {}, r.text))));
    app.append(el('h1', {}, 'Die Regeln'), el('p', {}, 'Lies jede Regel und bestätige sie. Erst dann geht es weiter.'), box, next);
  }

  /* ---------- Timer ---------- */
  function fmt(s) { const m = Math.floor(Math.max(s, 0) / 60), r = Math.max(s, 0) % 60; return m + ':' + String(r).padStart(2, '0'); }
  function stopTimer() { if (S.timer.handle) clearInterval(S.timer.handle); S.timer.handle = null; S.timer.running = false; }
  function paintTimer() {
    const T = S.timer;
    const t = document.getElementById('timer-t'), w = document.getElementById('timer-wrap'), b = document.getElementById('timer-play');
    if (!t) return;
    t.textContent = T.left <= 0 ? 'Zeit!' : fmt(T.left);
    w.classList.toggle('over', T.left <= 0);
    b.textContent = T.running ? '⏸ Pause' : (T.left < T.total && T.left > 0 ? '▶ Weiter' : '▶ Start');
  }
  function tick() { S.timer.left--; S.timer.used = (S.timer.used || 0) + 1; if (S.timer.left <= 0) stopTimer(); paintTimer(); }
  function timerBox() {
    const T = S.timer;
    const t = el('span', { class: 't', id: 'timer-t' }, T.left <= 0 ? 'Zeit!' : fmt(T.left));
    const wrap = el('div', { class: 'timer no-print' + (T.left <= 0 ? ' over' : ''), id: 'timer-wrap' });
    const playBtn = el('button', { class: 'btn small', id: 'timer-play', onclick: () => {
      if (T.running) stopTimer();
      else if (T.left > 0) { T.running = true; T.handle = setInterval(tick, 1000); }
      paintTimer();
    } }, T.running ? '⏸ Pause' : (T.left < T.total && T.left > 0 ? '▶ Weiter' : '▶ Start'));
    const adj = d => { T.left = Math.max(0, T.left + d); T.total = Math.max(T.total, T.left); if (T.left <= 0) stopTimer(); paintTimer(); };
    wrap.append(el('span', {}, '⏱️'), t, playBtn,
      el('button', { class: 'btn ghost small', onclick: () => adj(-60) }, '−1 min'),
      el('button', { class: 'btn ghost small', onclick: () => adj(60) }, '+1 min'),
      el('span', { class: 'small', style: 'opacity:.8' }, 'Nur öffentlich · keine Gesichtssuche · keine Screenshots'));
    return wrap;
  }
  const minuten = () => { const s = S.timer.used || 0; return s >= 60 ? Math.round(s / 60) : 0; };

  /* ---------- 3 Ermittlung ---------- */
  function stepErmittlung() {
    const buch = lorebook(ordne(S.found), { cls: 'sticky', leer: practice() ? 'Noch leer. Klick in den Fundstücken auf alles, was etwas über Sarah verrät.' : 'Noch leer. Jeder Fund landet hier.' });
    const badge = el('div', { class: 'lbk-badge', 'aria-hidden': 'true' }, '📖 ', el('b', {}, String(S.found.size)));
    document.body.appendChild(badge);

    if (practice()) {
      app.append(
        el('h1', {}, 'Ermittlung: Sarah K., 14'),
        el('p', {}, 'Das findet man öffentlich über Sarah aus Linz. ', el('strong', {}, 'Klick auf alles, was etwas über sie verrät'), ' – es landet in deinem Lorebook. (Alles frei erfunden.)'),
        timerBox(),
        el('div', { class: 'split ermittlung' },
          el('div', { class: 'funde' }, fundstuecke(buch)),
          el('div', { class: 'seite sticky' }, buch,
            el('button', { class: 'btn ghost small tipp-btn', onclick: () => {
              document.querySelectorAll('.hs:not(.gef)').forEach(h => { h.classList.remove('zeig'); void h.offsetWidth; h.classList.add('zeig'); });
            } }, '💡 Tipp: Wo steckt noch was?'))),
        navRow(1, 3, 'Ermittlung beenden →', false));
      return;
    }
    const grid = el('div', { class: 'cats' }, CATEGORIES.map(c => {
      const on = S.found.has(c.id);
      return el('label', { class: 'cat' + (on ? ' on' : '') },
        el('input', { type: 'checkbox', checked: on, onchange: e => {
          const box = e.target.closest('.cat');
          if (e.target.checked) { box.classList.add('on'); fliege(box, c.id, buch); }
          else {
            box.classList.remove('on'); S.found.delete(c.id);
            const n = buch._liste.querySelector('[data-cat="' + c.id + '"]'); if (n) n.remove();
            buch._zahl.textContent = String(S.found.size); badge.querySelector('b').textContent = String(S.found.size);
            buch.querySelector('.lbk-leer').classList.toggle('aus', S.found.size > 0);
          }
        } }),
        el('span', {}, c.icon + ' ' + c.label));
    }));
    app.append(
      el('h1', {}, 'Die Ermittlung'),
      el('div', { class: 'notice bad' }, el('strong', {}, '🚫 Keine Gesichtssuche, keine Bildersuche mit Fotos. '), 'Keine Screenshots. Nicht anschreiben, nicht folgen, nichts liken.'),
      timerBox(),
      el('div', { class: 'split ermittlung' },
        el('div', {},
          el('h3', {}, 'Was konntest du über die Person herausfinden?'),
          el('p', { class: 'muted small' }, 'Such auf Google, Instagram, TikTok & Co. Kreuze nur an, WAS du gefunden hast – keine Inhalte aufschreiben.'),
          grid),
        el('div', { class: 'seite sticky' }, buch)),
      navRow(1, 3, 'Ermittlung beenden →'));
  }

  /* Übungsprofil: Spuren in Text ({kategorie:Text}) und auf Bildern */
  function spur(text, buch) {
    const out = []; const re = /\{(\w+):([^}]+)\}/g; let m, last = 0;
    while ((m = re.exec(text))) {
      if (m.index > last) out.push(text.slice(last, m.index));
      out.push(hs(m[1], m[2], buch));
      last = re.lastIndex;
    }
    if (last < text.length) out.push(text.slice(last));
    return out;
  }
  let hsNr = 0;
  function hs(cat, text, buch, bild) {
    const id = 'h' + (hsNr++);
    const n = el(bild ? 'button' : 'span', bild
      ? { class: 'hs bild' + (S.hs.has(id) ? ' gef' : ''), type: 'button', style: bild, 'aria-label': text }
      : { class: 'hs' + (S.hs.has(id) ? ' gef' : ''), role: 'button', tabindex: '0' }, bild ? null : text);
    const tu = () => { S.hs.add(id); n.classList.add('gef'); n.classList.remove('zeig'); fliege(n, cat, buch); };
    n.addEventListener('click', tu);
    n.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tu(); } });
    return n;
  }

  function fundstuecke(buch) {
    hsNr = 0;
    const ig = el('div', { class: 'fs fs-insta' },
      el('div', { class: 'fs-app' }, '📸 Instagram'),
      el('div', { class: 'ig-kopf' },
        el('div', { class: 'ig-ava' }, el('img', { src: 'bilder/sarah-profil.jpg', alt: 'Profilbild von Sarah' }), hs('gesicht', 'Profilbild mit Gesicht', buch, 'inset:0;border-radius:50%')),
        el('div', { class: 'ig-zahlen' }, el('div', {}, el('b', {}, '86'), 'Beiträge'), el('div', {}, el('b', {}, '412'), 'Follower'), el('div', {}, el('b', {}, '380'), 'Gefolgt'))),
      el('div', { class: 'ig-name' }, 'Sarah 🏐 ', el('span', { class: 'muted' }, '@sarah.kr_2012')),
      el('div', { class: 'ig-bio' }, spur('{hobby:🏐 VC Donaupark} | {wohnort:Linz-Urfahr} | {schule:4B} 💙 | {geburtstag:14.05. 🎂}', buch)),
      el('div', { class: 'ig-bio' }, spur('{kontakt:👻 snap: sarah.kr_2012}', buch)),
      el('div', { class: 'ig-highl' }, el('span', { class: 'ig-hl' }, '💪'), el('span', {}, 'Story-Highlight „Training“: ', spur('„{hobby:Di & Do 17:00 – Halle Donaupark}, wer kommt zuschauen? 🏐“', buch))),
      el('div', { class: 'ig-post' },
        el('div', { class: 'ig-post-kopf' }, el('img', { src: 'bilder/sarah-profil.jpg', alt: '' }), el('div', {}, el('b', {}, 'sarah.kr_2012'), el('small', {}, spur('📍 {wohnort:Donaulände Urfahr}', buch)))),
        el('div', { class: 'ig-post-bild' }, el('img', { src: 'bilder/sarah-eis.jpg', alt: 'Sarah und Lisa mit Eis' })),
        el('div', { class: 'ig-post-text' }, '♡ 57 · ', el('b', {}, 'sarah.kr_2012'), ' beste freundin forever 💕 ', spur('{freunde:@lisa.mayr_}', buch))));

    const goo = el('div', { class: 'fs fs-google' },
      el('div', { class: 'fs-app' }, '🔎 Google'),
      el('div', { class: 'g-suche' }, 'Sarah Kranzl Linz', el('span', {}, '🔍')),
      el('div', { class: 'g-tr' },
        el('div', { class: 'g-url' }, 'volleyball-ooe.example › hallencup-u14'),
        el('div', { class: 'g-titel' }, 'Ergebnisse Hallen-Cup U14 – Volleyball-Landesliga'),
        el('div', { class: 'g-text' }, spur('… 2. Platz: VC Donaupark Linz ({name:Sarah Kranzl}, {freunde:Lisa Mayr}, …) – Trainingszeiten der U14: {hobby:Di & Do 17:00–18:30, Halle Donaupark} …', buch))),
      el('div', { class: 'g-tr' },
        el('div', { class: 'g-url' }, 'schule-am-fluss.example › news › projekttage-4b'),
        el('div', { class: 'g-titel' }, 'Projekttage der 4B – Schule am Fluss Linz'),
        el('div', { class: 'g-text' }, spur('Die {schule:4B der Schule am Fluss} war drei Tage im Mühlviertel. Auf dem Foto: Lisa M., Sarah K., Jonas P. …', buch))),
      el('div', { class: 'g-bilder' },
        el('div', { class: 'g-bild' }, el('img', { src: 'bilder/sarah-team.jpg', alt: 'Mannschaftsfoto' }), hs('gesicht', 'Sarah auf dem Teamfoto', buch, 'inset:0')),
        el('div', { class: 'g-text small' }, el('b', {}, 'Mannschaftsfoto VC Donaupark U14'), el('br'), spur('„{gesicht:Hintere Reihe, 2. von links: Sarah K.}“', buch))));

    const tt = el('div', { class: 'fs fs-tiktok' },
      el('div', { class: 'fs-app' }, '🎵 TikTok · ', spur('{username:@sarahkr_2012}', buch)),
      el('div', { class: 'tt-reihe' },
        el('div', { class: 'tt-vid' },
          el('img', { src: 'bilder/sarah-zimmer.jpg', alt: 'Room Tour: Zimmer mit Fenster' }),
          hs('zuhause', 'Fenster mit Kirchturm und Straßenschild', buch, 'left:46%;top:6%;width:50%;height:44%;border-radius:12px'),
          el('div', { class: 'tt-ueber' }, 'room tour 🏠✨'),
          el('div', { class: 'tt-play' }, '▶ 2.381')),
        el('div', { class: 'tt-vid' },
          el('img', { src: 'bilder/sarah-bus.jpg', alt: 'Bushaltestelle am Morgen' }),
          hs('routinen', 'Haltestellenschild Linie 33', buch, 'left:4%;top:2%;width:44%;height:26%;border-radius:12px'),
          el('div', { class: 'tt-ueber' }, 'GRWM für die schule ⏰ 6:45'),
          el('div', { class: 'tt-unten' }, spur('„… und dann {routinen:um 7:15 mit Lisa in den Bus} 🚌“', buch)),
          el('div', { class: 'tt-play' }, '▶ 1.204'))));

    const fb = el('div', { class: 'fs fs-fb' },
      el('div', { class: 'fs-app' }, '👥 Facebook'),
      el('div', { class: 'fb-kopf' }, el('span', { class: 'fb-ava' }, 'AK'), el('div', {}, el('b', {}, 'Andrea Kranzl'), el('small', {}, spur('14. Mai · {umfeld:🌐 Öffentlich}', buch)))),
      el('div', { class: 'fb-text' }, spur('Alles Gute zum 14. Geburtstag, meine Große! 🎂❤️ {geburtstag:14.05.} – und {familie:der kleine Max (9)} hat natürlich mitgefeiert 😄', buch)),
      el('div', { class: 'fb-bild' }, el('img', { src: 'bilder/sarah-geburtstag.jpg', alt: 'Sarah und ihr Bruder mit Geburtstagstorte' }), hs('familie', 'Foto mit dem kleinen Bruder', buch, 'inset:0')),
      el('div', { class: 'fb-leiste' }, '👍❤️ 48 · 12 Kommentare'));

    const rb = el('div', { class: 'fs fs-roblox' },
      el('div', { class: 'fs-app' }, '🎮 Roblox'),
      el('div', { class: 'rb-zeile' }, el('span', { class: 'rb-ava' }, '🧍'), el('div', {}, el('b', {}, spur('{username:sarahkr_2012}', buch)), el('small', {}, '🟢 Online · spielt „Brookhaven“'))));

    return [ig, goo, tt, fb, rb];
  }

  /* ---------- 4 Enthüllung ---------- */
  function nachricht(ids) {
    const teile = NACHRICHT.filter(n => ids.includes(n.cat)).slice(0, 5);
    if (!teile.length) return [];
    return [['hey 😊', teile[0]]].concat(teile.slice(1).map(t => [t]));
  }
  function bubbleNode(teile) {
    const n = el('div', { class: 'bl' });
    teile.forEach((t, k) => {
      if (k) n.appendChild(document.createTextNode(' '));
      if (typeof t === 'string') { n.appendChild(document.createTextNode(t)); return; }
      if (practice()) { n.appendChild(el('mark', {}, t.ueb)); return; }
      t.real.split(/(\[[^\]]+\])/).forEach(s => { if (!s) return; n.appendChild(/^\[/.test(s) ? balken(s.slice(1, -1)) : document.createTextNode(s)); });
    });
    return n;
  }

  function stepEnthuellung() {
    const ids = ordne(S.found);
    app.append(el('h1', {}, 'Die Enthüllung'),
      el('p', {}, practice()
        ? 'Stell dir vor, Sarah sitzt neben dir und sieht jetzt, was du in ein paar Minuten über sie herausgefunden hast.'
        : 'Setzt euch zu zweit vor diesen Bildschirm. Deine Partnerin / dein Partner sieht jetzt, was du herausgefunden hast. Danach macht ihr es umgekehrt.'));

    const buehne = el('div', { class: 'buehne' });
    const start = el('button', { class: 'btn gross-btn', onclick: () => { start.textContent = '↻ Nochmal abspielen'; spiele(buehne, ids); } }, S.gesehen ? '↻ Nochmal abspielen' : '▶ Enthüllung starten');
    app.append(el('div', { class: 'buehne-start no-print' }, start), buehne,
      navRow(2, 4, practice() ? 'Weiter: Sarahs Lorebook →' : 'Weiter: Dein Lorebook →'));
    if (S.gesehen) zeigeFertig(buehne, ids);
  }

  async function spiele(buehne, ids) {
    const meinLauf = ++lauf;
    const ok = () => meinLauf === lauf && document.body.contains(buehne);
    buehne.innerHTML = '';
    const titel = el('h2', { class: 'bu-titel' }, '');
    buehne.appendChild(titel);
    buehne.scrollIntoView({ behavior: RUHIG ? 'auto' : 'smooth', block: 'start' });
    const satz = 'Das weiß eine fremde Person ' + (practice() ? 'über Sarah' : 'über dich') + ' …';
    for (let k = 1; k <= satz.length; k++) { if (!ok()) return; titel.textContent = satz.slice(0, k); await warte(38); }
    await warte(500); if (!ok()) return;
    const buch = lorebook([], { cls: 'bu-buch', ich: true, leer: 'Nichts gefunden.' });
    const handy = handyNode();
    buehne.appendChild(el('div', { class: 'bu-reihe' }, buch, ids.length ? handy : null));
    if (!ids.length) {
      await warte(800); if (!ok()) return;
      buehne.appendChild(el('div', { class: 'notice ok bu-fazit' }, el('strong', {}, '👏 Nichts gefunden. '), practice() ? 'Probier die Ermittlung nochmal – da steckt viel mehr drin.' : 'Ein Täter hätte hier nichts in der Hand. Sehr gut geschützt!'));
      S.gesehen = true; return;
    }
    for (const id of ids) {
      if (!ok()) return;
      buch._liste.appendChild(eintragNode(id, true));
      buch._zahl.textContent = String(buch._liste.children.length);
      buch.querySelector('.lbk-leer').classList.add('aus');
      await warte(650);
    }
    await warte(700); if (!ok()) return;
    handy.classList.add('an');
    handy.scrollIntoView({ behavior: RUHIG ? 'auto' : 'smooth', block: 'nearest' });
    const verlauf = handy.querySelector('.h-verlauf');
    for (const b of nachricht(ids)) {
      const tipp = el('div', { class: 'tippt' }, el('i'), el('i'), el('i'));
      verlauf.appendChild(tipp); await warte(1200); if (!ok()) return;
      tipp.remove(); verlauf.appendChild(bubbleNode(b));
      await warte(700);
    }
    if (!ok()) return;
    zeigeFazit(buehne);
    buehne.lastChild.scrollIntoView({ behavior: RUHIG ? 'auto' : 'smooth', block: 'nearest' });
    S.gesehen = true;
  }

  function handyNode() {
    return el('div', { class: 'handy' },
      el('div', { class: 'h-kopf' }, el('span', { class: 'h-ava' }, '?'), el('div', {}, el('b', {}, 'unbekannt_x7'), el('small', {}, 'Nachrichtenanfrage'))),
      el('div', { class: 'h-verlauf' }));
  }
  function zeigeFazit(buehne) {
    const m = minuten();
    buehne.appendChild(el('div', { class: 'bu-fazit' },
      el('p', { class: 'gross' }, '⏱️ Dafür hat jemand ', el('b', {}, m ? 'nur ' + m + (m === 1 ? ' Minute' : ' Minuten') : 'nur ein paar Minuten'), ' gebraucht.'),
      practice()
        ? el('p', {}, 'Kein einziger Fund war geheim. Aber zusammen ergeben sie, wann Sarah wo ist und mit wem – und dass sie um ', el('b', {}, '7:15 an der Bushaltestelle'), ' steht.')
        : el('p', {}, 'Was unter den schwarzen Balken steht, weiß diese Seite nicht. ', el('b', {}, 'Ihr zwei wisst es genau.')),
      el('p', { class: 'muted' }, 'Genau so haben Patrizia, Stefan und Luise ihre ersten Nachrichten bekommen: freundlich, persönlich – und gebaut aus dem, was öffentlich war.')));
  }
  function zeigeFertig(buehne, ids) {
    const buch = lorebook(ids, { cls: 'bu-buch', ich: true, leer: 'Nichts gefunden.' });
    const handy = handyNode(); handy.classList.add('an');
    nachricht(ids).forEach(b => handy.querySelector('.h-verlauf').appendChild(bubbleNode(b)));
    buehne.append(el('h2', { class: 'bu-titel' }, 'Das weiß eine fremde Person ' + (practice() ? 'über Sarah' : 'über dich') + ' …'), el('div', { class: 'bu-reihe' }, buch, ids.length ? handy : null));
    if (ids.length) zeigeFazit(buehne);
  }

  /* ---------- 5 Dein Lorebook ---------- */
  function stepMeinLorebook() {
    if (practice() && !S.aboutPrefilled) {
      (S.found.size ? ordne(S.found) : PRACTICE.findable).forEach(id => S.about.add(id));
      PRACTICE.platforms.forEach(p => S.myPlatforms.add(p));
      S.aboutPrefilled = true;
    }
    const vorschau = lorebook(ordne(S.about), { ich: true, cls: 'sticky', leer: practice() ? 'Leer.' : 'Kreuz an, was über dich gefunden wurde.' });
    const catChips = el('div', { class: 'chips' }, CATEGORIES.map(c => {
      const on = S.about.has(c.id);
      return el('button', { class: 'chip' + (on ? ' on' : ''), onclick: () => { on ? S.about.delete(c.id) : S.about.add(c.id); render(); } }, c.icon + ' ' + c.label);
    }));
    const platChips = el('div', { class: 'chips' }, PLATFORMS.map(p => {
      const on = S.myPlatforms.has(p.id);
      return el('button', { class: 'chip' + (on ? ' on' : ''), onclick: () => { on ? S.myPlatforms.delete(p.id) : S.myPlatforms.add(p.id); render(); } }, p.icon + ' ' + p.name);
    }));
    app.append(
      el('h1', {}, practice() ? 'Sarahs Lorebook' : 'Dein Lorebook'),
      el('p', {}, practice()
        ? 'Du bist jetzt Sarahs Freundin und hilfst ihr, ihr Lorebook leer zu machen. Ihre Einträge und Apps sind schon eingetragen – du kannst sie anpassen.'
        : 'Jetzt geht es um dich. Kreuz an, was auf dem Bildschirm deiner Partnerin / deines Partners über DICH stand – und welche Apps du selbst nutzt.'),
      el('div', { class: 'split' },
        el('div', {},
          el('div', { class: 'card', style: 'margin-bottom:16px' }, el('h3', {}, practice() ? 'Das stand über Sarah drin' : 'Das stand über mich drin'), catChips),
          el('div', { class: 'card' }, el('h3', {}, practice() ? 'Diese Apps nutzt Sarah' : 'Diese Apps nutze ich'), platChips)),
        el('div', { class: 'seite' }, vorschau)),
      navRow(3, 5, '🔥 Zum Gegenschlag →', false));
  }

  /* ---------- 6 Gegenschlag ---------- */
  function alleAufgaben() {
    const k = ordne(S.about).map(id => 'cat:' + id);
    PLATFORMS.filter(p => S.myPlatforms.has(p.id)).forEach(p => SECURE[p.id].forEach((_, n) => k.push('pl:' + p.id + ':' + n)));
    return k;
  }
  function schutz() { const a = alleAufgaben(); return a.length ? Math.round(100 * a.filter(k => S.tasks[k] === 'done').length / a.length) : 0; }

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

  function setze(key, wert) {
    S.tasks[key] = S.tasks[key] === wert ? undefined : wert;
    const [kind, id] = key.split(':');
    if (kind === 'cat' && S.tasks[key] === 'done' && !RUHIG) {
      const e = document.querySelector('.seite .lbk-e[data-cat="' + id + '"]');
      if (e) { e.classList.add('brennt'); setTimeout(() => { if (S.step === 5) render(); }, 650); return; }
    }
    render();
  }

  function stepGegenschlag() {
    const cats = ordne(S.about);
    const plats = PLATFORMS.filter(p => S.myPlatforms.has(p.id));
    app.append(el('h1', {}, 'Der Gegenschlag'),
      el('p', {}, practice() ? 'Mach Sarahs Lorebook leer. ' : 'Mach dein Lorebook leer. ', 'Jeder Eintrag, den du jetzt löschst, ist für Täter weg. Was nicht sofort geht, markierst du mit 📌 – das kommt auf deine Notfallkarte.'));

    const links = el('div', {});
    if (cats.length) {
      links.appendChild(el('div', { class: 'card gs-block' },
        el('div', { class: 'card-kopf', style: '--f:var(--gelb)' }, el('span', { class: 'plakette' }, '📖'), el('h2', {}, 'Einträge löschen')),
        cats.map(id => {
          const st = S.tasks['cat:' + id], c = C(id);
          return el('div', { class: 'gs-e' + (st === 'done' ? ' done' : '') },
            el('div', { class: 'gs-t' }, el('b', {}, c.icon + ' ' + c.label), el('span', {}, c.fix)),
            el('div', { class: 'gs-acts' },
              el('button', { class: 'tbtn done-b' + (st === 'done' ? ' on' : ''), onclick: () => setze('cat:' + id, 'done') }, st === 'done' ? '✔ Gelöscht' : '🔥 Löschen'),
              el('button', { class: 'tbtn later-b' + (st === 'later' ? ' on' : ''), onclick: () => setze('cat:' + id, 'later') }, '📌 Später')));
        })));
    }
    if (!plats.length) links.appendChild(el('div', { class: 'notice' }, 'Wähle im vorigen Schritt deine Apps aus, dann siehst du hier die passenden Schalter.'));
    else links.appendChild(el('h2', { class: 'gs-zw' }, '🔧 Schalter umlegen'));
    plats.forEach((p, k) => {
      const keys = SECURE[p.id].map((_, n) => 'pl:' + p.id + ':' + n);
      const fertig = keys.filter(x => S.tasks[x] === 'done').length;
      const d = el('details', { class: 'card gs-app', open: S.offen && p.id in S.offen ? S.offen[p.id] : k === 0 },
        el('summary', {}, el('span', { class: 'plakette' }, p.icon), el('h3', {}, p.name), el('span', { class: 'gs-stand' + (fertig === keys.length ? ' ok' : '') }, fertig === keys.length ? '✔ ' + fertig + '/' + keys.length : fertig + '/' + keys.length), el('span', { class: 'gs-pfeil', 'aria-hidden': 'true' })),
        el('div', { class: 'gs-schalter' }, SECURE[p.id].map((t, n) => {
          const key = keys[n], st = S.tasks[key];
          return el('div', { class: 'sw-zeile' + (st === 'done' ? ' an' : '') },
            el('button', { class: 'sw' + (t.schalter ? '' : ' haken') + (st === 'done' ? ' an' : ''), type: 'button', role: 'switch', 'aria-checked': st === 'done' ? 'true' : 'false', 'aria-label': t.s, onclick: () => setze(key, 'done') }, el('i')),
            el('div', { class: 'sw-t' }, el('b', {}, t.s), el('small', {}, t.wo)),
            el('button', { class: 'tbtn later-b' + (st === 'later' ? ' on' : ''), title: 'Später', 'aria-label': 'Später', onclick: () => setze(key, 'later') }, '📌'));
        })),
          ['instagram', 'whatsapp', 'snapchat', 'tiktok'].includes(p.id) ? el('a', { class: 'gs-mehr', href: '../privatsphaere/#' + p.id, target: '_blank', rel: 'noopener' }, '📋 Ganze Anleitung mit allen Schritten →') : null);
      d.addEventListener('toggle', () => { S.offen = S.offen || {}; S.offen[p.id] = d.open; });
      links.appendChild(d);
    });

    const rechts = el('div', { class: 'seite sticky' }, lorebook(cats, { ich: true, leer: 'Leer.' }), schild(schutz()));
    app.append(el('div', { class: 'split gegenschlag' }, links, rechts),
      navRow(4, 6, '🛡️ Zum Finale →'));
  }

  /* ---------- 7 Finale + Notfallkarte ---------- */
  function taskText(key) {
    const [kind, a, b] = key.split(':');
    if (kind === 'cat') return C(a).label + ': ' + C(a).fix;
    const t = SECURE[a][+b]; return P(a).name + ': ' + t.s + (t.wo ? ' (' + t.wo + ')' : '');
  }

  function stepFinale() {
    const cats = ordne(S.about);
    const offen = cats.filter(id => S.tasks['cat:' + id] !== 'done').length;
    const later = Object.keys(S.tasks).filter(k => S.tasks[k] === 'later');
    const done = Object.keys(S.tasks).filter(k => S.tasks[k] === 'done');
    const p = schutz();

    const buch = lorebook(cats, { ich: true, cls: 'zu-buch', leer: 'Leer.' });
    const stempel = el('div', { class: 'stempel' + (offen ? ' halb' : '') }, offen ? '📌 Noch ' + offen + ' offen' : '🔒 Nichts mehr zu finden');
    const finale = el('div', { class: 'finale no-print' },
      el('div', { class: 'fi-buch' }, buch, stempel),
      el('div', { class: 'fi-text' },
        el('h1', {}, offen ? 'Fast geschafft.' : (practice() ? 'Sarahs Lorebook ist leer.' : 'Dein Lorebook ist leer.')),
        el('p', { class: 'gross' }, 'In den Chats hieß es: „Gelöscht wird hier nichts.“', el('br'), el('b', {}, 'Hier schon – bevor es jemand benutzen kann.')),
        offen ? el('p', {}, 'Die offenen Punkte stehen unten auf deiner Notfallkarte. Erledige sie heute noch – am besten gemeinsam mit jemandem, dem du vertraust.') : null,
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
            done.length ? el('p', { class: 'small' }, '✔ Heute schon erledigt: ' + done.length + (done.length === 1 ? ' Punkt' : ' Punkte') + ' · Schutzschild ' + p + ' %') : null,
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
        el('button', { class: 'btn ghost', onclick: () => go(5) }, '← Zurück'),
        el('div', { style: 'display:flex;gap:10px;flex-wrap:wrap' },
          el('button', { class: 'btn secondary', onclick: () => window.print() }, '🖨️ Drucken / als PDF speichern'),
          el('button', { class: 'btn danger', onclick: () => { if (confirm('Alle Eingaben löschen und von vorne beginnen?')) { stopTimer(); S = fresh(); go(0); } } }, '🗑️ Alles löschen'))));

    if (!RUHIG) setTimeout(() => finale.classList.add('zu'), 500);
    else finale.classList.add('zu');
  }

  render();
})();
