/* IT-Sicherheitscheck – läuft komplett im Browser, speichert nichts. */
(function () {
  'use strict';

  const app = document.getElementById('app');
  const stepsNav = document.getElementById('steps');
  const STEPS = ['Start', 'Regeln', 'Recherche', 'Perspektivenwechsel', 'Über dich', 'Konten absichern', 'Notfallkarte'];

  const fresh = () => ({
    step: 0,
    mode: null,              // 'real' | 'practice'
    rules: {},
    drawn: new Set(),        // gezogene Plattformen
    found: {},               // catId -> Set(platformId)
    timer: { total: 600, left: 600, running: false, handle: null },
    about: new Set(),        // Kategorien, die über MICH gefunden wurden
    myPlatforms: new Set(),
    tasks: {},               // key -> 'done' | 'later'
    dirty: false
  });
  let S = fresh();

  const el = (tag, attrs = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'class') n.className = v;
      else if (k === 'style') n.style.cssText = v;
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
  const foundIds = () => Object.keys(S.found);
  const practice = () => S.mode === 'practice';

  window.addEventListener('beforeunload', e => { if (S.dirty) { e.preventDefault(); e.returnValue = ''; } });

  function go(step) {
    if (S.step === 2 && step !== 2) stopTimer();
    S.step = step;
    render();
    window.scrollTo({ top: 0 });
  }

  function renderSteps() {
    stepsNav.innerHTML = '';
    STEPS.forEach((s, i) => stepsNav.appendChild(el('span', { class: i === S.step ? 'on' : i < S.step ? 'done' : '' }, (i + 1) + ' ' + s)));
  }

  function navRow(back, next, nextLabel = 'Weiter →', nextDisabled = false) {
    return el('div', { class: 'navrow no-print' },
      back != null ? el('button', { class: 'btn ghost', onclick: () => go(back) }, '← Zurück') : el('span'),
      next != null ? el('button', { class: 'btn', disabled: nextDisabled, onclick: () => go(next) }, nextLabel) : el('span'));
  }

  function render() {
    renderSteps();
    app.innerHTML = '';
    [stepStart, stepRules, stepResearch, stepPerspective, stepAbout, stepSecure, stepCard][S.step]();
  }

  /* ---------- 1 Start ---------- */
  function stepStart() {
    let left = 60, h = null;
    const t = el('strong', {}, '1:00');
    const b = el('button', { class: 'btn secondary small', onclick: () => {
      if (h) return;
      h = setInterval(() => { left--; t.textContent = '0:' + String(Math.max(left, 0)).padStart(2, '0'); if (left <= 0) { clearInterval(h); h = null; t.textContent = 'Zeit ist um'; } }, 1000);
    } }, '▶ 1 Minute starten');

    app.append(
      el('h1', {}, 'IT-Sicherheitscheck'),
      el('p', {}, 'Was kann eine fremde Person online über dich herausfinden? Ihr sucht gegenseitig – und schaut dann, was Täter*innen damit anfangen könnten und wie ihr euch schützt.'),
      el('div', { class: 'notice warn' },
        el('h3', {}, '⏸️ Vor dem Ziehen: eine Minute für dich'),
        el('p', {}, 'Gibt es irgendetwas online, von dem du auf keinen Fall willst, dass es jemand aus der Klasse sieht? Dann stell es jetzt kurz auf privat oder lösche es.'),
        el('p', { style: 'margin:0' }, b, ' ', t)),
      el('h2', { style: 'margin-top:24px' }, 'Wie machst du mit?'),
      el('div', { class: 'mode-grid' },
        el('button', { class: 'card', onclick: () => { S.mode = 'real'; S.dirty = true; go(1); } },
          el('div', { class: 'mk', style: '--f:var(--lila)' }, el('span', { class: 'plakette' }, '🤝'), el('h3', {}, 'Gegenseitige Recherche')),
          el('div', { class: 'mb' }, el('p', { class: 'muted', style: 'margin:0' }, 'Ich habe zugestimmt mitzumachen und eine Person aus der Klasse gezogen.'))),
        el('button', { class: 'card', onclick: () => { S.mode = 'practice'; S.dirty = true; PRACTICE.platforms.forEach(p => S.drawn.add(p)); go(1); } },
          el('div', { class: 'mk', style: '--f:var(--oliv)' }, el('span', { class: 'plakette' }, '🧪'), el('h3', {}, 'Übungsprofil')),
          el('div', { class: 'mb' }, el('p', { class: 'muted', style: 'margin:0' }, 'Ich untersuche ein erfundenes Profil. Die Schritte sind genau dieselben.')))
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
    { id: 'cats', text: 'Ich kreuze nur Kategorien an und schreibe keine Inhalte auf.' },
    { id: 'secret', text: 'Was ich finde, bleibt zwischen uns beiden.' },
    { id: 'help', text: 'Wenn ich auf etwas stoße, das mich beunruhigt, gehe ich sofort zu einer Lehrkraft – und spreche mit niemand anderem darüber.' }
  ];

  function stepRules() {
    const all = () => RULES.every(r => S.rules[r.id]);
    const next = navRow(0, 2, 'Regeln bestätigt – los geht’s →', !all());
    const box = el('div', { class: 'card' },
      RULES.map(r => el('label', { class: 'rule' + (r.big ? ' big' : '') },
        el('input', { type: 'checkbox', checked: !!S.rules[r.id], onchange: e => { S.rules[r.id] = e.target.checked; next.querySelector('.btn:not(.ghost)').disabled = !all(); } }),
        r.big ? el('strong', {}, r.text) : el('span', {}, r.text))));
    app.append(el('h1', {}, 'Die Regeln'), el('p', {}, 'Lies jede Regel und bestätige sie. Erst dann geht es weiter.'), box, next);
  }

  /* ---------- 3 Recherche ---------- */
  function fmt(s) { const m = Math.floor(Math.max(s, 0) / 60), r = Math.max(s, 0) % 60; return m + ':' + String(r).padStart(2, '0'); }
  function stopTimer() { if (S.timer.handle) clearInterval(S.timer.handle); S.timer.handle = null; S.timer.running = false; }

  // Der Timer aktualisiert immer die gerade sichtbare Anzeige (die Seite wird bei Klicks neu aufgebaut).
  function paintTimer() {
    const T = S.timer;
    const t = document.getElementById('timer-t'), w = document.getElementById('timer-wrap'), b = document.getElementById('timer-play');
    if (!t) return;
    t.textContent = T.left <= 0 ? 'Zeit!' : fmt(T.left);
    w.classList.toggle('over', T.left <= 0);
    b.textContent = T.running ? '⏸ Pause' : (T.left < T.total && T.left > 0 ? '▶ Weiter' : '▶ Start');
  }
  function tick() { S.timer.left--; if (S.timer.left <= 0) stopTimer(); paintTimer(); }

  function timerBox() {
    const T = S.timer;
    const t = el('span', { class: 't', id: 'timer-t' }, T.left <= 0 ? 'Zeit!' : fmt(T.left));
    const wrap = el('div', { class: 'timer no-print' + (T.left <= 0 ? ' over' : ''), id: 'timer-wrap' });
    const playBtn = el('button', { class: 'btn small', id: 'timer-play', onclick: () => {
      if (T.running) stopTimer();
      else if (T.left > 0) { T.running = true; T.handle = setInterval(tick, 1000); }
      paintTimer();
    } }, T.running ? '⏸ Pause' : '▶ Start');
    const adj = d => { T.left = Math.max(0, T.left + d); if (T.left <= 0) stopTimer(); paintTimer(); };
    wrap.append(el('span', {}, '⏱️'), t, playBtn,
      el('button', { class: 'btn ghost small', onclick: () => adj(-60) }, '−1 min'),
      el('button', { class: 'btn ghost small', onclick: () => adj(60) }, '+1 min'),
      el('span', { class: 'small', style: 'opacity:.8' }, 'Nur öffentlich · keine Gesichtssuche · keine Screenshots'));
    return wrap;
  }

  function categoryGrid(platformChoices) {
    return el('div', { class: 'cats' }, CATEGORIES.map(c => {
      const on = c.id in S.found;
      const where = on ? el('div', { class: 'where' },
        el('span', { class: 'muted' }, 'Wo gefunden?'),
        el('div', { class: 'chips' }, platformChoices.map(pid => {
          const sel = S.found[c.id].has(pid);
          return el('button', { class: 'chip mini' + (sel ? ' on' : ''), onclick: () => { sel ? S.found[c.id].delete(pid) : S.found[c.id].add(pid); render(); } }, P(pid).icon + ' ' + P(pid).name);
        }))) : null;
      return el('div', { class: 'cat' + (on ? ' on' : '') },
        el('label', {}, el('input', { type: 'checkbox', checked: on, onchange: e => { if (e.target.checked) S.found[c.id] = new Set(); else delete S.found[c.id]; render(); } }),
          el('span', {}, c.icon + ' ' + c.label)),
        where);
    }));
  }

  function stepResearch() {
    if (practice()) {
      app.append(
        el('h1', {}, 'Recherche: ' + PRACTICE.name),
        el('p', {}, PRACTICE.intro),
        timerBox(),
        el('div', { class: 'split' },
          el('div', { class: 'card' }, el('h3', {}, '🔎 Suchergebnisse (erfunden)'), practiceResults()),
          el('div', {}, el('h3', {}, 'Was konntest du herausfinden?'), el('p', { class: 'muted small' }, 'Kreuze die Kategorien an und wähle, wo du es gefunden hast.'), categoryGrid(PRACTICE.platforms))),
        navRow(1, 3, 'Fertig – weiter →'));
      return;
    }
    const drawnBox = el('div', { class: 'card', style: 'margin-bottom:16px' },
      el('h3', {}, 'Auf welchen Plattformen suchst du?'),
      el('p', { class: 'muted small' }, 'Wähle die Plattformen, die du gezogen hast. Gib hier keinen Namen ein.'),
      el('div', { class: 'chips' }, RESEARCH_PLATFORMS.map(pid => {
        const on = S.drawn.has(pid);
        return el('button', { class: 'chip' + (on ? ' on' : ''), onclick: () => { on ? S.drawn.delete(pid) : S.drawn.add(pid); render(); } }, P(pid).icon + ' ' + P(pid).name);
      })));
    const choices = S.drawn.size ? [...S.drawn] : RESEARCH_PLATFORMS;
    app.append(
      el('h1', {}, 'Gegenseitige Recherche'),
      el('div', { class: 'notice bad' }, el('strong', {}, '🚫 Keine Gesichtssuche, keine Bildersuche mit Fotos. '), 'Keine Screenshots. Nicht anschreiben, nicht folgen, nichts liken.'),
      timerBox(),
      drawnBox,
      el('h3', {}, 'Was konntest du über die Person herausfinden?'),
      el('p', { class: 'muted small' }, 'Nur ankreuzen – keine Inhalte aufschreiben.'),
      categoryGrid(choices),
      navRow(1, 3, 'Fertig – weiter →'));
  }

  function practiceResults() {
    return el('div', { class: 'results' }, PRACTICE.results.map(g => el('div', { class: 'res-group' },
      el('h4', {}, P(g.platform).icon + ' ' + P(g.platform).name),
      g.items.map(it => el('div', { class: 'res' },
        el('div', { class: 'rt' }, it.title),
        it.url ? el('div', { class: 'ru' }, it.url) : null,
        el('div', { class: 'rx' }, it.text))))));
  }

  /* ---------- 4 Perspektivenwechsel ---------- */
  function stepPerspective() {
    const ids = foundIds();
    app.append(el('h1', {}, 'Perspektivenwechsel'),
      el('p', {}, 'Stell dir vor, nicht du, sondern ein*e Täter*in hätte diese Informationen gefunden. Was könnte er oder sie damit anfangen?'));

    if (!ids.length) {
      app.append(el('div', { class: 'notice ok' }, 'Du hast nichts angekreuzt. Wenn wirklich nichts zu finden war: sehr gut geschützt! Schau dir trotzdem an, worauf es ankommt.'));
    }
    const list = ids.length ? ids : ['hobby', 'schule', 'gesicht'];
    app.append(el('div', { class: 'misuse' }, list.map(id => {
      const c = C(id); const where = S.found[id] ? [...S.found[id]].map(p => P(p).name).join(', ') : '';
      return el('div', { class: 'card' },
        el('div', { class: 'card-kopf', style: '--f:var(--lachs);margin:-16px -18px 12px' }, el('span', { class: 'plakette', style: 'width:42px;height:42px;font-size:1.2rem' }, c.icon), el('h3', {}, c.label)),
        where ? el('p', { class: 'muted small', style: 'margin:0 0 6px' }, 'Gefunden auf: ' + where) : null,
        el('p', { style: 'margin:0' }, c.misuse),
        el('div', { class: 'q' }, c.quote));
    })));

    if (practice()) {
      const missed = PRACTICE.findable.filter(id => !(id in S.found));
      app.append(el('div', { class: 'card', style: 'margin-top:20px' },
        el('h2', {}, 'Auflösung: Was über Sarah zu finden war'),
        el('p', {}, 'Du hast ', el('strong', {}, ids.filter(id => PRACTICE.findable.includes(id)).length + ' von ' + PRACTICE.findable.length), ' Kategorien gefunden.'),
        missed.length ? el('div', {}, el('p', { style: 'margin-bottom:4px' }, 'Übersehen:'), el('div', { class: 'chips' }, missed.map(id => el('span', { class: 'chip mini' }, C(id).icon + ' ' + C(id).label)))) : el('p', {}, 'Du hast alles gefunden! 🕵️'),
        el('p', { class: 'muted small', style: 'margin-top:10px' }, 'Kein einziger Fund war „geheim“. Aber zusammen ergeben sie: Name, Schule, Klasse, Wohngegend, Geburtstag, Trainingszeiten, Schulweg mit Uhrzeit, beste Freundin, kleiner Bruder – und fast die Adresse.')));
    } else {
      app.append(el('div', { class: 'exchange', style: 'margin-top:20px' },
        el('h2', {}, '🗣️ Austausch zu zweit'),
        el('p', {}, 'Zeig diese Karte deiner Partnerin / deinem Partner und erzählt euch gegenseitig, was ihr gefunden habt – nur die Kategorien, keine Details vor anderen.'),
        ids.length ? el('ul', {}, ids.map(id => el('li', {}, C(id).icon + ' ' + C(id).label + (S.found[id].size ? ' – ' + [...S.found[id]].map(p => P(p).name).join(', ') : '')))) : el('p', {}, 'Ich habe nichts über dich gefunden. 👍'),
        el('p', { class: 'muted small', style: 'margin:0' }, 'Fragt euch: Hättest du gedacht, dass das so leicht zu finden ist?')));
    }
    app.append(navRow(2, 4));
  }

  /* ---------- 5 Über dich ---------- */
  function stepAbout() {
    if (practice() && !S.aboutPrefilled) {
      PRACTICE.findable.forEach(id => S.about.add(id));
      PRACTICE.platforms.forEach(p => S.myPlatforms.add(p));
      S.myPlatforms.add('whatsapp');
      S.aboutPrefilled = true;
    }
    const catChips = el('div', { class: 'chips' }, CATEGORIES.map(c => {
      const on = S.about.has(c.id);
      return el('button', { class: 'chip' + (on ? ' on' : ''), onclick: () => { on ? S.about.delete(c.id) : S.about.add(c.id); render(); } }, c.icon + ' ' + c.label);
    }));
    const platChips = el('div', { class: 'chips' }, PLATFORMS.map(p => {
      const on = S.myPlatforms.has(p.id);
      return el('button', { class: 'chip' + (on ? ' on' : ''), onclick: () => { on ? S.myPlatforms.delete(p.id) : S.myPlatforms.add(p.id); render(); } }, p.icon + ' ' + p.name);
    }));
    app.append(
      el('h1', {}, practice() ? 'Hilf Sarah' : 'Was wurde über DICH gefunden?'),
      el('p', {}, practice()
        ? 'Stell dir vor, du bist eine Freundin von Sarah und hilfst ihr, ihre Konten abzusichern. Die Funde und Plattformen sind schon eingetragen – du kannst sie anpassen.'
        : 'Jetzt geht es um dich. Kreuze an, was deine Partnerin / dein Partner über dich gefunden hat – und welche Plattformen du selbst nutzt.'),
      el('div', { class: 'card', style: 'margin-bottom:16px' }, el('h3', {}, practice() ? 'Das war über Sarah zu finden' : 'Das wurde über mich gefunden'), catChips),
      el('div', { class: 'card' }, el('h3', {}, practice() ? 'Diese Plattformen nutzt Sarah' : 'Diese Plattformen nutze ich'), platChips),
      navRow(3, 5, 'Konten absichern →'));
  }

  /* ---------- 6 Konten absichern ---------- */
  function taskRow(key, text) {
    const st = S.tasks[key];
    return el('div', { class: 'task' + (st === 'done' ? ' done' : '') },
      el('div', { class: 'txt' }, text),
      el('div', { class: 'acts' },
        el('button', { class: 'tbtn done-b' + (st === 'done' ? ' on' : ''), onclick: () => { S.tasks[key] = st === 'done' ? undefined : 'done'; render(); } }, '✔ Erledigt'),
        el('button', { class: 'tbtn later-b' + (st === 'later' ? ' on' : ''), onclick: () => { S.tasks[key] = st === 'later' ? undefined : 'later'; render(); } }, '📌 Später')));
  }

  function stepSecure() {
    app.append(el('h1', {}, 'Konten absichern'),
      el('p', {}, 'Erledige, was du gleich jetzt machen kannst. Alles andere markierst du mit „Später“ – das kommt auf deine Notfallkarte.'),
      el('p', { class: 'muted small' }, 'Hinweis: Die Menüs der Apps ändern sich manchmal. Wenn du eine Einstellung nicht findest, such in den Einstellungen nach „Privatsphäre“ oder „Datenschutz“.'));

    if (S.about.size) {
      app.append(el('div', { class: 'card', style: 'margin-bottom:20px' },
        el('div', { class: 'card-kopf', style: '--f:var(--gelb)' }, el('span', { class: 'plakette' }, '🎯'), el('h2', {}, 'Weil das ' + (practice() ? 'über Sarah' : 'über dich') + ' zu finden war')),
        [...S.about].map(id => taskRow('cat:' + id, el('span', {}, el('strong', {}, C(id).icon + ' ' + C(id).label + ': '), C(id).fix)))));
    }
    const plats = PLATFORMS.filter(p => S.myPlatforms.has(p.id));
    if (!plats.length) app.append(el('div', { class: 'notice' }, 'Wähle im vorigen Schritt deine Plattformen aus, dann siehst du hier die passenden Einstellungen.'));
    const pf = ['var(--blau)', 'var(--petrol)', 'var(--lila)', 'var(--gruen)', 'var(--braun)', 'var(--oliv)', 'var(--lachs)', 'var(--gelb)', 'var(--rot)'];
    plats.forEach((p, k) => app.append(el('div', { class: 'card', style: 'margin-bottom:20px' },
      el('div', { class: 'card-kopf', style: '--f:' + pf[k % pf.length] }, el('span', { class: 'plakette' }, p.icon), el('h2', {}, p.name)),
      SECURE_STEPS[p.id].map((t, n) => taskRow('pl:' + p.id + ':' + n, t)))));
    app.append(navRow(4, 6, 'Zur Notfallkarte →'));
  }

  /* ---------- 7 Notfallkarte ---------- */
  function taskText(key) {
    const [kind, a, b] = key.split(':');
    if (kind === 'cat') return C(a).label + ': ' + C(a).fix;
    return P(a).name + ': ' + SECURE_STEPS[a][+b];
  }

  function stepCard() {
    const later = Object.keys(S.tasks).filter(k => S.tasks[k] === 'later');
    const done = Object.keys(S.tasks).filter(k => S.tasks[k] === 'done');
    app.append(
      el('div', { class: 'no-print' }, el('h1', {}, 'Deine Notfallkarte'),
        el('p', {}, 'Speichere die Karte als PDF oder druck sie aus. Danach kannst du alles löschen.')),
      el('div', { class: 'ecard' },
        el('div', { class: 'ek' }, el('span', { class: 'plakette' }, '🛡️'), el('h2', {}, 'Meine Notfallkarte')),
        el('div', { class: 'cols' },
          el('div', {},
            el('h3', {}, '📌 Mein Plan'),
            later.length ? el('ol', {}, later.map(k => el('li', {}, taskText(k)))) : el('p', { class: 'muted' }, 'Keine offenen Punkte.'),
            done.length ? el('p', { class: 'small' }, '✔ Heute schon erledigt: ' + done.length + (done.length === 1 ? ' Einstellung' : ' Einstellungen')) : null,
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
          el('button', { class: 'btn danger', onclick: () => { if (confirm('Alle Eingaben löschen und von vorne beginnen?')) { stopTimer(); S = fresh(); render(); } } }, '🗑️ Alles löschen'))));
  }

  render();
})();
