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
  const kopf = (farbe, icon, titel) => el('div', { class: 'card-kopf', style: '--f:' + farbe }, el('span', { class: 'plakette' }, icon), el('h3', {}, titel));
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
      judge: chat.karten ? 'harmful' : null,   // bei den Übungen A/B ist klar: Manipulation               // 'harmful' | 'harmless'
      starts: { 2: null, 3: null, 4: null, 5: null },
      kipps: {},                 // msgIndex -> reason ('' = ohne Grund)
      sel: null,
      karten: {},                // Übung 1: msgIndex -> [Art, 2. Art (optional)]
      sb: {},                    // Übung 2: Feldnummer -> { i } oder { extern }
      sbAktiv: null,
      aus: { i: null, taten: [] },   // Übung 3: Ausstieg bei Nachricht i + gewählte Handlungen
      ausAktiv: false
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
    const farben = ['var(--gelb)', 'var(--blau)', 'var(--lila)', 'var(--lachs)'];
    app.append(
      el('div', { class: 'card intro-card', style: 'max-width:820px' },
        el('div', { class: 'card-kopf', style: '--f:var(--petrol)' }, el('span', { class: 'plakette' }, '💬'),
          el('h1', { style: 'margin:0;font-size:1.6rem' }, TEACHER ? 'Lösungsansicht für Lehrkräfte' : 'Chat-Puzzle')),
        TEACHER
          ? el('p', { class: 'muted', style: 'margin:0' }, 'Wähle einen Chat, um die Lösung mit allen Phasen, Kipppunkten und Erklärungen zu sehen (z. B. für den Beamer).')
          : el('div', {},
              el('p', {}, 'Du bekommst gleich einen Chatverlauf zu sehen. Lies ihn genau. Danach:'),
              el('ol', {},
                el('li', {}, el('strong', {}, 'Tricks erkennen: '), 'Welcher Trick steckt in den markierten Nachrichten?'),
                el('li', {}, el('strong', {}, 'Steckbrief: '), 'Was weiß der Täter über dich – und woher?'),
                el('li', {}, el('strong', {}, 'Dein Ausstieg: '), 'Wo wärst du ausgestiegen – und was hättest du dann getan?')
              ),
              el('p', {}, 'Am Ende siehst du, was mit den gesammelten Daten passiert.'),
              el('p', { class: 'muted small', style: 'margin:0' }, 'Alle Personen und Chats sind frei erfunden.')
            )
      ),
      el('div', { class: 'choose' },
        CHATS.map((c, k) => el('button', { class: 'card', onclick: () => start(c.id) },
          el('div', { class: 'ck', style: '--f:' + farben[k % farben.length] }, el('b', {}, c.label), el('span', { class: 'plakette', style: 'width:40px;height:40px;font-size:1.1rem' }, '📱')),
          el('div', { class: 'cb' },
            el('div', { class: 'who' }, 'Du bist ' + c.person),
            el('div', { class: 'muted small' }, 'Chat mit ' + c.contact))
        ))
      )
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
  const ICON_SIGNAL = '<svg viewBox="0 0 18 12" aria-hidden="true"><rect x="0" y="8" width="3" height="4" rx="1"/><rect x="5" y="5.5" width="3" height="6.5" rx="1"/><rect x="10" y="3" width="3" height="9" rx="1"/><rect x="15" y="0" width="3" height="12" rx="1"/></svg>';
  const ICON_WLAN = '<svg viewBox="0 0 16 12" aria-hidden="true"><path d="M8 2.2c2.4 0 4.6.9 6.3 2.5l1.2-1.3A10.7 10.7 0 0 0 8 .4 10.7 10.7 0 0 0 .5 3.4l1.2 1.3A9 9 0 0 1 8 2.2Zm0 3.6c1.4 0 2.8.5 3.8 1.5l1.3-1.3A7.2 7.2 0 0 0 8 4a7.2 7.2 0 0 0-5.1 2L4.2 7.3c1-1 2.4-1.5 3.8-1.5Zm0 3.6c-.6 0-1.1.2-1.5.6L8 11.6l1.5-1.6c-.4-.4-.9-.6-1.5-.6Z"/></svg>';
  const ICON_AKKU = '<svg class="akku" viewBox="0 0 27 13" aria-hidden="true"><rect x=".5" y=".5" width="23" height="12" rx="3.5" fill="none" stroke="currentColor" opacity=".45"/><rect x="2" y="2" width="17" height="9" rx="2"/><path d="M25 4.5v4a2 2 0 0 0 0-4Z" opacity=".5"/></svg>';
  const EINGABE = { game: 'Zum Chatten hier tippen', tiktok: 'Nachricht senden …', snap: 'Chat senden', discord: null, telegram: 'Nachricht', whatsapp: 'Nachricht', insta: 'Nachricht senden …' };

  /* Plattform je Nachricht: chat.start = früherer Kanal (z. B. TikTok), eine Nachricht mit „wechsel“ schaltet um */
  const PLATTFORM = { game: 'Roblox · Spiel-Chat', tiktok: 'TikTok', snap: 'Snapchat', discord: 'Discord', telegram: 'Telegram', whatsapp: 'WhatsApp', insta: 'Instagram' };
  function themeAt(chat, i) {
    let th = chat.start ? chat.start.theme : chat.theme;
    for (let k = 0; k <= i && k < chat.messages.length; k++) if (chat.messages[k].wechsel) th = chat.messages[k].wechsel;
    return th;
  }
  // Chat innerhalb der App (z. B. WhatsApp: Einzelchat oder Gruppe); null, wenn der Chat keine Räume hat
  function raumAt(chat, i) {
    if (!chat.raeume || themeAt(chat, i) !== chat.theme) return null;
    let r = 'privat';
    for (let k = 0; k <= i && k < chat.messages.length; k++) if (chat.messages[k].raum) r = chat.messages[k].raum;
    return r;
  }
  // Ein Chatwechsel wird beim Abspielen über die Übersicht gezeigt – nur nicht beim allerersten Öffnen nach dem App-Wechsel
  const animiert = (m, k) => k > 0 && !S.chat.messages[k - 1].wechsel;
  // WhatsApp-Chatliste: der Chat mit der neuen Nachricht steht oben
  function chatUebersicht(chat, k, m, nz) {
    const letzte = raum => {
      for (let j = k - 1; j >= 0; j--) { const x = chat.messages[j]; if (['c', 'v', 'o'].includes(x.t) && raumAt(chat, j) === raum) return { x, j }; }
      return null;
    };
    const zeile = (name, img, text, zeit, badge, ziel) => el('div', { class: 'ue-zeile' + (ziel ? ' ue-ziel' : '') },
      el('span', { class: 'ue-av' }, img ? el('img', { src: img, alt: '' }) : initials(name)),
      el('span', { class: 'ue-mitte' }, el('b', {}, name), el('span', { class: 'ue-text' }, text)),
      el('span', { class: 'ue-rechts' }, el('span', { class: 'ue-zeit' + (badge ? ' neu' : '') }, zeit || ''), badge ? el('span', { class: 'ue-badge' }, badge) : null));
    const raumZeile = (raum, ziel) => {
      const r = chat.raeume[raum], l = letzte(raum);
      if (ziel && m.vorschau) return zeile(r.name, r.img, m.vorschau.text, nz ? nz.time : '', '1', true);
      const txt = l ? (l.x.t === 'v' ? '✓✓ ' : l.x.von ? l.x.von.split(' ')[0] + ': ' : '') + ([l.x.media, l.x.text].filter(Boolean).join(' ')) : (raum === 'gruppe' ? 'mara hat dich hinzugefügt' : '');
      return zeile(r.name, r.img, txt, l ? l.x.time : '', null, ziel);
    };
    const andere = Object.keys(chat.raeume).filter(r => r !== m.raum && letzte(r));
    return el('div', { class: 'wa-uebersicht', 'aria-hidden': 'true' },
      el('div', { class: 'ue-kopf' }, el('span', {}, 'Bearbeiten'), el('span', { class: 'ue-icons' }, '📷 ✏️')),
      el('div', { class: 'ue-titel' }, 'Chats'),
      el('div', { class: 'ue-suche' }, '🔍 Fragen oder suchen'),
      raumZeile(m.raum, true),
      andere.map(r => raumZeile(r, false)),
      (chat.uebersicht || []).map(u => zeile(u.name, u.img, u.text, u.zeit)));
  }
  // Kopf eines Raum-Abschnitts im Verlauf: zeigt deutlich, in welchem Chat die Nachrichten stehen
  function raumKopf(chat, raum) {
    const r = chat.raeume[raum];
    return el('div', { class: 'raum-kopf raum-' + raum },
      el('span', { class: 'rk-av' }, r.img ? el('img', { src: r.img, alt: '' }) : initials(r.name)),
      el('span', { class: 'rk-txt' }, el('b', {}, r.name), el('span', {}, (raum === 'gruppe' ? '👥 ' : '💬 ') + r.art)));
  }
  // Container für Nachricht i: jede Plattform (und jeder Chat darin) bekommt einen eigenen optischen Abschnitt
  function seg(feed, chat, i) {
    const th = themeAt(chat, i), raum = raumAt(chat, i), key = th + '|' + (raum || '');
    let last = feed.lastElementChild;
    if (!last || !last.classList.contains('seg') || last.dataset.key !== key) {
      last = el('div', { class: 'seg seg-' + th + (raum ? ' raum-' + raum : ''), 'data-th': th, 'data-key': key, 'data-raum': raum || '' });
      if (th === 'game') last.appendChild(spielSzene(chat));
      if (raum) last.appendChild(raumKopf(chat, raum));
      feed.appendChild(last);
    }
    const m = chat.messages[i];
    const sp = last.querySelector('.spiel');
    if (m && sp && m.szene) {   // Spielszene umschalten: Sieg, Niederlage, Quest – kurz in voller Stärke
      sp.classList.remove('lobby', 'sieg', 'niederlage', 'quest', 'gedimmt'); sp.classList.add(m.szene);
      sp.querySelector('.sp-banner').textContent = m.banner || m.text;
      sp.dataset.seit = 0;
    } else if (m && sp && ['c', 'v', 'o'].includes(m.t) && i !== sp.dataset.zuletzt) {
      // sobald wieder gechattet wird, tritt die Szene in den Hintergrund
      sp.dataset.zuletzt = i;
      sp.dataset.seit = (+sp.dataset.seit || 0) + 1;
      if (+sp.dataset.seit >= 3) sp.classList.add('gedimmt');
    }
    return last;
  }
  // Animierte Spielszene (Klötzchen-Stil, eigene Grafik ohne Logos) hinter dem Spiel-Chat
  function spielSzene(chat) {
    const figur = (cls, name, farbeKopf) => el('div', { class: 'figur ' + cls },
      el('span', { class: 'fg-name' }, name),
      el('i', { class: 'fg-kopf', style: farbeKopf ? 'background:' + farbeKopf : '' }, el('b', { class: 'fg-gesicht' })),
      el('i', { class: 'fg-arm l' }), el('i', { class: 'fg-torso' }), el('i', { class: 'fg-arm r' }),
      el('i', { class: 'fg-bein l' }), el('i', { class: 'fg-bein r' }));
    const konfetti = el('div', { class: 'sp-konfetti' });
    for (let k = 0; k < 18; k++) konfetti.appendChild(el('i', { style: `left:${(k * 37) % 100}%;animation-delay:${(k % 6) * .45}s;background:${['#ffcc33', '#3aa0ff', '#ff4d6d', '#55b077'][k % 4]}` }));
    return el('div', { class: 'spiel lobby', 'aria-hidden': 'true' },
      el('div', { class: 'sp-wolke w1' }), el('div', { class: 'sp-wolke w2' }),
      el('div', { class: 'sp-boden' }),
      el('div', { class: 'sp-block b1' }), el('div', { class: 'sp-block b2' }), el('div', { class: 'sp-block b3' }),
      el('div', { class: 'sp-banner' }, ''),
      figur('f-ich', chat.nick || vorname(chat), '#f5c79a'),
      figur('f-vexx', chat.contact, '#d9a066'),
      figur('f-drei', 'n0ob_kev', '#f0d0a8'),
      figur('f-vier', 'm4x_lnz', '#e8b98a'),
      konfetti);
  }

  // Kopfzeile, Eingabe und Farben des Handys auf eine Plattform umstellen
  function setPlattform(phone, chat, th) {
    for (const t of Object.keys(PLATTFORM)) phone.classList.remove(t);
    phone.classList.add(th);
    phone.classList.toggle('pc', th === 'game');   // Spiele wie Roblox laufen am Computer
    phone.querySelector('.pf').textContent = PLATTFORM[th] || chat.platformTitle;
    phone.querySelector('.eingabe .feld').textContent = EINGABE[th] || ('Nachricht an @' + chat.contact);
  }

  function phoneShell(chat, extraClass = '', amEnde = true) {
    // Kopfzeile: kann sich im Chat ändern (m.kopf = { img, name }); außerhalb des Abspielens gilt der Endstand
    let kopf = { img: chat.contactImg, name: chat.contact };
    if (amEnde) chat.messages.forEach(m => {
      if (m.kopf) kopf = Object.assign({}, kopf, m.kopf);
      if (m.raum && chat.raeume) kopf = chat.raeume[m.raum];
    });
    const feed = el('div', { class: 'feed', id: 'feed' });
    // Höhe des sichtbaren Chatbereichs: die Spielszene bleibt beim Scrollen stehen
    if ('ResizeObserver' in window) new ResizeObserver(() => feed.style.setProperty('--feedh', feed.clientHeight + 'px')).observe(feed);
    const bar = el('div', { class: 'statusbar' }, el('span', { class: 'uhr' }, '9:41'), el('span', { class: 'icons', html: ICON_SIGNAL + ICON_WLAN + ICON_AKKU }));
    const placeholder = EINGABE[chat.theme] || ('Nachricht an @' + chat.contact);
    const phone = el('div', { class: 'phone iphone ' + chat.theme + ' ' + extraClass, role: 'img', 'aria-label': 'Smartphone mit Chatverlauf' },
      el('i', { class: 'taste aktion' }), el('i', { class: 'taste laut' }), el('i', { class: 'taste leise' }), el('i', { class: 'taste seite' }),
      el('div', { class: 'screen' },
        el('div', { class: 'island' }),
        bar,
        el('div', { class: 'phone-head' },
          el('span', { class: 'zurueck' }, '‹'),
          el('div', { class: 'av' }, kopf.img ? el('img', { src: kopf.img, alt: '' }) : initials(kopf.name)),
          el('div', {}, el('div', { class: 'nm' }, kopf.name), el('div', { class: 'pf' }, kopf.info || chat.platformTitle)),
          el('div', { class: 'aktionen' }, el('span', {}, '📞'), el('span', {}, '📹'))
        ),
        feed,
        el('div', { class: 'eingabe' }, el('span', { class: 'rund' }, '📷'), el('span', { class: 'feld' }, placeholder), el('span', { class: 'rund' }, '🎤')),
        el('div', { class: 'home-ind' })
      )
    );
    phone.removeAttribute('role'); phone.removeAttribute('aria-label');
    return { phone, feed };
  }

  // Push-Benachrichtigung (z. B. WhatsApp), im Verlauf als kleine Karte, beim Abspielen zusätzlich oben am Bildschirm
  function notiNode(m, cls) {
    return el('div', { class: 'noti ' + cls },
      el('span', { class: 'noti-icon', style: 'background:' + m.farbe }, m.app[0]),
      el('span', { class: 'noti-text' },
        el('span', { class: 'noti-kopf' }, el('b', {}, m.app), el('span', {}, m.time || 'jetzt')),
        el('span', { class: 'noti-titel' }, m.title),
        el('span', { class: 'noti-body' }, m.text)));
  }

  const nameFarbe = n => ['#1f7aec', '#c2185b', '#00897b', '#e65100', '#6a1b9a'][[...n].reduce((a, c) => a + c.codePointAt(0), 0) % 5];

  function msgNode(chat, m, i) {
    if (m.t === 'date') return el('div', { class: 'date' }, el('span', {}, m.text));
    if (m.t === 'sys' && m.wechsel) {
      const von = themeAt(chat, i - 1), nach = m.wechsel;
      const BG = { tiktok: '#121212', snap: '#ffffff', game: '#3f8f3a', discord: '#313338', telegram: '#cfe3b9', whatsapp: '#efeae2', insta: '#ffffff' };
      const infoFarbe = ['discord', 'tiktok'].includes(nach) ? '#b5bac1' : '#666';
      return el('div', { class: 'wechsel', role: 'note', 'aria-label': m.text, style: `background:linear-gradient(${BG[von] || '#fff'}, ${BG[nach] || '#fff'});--info:${infoFarbe}` },
        el('span', { class: 'w-pill' },
          el('span', { class: 'w-app w-' + von }, PLATTFORM[von] || von),
          el('span', { class: 'w-pfeil', 'aria-hidden': 'true' }, '→'),
          el('span', { class: 'w-app w-' + nach }, PLATTFORM[nach] || nach)),
        el('span', { class: 'w-info' }, 'Ab hier schreiben sie auf ' + (PLATTFORM[nach] || nach)));
    }
    if (m.t === 'sys' && m.raum) return el('div', { class: 'raum-marke', 'data-i': i });   // Chatwechsel: sichtbar über den Abschnittskopf
    if (m.t === 'sys' && m.screenshot) return el('div', { class: 'sys screenshot' }, el('span', {}, el('i', { 'aria-hidden': 'true' }), m.text));
    if (m.t === 'sys') return el('div', { class: 'sys' }, m.text);
    const isO = m.t === 'o';   // anderer Mitspieler
    const isC = m.t === 'c' || isO;
    const th = themeAt(chat, i);
    if (m.kommentar) return el('div', { class: 'm ' + m.t + ' kommentar', 'data-i': i },
      el('div', { class: 'b' },
        el('span', { class: 'k-av' }, chat.contactImg ? el('img', { src: chat.contactImg, alt: '' }) : initials(chat.contact)),
        el('span', { class: 'k-body' },
          el('span', { class: 'k-name' }, chat.contact, el('span', { class: 'tm' }, m.time || '')),
          el('span', { class: 'txt' }, m.text),
          el('span', { class: 'k-meta' }, 'Antworten')),
        el('span', { class: 'k-herz', 'aria-hidden': 'true' }, '♡')));
    const who = isO ? m.von : isC ? chat.contact : (th === 'snap' ? 'Ich' : chat.nick || chat.person.split(',')[0].toLowerCase());
    const showWho = th === 'snap' || th === 'discord' || th === 'game' || (['telegram', 'whatsapp'].includes(th) && (isO || m.gruppe));
    const bubble = el('div', { class: 'b' },
      m.img ? el('span', { class: 'foto' + (/Video/.test(m.media || '') ? ' video' : '') },
        el('img', { src: m.img, alt: (m.media || 'Bild').replace(/^\S+\s/, ''), loading: 'lazy' })) :
      m.snap ? el('span', { class: 'snapbox' }, el('i'), m.snap) :
      m.media ? el('span', { class: 'media' }, m.media) : null,
      m.text ? el('span', { class: 'txt' }, m.text) : null,
      el('span', { class: 'tm' }, m.time || '')
    );
    return el('div', { class: isO ? 'm c o' : 'm ' + m.t, 'data-i': i },
      showWho ? el('div', { class: 'who', style: isO && th === 'whatsapp' ? 'color:' + nameFarbe(who) : '' }, (th === 'snap' ? who.toUpperCase() : who)) : null,
      bubble,
      Array.isArray(m.reakt) ? el('div', { class: 'reakt-reihe' }, m.reakt.map(r => el('span', { class: 'reakt' }, r))) :
      m.reakt ? el('div', { class: 'reakt', title: 'Reaktion von ' + (isC ? vorname(chat) : chat.contact) }, m.reakt) : null
    );
  }

  /* ---------- Abspielen ---------- */
  function stopPlay() { if (playTimer) { clearTimeout(playTimer); playTimer = null; } }

  const TAGE = { Mo: 'Montag', Di: 'Dienstag', Mi: 'Mittwoch', Do: 'Donnerstag', Fr: 'Freitag', Sa: 'Samstag', So: 'Sonntag' };
  const vorname = chat => chat.person.split(',')[0];

  function rollenKarte(chat) {
    return el('div', { class: 'card rolle' },
      el('div', { class: 'card-kopf', style: '--f:var(--gelb)' }, chat.personImg ? el('span', { class: 'plakette foto' }, el('img', { src: chat.personImg, alt: 'Profilbild von ' + chat.person.split(',')[0] })) : el('span', { class: 'plakette' }, '🎭'),
        el('div', {}, el('div', { class: 'small', style: 'font-weight:700' }, chat.label), el('h2', {}, 'Du bist ' + chat.person))),
      chat.rolle.map(t => el('p', {}, t)),
      el('p', { class: 'gefuehl' }, '💭 ', chat.gefuehl),
      chat.personImg ? el('p', { class: 'muted small ki-hinweis' }, '🤖 Die Profilbilder in diesem Chat sind KI-generiert und zeigen erfundene Personen.') : null,
      el('div', { class: 'notice', style: 'margin:14px 0 0' },
        el('strong', {}, (chat.start && chat.start.theme === 'game') ? 'Das ist jetzt dein Bildschirm. ' : 'Das ist jetzt dein Handy. '),
        'Lies jede Nachricht so, als wäre sie an dich geschrieben. Achte darauf, was sie in dir auslöst.')
    );
  }

  function lockScreen(chat, onOpen) {
    const firstDate = chat.messages.find(m => m.t === 'date');
    const firstC = chat.messages.find(m => m.t === 'c');
    const [tag, rest] = firstDate.text.split(', ');
    const lk = chat.lock;
    const vorschau = (firstC.text || firstC.media || '').slice(0, 90) + ((firstC.text || '').length > 90 ? '…' : '');
    return el('div', { class: 'lock' },
      el('div', { class: 'lock-saeulen', 'aria-hidden': 'true' }),
      el('div', { class: 'lock-datum' }, (TAGE[tag] || tag) + ', ' + rest),
      el('div', { class: 'lock-zeit' }, firstC.time),
      el('button', { class: 'lock-noti', onclick: onOpen, 'aria-label': 'Benachrichtigung öffnen' },
        el('span', { class: 'noti-icon', style: 'background:' + lk.farbe }, lk.app[0]),
        el('span', { class: 'noti-text' },
          el('span', { class: 'noti-kopf' }, el('b', {}, lk.app), el('span', {}, 'jetzt')),
          el('span', { class: 'noti-titel' }, lk.title),
          el('span', { class: 'noti-body' }, vorschau))),
      el('div', { class: 'lock-hinweis' }, (chat.start && chat.start.theme === 'game') ? 'Klicke auf die Benachrichtigung' : 'Tippe auf die Benachrichtigung')
    );
  }

  function renderPlay() {
    stopPlay();
    const chat = S.chat;
    crumb.textContent = 'Chat-Puzzle · ' + chat.label;
    app.innerHTML = '';
    const { phone, feed } = phoneShell(chat, '', false);
    const screen = phone.querySelector('.screen');
    const uhr = phone.querySelector('.uhr');
    const firstC = chat.messages.find(m => m.t === 'c');
    uhr.textContent = firstC.time;

    const btnAll = el('button', { class: 'btn ghost small', disabled: true, onclick: () => showAll() }, '⏩ Alles sofort anzeigen');
    const btnPause = el('button', { class: 'btn ghost small', disabled: true }, '⏸ Pause');
    let pausiert = false, tippt = null;
    const btnGo = el('button', { class: 'btn', disabled: true, onclick: () => { S.mode = 'analyse'; renderAnalyse(); window.scrollTo({ top: 0 }); } }, 'Weiter zur Analyse →');
    const status = el('p', { class: 'muted small', style: 'margin:0' }, (chat.start && chat.start.theme === 'game') ? '🖥️ Neue Nachricht im Spiel. Klicke auf die Benachrichtigung.' : '📱 Dein Handy vibriert. Tippe auf die Benachrichtigung.');
    const reflexion = el('div', { class: 'card reflexion', hidden: true },
      el('div', { class: 'card-kopf', style: '--f:var(--lila)' }, el('span', { class: 'plakette' }, '⏸️'), el('h3', {}, 'Kurz innehalten')),
      el('p', {}, 'Bevor du den Chat analysierst – bleib noch einen Moment in deiner Rolle als ' + vorname(chat) + ':'),
      el('ul', {},
        el('li', {}, 'Wie hast du dich am Anfang gefühlt?'),
        el('li', {}, 'Wann hat sich zum ersten Mal etwas komisch angefühlt?'),
        el('li', {}, 'Wie fühlst du dich jetzt, am Ende?')),
      el('p', { class: 'muted small', style: 'margin:0' }, 'Du musst das nirgends aufschreiben. Denk einfach kurz darüber nach.'));

    app.append(el('div', { class: 'puzzle' },
      phone,
      el('div', { class: 'side' },
        rollenKarte(chat),
        reflexion,
        el('div', { class: 'card' }, status, el('div', { class: 'controls' }, btnPause, btnAll, btnGo))
      )
    ));

    let i = 0;
    const msgs = chat.messages;
    if (chat.start) setPlattform(phone, chat, chat.start.theme);
    let alleSofort = false;
    const zeige = (m, k) => {
      if (m.wechsel) {
        const warPc = phone.classList.contains('pc');
        setPlattform(phone, chat, m.wechsel);
        if (warPc && !phone.classList.contains('pc')) {
          // Gerätewechsel: vom Computer aufs Handy – der Spiel-Chat ist am Handy nicht zu sehen
          feed.querySelectorAll('.seg').forEach(n => { n.hidden = true; });
          phone.classList.remove('geraet-neu'); void phone.offsetWidth; phone.classList.add('geraet-neu');
        }
      }
      if (m.kopf) {   // z. B. neues Serverbild
        const av = phone.querySelector('.phone-head .av'), nm = phone.querySelector('.phone-head .nm');
        if (m.kopf.img) { av.textContent = ''; av.appendChild(el('img', { src: m.kopf.img, alt: '' })); }
        if (m.kopf.name) nm.textContent = m.kopf.name;
        av.classList.remove('neu'); void av.offsetWidth; av.classList.add('neu');
      }
      if (m.raum && chat.raeume) {   // Wechsel zwischen Einzelchat und Gruppe
        const r = chat.raeume[m.raum];
        const umschalten = () => {
          const av = phone.querySelector('.phone-head .av');
          av.textContent = ''; av.appendChild(r.img ? el('img', { src: r.img, alt: '' }) : document.createTextNode(initials(r.name)));
          phone.querySelector('.phone-head .nm').textContent = r.name;
          phone.querySelector('.pf').textContent = r.info;
          if (!alleSofort && animiert(m, k)) feed.querySelectorAll('.seg').forEach(sg => { sg.hidden = sg.dataset.raum !== m.raum; });
          seg(feed, chat, k).appendChild(msgNode(chat, m, k));
          feed.scrollTop = feed.scrollHeight;
        };
        if (alleSofort || !animiert(m, k)) { umschalten(); return; }
        const nz = msgs.slice(k + 1).find(x => x.time);
        let t = 0;
        if (m.vorschau) {   // Vorschau oben am Bildschirm
          screen.querySelectorAll('.noti-banner').forEach(n => n.remove());
          const ban = notiNode({ app: 'WhatsApp', farbe: '#25d366', title: m.vorschau.titel, time: nz ? nz.time : 'jetzt', text: m.vorschau.text }, 'noti-banner');
          screen.appendChild(ban);
          setTimeout(() => ban.classList.add('weg'), 1300);
          setTimeout(() => ban.remove(), 1800);
          t = 1400;
        }
        setTimeout(() => {   // zurück zur Chat-Übersicht, dann den richtigen Chat antippen
          const ov = chatUebersicht(chat, k, m, nz);
          screen.appendChild(ov);
          setTimeout(() => ov.querySelector('.ue-ziel').classList.add('tipp'), 1000);
          setTimeout(() => { ov.remove(); umschalten(); }, 1800);
        }, t);
        return;
      }
      if (m.t === 'noti') {   // andere App: nur als Vorschau oben am Bildschirm, nie im Chatverlauf
        if (alleSofort) return;
        screen.querySelectorAll('.noti-banner').forEach(n => n.remove());
        const ban = notiNode(m, 'noti-banner');
        screen.appendChild(ban);
        if (m.time) uhr.textContent = m.time;
        setTimeout(() => ban.classList.add('weg'), 2300);
        setTimeout(() => ban.remove(), 2800);
        return;
      }
      const nachricht = msgNode(chat, m, k);
      const reaktion = nachricht.querySelector('.reakt-reihe, .reakt');
      if (reaktion) reaktion.style.visibility = 'hidden';
      seg(feed, chat, k).appendChild(nachricht);
      if (reaktion) {
        // Erst die Nachricht zeichnen lassen, dann den Emoji-Abstand starten.
        requestAnimationFrame(() => requestAnimationFrame(() => {
          setTimeout(() => {
            if (!reaktion.isConnected) return;
            reaktion.style.visibility = '';
            if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
              reaktion.animate([
                { opacity: 0, scale: '0.8' },
                { opacity: 1, scale: '1' }
              ], { duration: 160, easing: 'ease-out' });
            }
          }, 550);
        }));
      }
      if (m.time) uhr.textContent = m.time;
      feed.scrollTop = feed.scrollHeight;
    };
    // Kurze Pausen und die Lesezeit etwas straffen. Die Zusatzzeit für Bilder bleibt konstant.
    const handy = matchMedia('(max-width: 700px), (max-width: 950px) and (pointer: coarse)').matches;
    const tempo = (chat.tempo ?? 0.82) * (handy ? 0.75 : 1);
    const lesezeit = m => tempo * Math.max(1600, (m.text || '').length * 55) + (m.img ? 2800 : m.snap ? 1200 : 0);
    const next = () => {
      if (i >= msgs.length) { done(); return; }
      const m = msgs[i];
      const idx = i++;
      if (m.t === 'c') {
        const typing = el('div', { class: 'm c typing' }, el('div', { class: 'b' }, el('span', { class: 'dots' }, el('span'), el('span'), el('span'))));
        seg(feed, chat, idx).appendChild(typing); feed.scrollTop = feed.scrollHeight; tippt = { typing, idx };
        const d = tempo * Math.min(handy ? 1900 : 2900, (handy ? 700 : 1050) + (m.text || '').length * 22);
        playTimer = setTimeout(() => { typing.remove(); tippt = null; zeige(m, idx); playTimer = setTimeout(next, lesezeit(m)); }, d);
      } else {
        zeige(m, idx);
        playTimer = setTimeout(next, m.raum && chat.raeume && animiert(m, idx) ? (m.vorschau ? 3500 : 2100) : m.t === 'date' ? 1600 * tempo : m.t === 'sys' ? 2200 * tempo : m.t === 'noti' ? 2700 : lesezeit(m));
      }
    };
    const showAll = () => {
      stopPlay(); feed.innerHTML = ''; alleSofort = true;
      screen.querySelectorAll('.noti-banner').forEach(n => n.remove());
      msgs.forEach((m, k) => zeige(m, k));
      done();
    };
    const done = () => {
      stopPlay(); btnGo.disabled = false; btnAll.disabled = true; btnPause.disabled = true;
      status.textContent = 'Der Chat ist zu Ende.';
      reflexion.hidden = false;
    };
    const oeffnen = () => {
      lock.classList.add('weg');
      setTimeout(() => lock.remove(), 450);
      btnAll.disabled = false; btnPause.disabled = false;
      status.textContent = 'Lies in Ruhe mit. Du kannst den Chat auch sofort ganz anzeigen.';
      playTimer = setTimeout(next, 600);
    };
    const lock = lockScreen(chat, oeffnen);
    btnPause.onclick = () => {
      if (pausiert) { pausiert = false; btnPause.textContent = '⏸ Pause'; status.textContent = 'Lies in Ruhe mit.'; next(); }
      else { pausiert = true; stopPlay(); if (tippt) { tippt.typing.remove(); i = tippt.idx; tippt = null; } btnPause.textContent = '▶ Weiter'; status.textContent = 'Pausiert.'; }
    };
    screen.appendChild(lock);
  }

  /* ---------- Analyse: Übung A (Karten) + B (Steckbrief) für lange Chats ---------- */
  const heu = m => [m.text, m.media, m.img].filter(Boolean).join(' ');
  const kartenIdx = chat => chat.karten.map(k => chat.messages.findIndex(m => m.t === 'c' && heu(m).includes(k)));
  const kurz = m => { const t = [m.media, m.text].filter(Boolean).join(' ') || 'Bild'; return t.length > 46 ? t.slice(0, 44) + '…' : t; };
  const akzeptiert = m => [m.kipp.reason].concat(m.kipp.alt || []);
  const kartenWahl = i => (S.karten[i] || []).filter(Boolean);
  const karteOk = (chat, i) => kartenWahl(i).some(r => akzeptiert(chat.messages[i]).includes(r));

  // Übung 3: mögliche Handlungen beim Ausstieg (ok = hilft, sonst Falle)
  const AUSSTIEG = [
    { t: 'Nicht mehr antworten', ok: true, fb: 'Gut. Allein reicht das aber oft nicht, wenn er schon Bilder oder Daten hat.' },
    { t: 'Blockieren und melden', ok: true, fb: 'Richtig. Melden hilft, dass der Account auch bei anderen gestoppt wird.' },
    { t: 'Screenshots machen', ok: true, fb: 'Richtig. Screenshots mit Datum und Namen sind Beweise.' },
    { t: 'Mit Eltern oder einer Vertrauensperson reden', ok: true, fb: 'Der wichtigste Schritt. Allein kommt man aus so etwas kaum heraus.' },
    { t: 'Rat auf Draht anrufen (147)', ok: true, fb: 'Richtig. Anonym, kostenlos und rund um die Uhr erreichbar.' },
    { t: 'Chat löschen, damit alles weg ist', ok: false, fb: 'Lieber nicht: Damit sind deine Beweise weg – beim Täter bleibt trotzdem alles gespeichert.' },
    { t: 'Machen, was verlangt wird – dann hört es auf', ok: false, fb: 'Leider nein: Wer nachgibt, bekommt fast immer neue Forderungen.' }
  ];

  function sbRichtig(chat, f, w) {
    if (!w) return false;
    if (w.extern) return (f.extern || []).includes(w.extern);
    const m = chat.messages[w.i];
    if (!m || (f.nurIch && m.t !== 'v') || (m.phase || 0) >= 4) return false;   // die Erpressung selbst zählt nicht als Quelle
    return (f.bei || []).some(b => heu(m).includes(b));
  }
  function sbQuelleText(chat, f) {
    const teile = [];
    (f.bei || []).forEach(b => { const m = chat.messages.find(m => (m.phase || 0) < 4 && heu(m).includes(b) && (!f.nurIch || m.t === 'v')); if (m) teile.push('„' + kurz(m) + '“'); });
    (f.extern || []).forEach(q => teile.push('🌐 ' + q));
    return teile.join(' oder ');
  }

  function renderUebung() {
    const chat = S.chat;
    crumb.textContent = 'Chat-Puzzle · ' + chat.label + ' · Analyse';
    const prevScroll = document.getElementById('feed')?.scrollTop;
    app.innerHTML = '';
    const { phone, feed } = phoneShell(chat, 'analyse');
    const kIdx = kartenIdx(chat);
    chat.messages.forEach((m, i) => {
      if (m.t === 'noti') return;
      const box = seg(feed, chat, i);
      const node = msgNode(chat, m, i);
      const kn = kIdx.indexOf(i);
      if (kn >= 0) { node.classList.add('karte-msg'); node.appendChild(el('span', { class: 'karte-nr', title: 'Karte ' + (kn + 1) }, String(kn + 1))); }
      const felder = Object.entries(S.sb).filter(([, w]) => w && w.i === i).map(([k]) => chat.steckbrief[k].feld);
      if (felder.length) node.appendChild(el('span', { class: 'sb-tag' }, '📋 ' + felder.join(', ')));
      if (S.aus.i === i) node.appendChild(el('span', { class: 'sb-tag aus-tag' }, '🚪 hier steige ich aus'));
      if (S.sel === i) node.classList.add('sel');
      if ((S.sbAktiv != null || S.ausAktiv) && ['c', 'v', 'o'].includes(m.t)) {
        node.classList.add('waehlbar');
        node.addEventListener('click', () => {
          if (S.ausAktiv) { S.aus.i = i; S.ausAktiv = false; }
          else { S.sb[S.sbAktiv] = { i }; S.sbAktiv = null; }
          S.sel = null; renderUebung();
        });
      }
      box.appendChild(node);
    });
    if (S.sbAktiv != null || S.ausAktiv) phone.classList.add('waehlen');
    app.append(el('div', { class: 'puzzle' }, phone, el('div', { class: 'side' }, kartenCard(kIdx), steckbriefCard(), ausstiegCard(), spickCard(), uebungUebersicht())));
    const f = document.getElementById('feed');
    if (prevScroll != null) { f.style.scrollBehavior = 'auto'; f.scrollTop = prevScroll; f.style.scrollBehavior = ''; }
  }

  function kartenCard(kIdx) {
    const chat = S.chat;
    const card = el('div', { class: 'card karten' }, kopf('var(--gelb)', '1', 'Tricks erkennen'));
    card.append(el('p', { class: 'small' }, 'Jede dieser Nachrichten ist ein Kipppunkt. Welcher Trick steckt darin? Oft sind es zwei auf einmal – dann kannst du eine zweite Art dazunehmen. Mit „im Chat ↗“ siehst du, was davor und danach passiert.'));
    kIdx.forEach((i, n) => {
      const m = chat.messages[i];
      const w = S.karten[i] || ['', ''];
      const setze = (k, v) => { const neu = [w[0] || '', w[1] || '']; neu[k] = v; if (!neu[0]) { neu[0] = neu[1]; neu[1] = ''; } if (neu[0] === neu[1]) neu[1] = ''; S.karten[i] = neu; renderAnalyse(); };
      const auswahl = (k, leer) => el('select', { class: 'reason', 'aria-label': (k ? 'Zweite Art' : 'Art') + ' des Kipppunkts ' + (n + 1), onchange: e => setze(k, e.target.value) },
        el('option', { value: '' }, leer),
        REASONS.filter(r => !k || r !== w[0]).map(r => el('option', { value: r, selected: w[k] === r }, REASON_INFO[r].icon + ' ' + r)));
      card.append(el('div', { class: 'karte' + (w[0] ? ' fertig' : '') },
        el('div', { class: 'karte-kopf' }, el('span', { class: 'karte-nr' }, String(n + 1)),
          el('button', { class: 'linkbtn', onclick: () => jumpTo(i) }, 'im Chat ↗')),
        el('div', { class: 'quote' }, m.media ? '[' + m.media + '] ' : '', m.text || ''),
        auswahl(0, '– Art wählen –'),
        w[0] ? auswahl(1, '+ zweite Art (wenn es passt)') : null));
    });
    return card;
  }

  function steckbriefCard() {
    const chat = S.chat;
    const card = el('div', { class: 'card steckbrief' }, kopf('var(--lachs)', '2', (chat.sbText && chat.sbText.titel) || 'Steckbrief: Was weiß ' + chat.contact + ' über dich?'));
    card.append(el('p', { class: 'small' }, (chat.sbText && chat.sbText.intro) || 'Woher hat er das? Tippe auf „💬 im Chat“ und dann auf die Nachricht, aus der er es erfahren hat. Steht es nirgends im Chat, wähle eine Quelle von außerhalb.'));
    chat.steckbrief.forEach((f, k) => {
      const w = S.sb[k], aktiv = S.sbAktiv === k;
      const stand = w ? (w.extern ? '🌐 ' + w.extern : '💬 „' + kurz(chat.messages[w.i]) + '“') : el('span', { class: 'muted' }, 'noch offen');
      card.append(el('div', { class: 'sb-row' + (aktiv ? ' aktiv' : '') + (w ? ' fertig' : '') },
        el('div', { class: 'sb-feld' }, el('strong', {}, f.feld), el('div', { class: 'small sb-stand' }, stand)),
        el('div', { class: 'chips' },
          el('button', { class: 'chip' + (aktiv ? ' on' : ''), onclick: () => { S.sbAktiv = aktiv ? null : k; S.ausAktiv = false; renderAnalyse(); } }, aktiv ? '👆 jetzt im Chat tippen' : '💬 im Chat'),
          (chat.quellen || []).map(q => el('button', { class: 'chip' + (w && w.extern === q ? ' on' : ''), onclick: () => { S.sb[k] = { extern: q }; S.sbAktiv = null; renderAnalyse(); } }, '🌐 ' + q)))));
    });
    return card;
  }

  function ausstiegCard() {
    const chat = S.chat, a = S.aus;
    const card = el('div', { class: 'card ausstieg' }, kopf('var(--gruen)', '3', 'Dein Ausstieg'));
    card.append(el('p', { class: 'small' }, el('strong', {}, 'Ab welcher Nachricht wärst du ausgestiegen?'), ' Es gibt kein Richtig oder Falsch – entscheide so, wie du es in echt machen würdest.'));
    card.append(el('div', { class: 'sb-row' + (S.ausAktiv ? ' aktiv' : '') + (a.i != null ? ' fertig' : ''), style: 'border-top:0;margin-top:0;padding-top:0' },
      el('div', { class: 'small sb-stand' }, a.i != null ? '🚪 „' + kurz(chat.messages[a.i]) + '“' : el('span', { class: 'muted' }, 'noch offen')),
      el('div', { class: 'chips' }, el('button', { class: 'chip' + (S.ausAktiv ? ' on' : ''), onclick: () => { S.ausAktiv = !S.ausAktiv; S.sbAktiv = null; renderAnalyse(); } },
        S.ausAktiv ? '👆 jetzt im Chat tippen' : (a.i != null ? '💬 andere Nachricht wählen' : '💬 im Chat wählen')))));
    card.append(el('p', { class: 'small', style: 'margin:10px 0 4px' }, el('strong', {}, 'Und was hättest du dann getan?'), ' (mehrere möglich)'));
    card.append(el('div', { class: 'chips aus-taten' }, AUSSTIEG.map((x, k) => {
      const on = a.taten.includes(k);
      return el('button', { class: 'chip' + (on ? ' on' : ''), style: '--pc:var(--gruen)', 'aria-pressed': on ? 'true' : 'false',
        onclick: () => { a.taten = on ? a.taten.filter(t => t !== k) : a.taten.concat(k); renderAnalyse(); } }, x.t);
    })));
    return card;
  }

  function uebungUebersicht() {
    const chat = S.chat;
    const nK = Object.values(S.karten).filter(w => w && w[0]).length, nS = Object.values(S.sb).filter(Boolean).length;
    return el('div', { class: 'card' },
      kopf('var(--petrol)', '4', 'Übersicht'),
      el('div', { class: 'phase-legend' }, PHASES.map(ph => el('div', { class: 'row' },
        el('span', { class: 'dot', style: 'background:' + ph.color }),
        el('div', {}, el('strong', {}, ph.n + ' ' + ph.name), el('div', { class: 'muted small' }, ph.desc))))),
      el('p', { style: 'margin-top:12px' }, '🃏 Karten: ', el('strong', {}, nK + '/' + chat.karten.length), ' · 📋 Steckbrief: ', el('strong', {}, nS + '/' + chat.steckbrief.length), ' · 🚪 Ausstieg: ', el('strong', {}, S.aus.i != null ? '✔' : 'offen')),
      el('div', { class: 'controls' },
        el('button', { class: 'btn', onclick: submit }, 'Auswerten'),
        el('button', { class: 'btn ghost small', onclick: () => { if (confirm('Alles zurücksetzen?')) { S.karten = {}; S.sb = {}; S.sbAktiv = null; S.aus = { i: null, taten: [] }; S.ausAktiv = false; renderAnalyse(); } } }, 'Zurücksetzen')));
  }

  /* ---------- Analyse ---------- */
  function renderAnalyse() {
    const chat = S.chat;
    if (chat.karten) { renderUebung(); return; }
    crumb.textContent = 'Chat-Puzzle · ' + chat.label + ' · Analyse';
    const prevScroll = document.getElementById('feed')?.scrollTop;
    app.innerHTML = '';
    const { phone, feed } = phoneShell(chat, 'analyse');

    chat.messages.forEach((m, i) => {
      if (m.t === 'noti') return;   // Benachrichtigungen gehören nicht in den Chatverlauf
      const box = seg(feed, chat, i);
      // Phasen-Startlinie (eigene Markierung)
      if (m.t === 'c') {
        for (const p of [2, 3, 4, 5]) {
          if (S.starts[p] === i) {
            const ph = phaseByN(p);
            box.appendChild(el('div', { class: 'phase-start mine', style: 'color:' + ph.color },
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
      box.appendChild(node);
    });

    app.append(el('div', { class: 'puzzle' }, phone, el('div', { class: 'side' }, judgeCard(), editorCard(), spickCard(), overviewCard())));
    const f = document.getElementById('feed');
    if (prevScroll != null) { f.style.scrollBehavior = 'auto'; f.scrollTop = prevScroll; f.style.scrollBehavior = ''; }
  }

  function judgeCard() {
    const opt = (val, label) => el('label', {},
      el('input', { type: 'radio', name: 'judge', value: val, checked: S.judge === val, onchange: () => { S.judge = val; renderAnalyse(); } }),
      label);
    return el('div', { class: 'card judge' },
      kopf('var(--gelb)', '1', 'Deine Einschätzung'),
      opt('harmful', '⚠️ Das ist eine Manipulation'),
      opt('harmless', '✅ Das ist ein unbedenklicher Chat')
    );
  }

  function editorCard() {
    const chat = S.chat;
    const card = el('div', { class: 'card editor' }, kopf('var(--blau)', '2', 'Nachricht bearbeiten'));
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
        class: 'chip' + (on ? ' on' : ''), style: '--pc:' + ph.color,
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
      card.append(el('div', { class: 'small', style: 'margin-top:10px' }, el('strong', {}, 'Warum kippt der Chat hier?')));
      card.append(el('div', { class: 'gruende' }, REASONS.map(r => el('button', {
        class: 'grund' + (S.kipps[i] === r ? ' on' : ''), title: REASON_INFO[r].was,
        onclick: () => { S.kipps[i] = S.kipps[i] === r ? '' : r; renderAnalyse(); }
      }, el('span', { class: 'gi' }, REASON_INFO[r].icon), r))));
      const g = S.kipps[i];
      if (g) {
        const info = REASON_INFO[g];
        card.append(el('div', { class: 'grund-info' },
          el('strong', {}, info.icon + ' ' + g), el('p', {}, info.was),
          el('p', { class: 'small' }, el('b', {}, 'Typisch: '), info.saetze.join(' · ')),
          el('p', { class: 'small frage' }, '❓ ' + info.frage)));
      } else {
        card.append(el('p', { class: 'muted small' }, 'Tipp: Fahre mit der Maus über einen Grund oder öffne unten den Spickzettel.'));
      }
    } else {
      card.append(el('div', { class: 'pruef' },
        el('strong', {}, '🔍 Prüf diese Nachricht:'),
        el('ul', {},
          el('li', {}, 'Will die Person, dass ich etwas ', el('b', {}, 'tue, schicke oder verschweige'), '?'),
          el('li', {}, 'Geht die Bitte ', el('b', {}, 'einen Schritt weiter'), ' als bisher?'),
          el('li', {}, 'Werden ', el('b', {}, 'meine Leute schlechtgemacht'), ' oder ', el('b', {}, 'fühle ich mich schuldig'), '?')),
        el('p', { class: 'small muted' }, 'Mindestens einmal „ja“? Dann ist es wahrscheinlich ein Kipppunkt.')));
    }
    return card;
  }

  /* Spickzettel + gestufte Tipps */
  function spickCard() {
    const chat = S.chat;
    const card = el('div', { class: 'card spick' }, kopf('var(--lila)', '💡', 'Spickzettel: Kipppunkte'));
    card.append(el('p', { class: 'small' }, 'Ein ', el('b', {}, 'Kipppunkt'), ' ist die Nachricht, ab der der Chat in eine gefährliche Richtung kippt: Die Person bindet dich an sich oder verlangt etwas von dir, das du sonst nicht tun würdest. Meist ist es eine einzelne Nachricht des Kontakts – nicht deine Antwort.'));
    const liste = el('details', { class: 'spick-liste', open: S.spickOffen || null, ontoggle: e => { S.spickOffen = e.target.open; } },
      el('summary', {}, 'Die ' + REASONS.length + ' Arten von Kipppunkten'),
      REASONS.map(r => el('div', { class: 'sp' },
        el('span', { class: 'gi' }, REASON_INFO[r].icon),
        el('div', {}, el('strong', {}, r), el('div', { class: 'small' }, REASON_INFO[r].was),
          el('div', { class: 'small muted' }, REASON_INFO[r].saetze.join(' · '))))));
    card.append(liste);
    if (chat.karten) return card;

    // gestufte Tipps
    const kippIdx = chat.messages.map((m, i) => m.kipp ? i : -1).filter(i => i >= 0);
    const stufe = S.tipp || 0;
    const tipps = el('div', { class: 'tipps' });
    if (stufe >= 1) tipps.append(el('p', {}, chat.harmful
      ? '1️⃣ In diesem Chat gibt es ' + kippIdx.length + ' Kipppunkte. Du hast ' + Object.keys(S.kipps).length + ' markiert.'
      : '1️⃣ Schau genau: Verlangt die Person überhaupt etwas von dir? Gibt es Druck, Geheimnisse oder Drohungen?'));
    if (stufe >= 2 && chat.harmful) {
      const offen = kippIdx.find(i => !(i in S.kipps));
      if (offen == null) tipps.append(el('p', {}, '2️⃣ Du hast alle Kipppunkte gefunden. Prüfe jetzt die Gründe!'));
      else {
        let tag = '';
        for (let k = offen; k >= 0; k--) if (chat.messages[k].t === 'date') { tag = chat.messages[k].text; break; }
        const g = chat.messages[offen].kipp.reason;
        tipps.append(el('p', {}, '2️⃣ Lies dir den Abschnitt ', el('b', {}, tag || 'am Anfang'), ' noch einmal genau durch. Achte auf: ',
          el('b', {}, REASON_INFO[g].icon + ' ' + g), '.'));
      }
    }
    card.append(tipps);
    const max = chat.harmful ? 2 : 1;
    if (stufe < max) card.append(el('button', { class: 'btn ghost small', onclick: () => { S.tipp = stufe + 1; renderAnalyse(); } },
      stufe === 0 ? '💡 Tipp anzeigen' : '💡 Noch ein Tipp'));
    else if (chat.harmful) card.append(el('button', { class: 'btn ghost small', onclick: () => { renderAnalyse(); } }, '🔄 Tipp aktualisieren'));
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
      kopf('var(--petrol)', '3', 'Übersicht'),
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
    if (S.chat.karten) {
      const offen = S.chat.karten.length - Object.values(S.karten).filter(w => w && w[0]).length + S.chat.steckbrief.length - Object.values(S.sb).filter(Boolean).length + (S.aus.i == null ? 1 : 0);
      if (!confirm((offen ? 'Es sind noch ' + offen + ' Felder offen. ' : '') + 'Fertig? Nach dem Auswerten siehst du die Lösung.')) return;
      S.mode = 'result'; S.sbAktiv = null; S.ausAktiv = false; renderResult(); window.scrollTo({ top: 0 });
      if (S.chat.lorebook) setTimeout(() => playLorebook(S.chat), 500);
      return;
    }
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
      if (m.t === 'noti') return;   // Benachrichtigungen gehören nicht in den Chatverlauf
      const box = seg(feed, chat, i);
      if (m.t === 'c' && chat.harmful) {
        for (const p of [2, 3, 4, 5]) {
          const ph = phaseByN(p);
          if (S.solStarts[p] === i) {
            box.appendChild(el('div', { class: 'phase-start sol', style: 'color:' + ph.color },
              el('span', { class: 'tag', style: 'background:' + ph.color }, 'Lösung · Phase ' + p + ': ' + ph.name)));
          }
          if (!sol && S.starts[p] === i && S.solStarts[p] !== i) {
            box.appendChild(el('div', { class: 'phase-start mine', style: 'color:#868e96' },
              el('span', { class: 'tag', style: 'background:#868e96' }, 'deine Markierung · Phase ' + p)));
          }
        }
      }
      const node = msgNode(chat, m, i);
      if (m.t === 'c' && chat.harmful) { node.dataset.phasecolor = '1'; node.style.setProperty('--pc', phaseByN(m.phase).color); }
      if (m.t === 'c' && !sol && (i in S.kipps)) node.appendChild(el('span', { class: 'flag' }, '🚩'));
      if (chat.karten && !sol && S.aus.i === i) node.appendChild(el('span', { class: 'sb-tag aus-tag' }, '🚪 hier wärst du ausgestiegen'));
      box.appendChild(node);

      // Erklärungen
      const kn = chat.karten ? kartenIdx(chat).indexOf(i) : -1;
      if (kn >= 0) node.appendChild(el('span', { class: 'karte-nr' }, String(kn + 1)));
      if (m.kipp && chat.karten) {
        const wahl = kartenWahl(i), ok = karteOk(chat, i), acc = akzeptiert(m);
        const auch = m.kipp.alt ? ' (auch richtig: ' + m.kipp.alt.join(', ') + ')' : '';
        const head = kn < 0 || sol ? '🚩 Kipppunkt · ' + m.kipp.reason + auch
          : ok ? '✅ Karte ' + (kn + 1) + ' richtig · ' + m.kipp.reason + auch
          : '❌ Karte ' + (kn + 1) + (wahl.length ? ' · deine Wahl: ' + wahl.join(' + ') : ' · nicht zugeordnet') + ' · richtig: ' + acc.join(' oder ');
        box.appendChild(el('div', { class: 'explain ' + (kn < 0 || sol || ok ? 'kipp-found' : 'kipp-missed') }, el('b', {}, head), m.kipp.why));
      } else if (m.kipp) {
        let cls = 'kipp-missed', head = '🚩 Kipppunkt · ' + m.kipp.reason;
        if (sol) cls = 'kipp-found';
        else if (i in S.kipps) {
          cls = 'kipp-found';
          head = '✅ Gefunden · ' + m.kipp.reason + (S.kipps[i] === m.kipp.reason ? ' (Grund richtig)' : S.kipps[i] ? ' (dein Grund: ' + S.kipps[i] + ')' : '');
        } else head = '⭕ Übersehen · ' + m.kipp.reason;
        box.appendChild(el('div', { class: 'explain ' + cls }, el('b', {}, head), m.kipp.why));
      } else if (!sol && (i in S.kipps)) {
        box.appendChild(el('div', { class: 'explain kipp-extra' },
          el('b', {}, chat.harmful ? '➕ Hier war kein Kipppunkt geplant' : '➕ Hier war nichts Bedrohliches'),
          m.note || (chat.harmful ? 'Gut, dass du aufmerksam bist – aber diese Nachricht ist noch nicht der entscheidende Moment.' : 'Diese Nachricht ist unbedenklich.')));
      } else if (m.note) {
        box.appendChild(el('div', { class: 'explain note' }, el('b', {}, '💡 Hintergrund'), m.note));
      }
    });

    const side = el('div', { class: 'side' });
    if (!sol) side.append(scoreCard(evaluate()));
    if (chat.lorebook) side.append(el('div', { class: 'card' }, kopf('var(--lila)', '📖', 'Was mit den Daten passiert'),
      el('p', { class: 'small' }, 'Alles aus dem Steckbrief landet in einem „Lorebook“ – und bleibt nicht bei einer Person.'),
      el('button', { class: 'btn', onclick: () => playLorebook(chat) }, '▶ Animation abspielen')));
    if (chat.karten) side.append(el('div', { class: 'card' }, kopf('var(--gelb)', '🧩', 'Für eure Dreiergruppe'),
      el('p', { class: 'small' }, 'Setzt euch mit je einer Person aus Chat 1, 2 und 3 zusammen:'),
      el('ol', { class: 'small' },
        el('li', {}, 'Erzählt euch in 1 Minute, was in eurem Chat passiert ist.'),
        el('li', {}, 'Welche Tricks kamen in allen drei Chats vor – obwohl es ganz andere Apps und Geschichten waren?'),
        el('li', {}, 'Was wusste der Täter jeweils über die Person – und woher?'),
        el('li', {}, 'Wo wärt ihr ausgestiegen? Seid ihr euch einig?'))));
    side.append(el('div', { class: 'card' },
      kopf(chat.harmful ? 'var(--lachs)' : 'var(--gruen)', chat.harmful ? '🔎' : '✅', chat.harmful ? 'Was hier passiert ist' : 'Dieser Chat war unbedenklich'),
      el('p', {}, chat.summary),
      chat.harmlessSigns ? el('ul', {}, chat.harmlessSigns.map(s => el('li', {}, s))) : null,
      el('p', {}, el('strong', {}, chat.harmful ? 'Was geholfen hätte: ' : 'Woran man es erkennt: '), chat.help)
    ));
    if (chat.harmful) {
      side.append(el('div', { class: 'card' }, kopf('var(--blau)', '🧩', 'Die fünf Phasen'),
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
    if (chat.karten) return uebungErgebnis();
    const card = el('div', { class: 'card' }, kopf('var(--gelb)', '🏆', 'Dein Ergebnis'));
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

  function uebungErgebnis() {
    const chat = S.chat;
    const kIdx = kartenIdx(chat);
    const kOk = kIdx.filter(i => karteOk(chat, i)).length;
    const sOk = chat.steckbrief.filter((f, k) => sbRichtig(chat, f, S.sb[k])).length;
    const card = el('div', { class: 'card' }, kopf('var(--gelb)', '🏆', 'Dein Ergebnis'));
    card.append(el('div', { class: 'score' },
      el('div', { class: 'box' }, el('div', { class: 'v' }, kOk + '/' + kIdx.length), el('div', { class: 'l' }, 'Tricks richtig erkannt')),
      el('div', { class: 'box' }, el('div', { class: 'v' }, sOk + '/' + chat.steckbrief.length), el('div', { class: 'l' }, 'Quellen im Steckbrief richtig'))));
    card.append(el('p', { class: 'muted small', style: 'margin-top:6px' }, 'Die Erklärungen zu den Karten findest du im Chat bei den Nummern.'));
    card.append(el('h4', { style: 'margin:14px 0 6px' }, (chat.sbText && chat.sbText.ergebnis) || '📋 Steckbrief – woher er es weiß'));
    chat.steckbrief.forEach((f, k) => {
      const w = S.sb[k], ok = sbRichtig(chat, f, w);
      card.append(el('div', { class: 'sb-ergebnis ' + (ok ? 'ok' : 'falsch') },
        el('strong', {}, (ok ? '✅ ' : w ? '❌ ' : '– ') + f.feld),
        el('div', { class: 'small' }, el('b', {}, 'Quelle: '), sbQuelleText(chat, f)),
        el('div', { class: 'small muted' }, f.wie)));
    });
    const sl = (chat.sbText && chat.sbText.schluss) || ['„Hast du mir doch alles selbst erzählt.“', ' – fast alles davon kam nebenbei, in Gesprächen, die sich nach Freundschaft angefühlt haben.'];
    card.append(el('p', { class: 'small', style: 'margin-top:10px' }, el('strong', {}, sl[0]), sl[1]));

    // Übung 3: Ausstieg
    card.append(el('h4', { style: 'margin:16px 0 6px' }, '🚪 Dein Ausstieg'));
    const a = S.aus;
    const erster = chat.messages.findIndex(m => m.kipp);
    const drohung = chat.messages.findIndex(m => (m.phase || 0) >= 4);
    const zitat = i => '„' + kurz(chat.messages[i]) + '“';
    if (a.i == null) card.append(el('p', { class: 'small muted' }, 'Du hast keine Nachricht gewählt. Der erste Kipppunkt war ' + zitat(erster) + '.'));
    else {
      const vorher = chat.messages.filter((m, k) => m.kipp && k <= a.i).length;
      let txt;
      if (a.i < erster) txt = '🌱 Du wärst schon vor dem ersten Kipppunkt ausgestiegen – sehr vorsichtig. Im echten Leben merkt man es oft erst später.';
      else if (drohung < 0 || a.i < drohung) txt = '✅ Du wärst ausgestiegen, bevor es zur Erpressung kam. Bis dahin gab es schon ' + vorher + ' Kipppunkt' + (vorher === 1 ? '' : 'e') + '. Der erste war ' + zitat(erster) + '.';
      else txt = '⚠️ Da war die Drohung schon da. Jetzt reicht Aussteigen allein nicht mehr – jetzt braucht es Hilfe von Erwachsenen. Der erste Kipppunkt kam schon viel früher: ' + zitat(erster) + '.';
      card.append(el('p', { class: 'small' }, txt));
    }
    if (a.taten.length) a.taten.slice().sort((x, y) => x - y).forEach(k => card.append(el('div', { class: 'sb-ergebnis ' + (AUSSTIEG[k].ok ? 'ok' : 'falsch') },
      el('strong', {}, (AUSSTIEG[k].ok ? '✅ ' : '⚠️ ') + AUSSTIEG[k].t), el('div', { class: 'small muted' }, AUSSTIEG[k].fb))));
    else card.append(el('p', { class: 'small muted' }, 'Du hast keine Handlung gewählt.'));
    if (!a.taten.includes(3)) card.append(el('p', { class: 'small' }, el('strong', {}, '💡 Das Wichtigste: '), 'mit Eltern oder einer anderen erwachsenen Vertrauensperson reden. Du bist nicht schuld.'));
    return card;
  }

  /* ---------- Lorebook-Animation: was mit den gesammelten Daten passiert ---------- */
  function playLorebook(chat) {
    const lb = chat.lorebook;
    if (!lb || document.querySelector('.lb-overlay')) return;
    const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    let lebt = true;
    const warte = ms => new Promise(r => setTimeout(r, reduce ? Math.min(ms, 200) : ms));
    const vorher = document.activeElement;
    const buehne = el('div', { class: 'lb-buehne' });
    const text = el('p', { class: 'lb-text', 'aria-live': 'polite' });
    const zu = () => { lebt = false; ov.remove(); document.removeEventListener('keydown', esc); if (vorher && vorher.focus) vorher.focus(); };
    const esc = e => { if (e.key === 'Escape') zu(); };
    const btnZu = el('button', { class: 'btn ghost small lb-zu', onclick: zu }, '✕ Schließen');
    const ov = el('div', { class: 'lb-overlay', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Animation: Was mit den Daten passiert' }, btnZu, buehne, text);
    document.body.appendChild(ov);
    document.addEventListener('keydown', esc);
    btnZu.focus();

    async function fliege(von, nach, inhalt, cls, dauer) {
      if (reduce || !lebt) return;
      const a = von.getBoundingClientRect(), b = nach.getBoundingClientRect();
      const f = el('div', { class: cls }, inhalt);
      ov.appendChild(f);
      const x0 = a.left + a.width / 2 - f.offsetWidth / 2, y0 = a.top + a.height / 2 - f.offsetHeight / 2;
      const x1 = b.left + Math.min(b.width / 2, 40) - Math.min(f.offsetWidth / 2, 40), y1 = b.top + b.height / 2 - f.offsetHeight / 2;
      const an = f.animate([{ transform: 'translate(' + x0 + 'px,' + y0 + 'px) scale(1)' }, { transform: 'translate(' + x1 + 'px,' + y1 + 'px) scale(.9)', opacity: .9 }],
        { duration: dauer, easing: 'cubic-bezier(.5,0,.3,1)', fill: 'forwards' });
      try { await an.finished; } catch (e) { /* abgebrochen */ }
      f.remove();
    }

    // Quelle jedes Steckbrief-Felds: Nachricht im Chat oder Quelle von außerhalb
    const felder = chat.steckbrief.map(f => {
      const m = (f.bei || []).length ? chat.messages.findIndex(m => (m.phase || 0) < 4 && (f.bei || []).some(b => heu(m).includes(b)) && (!f.nurIch || m.t === 'v')) : -1;
      return { f, i: m >= 0 ? m : null, extern: m >= 0 ? null : (f.extern || [])[0] };
    });

    async function akt1() {
      buehne.innerHTML = ''; text.textContent = '';
      const quellen = el('div', { class: 'lb-quellen' }, el('h4', {}, '💬 Aus dem Chat'));
      const idx = [...new Set(felder.filter(x => x.i != null).map(x => x.i))].sort((a, b) => a - b);
      const bubble = {};
      // Ausschnitt rund um die Stelle, aus der die Info stammt
      const ausschnitt = (m, bei) => {
        const t = [m.media, m.text].filter(Boolean).join(' '), L = 54;
        if (m.img && !m.text) return m.media + ' · ' + (felder.find(x => x.i === chat.messages.indexOf(m)) || { f: {} }).f.wert;
        const b = (bei || []).find(b => t.includes(b));
        if (t.length <= L || !b) return t.length <= L ? t : kurz(m);
        let e = Math.min(t.length, Math.max(0, t.indexOf(b) - 14) + L), a = Math.max(0, e - L);
        return (a > 0 ? '…' : '') + t.slice(a, e).trim() + (e < t.length ? '…' : '');
      };
      idx.forEach(i => { const m = chat.messages[i]; const x = felder.find(x => x.i === i); bubble[i] = el('div', { class: 'lb-bubble ' + (m.t === 'v' ? 'v' : 'c') }, ausschnitt(m, x.f.bei)); quellen.append(bubble[i]); });
      const ext = [...new Set(felder.filter(x => x.extern).map(x => x.extern))];
      const chip = {};
      if (ext.length) { quellen.append(el('h4', { style: 'margin-top:16px' }, '🌐 Von außerhalb des Chats')); ext.forEach(q => { chip[q] = el('span', { class: 'lb-extern' }, q); quellen.append(chip[q]); }); }
      const eintraege = felder.map(x => el('div', { class: 'lb-eintrag' }, el('b', {}, x.f.feld), el('span', {}, x.f.wert || '✔')));
      const buch = el('div', { class: 'lb-buch' }, el('h3', {}, '📖 ' + lb.titel), lb.intro ? el('p', { class: 'small', style: 'margin:0 0 8px' }, lb.intro) : null, eintraege);
      buehne.append(el('div', { class: 'lb-zwei' }, quellen, buch));
      text.textContent = 'Jede Info aus dem Chat landet im Lorebook …';
      await warte(900);
      for (let k = 0; k < felder.length && lebt; k++) {
        const x = felder[k], src = x.i != null ? bubble[x.i] : chip[x.extern];
        if (x.extern && k === felder.findIndex(y => y.extern)) text.textContent = '… dazu kommt, was man auch ohne Chat herausfinden kann.';
        src.classList.add('lb-glow');
        src.scrollIntoView({ block: 'nearest' });
        await warte(380);
        eintraege[k].scrollIntoView({ block: 'nearest' });
        await fliege(src, eintraege[k], x.f.wert || x.f.feld, 'lb-flug', 650);
        if (!lebt) return;
        eintraege[k].classList.add('da');
        src.classList.remove('lb-glow'); src.classList.add('lb-used');
        await warte(250);
      }
      await warte(1300);
    }

    async function akt2() {
      buehne.innerHTML = '';
      text.textContent = 'Dann wird das Lorebook geteilt.';
      const avatare = Array.from({ length: 24 }, () => el('span', { class: 'lb-av' }, '👤'));
      const zaehler = el('span', { class: 'lb-zaehler' }, '0');
      const datei = el('div', { class: 'lb-datei' }, el('span', { style: 'font-size:1.6rem' }, '📖'), el('div', {}, lb.datei || 'lorebook.pdf', el('div', { class: 'small', style: 'font-weight:400' }, chat.steckbrief.length + ' Einträge · Fotos · Chatverläufe')));
      const verlauf = el('div', { class: 'lb-verlauf' });
      const gruppe = el('div', { class: 'lb-gruppe' },
        el('div', { class: 'lb-gkopf' }, el('span', {}, '🔒 private Gruppe · 1.284 Mitglieder'), el('span', { class: 'small' }, '↪ weitergeleitet: ', zaehler)),
        el('div', { class: 'lb-avatare' }, avatare),
        el('div', { class: 'lb-msg' }, el('div', { class: 'wer' }, chat.contact), datei),
        verlauf);
      buehne.append(gruppe);
      await warte(900);
      const stufen = [1, 3, 8, 21, 54, 133, 312];
      const namen = ['acc_7731', 'n0_name', 'xx_4040', 'ghost.22', 'user_9', 'k1ng_lnz'];
      const kommentare = lb.kommentare || [];
      for (let k = 0; k < stufen.length && lebt; k++) {
        zaehler.textContent = String(stufen[k]);
        const ziele = avatare.filter(a => !a.classList.contains('hat'));
        const neu = ziele.sort(() => Math.random() - .5).slice(0, Math.min(ziele.length, k + 2));
        await Promise.all(neu.map((a, n) => warte(n * 90).then(() => fliege(datei, a, '📄', 'lb-flug klein', 600)).then(() => a.classList.add('hat'))));
        if (!lebt) return;
        if (kommentare[k]) verlauf.append(el('div', { class: 'lb-msg' }, el('div', { class: 'wer' }, namen[k % namen.length]), kommentare[k]));
        if (k === 3) text.textContent = 'Jede Kopie kann weitergeschickt, ergänzt und wieder gegen die Person verwendet werden.';
        await warte(650);
      }
      await warte(1500);
    }

    function akt3() {
      buehne.innerHTML = ''; text.textContent = '';
      buehne.append(el('div', { class: 'lb-ende' },
        el('p', { class: 'gross' }, 'Gelöscht wird hier nichts.'),
        el('p', {}, 'Auch wenn der Chat längst gelöscht ist: Kopien liegen bei Leuten, die man nie gesehen hat.'),
        el('p', { class: 'small' }, 'Darum: so wenig wie möglich von sich preisgeben – und sofort Hilfe holen, wenn jemand droht. Das Problem bist nicht du, sondern der Täter.'),
        el('div', { class: 'controls', style: 'justify-content:center' },
          el('button', { class: 'btn', onclick: () => { lebt = true; los(); } }, '↻ Nochmal'),
          el('button', { class: 'btn secondary', onclick: zu }, 'Weiter zur Auswertung'))));
    }

    async function los() {
      await akt1(); if (!lebt) return;
      await akt2(); if (!lebt) return;
      akt3();
    }
    los();
  }

  /* ---------- Start ---------- */
  const pre = params.get('chat');
  if (pre && CHATS.some(c => c.id === pre)) start(pre); else renderChoose();
})();
