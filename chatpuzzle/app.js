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
      for (const p of [1, 2, 3, 4, 5]) {
        const i = chat.messages.findIndex(m => m.t === 'c' && m.phase === p);
        solStarts[p] = i >= 0 ? i : null;
      }
    }
    return {
      chat, cIdx, solStarts,
      mode: 'play',
      starts: { 1: null, 2: null, 3: null, 4: null, 5: null },   // deine Phasen-Grenzen: Phase -> Nachrichtenindex
      aktiv: 1,                  // welche Phase du gerade setzt
      meldung: null,
      tipps: {},                 // Hilfestellung je Phase: 1 = Tag, 2 = engerer Bereich
      zr: { k: -1, st: {}, offen: {} },      // Zurückspulen: aktuelle Stelle (-1 = noch keine), Fortschritt je Stelle, schon aufgedeckt
      zu: {}                     // zugeklappte Abschnitte
    };
  }
  const cPos = i => S.cIdx.indexOf(i);

  function myPhaseOf(i) {
    let ph = 1;
    for (const p of [1, 2, 3, 4, 5]) {
      const s = S.starts[p];
      if (s != null && cPos(s) <= cPos(i) && p > ph) ph = p;
    }
    return ph;
  }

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
          ? el('p', { class: 'muted', style: 'margin:0' }, 'Wähle einen Chat, um die Lösung mit allen Phasen, Tricks und Erklärungen zu sehen (z. B. für den Beamer).')
          : el('div', {},
              el('p', {}, 'Du bekommst gleich einen Chatverlauf zu sehen. ', el('strong', {}, 'Lies ihn genau.'), ' Danach:'),
              el('ol', {},
                el('li', {}, 'Analyse des Chats'),
                el('li', {}, 'Das Lorebook'),
                el('li', {}, 'Der Weg hinaus')
              ),
              el('p', { class: 'muted small', style: 'margin:0' }, 'Alle Personen und Chats sind frei erfunden. Sämtliche Grafiken wurden mit KI erstellt.')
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
    window.scrollTo({ top: 0 });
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
    if (m.t === 'date') return el('div', { class: 'date', 'data-i': i }, el('span', {}, m.text));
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
    if (m.t === 'sys' && m.post) {   // eigenes TikTok-Video, auf das der Kontakt reagiert
      const po = m.post;
      return el('div', { class: 'tt-post', 'data-i': i },
        el('div', { class: 'tt-video' },
          el('img', { src: po.img, alt: 'Video: ' + po.zeilen.join(' ') }),
          el('div', { class: 'tt-zeilen' }, po.zeilen.map(z => el('span', {}, z))),
          el('div', { class: 'tt-leiste', 'aria-hidden': 'true' }, el('span', {}, '♥', el('small', {}, String(po.likes))), el('span', {}, '💬', el('small', {}, String(po.kommentare))), el('span', {}, '↪')),
          el('div', { class: 'tt-unten' }, el('b', {}, '@' + po.name), el('span', {}, po.caption))),
        el('div', { class: 'tt-info' }, 'Gepostet um ' + po.time));
    }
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

  const MONAT_KURZ = { 'Jänner': 'Jän.', 'Februar': 'Feb.', 'April': 'Apr.', 'August': 'Aug.', 'September': 'Sep.', 'Oktober': 'Okt.', 'November': 'Nov.', 'Dezember': 'Dez.' };
  const TAGE = { Mo: 'Montag', Di: 'Dienstag', Mi: 'Mittwoch', Do: 'Donnerstag', Fr: 'Freitag', Sa: 'Samstag', So: 'Sonntag' };
  const vorname = chat => chat.person.split(',')[0];

  // Kleiner Merkzettel neben dem Handy – die Einstimmung selbst läuft auf dem Sperrbildschirm
  function rollenKarte(chat) {
    const game = chat.start && chat.start.theme === 'game';
    return el('div', { class: 'card rolle klein' },
      el('div', { class: 'card-kopf', style: '--f:var(--gelb)' }, chat.personImg ? el('span', { class: 'plakette foto' }, el('img', { src: chat.personImg, alt: 'Profilbild von ' + vorname(chat) })) : el('span', { class: 'plakette' }, '🎭'),
        el('div', {}, el('div', { class: 'small', style: 'font-weight:700' }, chat.label), el('h2', {}, 'Du bist ' + chat.person))),
      el('p', { class: 'gefuehl' }, '💭 ', chat.gefuehl),
      el('p', { style: 'margin:10px 0 0' }, el('strong', {}, game ? 'Das ist jetzt dein Bildschirm. ' : 'Das ist jetzt dein Handy. '), 'Lies jede Nachricht so, als wäre sie an dich geschrieben. Achte darauf, was sie in dir auslöst.'),
      chat.personImg ? el('p', { class: 'muted small ki-hinweis' }, '🤖 Die Profilbilder in diesem Chat sind KI-generiert und zeigen erfundene Personen.') : null);
  }

  // Sperrbildschirm mit Einstimmung: Foto der Person als Hintergrund, drei Gedanken und das Gefühl
  // erscheinen nacheinander – erst danach kommt die Benachrichtigung. Klick auf den Bildschirm = sofort alles.
  function lockScreen(chat, onOpen, onBereit, onNachhaken) {
    const firstDate = chat.messages.find(m => m.t === 'date');
    const firstC = chat.messages.find(m => m.t === 'c');
    const [tag, rest] = firstDate.text.split(', ');
    const lk = chat.lock;
    const game = chat.start && chat.start.theme === 'game';
    const ruhig = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const vorschau = (firstC.text || firstC.media || '').slice(0, 90) + ((firstC.text || '').length > 90 ? '…' : '');
    const gedanken = el('div', { class: 'lock-gedanken' });
    const noti = el('button', { class: 'lock-noti', hidden: true, onclick: onOpen, 'aria-label': 'Benachrichtigung öffnen' },
      el('span', { class: 'noti-icon', style: 'background:' + lk.farbe }, lk.app[0]),
      el('span', { class: 'noti-text' },
        el('span', { class: 'noti-kopf' }, el('b', {}, lk.app), el('span', {}, 'jetzt')),
        el('span', { class: 'noti-titel' }, lk.title),
        el('span', { class: 'noti-body' }, vorschau)));
    const notis = el('div', { class: 'lock-notis' }, noti);
    const hinweis = el('div', { class: 'lock-hinweis', hidden: true }, game ? 'Klicke auf die Benachrichtigung' : 'Tippe auf die Benachrichtigung');
    const lock = el('div', { class: 'lock' + (chat.personImg ? ' mit-bild' : '') },
      chat.personImg ? el('div', { class: 'lock-bild', 'aria-hidden': 'true', style: 'background-image:url(' + chat.personImg + ')' }) : el('div', { class: 'lock-saeulen', 'aria-hidden': 'true' }),
      chat.personImg ? el('div', { class: 'lock-foto', 'aria-hidden': 'true', style: 'background-image:url(' + chat.personImg + ')' }) : null,
      game ? null : el('div', { class: 'lock-sb', 'aria-hidden': 'true', html: '<span></span><span class="icons">' + ICON_SIGNAL + ICON_WLAN + ICON_AKKU + '</span>' }),
      el('div', { class: 'lock-datum' }, game ? (TAGE[tag] || tag) + ', ' + rest : tag + '. ' + rest.replace(/\s(\S+)$/, (_, mo) => ' ' + (MONAT_KURZ[mo] || mo))),
      el('div', { class: 'lock-zeit' }, firstC.time),
      el('div', { class: 'lock-wer' }, '🎭 Du bist ' + chat.person),
      el('div', { class: 'lock-platz' }),
      gedanken, notis, hinweis,
      game ? null : el('div', { class: 'lock-knoepfe', 'aria-hidden': 'true', html:
        '<span><svg viewBox="0 0 24 24"><path d="M8 2h8v3l-2 4v12a2 2 0 0 1-4 0V9L8 5z" fill="#fff"/><circle cx="12" cy="13" r="1.3" fill="#333"/></svg></span>' +
        '<span><svg viewBox="0 0 24 24"><path d="M4 7h3.2l1.6-2.2h6.4L16.8 7H20a1.5 1.5 0 0 1 1.5 1.5v10A1.5 1.5 0 0 1 20 20H4a1.5 1.5 0 0 1-1.5-1.5v-10A1.5 1.5 0 0 1 4 7z" fill="#fff"/><circle cx="12" cy="13.2" r="4" fill="#333"/><circle cx="12" cy="13.2" r="2.6" fill="#fff"/><circle cx="18.2" cy="9.6" r=".9" fill="#333"/></svg></span>' }),
      game ? null : el('div', { class: 'lock-home', 'aria-hidden': 'true' }));

    const saetze = (chat.einstimmung || chat.rolle || []).concat([chat.gefuehl]);
    let n = 0, fertig = false, timer = null;
    // Immer nur ein Gedanke auf einmal – das Gesicht soll sichtbar bleiben
    const blase = (t, letzte) => {
      gedanken.querySelectorAll('.lock-g').forEach(g => { g.classList.add('geht'); setTimeout(() => g.remove(), 400); });
      gedanken.append(el('div', { class: 'lock-g' + (letzte ? ' gefuehl' : '') }, el('span', { 'aria-hidden': 'true' }, '💭'), el('span', {}, t)));
    };
    const bereit = () => {
      if (fertig) return; fertig = true; clearTimeout(timer);
      if (n < saetze.length) { blase(saetze[saetze.length - 1], true); n = saetze.length; }
      lock.classList.add('bereit');
      noti.hidden = false; hinweis.hidden = false;
      vibriere();
      if (onBereit) onBereit();
      nachhaken();
    };
    const vibriere = () => {
      const ph = lock.closest('.iphone');
      if (ph && !ruhig) { ph.classList.remove('vibriert'); void ph.offsetWidth; ph.classList.add('vibriert'); }
    };
    // Nachhaken: Wird nicht geöffnet, schreibt der Kontakt alle 8 Sekunden nach und das Handy vibriert wieder
    let nach = 0;
    const nachhaken = () => setTimeout(() => {
      if (!lock.isConnected || lock.classList.contains('weg')) return;
      nach++;
      if (nach <= 2) {
        notis.prepend(el('button', { class: 'lock-noti nach', onclick: onOpen, 'aria-label': 'Benachrichtigung öffnen' },
          el('span', { class: 'noti-icon', style: 'background:' + lk.farbe }, lk.app[0]),
          el('span', { class: 'noti-text' },
            el('span', { class: 'noti-kopf' }, el('b', {}, lk.app), el('span', {}, 'jetzt')),
            el('span', { class: 'noti-titel' }, chat.contact || lk.title),
            el('span', { class: 'noti-body' }, nach === 1 ? 'hat dir eine Nachricht geschickt' : 'hat dir ' + nach + ' Nachrichten geschickt'))));
        notis.querySelectorAll('.lock-noti:not(:first-child) .noti-kopf span').forEach(t => { t.textContent = 'vor 1 Min.'; });
      }
      vibriere();
      if (onNachhaken) onNachhaken(nach);
      nachhaken();
    }, 8000);
    const weiter = () => {
      if (fertig || !lock.isConnected && n > 0) return;
      if (n >= saetze.length) { timer = setTimeout(bereit, 900); return; }
      const t = saetze[n];
      blase(t, n === saetze.length - 1); n++;
      timer = setTimeout(weiter, Math.max(4500, t.length * 80));
    };
    lock.addEventListener('click', e => { if (!fertig && !notis.contains(e.target)) bereit(); });
    lock._ueberspringen = bereit;
    if (ruhig || !saetze.length) setTimeout(bereit, 0); else timer = setTimeout(weiter, 900);
    return lock;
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
    const btnGo = el('button', { class: 'btn', disabled: true, onclick: () => { S.mode = 'analyse'; renderAnalyse(); window.scrollTo({ top: 0 }); const f = document.getElementById('feed'); if (f) { f.style.scrollBehavior = 'auto'; f.scrollTop = 0; f.style.scrollBehavior = ''; } } }, 'Weiter zur Analyse →');   // Phase 1 ist die erste Nachricht: Chat beginnt oben
    const status = el('p', { class: 'muted small', style: 'margin:0' }, '🎭 Schau auf ' + ((chat.start && chat.start.theme === 'game') ? 'den Bildschirm' : 'das Handy') + ': Wer bist du gerade?');
    const btnSkip = el('button', { class: 'btn ghost small', onclick: () => lock._ueberspringen() }, '⏩ Einstimmung überspringen');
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
        el('div', { class: 'card' }, status, el('div', { class: 'controls' }, btnSkip, btnPause, btnAll, btnGo))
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
      // Reaktionen kommen erst, wenn die Nachricht schon eine Weile zu sehen ist – bei mehreren eine nach der anderen
      const reaktionen = alleSofort ? [] : Array.from(nachricht.querySelectorAll('.reakt'));
      reaktionen.forEach(r => { r.style.visibility = 'hidden'; });
      seg(feed, chat, k).appendChild(nachricht);
      reaktionen.forEach((r, n) => setTimeout(() => {
        if (!r.isConnected) return;
        r.style.visibility = '';
        if (!matchMedia('(prefers-reduced-motion: reduce)').matches) r.animate([{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'scale(1.15)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'ease-out' });
      }, 1300 + n * 350));
      if (m.time) uhr.textContent = m.time;
      feed.scrollTop = feed.scrollHeight;
    };
    // Kurze Pausen und die Lesezeit etwas straffen. Die Zusatzzeit für Bilder bleibt konstant.
    const handy = matchMedia('(max-width: 700px), (max-width: 950px) and (pointer: coarse)').matches;
    const tempo = (chat.tempo ?? 0.82) * (handy ? 0.75 : 1);
    // + 1 Sekunde je Nachricht, damit alle mitlesen können
    const lesezeit = m => 1000 + tempo * Math.max(1600, (m.text || '').length * 55) + (m.img ? 2800 : m.snap ? 1200 : 0);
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
    const lock = lockScreen(chat, oeffnen, () => {
      btnSkip.remove();
      status.textContent = (chat.start && chat.start.theme === 'game') ? '🖥️ Neue Nachricht im Spiel. Klicke auf die Benachrichtigung.' : '📱 Dein Handy vibriert. Tippe auf die Benachrichtigung.';
    }, () => {
      status.textContent = '📳 ' + chat.contact + ' schreibt nach. ' + ((chat.start && chat.start.theme === 'game') ? 'Klicke auf eine Benachrichtigung.' : 'Tippe auf eine Benachrichtigung.');
    });
    btnPause.onclick = () => {
      if (pausiert) { pausiert = false; btnPause.textContent = '⏸ Pause'; status.textContent = 'Lies in Ruhe mit.'; next(); }
      else { pausiert = true; stopPlay(); if (tippt) { tippt.typing.remove(); i = tippt.idx; tippt = null; } btnPause.textContent = '▶ Weiter'; status.textContent = 'Pausiert.'; }
    };
    screen.appendChild(lock);
  }

  /* ---------- Hilfen für Analyse und Auswertung ---------- */
  const heu = m => [m.text, m.media, m.img].filter(Boolean).join(' ');
  const kurz = m => { const t = [m.media, m.text].filter(Boolean).join(' ') || 'Bild'; return t.length > 46 ? t.slice(0, 44) + '…' : t; };
  const nameVon = chat => chat.person.split(',')[0];
  const findeC = (chat, bei) => chat.messages.findIndex(m => m.t === 'c' && heu(m).includes(bei));

  // Aufklappbarer Abschnitt; ob er offen ist, bleibt beim Neuzeichnen erhalten.
  // info: true/false = Status „ausgefüllt“/„offen“, Text = eigene Angabe, null = nichts
  const OFFEN = ['r-ergebnis', 'r-zurueck', 'r-gruppe'];
  function sektion(key, farbe, icon, titel, info, kids, cls) {
    const status = typeof info === 'boolean'
      ? el('span', { class: 'sek-info ' + (info ? 'fertig' : 'offen') }, info ? '✔ ausgefüllt' : 'offen')
      : info != null ? el('span', { class: 'sek-info' }, info) : null;
    const d = el('details', { class: 'card sektion ' + (cls || ''), id: 'sek-' + key, open: S.zu[key] == null ? OFFEN.includes(key) || (S.mode === 'solution' && key === 'r-lorebook') : !S.zu[key], ontoggle: e => { S.zu[key] = !e.target.open; } },
      el('summary', { class: 'card-kopf', style: '--f:' + farbe },
        el('span', { class: 'plakette' }, icon), el('h3', {}, titel),
        el('span', { class: 'sek-pfeil', 'aria-hidden': 'true' }, '▾'),
        status));
    kids.flat().forEach(k => { if (k) d.appendChild(k); });
    return d;
  }

  // Nachricht im Handy zeigen und kurz aufleuchten lassen (scrollt nur den Chat, nicht die Seite – außer auf schmalen Bildschirmen auf Wunsch)
  function zeigeNachricht(i, seiteAuch, erklaerung) {
    const feed = document.getElementById('feed');
    const n = feed && feed.querySelector('.m[data-i="' + i + '"]');
    if (!n) return;
    const ziel = feed.scrollTop + n.getBoundingClientRect().top - feed.getBoundingClientRect().top - feed.clientHeight / 2 + n.offsetHeight / 2;
    feed.scrollTo({ top: ziel, behavior: 'smooth' });
    if (seiteAuch) n.closest('.phone').scrollIntoView({ block: 'center', behavior: 'smooth' });
    n.classList.remove('blitz'); void n.offsetWidth; n.classList.add('blitz');
    // Zurückspulen: die Erklärung darunter (💡 Hintergrund / 🚩 Trick) blinkt kurz auf, damit der Blick dorthin geht
    const ex = erklaerung && n.nextElementSibling;
    if (ex && ex.classList.contains('explain')) { ex.classList.remove('aufblinken'); void ex.offsetWidth; ex.classList.add('aufblinken'); }
  }

  /* ---------- Analyse: „Wann ist es gekippt?“ – die Phasen-Grenzen setzen ---------- */
  function naechstePhase(nach) {
    const frei = [1, 2, 3, 4, 5].filter(p => S.starts[p] == null);
    return frei.find(p => p > nach) || frei[0] || null;
  }
  // Hilfestellung: Stufe 1 nennt den Tag, Stufe 2 markiert fünf Nachrichten, unter denen die richtige ist
  function tippTag(p) {
    for (let k = S.solStarts[p]; k >= 0; k--) if (S.chat.messages[k].t === 'date') return { text: S.chat.messages[k].text, i: k };
    return null;
  }
  function tippZone(p) {
    const pos = cPos(S.solStarts[p]), versatz = [0, 1, 3, 2, 0][p - 1];
    const a = Math.max(0, Math.min(S.cIdx.length - 5, pos - versatz));
    return S.cIdx.slice(a, a + 5);
  }
  function scrolleChat(i) {
    const feed = document.getElementById('feed');
    const n = feed && feed.querySelector('[data-i="' + i + '"]');
    if (!n) return;
    feed.scrollTo({ top: feed.scrollTop + n.getBoundingClientRect().top - feed.getBoundingClientRect().top - 40, behavior: 'smooth' });
    if (matchMedia('(max-width: 900px)').matches) n.closest('.phone').scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
  function naechsterTipp(p) {
    S.tipps[p] = Math.min(2, (S.tipps[p] || 0) + 1);
    renderAnalyse();
    if (S.tipps[p] === 1) { const t = tippTag(p); if (t) scrolleChat(t.i); }
    else scrolleChat(tippZone(p)[0]);
  }

  function setzeGrenze(i) {
    const p = S.aktiv;
    if (!p) { S.meldung = 'Wähle rechts zuerst die Phase aus, die du setzen willst.'; renderAnalyse(); return; }
    if (S.starts[p] === i) { S.meldung = null; S.aktiv = naechstePhase(p); renderAnalyse(); return; }
    const frueher = [1, 2, 3, 4, 5].filter(q => q < p && S.starts[q] != null && cPos(S.starts[q]) >= cPos(i));
    const spaeter = [1, 2, 3, 4, 5].filter(q => q > p && S.starts[q] != null && cPos(S.starts[q]) <= cPos(i));
    if (frueher.length || spaeter.length) {
      const q = frueher.length ? frueher[0] : spaeter[0];
      S.meldung = 'Phase ' + p + ' (' + phaseByN(p).name + ') muss ' + (frueher.length ? 'nach' : 'vor') + ' Phase ' + q + ' (' + phaseByN(q).name + ') beginnen. Tippe auf eine andere Nachricht – oder setze zuerst Phase ' + q + ' neu.';
      renderAnalyse(); return;
    }
    S.starts[p] = i; S.meldung = null;
    S.aktiv = naechstePhase(p);
    renderAnalyse();
  }

  function renderAnalyse() {
    const chat = S.chat;
    crumb.textContent = 'Chat-Puzzle · ' + chat.label + ' · Wann ist es gekippt?';
    const prevScroll = document.getElementById('feed')?.scrollTop;
    const seitenScroll = window.scrollY;
    app.innerHTML = '';
    const { phone, feed } = phoneShell(chat, 'analyse' + (S.aktiv ? ' waehlen' : ''));
    chat.messages.forEach((m, i) => {
      if (m.t === 'noti') return;   // Benachrichtigungen gehören nicht in den Chatverlauf
      const box = seg(feed, chat, i);
      if (m.t === 'c') for (const p of [1, 2, 3, 4, 5]) if (S.starts[p] === i) {
        const ph = phaseByN(p);
        box.appendChild(el('div', { class: 'phase-start mine', style: 'color:' + ph.color },
          el('span', { class: 'tag', style: 'background:' + ph.color }, 'ab hier: Phase ' + p + ' · ' + ph.name)));
      }
      const node = msgNode(chat, m, i);
      if (m.t === 'c') {
        node.dataset.phasecolor = '1'; node.style.setProperty('--pc', phaseByN(myPhaseOf(i)).color);
        if (S.aktiv) node.classList.add('waehlbar');
        if (S.aktiv && S.tipps[S.aktiv] >= 2 && tippZone(S.aktiv).includes(i)) node.classList.add('tipp-zone');
        node.setAttribute('role', 'button'); node.tabIndex = 0;
        node.setAttribute('aria-label', 'Hier beginnt Phase ' + (S.aktiv || '') + ': ' + kurz(m));
        node.addEventListener('click', () => setzeGrenze(i));
        node.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setzeGrenze(i); } });
      }
      box.appendChild(node);
    });
    app.append(el('div', { class: 'puzzle' }, phone, el('div', { class: 'side' }, phasenCard())));
    const f = document.getElementById('feed');
    if (prevScroll != null) { f.style.scrollBehavior = 'auto'; f.scrollTop = prevScroll; f.style.scrollBehavior = ''; }
    window.scrollTo(0, seitenScroll);
  }

  function phasenCard() {
    const chat = S.chat;
    const n = [1, 2, 3, 4, 5].filter(p => S.starts[p] != null).length;
    const rows = PHASES.map(ph => {
      const p = ph.n, gesetzt = S.starts[p] != null, aktiv = S.aktiv === p;
      let rechts;
      if (aktiv) rechts = el('span', { class: 'ph-jetzt' }, '👆 im Chat tippen');
      else if (gesetzt) rechts = el('span', { class: 'ph-knoepfe' },
        el('button', { class: 'linkbtn', onclick: () => zeigeNachricht(S.starts[p], true) }, 'zeigen'),
        el('button', { class: 'linkbtn', onclick: () => { S.aktiv = p; S.meldung = null; renderAnalyse(); } }, 'ändern'));
      else rechts = el('button', { class: 'linkbtn', onclick: () => { S.aktiv = p; S.meldung = null; renderAnalyse(); } }, 'setzen');
      return el('div', { class: 'ph-row' + (aktiv ? ' aktiv' : '') + (gesetzt ? ' gesetzt' : ''), style: '--pc:' + ph.color },
        el('span', { class: 'ph-nr' }, gesetzt ? '✔' : String(p)),
        el('div', {}, el('strong', {}, ph.n + ' · ' + ph.name), el('div', { class: 'muted small' }, ph.desc)),
        rechts);
    });
    return el('div', { class: 'card phasen-card' },
      kopf('var(--gelb)', '🧩', 'Wann ist es gekippt?'),
      el('p', { class: 'small' }, 'Tippe im Chat auf die Nachricht von ', el('b', {}, chat.contact), ', mit der eine Phase beginnt – zuerst ', el('b', {}, 'Phase 1 · Kontakt'), ', dann die nächste. Das Handy färbt sich mit.'),
      S.aktiv ? tippBox(S.aktiv) : null,
      S.meldung ? el('div', { class: 'notice warn small', role: 'status' }, S.meldung) : null,
      el('div', { class: 'ph-liste' }, rows),
      el('p', { class: 'muted small' }, '💡 Frag dich bei jeder Nachricht: Was will ', chat.contact, ' ab hier von ', nameVon(chat), '? Phasen gehen fließend ineinander über – knapp daneben zählt auch.'),
      el('div', { class: 'controls' },
        el('button', { class: 'btn', onclick: submit }, n === 5 ? 'Auswerten →' : 'Auswerten (' + n + '/5)'),
        n ? el('button', { class: 'btn ghost small', onclick: () => { if (confirm('Alle Phasen-Grenzen löschen?')) { S.starts = { 1: null, 2: null, 3: null, 4: null, 5: null }; S.aktiv = 1; S.meldung = null; S.tipps = {}; renderAnalyse(); } } }, 'Zurücksetzen') : null));
  }

  function tippBox(p) {
    const ph = phaseByN(p), stufe = S.tipps[p] || 0, tag = tippTag(p);
    return el('div', { class: 'waehl-hinweis tipp-box', style: '--pc:' + ph.color },
      el('div', {}, '👆 Wo beginnt ', el('b', {}, 'Phase ' + p + ' · ' + ph.name), '?'),
      el('div', { class: 'tipp-frage' }, '❓ ' + ph.frage),
      el('div', { class: 'small' }, el('b', {}, 'Woran du es erkennst: '), ph.zeichen),
      stufe >= 1 && tag ? el('div', { class: 'tipp-stufe' }, '💡 Schau dir den Abschnitt ', el('b', {}, '„' + tag.text + '“'), ' an.') : null,
      stufe >= 2 ? el('div', { class: 'tipp-stufe' }, '💡 Es ist eine der ', el('b', {}, '5 gelb umrandeten Nachrichten'), ' im Chat.') : null,
      stufe < 2 ? el('button', { class: 'btn ghost small', onclick: () => naechsterTipp(p) }, stufe ? '💡 Noch ein Tipp' : '💡 Tipp') : null);
  }

  function submit() {
    const fehlt = [1, 2, 3, 4, 5].filter(p => S.starts[p] == null);
    if (fehlt.length && !confirm('Noch nicht gesetzt: ' + fehlt.map(p => 'Phase ' + p + ' (' + phaseByN(p).name + ')').join(', ') + '.\nTrotzdem auswerten?')) return;
    if (!fehlt.length && !confirm('Fertig? Danach siehst du die Lösung.')) return;
    S.mode = 'result'; S.aktiv = null;
    renderResult(); window.scrollTo({ top: 0 });
    // Animation sofort, im selben Schritt: Die Ergebnis-Seite darunter blitzt so nicht kurz auf
    if (S.chat.lorebook) playLorebook(S.chat);
  }

  /* ---------- Auswertung / Lösung ---------- */
  function evaluate() {
    return [1, 2, 3, 4, 5].map(p => {
      const sol = S.solStarts[p], mine = S.starts[p];
      if (mine == null) return { p, grade: 'missing' };
      const diff = Math.abs(cPos(mine) - cPos(sol));
      return { p, diff, grade: diff === 0 ? 'exact' : diff <= 3 ? 'close' : 'off', frueh: cPos(mine) < cPos(sol) };
    });
  }

  function renderResult() {
    const chat = S.chat;
    const sol = S.mode === 'solution';
    crumb.textContent = 'Chat-Puzzle · ' + chat.label + (sol ? ' · Lösung' : ' · Auswertung');
    app.innerHTML = '';
    const { phone, feed } = phoneShell(chat);
    const zIdx = (chat.zurueck || []).map(z => findeC(chat, z.bei));

    chat.messages.forEach((m, i) => {
      if (m.t === 'noti') return;   // Benachrichtigungen gehören nicht in den Chatverlauf
      const box = seg(feed, chat, i);
      if (m.t === 'c') {
        for (const p of [1, 2, 3, 4, 5]) {
          const ph = phaseByN(p);
          if (S.solStarts[p] === i) box.appendChild(el('div', { class: 'phase-start sol', style: 'color:' + ph.color },
            el('span', { class: 'tag', style: 'background:' + ph.color }, 'Phase ' + p + ': ' + ph.name + (!sol && S.starts[p] === i ? ' ✅ genau getroffen' : ''))));
          if (!sol && S.starts[p] === i && S.solStarts[p] !== i) box.appendChild(el('div', { class: 'phase-start mine', style: 'color:#868e96' },
            el('span', { class: 'tag', style: 'background:#868e96' }, 'deine Grenze · Phase ' + p)));
        }
      }
      const node = msgNode(chat, m, i);
      if (m.t === 'c') { node.dataset.phasecolor = '1'; node.style.setProperty('--pc', phaseByN(m.phase).color); }
      const z = zIdx.indexOf(i);
      if (z >= 0) node.appendChild(el('span', { class: 'zr-marke', title: 'Zurückspulen: Stelle ' + (z + 1) }, '⏪ ' + (z + 1)));
      box.appendChild(node);
      if (m.kipp) {
        const info = REASON_INFO[m.kipp.reason];
        box.appendChild(el('div', { class: 'explain trick', style: '--pc:' + phaseByN(m.phase).color },
          el('b', {}, '🚩 Trick: ' + (info ? info.icon + ' ' : '') + m.kipp.reason), m.kipp.why));
      } else if (m.note) box.appendChild(el('div', { class: 'explain note' }, el('b', {}, '💡 Hintergrund'), m.note));
    });

    const side = el('div', { class: 'side' });
    if (!sol) side.append(ergebnisCard());
    if (chat.lorebook) side.append(sektion('r-lorebook', 'var(--lila)', '📖', 'Das Lorebook', null, [
      el('p', { class: 'small' }, sol ? 'Was mit den Daten passiert: Viele tragen zusammen – aus dem Chat und aus dem ganzen Netz. Dann wird geteilt.' : 'Noch einmal ansehen, was über ' + (chat.lorebook.ziel || nameVon(chat)).split(' ')[0] + ' zusammengetragen wurde.'),
      el('button', { class: 'btn', onclick: () => playLorebook(chat) }, '▶ Animation abspielen')]));
    if (chat.zurueck) side.append(sektion('r-zurueck', 'var(--gruen)', '⏪', 'Zurückspulen: Wo wärst du rausgekommen?', null, [zurueckSpulen(chat, zIdx)], 'zurueck'));
    side.append(sektion('r-gruppe', 'var(--gelb)', '🧩', 'Für eure Gruppe', null, [
      el('p', { class: 'small' }, 'Setzt euch mit je einer Person aus Chat 1, 2 und 3 zusammen:'),
      el('ol', { class: 'small' },
        el('li', {}, 'Erzählt euch in 1 Minute, was in eurem Chat passiert ist.'),
        el('li', {}, 'Wo ist es bei euch gekippt – und woran hat man es gemerkt?'),
        el('li', {}, 'Was stand im Lorebook, das gar nicht aus dem Chat kam? Wo würde man so etwas über euch finden?'),
        el('li', {}, 'Ab welcher Stelle hätte die Person allein nicht mehr Nein sagen können?'))]));
    if (sol) {
      side.append(sektion('r-phasen', 'var(--blau)', '🧩', 'Die fünf Phasen', null, [
        el('div', { class: 'phase-legend' }, PHASES.map(ph => el('div', { class: 'row' },
          el('span', { class: 'dot', style: 'background:' + ph.color }),
          el('div', {}, el('strong', {}, ph.n + ' ' + ph.name), el('div', { class: 'muted small' }, ph.desc)))))]));
      side.append(sektion('r-geschichte', 'var(--lachs)', '📄', 'Die ganze Geschichte (für Lehrkräfte)', null, [
        el('p', { class: 'small' }, chat.summary), el('p', { class: 'small' }, el('strong', {}, 'Was geholfen hätte: '), chat.help)]));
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
      sol ? el('button', { class: 'btn secondary', onclick: () => { history.replaceState(null, '', location.pathname + (TEACHER ? '?loesung' : '')); renderChoose(); } }, '← Anderer Chat')
        : el('a', { class: 'btn secondary', href: '../' }, '← Zurück zur Hauptseite')));

    app.append(el('div', { class: 'puzzle' }, phone, side));
  }

  // Dein Ergebnis: deine Grenzen im Vergleich zur Lösung, dazu zwei Farbleisten
  function ergebnisCard() {
    const chat = S.chat, r = evaluate();
    const lbl = { exact: '✅ genau getroffen', close: '🟡 knapp daneben', off: '❌ deutlich daneben', missing: '– nicht gesetzt' };
    const leiste = phaseVon => el('div', { class: 'ph-leiste' }, S.cIdx.map(i => el('span', { style: 'background:' + phaseByN(phaseVon(i)).color })));
    const treffer = r.filter(x => x.grade === 'exact' || x.grade === 'close').length;
    return sektion('r-ergebnis', 'var(--gelb)', '🏆', 'Dein Ergebnis', treffer + '/5', [
      el('div', { class: 'phase-result' }, r.map(x => {
        const ph = phaseByN(x.p);
        return el('div', { class: 'row' },
          el('span', { class: 'dot', style: 'width:12px;height:12px;border-radius:3px;display:inline-block;background:' + ph.color }),
          el('span', {}, ph.n + ' ' + ph.name + ': '),
          el('span', {}, lbl[x.grade] + (x.grade === 'close' || x.grade === 'off' ? ' (' + x.diff + ' Nachricht' + (x.diff > 1 ? 'en' : '') + (x.frueh ? ' zu früh)' : ' zu spät)') : '') + (S.tipps[x.p] ? ' · 💡 mit Tipp' : '')),
          x.grade !== 'exact' ? el('button', { class: 'linkbtn', onclick: () => zeigeNachricht(S.solStarts[x.p], true) }, 'Lösung zeigen') : null);
      })),
      el('div', { class: 'ph-vergleich' },
        el('span', { class: 'small' }, 'Lösung'), leiste(i => S.chat.messages[i].phase),
        el('span', { class: 'small' }, 'Du'), leiste(i => myPhaseOf(i))),
      el('p', { class: 'muted small', style: 'margin:8px 0 0' }, 'Die 🚩 im Chat zeigen, mit welchem Trick ' + chat.contact + ' jeweils einen Schritt weitergeht.')]);
  }

  /* ---------- Zurückspulen: drei Stellen, an denen Nein gesagt werden kann ---------- */
  const PREIS = [
    { stufe: 'kostet nichts', farbe: '#55B077', titel: 'Früh' },
    { stufe: 'wird teuer', farbe: '#FF8A5B', titel: 'Mittendrin' },
    { stufe: 'allein nicht mehr zu schaffen', farbe: '#FF4D6D', titel: 'Zu spät allein' }
  ];
  const AUSWEG = [
    { icon: '✋', wort: 'Nicht zahlen, nichts mehr schicken', text: 'Auch nicht „nur noch einmal“. Jede Zahlung, jedes Bild macht es schlimmer.' },
    { icon: '📸', wort: 'Nichts löschen', text: 'Screenshots von Chat, Profil, Datum und Uhrzeit – das sind Beweise.' },
    { icon: '🗣️', wort: 'Jemandem erzählen', text: 'Mama, Papa, eine Lehrkraft oder Rat auf Draht (147). Sofort.' },
    { icon: '🚓', wort: 'Anzeigen', text: 'Polizei (133). Die Straftat hat der Täter begangen – nicht du.' }
  ];
  const lbZahl = chat => { const lb = chat.lorebook || {}; return chat.steckbrief.filter(f => !(lb.tuer && f.buch === 'tuer')).length + (lb.extra || []).length + ((lb.fussabdruck || {}).quellen || []).length + (((lb.fussabdruck || {}).login || {}).konten || []).filter(k => k.ok).length; };

  function zurueckSpulen(chat, zIdx) {
    const wrap = el('div', { class: 'zr' });
    const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const warte = ms => new Promise(r => setTimeout(r, reduce ? 0 : ms));
    const name = nameVon(chat);
    let lauf = 0;
    const blase = (wer, text, cls) => el('div', { class: 'nt-b ' + cls }, el('span', { class: 'nt-wer' }, wer), text);
    function zeichne(neu) {
      const nr = ++lauf;
      const k = S.zr.k, z = chat.zurueck[k], i = zIdx[k], st = S.zr.st[k] || 0, pr = PREIS[k];
      // Die nächste Stelle „vibriert“, solange gerade keine bearbeitet wird
      const dran = k >= 0 && st < 9 ? -1 : chat.zurueck.findIndex((x, j) => !(S.zr.st[j] >= 9));
      wrap.innerHTML = '';
      wrap.append(
        el('p', { class: 'small', style: 'margin-top:0' }, 'Wir spulen den Chat zurück. An drei Stellen hätte ', el('b', {}, name), ' Nein sagen können. Was kostet das Nein dort?'),
        el('div', { class: 'zr-tabs', role: 'tablist' }, chat.zurueck.map((x, j) => el('button', {
          class: 'zr-tab' + (j === k ? ' on' : '') + (S.zr.st[j] >= 9 ? ' fertig' : '') + (j === dran ? ' ruft' : ''), role: 'tab', 'aria-selected': j === k ? 'true' : 'false', style: '--pc:' + PREIS[j].farbe,
          onclick: () => { S.zr.k = j; zeichne(true); }
        }, '⏪ ' + (j + 1) + ' · ' + PREIS[j].titel))));
      // Am Anfang nur die drei Felder – darunter noch nichts
      if (k < 0) return;
      // Zuerst springt der Chat an die Stelle (die Erklärung blinkt), erst dann erscheint darunter die Stelle selbst
      const schmal = matchMedia('(max-width: 900px)').matches;
      if (!S.zr.offen[k]) {
        if (!schmal) zeigeNachricht(i, false, true);
        warte(schmal ? 0 : 1400).then(() => { if (nr === lauf && wrap.isConnected) { S.zr.offen[k] = 'neu'; zeichne(false); } });
        return;
      }
      const frisch = S.zr.offen[k] === 'neu';
      S.zr.offen[k] = true;
      wrap.append(
        el('div', { class: 'zr-preis' + (frisch ? ' zr-rein' : ''), style: '--pc:' + pr.farbe },
          el('span', { class: 'zr-preis-l' }, 'Preis für ein Nein'),
          el('span', { class: 'zr-meter' }, [0, 1, 2].map(j => el('i', { class: j <= k ? 'voll' : '' }))),
          el('b', {}, pr.stufe)));
      const buchListe = z.buch || null;
      const zahl = buchListe ? buchListe.length : lbZahl(chat);
      const buch = el('div', { class: 'zr-buch' },
        el('div', { class: 'zr-buch-kopf' }, '📖 ', el('b', {}, (k === 2 && !buchListe ? '' : 'schon ') + zahl + (zahl === 1 ? ' Eintrag' : ' Einträge')), k === 2 && !buchListe ? ' im Lorebook – und dazu:' : ' im Lorebook'),
        el('div', { class: 'zr-chips' }, (buchListe || z.druck || []).map(t => el('span', { class: 'zr-chip' + ((z.druck || []).includes(t) && (st >= 3 || k === 2) ? ' druck' : '') }, t))));
      const msg = chat.messages[i];
      const verlauf = el('div', { class: 'nt-chat' }, blase(chat.contact, msg.text || msg.media, 'c'));
      const unten = el('div', { class: 'zr-unten' });
      if (frisch) buch.classList.add('zr-rein');
      wrap.append(buch, el('div', { class: 'zr-stelle' + (frisch ? ' zr-rein' : '') },
        el('div', { class: 'karte-kopf' }, el('span', { class: 'nt-nr', style: 'background:' + pr.farbe + ';color:var(--tinte)' }, 'Stelle ' + (k + 1) + ' · Phase ' + msg.phase + ' ' + phaseByN(msg.phase).name),
          el('button', { class: 'linkbtn', onclick: () => zeigeNachricht(i, true, true) }, 'im Chat ↗')),
        verlauf, unten));
      if (neu && !schmal) zeigeNachricht(i, false, true);
      // weiter geht es oben: das nächste Feld vibriert
      const weiter = () => k < 2 && !(S.zr.st[k + 1] >= 9)
        ? el('p', { class: 'zr-weiter' }, '👆 Weiter oben mit „⏪ ' + (k + 2) + ' · ' + PREIS[k + 1].titel + '“')
        : null;
      // Stelle gerade fertig geworden: das nächste offene Feld oben vibriert
      const rufe = () => { const j = chat.zurueck.findIndex((x, n) => !(S.zr.st[n] >= 9)); const t = wrap.querySelectorAll('.zr-tab'); if (j >= 0 && t[j]) t[j].classList.add('ruft'); if (t[k]) t[k].classList.add('fertig'); };
      const merksatz = () => el('div', { class: 'nt-merk' }, '„Früh Nein sagen ist leicht. Spät braucht es Hilfe – und die ist kein Verrat.“');

      if (k < 2) {
        // Stelle 1 und 2: Nein sagen, Reaktion abwarten
        if (st === 0) { unten.append(el('button', { class: 'btn zr-nein', onclick: () => { S.zr.st[k] = 1; zeichne(); } }, '✋ Nein sagen')); return; }
        verlauf.append(blase('du', z.nein, 'v' + (st === 1 ? ' neu' : '')));
        if (st === 1) {
          const tippt = el('div', { class: 'nt-b c nt-tippt' }, el('span', { class: 'dots' }, el('span'), el('span'), el('span')));
          verlauf.append(tippt);
          warte(1300).then(() => { if (nr === lauf && wrap.isConnected) { S.zr.st[k] = 2; zeichne(); } });
          return;
        }
        verlauf.append(blase(chat.contact, z.reaktion, 'c' + (st === 2 ? ' neu' : '')));
        if (k === 0) {
          if (st === 2) { unten.append(el('button', { class: 'btn zr-block', onclick: () => { S.zr.st[k] = 9; zeichne(); } }, '🚫 ' + chat.contact + ' blockieren')); return; }
          unten.append(el('div', { class: 'nt-stempel frei' }, '🔒 Blockiert. Vorbei.'),
            el('p', { class: 'nt-erkl' }, z.fazit), weiter());
          return;
        }
        if (st === 2) { warte(900).then(() => { if (nr === lauf && wrap.isConnected) { S.zr.st[k] = 3; zeichne(); } }); return; }
        if (st === 3) { unten.append(el('div', { class: 'zr-pfeil' }, '⬆️ Damit macht ' + chat.contact + ' jetzt Druck'), el('p', { class: 'nt-erkl' }, z.fazit), weiter()); S.zr.st[k] = 9; rufe(); return; }
        unten.append(el('div', { class: 'zr-pfeil' }, '⬆️ Damit macht ' + chat.contact + ' jetzt Druck'), el('p', { class: 'nt-erkl' }, z.fazit), weiter());
        return;
      }
      // Stelle 3: Nein allein reicht nicht mehr – die vier Schritte
      const schritte = [z.schritt1 || AUSWEG[0]].concat(AUSWEG.slice(1));
      if (st === 0) {
        unten.append(el('p', { class: 'nt-erkl' }, el('b', {}, 'Ein Nein allein hilft hier nicht mehr. '), 'Was jetzt?'),
          el('button', { class: 'btn zr-nein', onclick: () => { S.zr.st[k] = 1; zeichne(); } }, '🆘 Zeig mir den Weg raus'));
        return;
      }
      const sichtbar = st >= 9 ? 4 : st;
      unten.append(el('ol', { class: 'zr-schritte' }, schritte.slice(0, sichtbar).map((x, j) => el('li', { class: j === sichtbar - 1 && st < 9 ? 'neu' : '' },
        el('span', { class: 'zr-s-icon' }, x.icon), el('div', {}, el('b', {}, (j + 1) + '. ' + x.wort), el('span', {}, x.text))))));
      if (st < 4) { warte(st === 1 ? 300 : 900).then(() => { if (nr === lauf && wrap.isConnected) { S.zr.st[k] = st + 1; zeichne(); } }); return; }
      if (st === 4) { S.zr.st[k] = 9; rufe(); }
      unten.append(el('p', { class: 'nt-erkl' }, z.fazit), merksatz());
    }
    zeichne(false);
    // Wird der Abschnitt aufgeklappt, springt der Chat zur aktuellen Stelle und die Erklärung blinkt kurz auf
    requestAnimationFrame(() => {
      const d = wrap.closest('details');
      if (d) d.addEventListener('toggle', () => { if (d.open && !matchMedia('(max-width: 900px)').matches) zeigeNachricht(zIdx[S.zr.k], false, true); });
    });
    return wrap;
  }

  /* ---------- Lorebook-Animation: viele tragen zusammen, dann wird geteilt ---------- */
  const PLATTFORM_ICON = { game: '🧱', tiktok: '🎵', snap: '👻', discord: '🎮', telegram: '✈️', whatsapp: '💬', insta: '📷' };
  const QUELLE_ICON = { Google: '🔎', 'Snap Map': '🗺️', erraten: '🔑', Spielername: '🏷️', Instagram: '📷', TikTok: '🎵', Discord: '🎮', Snapchat: '👻', WhatsApp: '💬', Roblox: '🧱' };
  function qIcon(q) { return QUELLE_ICON[q] || '🌐'; }
  // Ausschnitt einer Nachricht rund um die Stelle, aus der eine Info stammt
  function ausschnitt(m, bei, L = 48) {
    const t = [m.media, m.text].filter(Boolean).join(' ');
    if (m.img && !m.text) return m.media;
    const b = (bei || []).find(b => t.includes(b));
    if (t.length <= L || !b) return t.length <= L ? t : kurz(m);
    const e = Math.min(t.length, Math.max(0, t.indexOf(b) - 12) + L), a = Math.max(0, e - L);
    return (a > 0 ? '…' : '') + t.slice(a, e).trim() + (e < t.length ? '…' : '');
  }

  function playLorebook(chat) {
    const lb = chat.lorebook;
    if (!lb || document.querySelector('.lb-overlay')) return;
    const LOGIN = lb.login || (lb.fussabdruck || {}).login;   // Konten, in die man mit dem erratenen Passwort kommt
    const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    let lauf = 0;   // jeder Durchlauf hat eine Nummer; Schließen oder Neustart beendet den alten
    const warte = ms => new Promise(r => setTimeout(r, reduce ? Math.min(ms, 120) : ms));
    const vorher = document.activeElement;
    const buehne = el('div', { class: 'lb-buehne' });
    const text = el('p', { class: 'sr-only', 'aria-live': 'polite' });
    const textSchritt = el('span');   // „1 · Chat“ – steht auf jeder Phasen-Karte
    const FARBEN = ['#4F9EA0', '#A57C9E', '#7F95C2', '#9AA66E', '#F26B0F'];
    const farbe = wer => wer === chat.contact ? '#FF4D6D' : FARBEN[Math.max(0, helfer.indexOf(wer)) % FARBEN.length];
    let skaliere = () => {};
    const resize = () => skaliere();
    const zu = () => { lauf = -1; ov.remove(); document.removeEventListener('keydown', esc); window.removeEventListener('resize', resize); if (vorher && vorher.focus) vorher.focus(); document.dispatchEvent(new Event('lorebook-zu')); };
    const esc = e => { if (e.key === 'Escape') zu(); };
    // Fortschritt: woran man sieht, wo die Animation gerade ist – und wann sie fertig ist
    const SCHRITTE = ['Chat', 'Netz', 'Vorschläge'].concat(chat.steckbrief.some(f => f.aus) ? ['Erraten'] : [], LOGIN ? ['Passwort'] : [], ['Technik', 'Teilen']);
    // Jede Phase hat eine eigene Farbe – oben in der Leiste, in der großen Ansage und in der Phasen-Spalte
    // gleich wie die Einträge, die in dieser Phase dazukommen (Legende „Woher?“)
    const PHASE_FARBE = { Chat: '#FF8A5B', Netz: '#4F9EA0', Vorschläge: '#9AA66E', Erraten: '#A57C9E', Passwort: '#D94F7C', Technik: '#7F95C2', Teilen: '#D4917A' };
    let aktSchritt = '';
    const fortschritt = el('ol', { class: 'lb-fortschritt', 'aria-label': 'Fortschritt' }, SCHRITTE.map((t, j) => el('li', { 'data-s': t, style: '--pf:' + PHASE_FARBE[t] }, el('b', {}, String(j + 1)), ' ' + t)), el('li', { class: 'fertig', 'data-s': 'fertig' }, '✔ fertig'));
    function schritt(t) {
      const j = SCHRITTE.indexOf(t);
      aktSchritt = j >= 0 ? t : '';
      textSchritt.textContent = j >= 0 ? (j + 1) + ' · ' + t : '';
      let vorbei = true;
      fortschritt.querySelectorAll('li').forEach(li => { const ist = li.dataset.s === t; if (ist) vorbei = false; li.classList.toggle('jetzt', ist); li.classList.toggle('vorbei', vorbei && !ist); });
    }
    // Neuer Satz: erst groß in der Mitte über der Animation (die kurz wartet), dann fliegt er oben in die Phasen-Spalte.
    // Die älteren Phasen rutschen nach unten. Die Farbe entspricht den Einträgen, die in dieser Phase dazukommen.
    function ansageWeg() {
      ov.querySelectorAll('.lb-ansage').forEach(x => x.remove());
      ov.classList.remove('ansage');
      ov.querySelectorAll('.wartet').forEach(x => x.classList.remove('wartet'));
    }
    // Drei Hinweise, die erscheinen, sobald ein passender Eintrag in der Karte auftaucht (sonst am Ende der Netz-Phase)
    const HINWEISE = [
      { id: 'standort', re: /Snap Map|Standort|Schulweg/i, t: '📍 Standort: Snap Map, Standort-Sticker und Fotos mit Ort verraten, wo jemand wohnt – und wo er oder sie gerade ist.' },
      { id: 'screens', re: /Screenshot|mitgeschnitten/i, t: '📸 Screenshots: Was einmal gepostet oder geschickt wurde, kann jemand speichern. Später löschen hilft dann nicht mehr.' },
      { id: 'rueck', re: /gleiches Foto/i, t: '🖼️ Rückwärtssuche bei Bildern: Ein Foto wird mit Bildern im Netz verglichen – und taucht dort auf, wo andere es gepostet haben.' }
    ];
    const gesagt = new Set();
    async function hinweis(txt) {
      for (const h of HINWEISE) if (!gesagt.has(h.id) && (txt === true || h.re.test(txt))) { gesagt.add(h.id); await sag(h.t); }
    }
    const textVon = e => [e.icon, e.quelle, e.feld, e.wert].join(' ');
    async function sag(t) {
      if (!t) return;
      const nr0 = lauf;
      const f = PHASE_FARBE[aktSchritt] || 'var(--orange)';
      const badge = () => el('span', { class: 'lb-ph-schritt' }, textSchritt.textContent);
      text.textContent = t;
      // die Karte dieser Phase: gibt es sie noch nicht, kommt sie oben dazu und die früheren rutschen nach unten
      let karteP = phasen.querySelector('.lb-ph[data-s="' + aktSchritt + '"]');
      const zeile = el('li', { class: 'lb-ph-satz' }, t);
      const rein = () => {
        if (!karteP) {
          karteP = el('li', { class: 'lb-ph', 'data-s': aktSchritt, style: '--kf:' + f }, badge(), el('ul', { class: 'lb-ph-saetze' }));
          const alt = Array.from(phasen.children), vorher = alt.map(x => x.getBoundingClientRect().top);
          alt.forEach(x => x.classList.remove('aktiv'));
          phasen.prepend(karteP);
          if (!reduce) alt.forEach((x, n) => { const d = vorher[n] - x.getBoundingClientRect().top; if (d) x.animate([{ transform: 'translateY(' + d + 'px)' }, { transform: 'none' }], { duration: 450, easing: 'cubic-bezier(.3,0,.2,1)' }); });
        }
        karteP.classList.add('aktiv');
        karteP.querySelectorAll('.lb-ph-satz.neu').forEach(x => x.classList.remove('neu'));
        zeile.classList.add('neu');
        karteP.querySelector('.lb-ph-saetze').append(zeile);
      };
      if (reduce) { rein(); return; }
      ansageWeg();
      const karte = el('div', { class: 'lb-ansage', style: '--kf:' + f, 'aria-hidden': 'true' }, badge(), el('p', {}, t));
      ov.classList.add('ansage'); ov.append(karte);
      await warte(Math.max(2600, t.length * 45));
      if (lauf !== nr0 || !karte.isConnected) { karte.remove(); return; }
      ov.classList.remove('ansage');
      zeile.classList.add('wartet');
      rein();
      phasen.scrollTop = 0;
      const a = karte.getBoundingClientRect(), b = zeile.getBoundingClientRect();
      const dx = (b.left + b.width / 2) - (a.left + a.width / 2), dy = (b.top + b.height / 2) - (a.top + a.height / 2);
      const an = karte.animate([{ transform: 'translate(-50%, -50%)' }, { transform: 'translate(calc(-50% + ' + dx + 'px), calc(-50% + ' + dy + 'px)) scale(' + (b.width / a.width) + ')', opacity: .4 }],
        { duration: 650, easing: 'cubic-bezier(.5,0,.3,1)', fill: 'forwards' });
      try { await an.finished; } catch (e) { /* abgebrochen */ }
      karte.remove(); zeile.classList.remove('wartet');
    }
    const btnZu = el('button', { class: 'btn ghost small', onclick: zu }, '✕ Schließen');
    const btnEnde = el('button', { class: 'btn ghost small', onclick: () => { lauf++; ende(); } }, '⏭ Zum Schluss');
    const ov = el('div', { class: 'lb-overlay', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Animation: Was mit den Daten passiert' },
      el('div', { class: 'lb-leiste' }, el('span', { class: 'plakette' }, '📖'), el('strong', { class: 'lb-leiste-titel' }, lb.titel || 'Lorebook'), el('span', { class: 'lb-leiste-datei' }, lb.datei || ''), fortschritt, el('span', { class: 'lb-knoepfe' }, btnEnde, btnZu)),
      text, buehne);
    document.body.appendChild(ov);
    document.addEventListener('keydown', esc);
    window.addEventListener('resize', resize);
    btnZu.focus();

    async function fliege(von, nach, inhalt, dauer) {
      if (reduce) return;
      const a = von.getBoundingClientRect(), b = nach.getBoundingClientRect();
      const f = el('div', { class: 'lb-flug' }, inhalt);
      ov.appendChild(f);
      const x0 = a.left + a.width / 2 - f.offsetWidth / 2, y0 = a.top + a.height / 2 - f.offsetHeight / 2;
      const x1 = b.left + b.width / 2 - f.offsetWidth / 2, y1 = b.top + b.height / 2 - f.offsetHeight / 2;
      const an = f.animate([{ transform: 'translate(' + x0 + 'px,' + y0 + 'px) scale(1.3)' }, { transform: 'translate(' + x1 + 'px,' + y1 + 'px) scale(.8)' }],
        { duration: dauer, easing: 'cubic-bezier(.5,0,.3,1)', fill: 'forwards' });
      try { await an.finished; } catch (e) { /* abgebrochen */ }
      f.remove();
    }

    // Ein Lorebook, das wächst: innen was aus dem Chat kommt (bzw. von außen ergänzt oder erraten wird), außen der digitale Fußabdruck.
    // Mit lb.tuer steht links zusätzlich die „Tür“ (Luise), über die die Gruppe an das eigentliche Ziel (Sabrina) herankommt.
    const T = lb.tuer, TX = 105;
    const LG = LOGIN, W = LG ? 1450 : 1240, H = 880, CX = T ? 720 : 620, CY = 440, LX = 1355;
    const BOGEN = T ? { a0: -8 * Math.PI / 9, span: 16 * Math.PI / 9 } : { a0: -Math.PI / 2, span: 2 * Math.PI };
    const INNEN = T ? { rx: 265, ry: 215 } : { rx: 325, ry: 210 }, AUSSEN = T ? { rx: 445, ry: 385 } : { rx: 530, ry: 380 };
    // Farben je Herkunft – sichtbar, ohne die Einträge lesen zu müssen
    const KAT = {
      erzaehlt: { farbe: '#FF8A5B', icon: '💬', label: T ? 'von ' + T.ziel + ' erzählt' : 'selbst erzählt' },
      erraten: { farbe: '#A57C9E', icon: '🔑', label: 'erraten' },
      gefunden: { farbe: '#4F9EA0', icon: '🔎', label: 'woanders gefunden' }
    };
    if (LG) KAT.geholt = { farbe: '#D94F7C', icon: '🔓', label: 'mit dem Passwort geholt' };
    KAT.technik = { farbe: '#7F95C2', icon: '📡', label: 'technisch ausgespäht' };
    const helfer = ['acc_7731', 'ghost.22', 'n0_name', 'xx_4040', 'k1ng_lnz'];
    const eintraege = chat.steckbrief.filter(f => !(T && f.buch === 'tuer')).map(f => {
      const i = (f.bei || []).length ? chat.messages.findIndex(m => (m.phase || 0) < 4 && f.bei.some(b => heu(m).includes(b)) && (!f.nurIch || m.t === 'v')) : -1;
      if (i >= 0) { const th = themeAt(chat, i); return { f, feld: f.feld, wert: f.wert, i, quelle: PLATTFORM[th].split(' ·')[0], icon: PLATTFORM_ICON[th] || '💬', zitat: ausschnitt(chat.messages[i], f.bei), wer: chat.contact }; }
      const q = (f.extern || [])[0];
      return { f, feld: f.feld, wert: f.wert, quelle: q, icon: qIcon(q), extern: true };
    }).concat((lb.extra || []).map(x => ({ feld: x.feld, wert: x.wert, quelle: x.quelle, icon: qIcon(x.quelle), extern: true })));
    const katVon = e => e.f && e.f.aus ? 'erraten' : e.extern ? 'gefunden' : 'erzaehlt';
    const ausChat = eintraege.filter(e => !e.extern).sort((a, b) => a.i - b.i);
    // Was im Chat stand UND auch draußen zu finden ist, bestätigt jemand anderer (z. B. Geburtsdatum über Google)
    const bestaetigt = ausChat.filter(e => (e.f.extern || []).length).map(e => ({ ergaenzt: e, quelle: e.f.extern[0], icon: qIcon(e.f.extern[0]) }));
    const vonAussen = bestaetigt.concat(eintraege.filter(e => e.extern && !(e.f && e.f.aus)));
    const erraten = eintraege.filter(e => e.f && e.f.aus);
    const proQuelle = {}; let h = 0;
    vonAussen.concat(erraten).forEach(e => { if (!proQuelle[e.quelle]) proQuelle[e.quelle] = helfer[h++ % helfer.length]; e.wer = proQuelle[e.quelle]; });
    const reihe = ausChat.concat(vonAussen, erraten);
    const knotenReihe = reihe.filter(e => !e.ergaenzt);
    knotenReihe.forEach((e, j) => {
      e.w = BOGEN.a0 + (j + .5) * BOGEN.span / knotenReihe.length;
      e.x = CX + INNEN.rx * Math.cos(e.w); e.y = CY + INNEN.ry * Math.sin(e.w);
    });
    bestaetigt.forEach(e => { e.x = e.ergaenzt.x; e.y = e.ergaenzt.y; });
    // Fußabdruck außen: jeder Fund landet möglichst nahe bei dem Eintrag, zu dem er gehört
    const FA = (lb.fussabdruck || {}).quellen || [];
    (function verteile() {
      const n = FA.length; if (!n) return;
      FA.forEach((q, k) => { const a = knotenReihe.find(e => e.feld === q.anker); q.wunsch = a ? a.w : BOGEN.a0 + (k + .5) * BOGEN.span / n; });
      const sortiert = FA.slice().sort((a, b) => a.wunsch - b.wunsch);
      if (T) sortiert.forEach((q, k) => { q.w = BOGEN.a0 + (k + .5) * BOGEN.span / n; });
      else {
        let best = null;
        for (let t = 0; t < 24; t++) {
          const off = -Math.PI / 2 + t * (2 * Math.PI / n) / 24;
          for (let rr = 0; rr < n; rr++) {
            const ws = sortiert.map((q, k) => off + ((k + rr) % n) * 2 * Math.PI / n);
            let sum = 0;
            sortiert.forEach((q, k) => { let d = Math.abs(ws[k] - q.wunsch) % (2 * Math.PI); if (d > Math.PI) d = 2 * Math.PI - d; sum += d * d; });
            if (!best || sum < best.sum) best = { sum, ws };
          }
        }
        sortiert.forEach((q, k) => { q.w = best.ws[k]; });
      }
      FA.forEach(q => { q.x = CX + AUSSEN.rx * Math.cos(q.w); q.y = CY + AUSSEN.ry * Math.sin(q.w); });
    })();
    // Einträge im Lorebook der „Tür“: aus dem Chat, untereinander links
    const tuerE = !T ? [] : T.vorher.concat(T.nachher).map((f, j) => {
      const i = chat.messages.findIndex(m => f.bei.some(b => heu(m).includes(b)));
      const th = themeAt(chat, Math.max(0, i));
      return { f, feld: f.feld, wert: f.wert, i, quelle: PLATTFORM[th].split(' ·')[0], icon: PLATTFORM_ICON[th] || '💬', zitat: f.zitat || (i >= 0 ? ausschnitt(chat.messages[i], f.bei) : ''), wer: chat.contact,
        x: TX, y: [80, 200, 320, 560, 680, 800][j] };
    });
    // zweite Spalte im Lorebook der „Tür“: erzählt (Chat), gefunden (Netz), erraten (Erraten), mit dem Passwort geholt (Passwort)
    const TX2 = 262;
    const tuerM = !T ? [] : (T.mehr || []).map((f, j) => {
      const i = f.bei ? chat.messages.findIndex(m => f.bei.some(b => heu(m).includes(b))) : -1;
      const th = themeAt(chat, Math.max(0, i));
      return { f, art: f.art, feld: f.feld, wert: f.wert, i, quelle: f.quelle || (f.art === 'erraten' ? 'erraten' : PLATTFORM[th].split(' ·')[0]),
        icon: f.icon || (f.art === 'erraten' ? '🔑' : PLATTFORM_ICON[th] || '💬'), zitat: i >= 0 ? ausschnitt(chat.messages[i], f.bei) : '', wer: chat.contact,
        x: TX2, y: [80, 300, 560, 800][j] };
    });
    const tuerArt = a => tuerM.filter(e => e.art === a);

    let map, inhalt, svg, zentrum, tuerBuch, mitglieder, phasen, legende, zahl;
    const zaehl = { erzaehlt: 0, erraten: 0, gefunden: 0, geholt: 0, technik: 0 };
    function zaehle(k) {
      zaehl[k]++;
      const b = legende.querySelector('[data-k="' + k + '"] b');
      b.textContent = zaehl[k]; b.classList.remove('plus'); void b.offsetWidth; b.classList.add('plus');
      const n = Object.values(zaehl).reduce((a, b) => a + b, 0);
      zahl.textContent = n + (n === 1 ? ' Eintrag' : ' Einträge');
      zahl.classList.remove('plus'); void zahl.offsetWidth; zahl.classList.add('plus');
    }
    // ein Eintrag als Karte, Farbe nach Herkunft
    function knoten(e, k, cls) {
      const n = el('div', { class: 'lb-knoten k-' + k + (cls || ''), style: '--pc:' + KAT[k].farbe + ';left:' + e.x + 'px;top:' + e.y + 'px' },
        el('div', { class: 'lb-kq' }, e.icon + ' ' + e.quelle), el('div', { class: 'lb-kf' }, e.feld), el('div', { class: 'lb-kw' }, e.wert || '✔'));
      inhalt.insertBefore(n, zentrum);
      return n;
    }
    function buehneBauen() {
      buehne.innerHTML = '';
      mitglieder = el('div', { class: 'lb-mitglieder' }, el('span', { class: 'lb-mg-titel' }, '👥 Arbeiten mit:'));
      svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.setAttribute('class', 'lb-linien'); svg.style.width = W + 'px'; svg.style.height = H + 'px';
      zahl = el('div', { class: 'lb-zahl' }, '0 Einträge');
      zentrum = el('div', { class: 'lb-zentrum' + (T ? ' gross versteckt' : ''), style: 'left:' + CX + 'px;top:' + CY + 'px' }, el('div', { class: 'lb-ztitel' }, '📖 Lorebook'), el('div', { class: 'lb-zname' }, lb.ziel || ''),
        lb.reichweite ? el('div', { class: 'lb-reichweite' }, lb.reichweite) : null, zahl);
      inhalt = el('div', { class: 'lb-inhalt', style: 'transform-origin:' + W / 2 + 'px ' + CY + 'px' }, svg, zentrum);
      if (T) inhalt.append(tuerBuch = el('div', { class: 'lb-zentrum tuer', style: 'left:' + TX + 'px;top:' + CY + 'px' }, el('div', { class: 'lb-ztitel' }, '📖 Lorebook'), el('div', { class: 'lb-zname' }, T.ziel)));
      map = el('div', { class: 'lb-map', style: 'width:' + W + 'px;height:' + H + 'px' }, inhalt);
      const wrap = el('div', { class: 'lb-map-wrap' }, map);
      legende = el('div', { class: 'lb-legende' }, el('span', { class: 'lb-leg-titel' }, 'Woher?'), Object.entries(KAT).map(([k, v]) =>
        el('span', { class: 'lb-leg', style: '--pc:' + v.farbe, 'data-k': k }, el('i'), v.icon + ' ' + v.label + ' ', el('b', {}, '0'))));
      phasen = el('ol', { class: 'lb-phasen-liste' });
      buehne.append(el('div', { class: 'lb-flaeche' }, mitglieder, legende, wrap),
        el('aside', { class: 'lb-phasen' }, el('div', { class: 'lb-phasen-titel' }, '📖 So entsteht das Lorebook'), phasen));
      // passt in Breite und Höhe (Beamer), aber nie kleiner als 72 %
      skaliere = () => { const s = Math.min(1, wrap.clientWidth / W, Math.max(.72, (window.innerHeight - 290) / H)); map.style.transform = 'scale(' + s + ')'; wrap.style.height = (H * s) + 'px'; };
      skaliere();
    }
    function linie(x1, y1, x2, y2, cls, f) {
      const l = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      [['x1', x1], ['y1', y1], ['x2', x2], ['y2', y2]].forEach(([k, v]) => l.setAttribute(k, v));
      l.setAttribute('class', 'lb-l ' + (cls || ''));
      if (f) l.style.stroke = f;
      svg.appendChild(l);
      return l;
    }
    const avatar = wer => el('span', { class: 'lb-av', style: '--pc:' + farbe(wer) }, wer.replace(/[^a-z0-9]/gi, '').slice(0, 1).toUpperCase());
    function mitglied(wer) {
      const m = el('span', { class: 'lb-mg' + (wer === chat.contact ? ' taeter' : ''), style: '--pc:' + farbe(wer), 'data-wer': wer }, avatar(wer), el('span', {}, wer), el('span', { class: 'lb-mg-tippt' }, '✍️ schreibt …'));
      mitglieder.append(m);
    }
    const schreibt = (wer, ja) => mitglieder.querySelectorAll('.lb-mg').forEach(m => m.classList.toggle('aktiv', ja && m.dataset.wer === wer));
    function eintrag() { /* früher: Verlauf-Spalte; jetzt zeigt die Spalte die Phasen */ }

    let cursor = {};
    // wer neu mitarbeitet, erscheint oben in der Leiste – ohne Mauszeiger
    const dabei = wer => {
      if (!mitglieder.querySelector('.lb-mg[data-wer="' + wer + '"]')) { mitglied(wer); eintrag(wer, 'ist beigetreten', ''); }
    };
    const holeCursor = wer => {
      if (!cursor[wer]) {
        const c = el('div', { class: 'lb-cursor' + (wer === chat.contact ? ' taeter' : ''), style: '--pc:' + farbe(wer) + ';left:' + zentrum.style.left + ';top:' + (parseFloat(zentrum.style.top) + 60) + 'px' },
          el('span', { class: 'lb-pfeil' }, '▲'), el('span', { class: 'lb-name' }, wer), el('div', { class: 'lb-sprech' }));
        inhalt.append(c); cursor[wer] = c;
        if (!mitglieder.querySelector('.lb-mg[data-wer="' + wer + '"]')) {
          mitglied(wer);
          eintrag(wer, wer === chat.contact ? 'hat das Lorebook angelegt' : 'ist beigetreten', '');
        }
      }
      return cursor[wer];
    };

    // ein Eintrag im Lorebook: vom Chatkontakt mit Mauszeiger, von den anderen ohne; false = Animation abgebrochen
    async function eintragen(e, nr) {
      const vomTaeter = e.wer === chat.contact;
      if (!vomTaeter) {
        // Ergänzen und Überprüfen durch die anderen: kein Mauszeiger, der Eintrag erscheint einfach
        Object.values(cursor).forEach(c => c.classList.add('weg'));
        dabei(e.wer); schreibt(e.wer, true);
        await warte(350); if (lauf !== nr) return false;
        if (e.ergaenzt) {
          e.ergaenzt.el.append(el('div', { class: 'lb-kplus', style: '--pc:' + KAT.gefunden.farbe }, '✔ auch ' + e.icon + ' ' + e.quelle));
          e.ergaenzt.el.classList.add('glueht');
          eintrag(e.wer, 'hat „' + e.ergaenzt.feld + '“ überprüft', '✔ ' + e.icon + ' ' + e.quelle);
          await warte(900); if (lauf !== nr) return false;
          e.ergaenzt.el.classList.remove('glueht'); schreibt(e.wer, false);
          return true;
        }
        const quelleE = e.f && e.f.aus ? reihe.find(r => r.feld === e.f.aus) : null;
        const k = katVon(e);
        linie(CX, CY, e.x, e.y, '', KAT[k].farbe);
        if (quelleE) { linie(quelleE.x, quelleE.y, e.x, e.y, 'aus'); quelleE.el.classList.add('glueht'); }
        e.el = knoten(e, k, quelleE ? ' erraten' : '');
        zaehle(k);
        eintrag(e.wer, quelleE ? 'hat „' + e.feld + '“ erraten' : 'hat „' + e.feld + '“ ergänzt', e.icon + ' ' + e.quelle);
        await warte(quelleE ? 1500 : 750); if (lauf !== nr) return false;
        await hinweis(textVon(e)); if (lauf !== nr) return false;
        if (quelleE) quelleE.el.classList.remove('glueht');
        schreibt(e.wer, false);
        return true;
      }
      const c = holeCursor(e.wer);
      if (c.classList.contains('weg')) c.classList.remove('weg');
      schreibt(e.wer, true);
      await warte(250); if (lauf !== nr) return false;
      const sp = c.querySelector('.lb-sprech');
      sp.textContent = e.zitat ? e.icon + ' ' + e.quelle + ': „' + e.zitat + '“' : e.icon + ' ' + e.quelle + (e.f && e.f.aus ? ' · aus „' + e.f.aus + '“' : ' · gefunden');
      c.classList.toggle('links', e.x > W * .6);
      sp.classList.add('da');
      c.style.left = e.x + 'px'; c.style.top = (e.y + 34) + 'px';
      await warte(1100); if (lauf !== nr) return false;
      const quelleE = e.f && e.f.aus ? reihe.find(r => r.feld === e.f.aus) : null;
      const k = katVon(e);
      linie(CX, CY, e.x, e.y, '', KAT[k].farbe);
      if (quelleE) linie(quelleE.x, quelleE.y, e.x, e.y, 'aus');
      eintrag(e.wer, quelleE ? 'hat „' + e.feld + '“ erraten' : 'hat „' + e.feld + '“ eingetragen', e.icon + ' ' + e.quelle);
      e.el = knoten(e, k, quelleE ? ' erraten' : '');
      zaehle(k);
      if (quelleE) quelleE.el.classList.add('glueht');
      await warte(quelleE ? 1600 : 700); if (lauf !== nr) return false;
      sp.classList.remove('da'); schreibt(e.wer, false);
      await hinweis(textVon(e)); if (lauf !== nr) return false;
      if (quelleE) quelleE.el.classList.remove('glueht');
      return true;
    }

    // Eintrag in der zweiten Spalte der „Tür“ durch die anderen (ohne Mauszeiger)
    async function tuerNeben(e, k, wer, nr) {
      if (!e) return true;
      Object.values(cursor).forEach(c => c.classList.add('weg'));
      dabei(wer); schreibt(wer, true);
      await warte(450); if (lauf !== nr) return false;
      const q = e.f.aus ? tuerE.find(x => x.feld === e.f.aus) : e.f.anker ? tuerE.find(x => x.feld === e.f.anker) : null;
      const pw = k === 'geholt' ? tuerArt('erraten')[0] : null;
      linie(TX, CY, e.x, e.y, '', KAT[k].farbe);
      if (q && q.el) { linie(q.x, q.y, e.x, e.y, 'aus'); q.el.classList.add('glueht'); }
      if (pw && pw.el) pw.el.classList.add('glueht');
      e.el = knoten(e, k, ' tuer-k' + (k === 'erraten' ? ' erraten' : k === 'geholt' ? ' login' : ''));
      await warte(1500); if (lauf !== nr) return false;
      await hinweis(textVon(e)); if (lauf !== nr) return false;
      if (q && q.el) q.el.classList.remove('glueht');
      if (pw && pw.el) pw.el.classList.remove('glueht');
      schreibt(wer, false);
      return true;
    }

    async function akt1(nr) {
      buehneBauen();
      schritt('Chat');
      cursor = {};
      // ein Eintrag im Lorebook der „Tür“
      async function tuerEintrag(e) {
        const c = holeCursor(e.wer), sp = c.querySelector('.lb-sprech');
        schreibt(e.wer, true);
        sp.textContent = e.icon + ' ' + e.quelle + ': „' + e.zitat + '“';
        c.classList.remove('links'); sp.classList.add('da');
        c.style.left = e.x + 'px'; c.style.top = (e.y + 34) + 'px';
        await warte(1300); if (lauf !== nr) return false;
        linie(TX, CY, e.x, e.y, '', KAT.erzaehlt.farbe);
        eintrag(e.wer, 'hat „' + e.feld + '“ eingetragen', '📖 ' + T.ziel + ' · ' + e.icon + ' ' + e.quelle);
        e.el = knoten(e, 'erzaehlt', ' tuer-k' + (e.f.zugang ? ' zugang' : ''));
        await warte(700); if (lauf !== nr) return false;
        sp.classList.remove('da'); schreibt(e.wer, false);
        return true;
      }
      if (T) {
        await sag(chat.contact + ' legt zuerst ein Lorebook über ' + T.ziel + ' an und trägt ein, was ' + T.ziel + ' im Chat verrät.'); if (lauf !== nr) return;
        holeCursor(chat.contact);
        await warte(1600); if (lauf !== nr) return;
        for (const e of tuerE.slice(0, T.vorher.length)) {
          if (!await tuerEintrag(e)) return;
          if (e.f.zugang) {
            await sag('Und dann fällt ein Name: ' + lb.ziel + '. ' + (lb.zielText || 'Beliebt, Klassensprecherin, ' + (lb.reichweite || '').replace(/^\S+\s/, '')) + '. Viel interessanter als ' + T.ziel + '.'); if (lauf !== nr) return;
            e.el.classList.add('glueht');
            await warte(1400); if (lauf !== nr) return;
            linie(TX + 80, CY, CX - 115, CY, 'zugang');
            inhalt.append(el('div', { class: 'lb-zugang', style: 'left:' + ((TX + CX) / 2 - 20) + 'px;top:' + (CY - 26) + 'px' }, T.zugang));
            zentrum.classList.remove('versteckt');
            eintrag(chat.contact, 'hat das Lorebook „' + lb.ziel + '“ angelegt', '🔗 verknüpft mit ' + T.ziel);
            await warte(2600); if (lauf !== nr) return;
            e.el.classList.remove('glueht');
          }
        }
        await sag('Alles, was ' + T.ziel + ' über ' + lb.ziel + ' erzählt, landet jetzt in ' + lb.ziel + 's Lorebook.'); if (lauf !== nr) return;
        await warte(1200); if (lauf !== nr) return;
      } else {
        await sag(chat.contact + ' legt ein Lorebook über ' + (lb.ziel || 'die Person') + ' an und trägt ein, was im Chat verraten wurde.'); if (lauf !== nr) return;
        holeCursor(chat.contact);
        await warte(1600); if (lauf !== nr) return;
      }
      for (const e of ausChat) if (!await eintragen(e, nr)) return;
      if (T) {
        await sag('Und ' + T.ziel + '? Sie hat ihren Zweck erfüllt – und wird jetzt selbst zum Druckmittel.'); if (lauf !== nr) return;
        await warte(1500); if (lauf !== nr) return;
        for (const e of tuerE.slice(T.vorher.length).concat(tuerArt('erzaehlt'))) if (!await tuerEintrag(e)) return;
      }
      // Phase „Netz“: die anderen ergänzen und bestätigen, was woanders zu finden ist (türkis)
      schritt('Netz');
      await sag('Dann kommen andere aus dem Netzwerk dazu. Jede*r sucht woanders weiter – und trägt ein, was er oder sie findet.'); if (lauf !== nr) return;
      await warte(900); if (lauf !== nr) return;
      for (const e of vonAussen) if (!await eintragen(e, nr)) return;
      for (const e of tuerArt('gefunden')) if (!await tuerNeben(e, 'gefunden', helfer[1], nr)) return;
      schreibt('', false);
      await sag(T ? 'Über ' + T.ziel + ' kommt die Gruppe an ' + lb.ziel + ' heran – und über ' + lb.ziel + ' an viel mehr Menschen.' : 'Aus vielen kleinen Infos von verschiedenen Plattformen wird ein vollständiges Bild.'); if (lauf !== nr) return;
      await warte(2600);
    }

    // Welle 2: der digitale Fußabdruck – kommt im selben Lorebook außen dazu; dann werden die Zusammenhänge sichtbar
    async function akt1b(nr) {
      const fa = lb.fussabdruck;
      if (!fa) return;
      schritt('Netz');
      await sag(fa.titel); if (lauf !== nr) return;
      await warte(1800); if (lauf !== nr) return;
      for (let j = 0; j < fa.quellen.length; j++) {
        const q = fa.quellen[j];
        const wer = helfer[j % helfer.length];
        dabei(wer); schreibt(wer, true);
        await warte(300); if (lauf !== nr) return;
        q.el = knoten(q, 'gefunden', ' fa');
        zaehle('gefunden');
        eintrag(wer, 'hat „' + q.feld + '“ ergänzt', q.icon + ' ' + q.quelle + (q.suche ? ' · gesucht: „' + q.suche + '“' : ''));
        await warte(650); if (lauf !== nr) return;
        schreibt(wer, false);
        await hinweis(textVon(q)); if (lauf !== nr) return;
      }
      Object.values(cursor).forEach(c => { c.classList.add('weg'); setTimeout(() => c.remove(), 500); });
      cursor = {};
      // Zusammenhänge: zwischen zwei Funden gebogen, zwischen Fund und Chat-Eintrag gerade
      await sag(fa.linkText || 'Und jetzt wird sichtbar, wie alles zusammenhängt.'); if (lauf !== nr) return;
      await warte(1400); if (lauf !== nr) return;
      inhalt.classList.add('verbinden');
      // Beschriftungen sollen keine Karte und keine andere Beschriftung verdecken
      const belegt = Array.from(inhalt.querySelectorAll('.lb-knoten, .lb-zentrum, .lb-zugang')).map(k => ({ x: parseFloat(k.style.left), y: parseFloat(k.style.top), w: k.offsetWidth, h: k.offsetHeight }));
      const frei = (x, y, w, h) => x - w / 2 > 4 && x + w / 2 < W - 4 && y - h / 2 > 4 && y + h / 2 < H - 4 &&
        !belegt.some(o => Math.abs(o.x - x) < (o.w + w) / 2 + 4 && Math.abs(o.y - y) < (o.h + h) / 2 + 3);
      function freierPlatz(a, b, kx, ky, w, h) {
        const pkt = t => [(1 - t) * (1 - t) * a.x + 2 * t * (1 - t) * kx + t * t * b.x, (1 - t) * (1 - t) * a.y + 2 * t * (1 - t) * ky + t * t * b.y];
        const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
        for (const d of [0, 18, -18, 36, -36, 56, -56, 80, -80]) for (const t of [.5, .4, .6, .3, .7, .2, .8]) {
          const [x, y] = pkt(t);
          if (frei(x + nx * d, y + ny * d, w, h)) return [x + nx * d, y + ny * d];
        }
        return pkt(.5);
      }
      const punkt = id => id.startsWith('feld:') ? knotenReihe.find(e => e.feld === id.slice(5)) : fa.quellen.find(q => q.id === id);
      for (const l of fa.links || []) {
        const a = punkt(l.von), b = punkt(l.nach);
        if (!a || !b || !a.el || !b.el) continue;
        const beide = !l.nach.startsWith('feld:') && !l.von.startsWith('feld:');
        // zwei Funde: Bogen nach außen, damit die Linie nicht quer durchs Buch läuft
        const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, zug = beide ? -.45 : 0;
        const kx = Math.min(W - 30, Math.max(30, mx + (CX - mx) * zug)), ky = Math.min(H - 20, Math.max(20, my + (CY - my) * zug));
        const pfad = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        pfad.setAttribute('d', 'M' + a.x + ' ' + a.y + ' Q' + kx + ' ' + ky + ' ' + b.x + ' ' + b.y);
        pfad.setAttribute('class', 'lb-l verbindung');
        svg.appendChild(pfad);
        a.el.classList.add('glueht'); b.el.classList.add('glueht');
        const lab = el('div', { class: 'lb-verb' }, '🔗 ' + l.label);
        inhalt.append(lab);
        const [lx, ly] = freierPlatz(a, b, kx, ky, lab.offsetWidth, lab.offsetHeight);
        lab.style.left = lx + 'px'; lab.style.top = ly + 'px';
        belegt.push({ x: lx, y: ly, w: lab.offsetWidth, h: lab.offsetHeight });
        await warte(1250); if (lauf !== nr) return;
        await hinweis(l.label); if (lauf !== nr) return;
        a.el.classList.remove('glueht'); b.el.classList.remove('glueht');
      }
      await hinweis(true); if (lauf !== nr) return;   // was in diesem Chat nicht vorkam, kommt jetzt
      // Was die Freundschaftsvorschläge verraten: wen die Person kennt – ein Netz aus Beziehungen
      const nz = fa.netz;
      if (nz) {
        await warte(400); if (lauf !== nr) return;
        schritt('Vorschläge');
        await sag(nz.frage); if (lauf !== nr) return;
        inhalt.classList.add('gedimmt');
        const NW = 600, NH = 430, MX = NW / 2, MY = NH / 2;
        const liste = el('div', { class: 'lb-nz-liste' });
        const netzSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        netzSvg.setAttribute('viewBox', '0 0 ' + NW + ' ' + NH); netzSvg.setAttribute('class', 'lb-nz-svg');
        const netzFl = el('div', { class: 'lb-nz-netz' }, netzSvg,
          el('div', { class: 'lb-nz-p mitte', style: 'left:' + MX + 'px;top:' + MY + 'px' }, el('span', { class: 'lb-nz-av' }, nz.mitte.slice(0, 1)), el('b', {}, nz.mitte)));
        const fazit = el('div', { class: 'lb-nz-fazit' });
        const box = el('div', { class: 'lb-netz', style: 'left:' + W / 2 + 'px;top:' + CY + 'px' },
          el('div', { class: 'lb-nz-kopf' }, '👥 ' + nz.frage),
          el('div', { class: 'lb-nz-reihe' },
            el('div', { class: 'lb-nz-handy' }, el('div', { class: 'lb-vs-wo' }, '📱 ' + nz.handy), el('div', { class: 'lb-vs-titel' }, 'Personen, die du kennen könntest'), liste),
            el('div', { class: 'lb-nz-pfeil', 'aria-hidden': 'true' }, '➜'),
            netzFl),
          fazit);
        map.append(box);
        { const r = box.getBoundingClientRect(); if (r.top < 0 || r.bottom > innerHeight) box.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }
        const pos = {};
        const n = nz.personen.length;
        for (let j = 0; j < n; j++) {
          const pp = nz.personen[j];
          // 1) der Vorschlag am Handy
          liste.append(el('div', { class: 'lb-vs-p' },
            el('span', { class: 'lb-vs-av', style: '--pc:#7F95C2' }, pp.name.replace(/[^a-z]/gi, '').slice(0, 1).toUpperCase()),
            el('span', { class: 'lb-vs-txt' }, el('b', {}, pp.name), el('small', {}, '👥 ' + pp.grund)),
            el('span', { class: 'lb-vs-btn' }, 'Folgen')));
          for (let t = 0; t < 5; t++) { await warte(100); if (lauf !== nr) return; }
          // 2) … und was er verrät: eine Beziehung im Netz
          // Alle im Kreis um die Mitte; wer über jemand anderen kommt (an), sitzt im Platz gleich daneben
          const reihe = [];
          nz.personen.filter(q => !q.an).forEach(q => { reihe.push(q); nz.personen.filter(d => d.an === q.name).forEach(d => reihe.push(d)); });
          const w = -Math.PI / 2 + (reihe.indexOf(pp) + .5) * 2 * Math.PI / reihe.length;
          const von = pp.an && pos[pp.an] ? pos[pp.an] : { x: MX, y: MY };
          const x = MX + 235 * Math.cos(w), y = MY + 160 * Math.sin(w);
          pos[pp.name] = { x, y };
          const l = document.createElementNS('http://www.w3.org/2000/svg', 'line');
          [['x1', von.x], ['y1', von.y], ['x2', x], ['y2', y]].forEach(([k, v]) => l.setAttribute(k, v));
          l.setAttribute('class', 'lb-l');
          netzSvg.appendChild(l);
          netzFl.append(el('div', { class: 'lb-nz-p', style: 'left:' + x + 'px;top:' + y + 'px' }, el('span', { class: 'lb-nz-av klein' }, pp.name.replace(/[^a-z]/gi, '').slice(0, 1).toUpperCase()), el('b', {}, pp.name)),
            el('div', { class: 'lb-nz-bez', style: 'left:' + (von.x + (x - von.x) * (pp.an ? .5 : .55)) + 'px;top:' + (von.y + (y - von.y) * (pp.an ? .5 : .55)) + 'px' }, pp.beziehung));
          eintrag(helfer[j % helfer.length], 'kennt jetzt: ' + pp.beziehung.replace(/^\S+\s/, ''), '👥 ' + pp.name);
          for (let t = 0; t < 9; t++) { await warte(100); if (lauf !== nr) return; }
        }
        fazit.textContent = nz.fazit;
        fazit.classList.add('da');
        for (let t = 0; t < Math.max(40, Math.round(nz.fazit.length * .45)); t++) { await warte(100); if (lauf !== nr) return; }
        box.classList.add('weg'); inhalt.classList.remove('gedimmt');
        await warte(300); box.remove();
      }
      // Phase „Erraten“: aus dem, was schon drinsteht, wird mehr erschlossen (lila) – z. B. das Passwort
      if (erraten.length) {
        schritt('Erraten');
        await sag('Aus dem, was schon drinsteht, lässt sich noch mehr erraten.'); if (lauf !== nr) return;
        for (const e of erraten) if (!await eintragen(e, nr)) return;
        for (const e of tuerArt('erraten')) if (!await tuerNeben(e, 'erraten', helfer[0], nr)) return;
        schreibt('', false);
      }
      if (LOGIN) { await akt1c(nr); if (lauf !== nr) return; }
      await technik(nr); if (lauf !== nr) return;
      schritt('Teilen');
      const n = Object.values(zaehl).reduce((a, b) => a + b, 0), m = n - zaehl.erzaehlt;
      await sag(fa.schluss.replace('{n}', n).replace('{m}', m)); if (lauf !== nr) return;
      legende.classList.add('hervor');
      zahl.classList.add('gross');
      await warte(2800);
    }

    // Mit dem erratenen Passwort in die Konten – rechts eine eigene Spalte, jedes geknackte Konto bringt neue Einträge
    async function akt1c(nr) {
      const L = LOGIN;
      schritt('Passwort');
      const pw = knotenReihe.find(e => e.f && e.f.aus && /passwort/i.test(e.feld));
      await sag(L.text); if (lauf !== nr) return;
      if (pw) pw.el.classList.add('glueht');
      const kopf = { x: LX, y: 70, icon: '🔑', quelle: 'Passwort aus dem Lorebook', feld: 'überall gleich', wert: L.passwort };
      kopf.el = knoten(kopf, 'geholt', ' pw-kopf');
      if (pw) await fliege(pw.el, kopf.el, '🔑', 900);
      await warte(900); if (lauf !== nr) return;
      if (pw) pw.el.classList.remove('glueht');
      const wer = L.wer || helfer[2];
      for (let j = 0; j < L.konten.length; j++) {
        const k = L.konten[j];
        k.x = LX; k.y = 180 + j * 112; k.quelle = k.konto;
        dabei(wer); schreibt(wer, true);
        await warte(450); if (lauf !== nr) return;
        if (k.ok) {
          k.el = knoten(k, 'geholt', ' login');
          zaehle('geholt');
          eintrag(wer, k.verlauf || 'hat sich bei ' + k.konto + ' eingeloggt', '🔑 gleiches Passwort');
          const a = k.anker && knotenReihe.concat(FA).find(e => (e.feld === k.anker || e.id === k.anker) && e.el);
          if (a) {
            a.el.append(el('div', { class: 'lb-kplus', style: '--pc:' + KAT.geholt.farbe }, '🔓 + ' + k.konto));
            a.el.classList.add('glueht');
          }
          await warte(650); if (lauf !== nr) return;
          if (a) a.el.classList.remove('glueht');
        } else {
          k.el = el('div', { class: 'lb-knoten login-nein', style: 'left:' + k.x + 'px;top:' + k.y + 'px' },
            el('div', { class: 'lb-kq' }, k.icon + ' ' + k.konto), el('div', { class: 'lb-kf' }, '✖ kein Zugriff'), el('div', { class: 'lb-kw' }, k.wert));
          inhalt.insertBefore(k.el, zentrum);
          eintrag(wer, 'kommt bei ' + k.konto + ' nicht rein', '🛡️ Code vom Handy verlangt');
          await warte(900); if (lauf !== nr) return;
        }
        schreibt(wer, false);
      }
      // auch in Luises Konten (Chat 3)
      for (const e of tuerArt('geholt')) {
        if (e.f.satz) { await sag(e.f.satz); if (lauf !== nr) return; }
        if (!await tuerNeben(e, 'geholt', wer, nr)) return;
      }
      await sag(L.fazit); if (lauf !== nr) return;
      await warte(Math.max(3500, L.fazit.length * 40));
    }

    // Technisch ausgespäht: IP-Adresse, Heim-WLAN, Phishing – fachlich vorsichtig formuliert
    async function technik(nr) {
      schritt('Technik');
      const TK = lb.technik || {};
      const karten = [
        { i: '🌐', t: 'IP-Adresse', wie: 'über einen präparierten Link im Chat (IP-Logger)', was: TK.ip || 'Ungefährer Ort und Internetanbieter – nicht die genaue Adresse. Damit kann man aber z. B. das Internet zu Hause lahmlegen (DDoS-Angriff).' },
        { i: '📶', t: 'Heim-WLAN', wie: 'nur in Reichweite – also in der Nähe des Hauses (die Adresse steht schon im Lorebook)', was: TK.wlan || 'Ist das WLAN schlecht gesichert, z. B. mit dem Standard-Passwort vom Router, sind Geräte und Daten der ganzen Familie erreichbar – und alles läuft über euren Anschluss.' },
        { i: '🎣', t: 'Phishing-E-Mail', wie: 'gezielt geschrieben, passend zu dem, was im Lorebook steht', was: TK.mail || 'Sie soll dazu bringen, einen Anhang zu öffnen oder etwas zu installieren: Schadsoftware, z. B. einen Trojaner mit Fernzugriff auf das Gerät.' }
      ];
      await sag(TK.text || 'Und dann wird es technisch: Die Gruppe versucht, an Netzwerk und Geräte heranzukommen.'); if (lauf !== nr) return;
      inhalt.classList.add('gedimmt');
      const reihe = el('div', { class: 'lb-tk-reihe' });
      const fazit = el('div', { class: 'lb-nz-fazit' });
      const box = el('div', { class: 'lb-netz lb-technik', style: 'left:' + W / 2 + 'px;top:' + CY + 'px' },
        el('div', { class: 'lb-nz-kopf' }, '📡 Technisch ausgespäht'), reihe, fazit);
      map.append(box);
      for (const k of karten) {
        reihe.append(el('div', { class: 'lb-tk' }, el('span', { class: 'lb-tk-icon' }, k.i), el('b', {}, k.t), el('span', { class: 'lb-tk-wie' }, k.wie), el('span', { class: 'lb-tk-was' }, k.was)));
        zaehle('technik');
        // Boxen zügig nacheinander (2,5 s) – gelesen wird, solange die Tafel danach noch stehen bleibt
        for (let t = 0; t < 25; t++) { await warte(100); if (lauf !== nr) return; }
      }
      fazit.textContent = TK.fazit || 'Was online über jemanden gesammelt wird, führt am Ende bis ins Heimnetz – und auf die Geräte der ganzen Familie.';
      fazit.classList.add('da');
      for (let t = 0; t < 70; t++) { await warte(100); if (lauf !== nr) return; }
      box.classList.add('weg'); inhalt.classList.remove('gedimmt');
      await warte(300); box.remove();
    }

    async function akt2(nr) {
      schritt('Teilen');
      await sag(T ? lb.ziel + 's Lorebook wird geteilt. Mit ' + (lb.reichweite || '').replace(/^\S+\s/, '') + 'n ist sie für die Gruppe viel mehr wert als ' + T.ziel + '.' : 'Dann wird das Lorebook geteilt.'); if (lauf !== nr) return;
      Object.values(cursor).forEach(c => c.classList.add('weg'));
      inhalt.classList.add('klein');
      const zaehler = el('span', { class: 'lb-zaehler' }, '0');
      const vb = lb.verbreitung;
      mitglieder.append(el('span', { class: 'lb-weiter' }, vb ? vb.label : '↪ weitergeleitet an ', zaehler, vb ? vb.einheit : ' Personen'));
      eintrag(chat.contact, 'hat „' + (lb.datei || 'lorebook') + '“ geteilt', '🔗 Link für alle');
      const ring = Array.from({ length: 26 }, (x, j) => {
        const w = -Math.PI / 2 + j * 2 * Math.PI / 26;
        const a = el('span', { class: 'lb-ring-av', style: '--pc:' + FARBEN[j % FARBEN.length] + ';left:' + (W / 2 + 440 * Math.cos(w)) + 'px;top:' + (CY + 300 * Math.sin(w)) + 'px' }, '👤');
        map.append(a); return a;
      });
      await warte(250); if (lauf !== nr) return;
      const stufen = vb ? vb.stufen : [1, 3, 8, 21, 54, 133, 312];
      const kommentare = lb.kommentare || [];
      for (let k = 0; k < stufen.length; k++) {
        zaehler.textContent = stufen[k].toLocaleString('de-DE');
        if (k % 2 === 1) eintrag(helfer[(k >> 1) % helfer.length], vb && k === 1 ? vb.eintrag : 'hat das Lorebook weitergeleitet', '↪ ' + (stufen[k] - stufen[k - 1]).toLocaleString('de-DE') + (vb ? ' Leute mehr' : ' neue Kopien'));
        const frei = ring.filter(a => !a.classList.contains('hat')).sort(() => Math.random() - .5).slice(0, k + 2);
        await Promise.all(frei.map((a, n) => warte(n * 35).then(() => fliege(zentrum, a, '📖', 380)).then(() => a.classList.add('hat'))));
        if (lauf !== nr) return;
        if (kommentare[k] && frei[0]) {
          const a = frei[0];
          const b = el('div', { class: 'lb-kommentar', style: 'left:' + a.style.left + ';top:' + a.style.top }, kommentare[k]);
          map.append(b); setTimeout(() => b.classList.add('weg'), 1800);
        }
        if (k === 3) { await sag(vb ? vb.text : 'Jede Kopie kann weitergeschickt, ergänzt und wieder gegen die Person verwendet werden.'); if (lauf !== nr) return; }
        await warte(260); if (lauf !== nr) return;
      }
      await warte(2600);
    }

    function ende() {
      schritt('fertig');
      ansageWeg(); text.textContent = '';
      ov.querySelector('.lb-leiste-datei').hidden = true;   // am Schluss kein Dateiname
      const spalte = buehne.querySelector('.lb-phasen');
      buehne.innerHTML = '';
      // Das fertige Buch mit Profilbild; rechts bleiben alle Phasen stehen – keine zweite Aufzählung
      const foto = (src, name, cls) => el('span', { class: 'lb-buch-foto' + (cls || '') }, src ? el('img', { src, alt: 'Profilbild von ' + name + ' (KI-generiert)' }) : name.slice(0, 1));
      const buch = el('div', { class: 'lb-buch' + (T ? ' zwei' : '') },
        el('div', { class: 'lb-buch-rand', 'aria-hidden': 'true' }),
        el('div', { class: 'lb-buch-deckel' },
          el('span', { class: 'lb-buch-marke' }, '📖 Lorebook'),
          el('span', { class: 'lb-buch-fotos' }, T ? foto(chat.personImg, T.ziel, ' klein') : null, foto(T ? lb.zielImg : chat.personImg, lb.ziel || vorname(chat))),
          el('b', { class: 'lb-buch-name' }, T ? T.ziel + ' → ' + lb.ziel : (lb.ziel || vorname(chat)))));
      const schluss = el('div', { class: 'lb-schluss' }, buch);
      buehne.append(schluss);
      if (spalte && spalte.querySelector('.lb-ph')) {   // nach „Zum Schluss“ ganz am Anfang bleibt sie weg statt leer
        spalte.classList.add('fertig');
        const liste = spalte.querySelector('.lb-phasen-liste');
        Array.from(liste.children).reverse().forEach(x => { x.classList.remove('aktiv', 'wartet'); liste.append(x); });
        liste.scrollTop = 0;
        buehne.append(spalte);
      }
      requestAnimationFrame(() => requestAnimationFrame(() => schluss.classList.add('da')));
      schluss.append(el('div', { class: 'lb-ende card' },
        el('p', { class: 'gross' }, lb.ende ? lb.ende[0] : 'Gelöscht wird hier nichts.'),
        el('p', {}, lb.ende ? lb.ende[1] : 'Auch wenn der Chat längst gelöscht ist: Kopien liegen bei Leuten, die man nie gesehen hat.'),
        lb.ende ? el('p', { class: 'lb-ende-merk' }, lb.ende[2]) : null,
        el('p', { class: 'small' }, 'Darum: so wenig wie möglich von sich preisgeben – und sofort Hilfe holen, wenn jemand droht. Das Problem bist nicht du, sondern der Täter.'),
        el('div', { class: 'controls', style: 'justify-content:center' },
          el('button', { class: 'btn', onclick: los }, 'Nochmal'),
          el('button', { class: 'btn secondary', onclick: () => {
            zu();
            const z = document.getElementById('sek-r-zurueck');
            if (z) {
              z.open = true; S.zu['r-zurueck'] = false;
              setTimeout(() => z.scrollIntoView({ block: 'start', behavior: 'smooth' }), 80);
              // Chat zur aktuellen Stelle, Erklärung blinkt kurz auf
              const zr = chat.zurueck && chat.zurueck[S.zr.k];
              if (zr && !matchMedia('(max-width: 900px)').matches) setTimeout(() => zeigeNachricht(findeC(chat, zr.bei), false, true), 600);
            }
          } }, 'Weiter'))));
    }

    async function los() {
      const nr = ++lauf;
      gesagt.clear();
      ov.querySelector('.lb-leiste-datei').hidden = false;
      ansageWeg();
      await akt1(nr); if (lauf !== nr) return;
      await akt1b(nr); if (lauf !== nr) return;
      await akt2(nr); if (lauf !== nr) return;
      ende();
    }
    los();
  }

  /* ---------- Fotos groß ansehen ---------- */
  document.addEventListener('click', e => {
    const img = e.target.closest && e.target.closest('.m .foto img');
    if (!img || img.closest('.waehlbar')) return;
    const vorher = document.activeElement;
    const ov = el('div', { class: 'zoom-ov', role: 'dialog', 'aria-modal': 'true', 'aria-label': img.alt || 'Bild' },
      el('img', { src: img.src, alt: img.alt || '' }),
      el('button', { class: 'zoom-zu', type: 'button', 'aria-label': 'Schließen' }, '✕'));
    const zu = () => { ov.remove(); document.removeEventListener('keydown', esc); if (vorher && vorher.focus) vorher.focus(); };
    const esc = ev => { if (ev.key === 'Escape') zu(); };
    ov.addEventListener('click', zu);
    document.addEventListener('keydown', esc);
    document.body.appendChild(ov);
    ov.querySelector('.zoom-zu').focus();
  });

  /* ---------- Start ---------- */
  const pre = params.get('chat');
  if (pre && CHATS.some(c => c.id === pre)) start(pre); else renderChoose();
})();
