/* Chat-Puzzle – läuft komplett im Browser, speichert nichts. */
(function () {
  'use strict';

  const app = document.getElementById('app');
  const crumb = document.getElementById('crumb');
  const params = new URLSearchParams(location.search);
  const TEACHER = params.has('loesung');

  let S = null;        // aktueller Zustand
  let playTimer = null;

  /* ---------- Hilfsfunktionen ---------- */
  const el = (tag, attrs = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'class') n.className = v;
      else if (k === 'style') n.style.cssText = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else if (k === 'html') n.innerHTML = v;
      else n.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat()) {
      if (kid == null || kid === false) continue;
      n.appendChild(typeof kid === 'string' ? document.createTextNode(kid) : kid);
    }
    return n;
  };
  const phaseByN = n => PHASES.find(p => p.n === n);
  const initials = name => name.replace(/[^a-zA-Z]/g, '').slice(0, 2).toUpperCase() || '?';

  function newState(chat) {
    const cIdx = [];
    chat.messages.forEach((m, i) => { if (m.t === 'c') cIdx.push(i); });
    const solStarts = {};
    if (chat.harmful) {
      for (const p of [2, 3, 4, 5]) {
        const i = chat.messages.findIndex(m => m.t === 'c' && m.phase === p);
        solStarts[p] = i >= 0 ? i : null;
      }
    }
    return {
      chat, cIdx, solStarts,
      mode: 'play',
      judge: null,               // 'harmful' | 'harmless'
      starts: { 2: null, 3: null, 4: null, 5: null },
      kipps: {},                 // msgIndex -> reason ('' = ohne Grund)
      sel: null
    };
  }
  const cPos = i => S.cIdx.indexOf(i);

  function myPhaseOf(i) {
    let ph = 1;
    for (const p of [2, 3, 4, 5]) {
      const s = S.starts[p];
      if (s != null && cPos(s) <= cPos(i) && p > ph) ph = p;
    }
    return ph;
  }
  const anyStart = () => Object.values(S.starts).some(v => v != null);

  /* ---------- Startbildschirm ---------- */
  function renderChoose() {
    stopPlay();
    crumb.textContent = TEACHER ? 'Chat-Puzzle · Lösungsansicht' : 'Chat-Puzzle';
    app.innerHTML = '';
    app.append(
      el('h1', {}, TEACHER ? 'Lösungsansicht für Lehrkräfte' : 'Chat-Puzzle'),
      TEACHER
        ? el('p', { class: 'muted' }, 'Wähle einen Chat, um die Lösung mit allen Phasen, Kipppunkten und Erklärungen zu sehen (z. B. für den Beamer).')
        : el('div', {},
            el('p', {}, 'Du bekommst gleich einen echten-wirkenden Chatverlauf zu sehen. Lies ihn genau.'),
            el('ol', {},
              el('li', {}, 'Entscheide: Ist das eine Manipulation – oder ein ganz normaler Chat?'),
              el('li', {}, 'Wenn es eine Manipulation ist: Markiere, wo jede der fünf Phasen beginnt.'),
              el('li', {}, 'Markiere die Kipppunkte – die Nachrichten, bei denen man hätte stutzig werden und aussteigen können.')
            ),
            el('p', { class: 'muted small' }, 'Achtung: Nicht jeder Chat ist gefährlich. Alle Personen und Chats sind frei erfunden.')
          ),
      el('div', { class: 'choose' },
        CHATS.map(c => el('button', { class: 'card', onclick: () => start(c.id) },
          el('div', { class: 'muted small' }, c.label),
          el('div', { class: 'who' }, c.person),
          el('div', { class: 'muted small' }, 'Chat mit ' + c.contact)
        ))
      ),
      TEACHER ? null : el('p', {}, el('button', { class: 'btn secondary', onclick: () => start(CHATS[Math.floor(Math.random() * CHATS.length)].id) }, '🎲 Zufälligen Chat bekommen'))
    );
  }

  function start(id) {
    const chat = CHATS.find(c => c.id === id);
    if (!chat) return renderChoose();
    S = newState(chat);
    const u = new URL(location.href); u.searchParams.set('chat', id); history.replaceState(null, '', u);
    if (TEACHER) { S.mode = 'solution'; renderResult(); }
    else renderPlay();
  }

  /* ---------- Chat-Darstellung ---------- */
  function phoneShell(chat, extraClass = '') {
    const feed = el('div', { class: 'feed', id: 'feed' });
    const phone = el('div', { class: 'phone ' + chat.theme + ' ' + extraClass },
      el('div', { class: 'phone-head' },
        el('div', { class: 'av' }, initials(chat.contact)),
        el('div', {}, el('div', { class: 'nm' }, chat.contact), el('div', { class: 'pf' }, chat.platformTitle))
      ),
      feed
    );
    return { phone, feed };
  }

  function msgNode(chat, m, i) {
    if (m.t === 'date') return el('div', { class: 'date' }, el('span', {}, m.text));
    if (m.t === 'sys') return el('div', { class: 'sys' }, m.text);
    const isC = m.t === 'c';
    const who = isC ? chat.contact : chat.person.split(',')[0];
    const showWho = chat.theme === 'snap' || chat.theme === 'discord';
    const bubble = el('div', { class: 'b' },
      m.media ? el('span', { class: 'media' }, m.media) : null,
      m.text ? el('span', { class: 'txt' }, m.text) : null,
      el('span', { class: 'tm' }, m.time || '')
    );
    return el('div', { class: 'm ' + m.t, 'data-i': i },
      showWho ? el('div', { class: 'who' }, (chat.theme === 'snap' ? who.toUpperCase() : who)) : null,
      bubble
    );
  }

  /* ---------- Abspielen ---------- */
  function stopPlay() { if (playTimer) { clearTimeout(playTimer); playTimer = null; } }

  function renderPlay() {
    stopPlay();
    const chat = S.chat;
    crumb.textContent = 'Chat-Puzzle · ' + chat.label;
    app.innerHTML = '';
    const { phone, feed } = phoneShell(chat);
    const btnAll = el('button', { class: 'btn ghost small', onclick: () => showAll() }, '⏩ Alles sofort anzeigen');
    const btnGo = el('button', { class: 'btn', disabled: true, onclick: () => { S.mode = 'analyse'; renderAnalyse(); } }, 'Weiter zur Analyse →');
    app.append(el('div', { class: 'puzzle' },
      phone,
      el('div', { class: 'side' },
        el('div', { class: 'card' },
          el('div', { class: 'muted small' }, chat.label),
          el('h2', {}, chat.person),
          el('p', {}, chat.intro),
          el('p', { class: 'muted small' }, 'Lies den Chat in Ruhe. Danach analysierst du ihn.'),
          el('div', { class: 'controls' }, btnAll, btnGo)
        )
      )
    ));

    let i = 0;
    const msgs = chat.messages;
    const next = () => {
      if (i >= msgs.length) { done(); return; }
      const m = msgs[i];
      const idx = i++;
      if (m.t === 'c') {
        const typing = el('div', { class: 'm c typing' }, el('div', { class: 'b' }, el('span', { class: 'dots' }, el('span'), el('span'), el('span'))));
        feed.appendChild(typing); feed.scrollTop = feed.scrollHeight;
        const d = Math.min(2000, 700 + (m.text || '').length * 14);
        playTimer = setTimeout(() => { typing.remove(); feed.appendChild(msgNode(chat, m, idx)); feed.scrollTop = feed.scrollHeight; playTimer = setTimeout(next, 450); }, d);
      } else {
        feed.appendChild(msgNode(chat, m, idx)); feed.scrollTop = feed.scrollHeight;
        playTimer = setTimeout(next, m.t === 'v' ? 1100 : 600);
      }
    };
    const showAll = () => {
      stopPlay(); feed.innerHTML = '';
      msgs.forEach((m, k) => feed.appendChild(msgNode(chat, m, k)));
      feed.scrollTop = feed.scrollHeight; done();
    };
    const done = () => { stopPlay(); btnGo.disabled = false; btnAll.disabled = true; };
    playTimer = setTimeout(next, 500);
  }

  /* ---------- Analyse ---------- */
  function renderAnalyse() {
    const chat = S.chat;
    crumb.textContent = 'Chat-Puzzle · ' + chat.label + ' · Analyse';
    const prevScroll = document.getElementById('feed')?.scrollTop;
    app.innerHTML = '';
    const { phone, feed } = phoneShell(chat, 'analyse');

    chat.messages.forEach((m, i) => {
      // Phasen-Startlinie (eigene Markierung)
      if (m.t === 'c') {
        for (const p of [2, 3, 4, 5]) {
          if (S.starts[p] === i) {
            const ph = phaseByN(p);
            feed.appendChild(el('div', { class: 'phase-start mine', style: 'color:' + ph.color },
              el('span', { class: 'tag', style: 'background:' + ph.color }, 'Phase ' + p + ': ' + ph.name)));
          }
        }
      }
      const node = msgNode(chat, m, i);
      if (m.t === 'c') {
        if (anyStart()) { node.dataset.phasecolor = '1'; node.style.setProperty('--pc', phaseByN(myPhaseOf(i)).color); }
        if (i in S.kipps) node.appendChild(el('span', { class: 'flag', title: S.kipps[i] || 'Kipppunkt' }, '🚩'));
        if (S.sel === i) node.classList.add('sel');
        node.addEventListener('click', () => { S.sel = i; renderAnalyse(); });
      }
      feed.appendChild(node);
    });

    app.append(el('div', { class: 'puzzle' }, phone, el('div', { class: 'side' }, judgeCard(), editorCard(), overviewCard())));
    const f = document.getElementById('feed');
    if (prevScroll != null) { f.style.scrollBehavior = 'auto'; f.scrollTop = prevScroll; f.style.scrollBehavior = ''; }
  }

  function judgeCard() {
    const opt = (val, label) => el('label', {},
      el('input', { type: 'radio', name: 'judge', value: val, checked: S.judge === val, onchange: () => { S.judge = val; renderAnalyse(); } }),
      label);
    return el('div', { class: 'card judge' },
      el('h3', {}, '1 · Deine Einschätzung'),
      opt('harmful', '⚠️ Das ist eine Manipulation'),
      opt('harmless', '✅ Das ist ein unbedenklicher Chat')
    );
  }

  function editorCard() {
    const chat = S.chat;
    const card = el('div', { class: 'card editor' }, el('h3', {}, '2 · Nachricht bearbeiten'));
    if (S.sel == null) {
      card.append(el('p', { class: 'muted' }, 'Klicke im Chat auf eine Nachricht von ', el('strong', {}, chat.contact), '.'));
      return card;
    }
    const i = S.sel, m = chat.messages[i];
    card.append(el('div', { class: 'quote' }, m.media ? '[' + m.media + '] ' : '', m.text || ''));

    card.append(el('div', { class: 'small' }, el('strong', {}, 'Hier beginnt Phase …')));
    const chips = el('div', { class: 'chips' });
    for (const p of [2, 3, 4, 5]) {
      const ph = phaseByN(p);
      const on = S.starts[p] === i;
      chips.append(el('button', {
        class: 'chip' + (on ? ' on' : ''), style: on ? 'background:' + ph.color : 'border-color:' + ph.color,
        onclick: () => { S.starts[p] = on ? null : i; renderAnalyse(); }
      }, p + ' ' + ph.name));
    }
    card.append(chips);

    const isK = i in S.kipps;
    card.append(el('div', { class: 'small' }, el('strong', {}, 'Kipppunkt?')));
    const kc = el('div', { class: 'chips' },
      el('button', { class: 'chip flagchip' + (isK ? ' on' : ''), onclick: () => { if (isK) delete S.kipps[i]; else S.kipps[i] = ''; renderAnalyse(); } },
        isK ? '🚩 Kipppunkt markiert' : '🚩 Als Kipppunkt markieren'));
    card.append(kc);
    if (isK) {
      const sel = el('select', { class: 'reason', onchange: e => { S.kipps[i] = e.target.value; renderAnalyse(); } },
        el('option', { value: '' }, '– Grund auswählen –'),
        REASONS.map(r => el('option', { value: r, selected: S.kipps[i] === r }, r)));
      card.append(sel);
    }
    return card;
  }

  function overviewCard() {
    const rows = PHASES.map(ph => {
      let state;
      if (ph.n === 1) state = el('span', { class: 'muted' }, 'beginnt am Anfang');
      else if (S.starts[ph.n] != null) state = el('button', { onclick: () => jumpTo(S.starts[ph.n]) }, '✔ gesetzt – zeigen');
      else state = el('span', { class: 'muted' }, 'noch offen');
      return el('div', { class: 'row' },
        el('span', { class: 'dot', style: 'background:' + ph.color }),
        el('div', {}, el('strong', {}, ph.n + ' ' + ph.name), el('div', { class: 'muted small' }, ph.desc)),
        el('span', { class: 'state' }, state));
    });
    const nK = Object.keys(S.kipps).length;
    return el('div', { class: 'card' },
      el('h3', {}, '3 · Übersicht'),
      el('div', { class: 'phase-legend' }, rows),
      el('p', { style: 'margin-top:12px' }, '🚩 Kipppunkte markiert: ', el('strong', {}, String(nK))),
      el('div', { class: 'controls' },
        el('button', { class: 'btn', onclick: submit }, 'Auswerten'),
        el('button', { class: 'btn ghost small', onclick: () => { if (confirm('Alle Markierungen löschen?')) { S.starts = { 2: null, 3: null, 4: null, 5: null }; S.kipps = {}; S.sel = null; renderAnalyse(); } } }, 'Zurücksetzen')
      )
    );
  }

  function jumpTo(i) {
    S.sel = i; renderAnalyse();
    const n = document.querySelector('.m[data-i="' + i + '"]');
    if (n) n.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  function submit() {
    if (!S.judge) { alert('Bitte triff zuerst deine Einschätzung (Schritt 1).'); return; }
    if (S.judge === 'harmful') {
      const missing = [2, 3, 4, 5].filter(p => S.starts[p] == null);
      if (missing.length && !confirm('Du hast den Beginn dieser Phasen noch nicht markiert: ' + missing.map(p => phaseByN(p).name).join(', ') + '.\nTrotzdem auswerten?')) return;
      const set = [2, 3, 4, 5].filter(p => S.starts[p] != null);
      for (let k = 1; k < set.length; k++) {
        if (cPos(S.starts[set[k]]) <= cPos(S.starts[set[k - 1]])) {
          alert('Die Phasen müssen in der richtigen Reihenfolge beginnen: Phase ' + set[k] + ' beginnt bei dir vor oder bei Phase ' + set[k - 1] + '.');
          return;
        }
      }
    }
    if (!confirm('Fertig? Nach dem Auswerten siehst du die Lösung.')) return;
    S.mode = 'result';
    renderResult();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* ---------- Auswertung / Lösung ---------- */
  function evaluate() {
    const chat = S.chat;
    const r = { judgeOk: (S.judge === 'harmful') === chat.harmful, phases: [], kFound: 0, kTotal: 0, kReason: 0, kExtra: 0 };
    if (chat.harmful) {
      for (const p of [2, 3, 4, 5]) {
        const sol = S.solStarts[p], mine = S.starts[p];
        let grade = 'missing', diff = null;
        if (mine != null) {
          diff = Math.abs(cPos(mine) - cPos(sol));
          grade = diff === 0 ? 'exact' : diff <= 2 ? 'close' : 'off';
        }
        r.phases.push({ p, grade, diff });
      }
    }
    chat.messages.forEach((m, i) => {
      if (m.kipp) {
        r.kTotal++;
        if (i in S.kipps) { r.kFound++; if (S.kipps[i] === m.kipp.reason) r.kReason++; }
      } else if (i in S.kipps) r.kExtra++;
    });
    return r;
  }

  function renderResult() {
    const chat = S.chat;
    const sol = S.mode === 'solution';
    crumb.textContent = 'Chat-Puzzle · ' + chat.label + (sol ? ' · Lösung' : ' · Auswertung');
    app.innerHTML = '';
    const { phone, feed } = phoneShell(chat);

    chat.messages.forEach((m, i) => {
      if (m.t === 'c' && chat.harmful) {
        for (const p of [2, 3, 4, 5]) {
          const ph = phaseByN(p);
          if (S.solStarts[p] === i) {
            feed.appendChild(el('div', { class: 'phase-start sol', style: 'color:' + ph.color },
              el('span', { class: 'tag', style: 'background:' + ph.color }, 'Lösung · Phase ' + p + ': ' + ph.name)));
          }
          if (!sol && S.starts[p] === i && S.solStarts[p] !== i) {
            feed.appendChild(el('div', { class: 'phase-start mine', style: 'color:#868e96' },
              el('span', { class: 'tag', style: 'background:#868e96' }, 'deine Markierung · Phase ' + p)));
          }
        }
      }
      const node = msgNode(chat, m, i);
      if (m.t === 'c' && chat.harmful) { node.dataset.phasecolor = '1'; node.style.setProperty('--pc', phaseByN(m.phase).color); }
      if (m.t === 'c' && !sol && (i in S.kipps)) node.appendChild(el('span', { class: 'flag' }, '🚩'));
      feed.appendChild(node);

      // Erklärungen
      if (m.kipp) {
        let cls = 'kipp-missed', head = '🚩 Kipppunkt · ' + m.kipp.reason;
        if (sol) cls = 'kipp-found';
        else if (i in S.kipps) {
          cls = 'kipp-found';
          head = '✅ Gefunden · ' + m.kipp.reason + (S.kipps[i] === m.kipp.reason ? ' (Grund richtig)' : S.kipps[i] ? ' (dein Grund: ' + S.kipps[i] + ')' : '');
        } else head = '⭕ Übersehen · ' + m.kipp.reason;
        feed.appendChild(el('div', { class: 'explain ' + cls }, el('b', {}, head), m.kipp.why));
      } else if (!sol && (i in S.kipps)) {
        feed.appendChild(el('div', { class: 'explain kipp-extra' },
          el('b', {}, chat.harmful ? '➕ Hier war kein Kipppunkt geplant' : '➕ Hier war nichts Bedrohliches'),
          m.note || (chat.harmful ? 'Gut, dass du aufmerksam bist – aber diese Nachricht ist noch nicht der entscheidende Moment.' : 'Diese Nachricht ist unbedenklich.')));
      } else if (m.note) {
        feed.appendChild(el('div', { class: 'explain note' }, el('b', {}, '💡 Hintergrund'), m.note));
      }
    });

    const side = el('div', { class: 'side' });
    if (!sol) side.append(scoreCard(evaluate()));
    side.append(el('div', { class: 'card' },
      el('h3', {}, chat.harmful ? 'Was hier passiert ist' : 'Dieser Chat war unbedenklich'),
      el('p', {}, chat.summary),
      chat.harmlessSigns ? el('ul', {}, chat.harmlessSigns.map(s => el('li', {}, s))) : null,
      el('p', {}, el('strong', {}, chat.harmful ? 'Was geholfen hätte: ' : 'Woran man es erkennt: '), chat.help)
    ));
    if (chat.harmful) {
      side.append(el('div', { class: 'card' }, el('h3', {}, 'Die fünf Phasen'),
        el('div', { class: 'phase-legend' }, PHASES.map(ph => el('div', { class: 'row' },
          el('span', { class: 'dot', style: 'background:' + ph.color }),
          el('div', {}, el('strong', {}, ph.n + ' ' + ph.name), el('div', { class: 'muted small' }, ph.desc)))))));
    }
    side.append(el('div', { class: 'helpbox' },
      el('h3', {}, '🆘 Wenn dir so etwas passiert'),
      el('ul', {},
        el('li', {}, 'Nicht zahlen, nichts mehr schicken, nichts löschen.'),
        el('li', {}, 'Einer erwachsenen Vertrauensperson Bescheid sagen.'),
        el('li', {}, el('strong', {}, '147'), ' Rat auf Draht · ', el('strong', {}, '133'), ' Polizei · ', el('strong', {}, 'stopline.at')),
        el('li', {}, 'Du bist nicht schuld.')),
      el('p', { style: 'margin:8px 0 0' }, el('a', { href: '../hilfe/', target: '_blank', rel: 'noopener' }, 'Alle Hilfsangebote →'))
    ));
    side.append(el('div', { class: 'controls no-print' },
      el('button', { class: 'btn secondary', onclick: () => { history.replaceState(null, '', location.pathname + (TEACHER ? '?loesung' : '')); renderChoose(); } }, sol ? '← Anderer Chat' : '← Anderen Chat analysieren')));

    app.append(el('div', { class: 'puzzle' }, phone, side));
  }

  function scoreCard(r) {
    const chat = S.chat;
    const card = el('div', { class: 'card' }, el('h3', {}, 'Dein Ergebnis'));
    card.append(el('div', { class: 'notice ' + (r.judgeOk ? 'ok' : 'warn') },
      r.judgeOk
        ? (chat.harmful ? '✅ Richtig erkannt: Das ist eine Manipulation.' : '✅ Richtig erkannt: Dieser Chat ist unbedenklich.')
        : (chat.harmful ? '⚠️ Das war eine Manipulation – sie war gut versteckt. Genau so funktioniert das in echt.' : '⚠️ Dieser Chat war unbedenklich. Hier warst du zu misstrauisch – schau dir an, was ihn von den anderen unterscheidet.')));

    if (chat.harmful) {
      const lbl = { exact: '✅ genau richtig', close: '🟡 knapp daneben', off: '❌ deutlich daneben', missing: '– nicht markiert' };
      card.append(el('div', { class: 'small', style: 'margin-bottom:4px' }, el('strong', {}, 'Beginn der Phasen')));
      card.append(el('div', { class: 'phase-result' }, r.phases.map(x => {
        const ph = phaseByN(x.p);
        return el('div', { class: 'row' }, el('span', { class: 'dot', style: 'width:12px;height:12px;border-radius:3px;display:inline-block;background:' + ph.color }),
          el('span', {}, ph.n + ' ' + ph.name + ': '), el('span', {}, lbl[x.grade] + (x.grade === 'close' ? ' (' + x.diff + ' Nachricht' + (x.diff > 1 ? 'en' : '') + ')' : '')));
      })));
      card.append(el('p', { class: 'muted small', style: 'margin-top:6px' }, 'Phasen gehen fließend ineinander über – „knapp daneben“ ist auch eine gute Leistung.'));
      card.append(el('div', { class: 'score', style: 'margin-top:12px' },
        el('div', { class: 'box' }, el('div', { class: 'v' }, r.kFound + '/' + r.kTotal), el('div', { class: 'l' }, 'Kipppunkte gefunden')),
        el('div', { class: 'box' }, el('div', { class: 'v' }, String(r.kReason)), el('div', { class: 'l' }, 'davon Grund richtig')),
        el('div', { class: 'box' }, el('div', { class: 'v' }, String(r.kExtra)), el('div', { class: 'l' }, 'zusätzlich markiert'))));
    } else {
      const nStarts = Object.values(S.starts).filter(v => v != null).length;
      card.append(el('div', { class: 'score' },
        el('div', { class: 'box' }, el('div', { class: 'v' }, String(r.kExtra)), el('div', { class: 'l' }, 'Kipppunkte markiert (richtig wäre 0)')),
        el('div', { class: 'box' }, el('div', { class: 'v' }, String(nStarts)), el('div', { class: 'l' }, 'Phasen markiert (richtig wäre 0)'))));
      if (r.kExtra || nStarts) card.append(el('p', { class: 'muted small', style: 'margin-top:8px' }, 'Nicht jeder nette Online-Kontakt ist gefährlich. Entscheidend sind Geheimhaltung, Isolation, Druck und Forderungen.'));
    }
    return card;
  }

  /* ---------- Start ---------- */
  const pre = params.get('chat');
  if (pre && CHATS.some(c => c.id === pre)) start(pre); else renderChoose();
})();
