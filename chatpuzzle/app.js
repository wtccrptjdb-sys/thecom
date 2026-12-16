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
      nein: {},                  // Übung 3: Situation -> 'mit' | 'aus' | 'nein'
      probiert: {},              // Situation -> schon ausprobierte Antworten
      neuAnim: null,             // Situation, deren Antwort gerade „getippt“ wird
      zu: {}                     // zugeklappte Abschnitte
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
                el('li', {}, el('strong', {}, 'Der Nein-Test: '), 'Was würdest du antworten – und wie reagiert der Täter auf ein Nein?')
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

  // Notfallplan in der Auswertung: einfache Reihenfolge
  const NOTFALL_PLAN = [
    { icon: '✋', wort: 'Stopp', farbe: '#FFCC33', text: 'Nichts mehr schicken, nichts zahlen, keine Aufgaben mehr – auch wenn er droht.' },
    { icon: '📸', wort: 'Beweise sichern', farbe: '#FF8A5B', text: 'Screenshots machen: Name, Datum, Uhrzeit. Den Chat nicht löschen.' },
    { icon: '🗣️', wort: 'Darüber reden', farbe: '#55B077', text: 'Eltern oder einer erwachsenen Vertrauensperson Bescheid sagen. Sofort.' },
    { icon: '🚩', wort: 'Melden & blockieren', farbe: '#7F95C2', text: 'Den Account in der App melden, dann blockieren.' },
    { icon: '☎️', wort: 'Hilfe holen', farbe: '#A57C9E', text: 'Polizei 133 · Rat auf Draht 147 – anonym, kostenlos, rund um die Uhr.' }
  ];
  const neinIdx = chat => (chat.neinTest || []).map(n => chat.messages.findIndex(m => m.t === 'c' && heu(m).includes(n.bei)));
  const nameVon = chat => chat.person.split(',')[0];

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
    (f.extern || []).forEach(q => teile.push(qIcon(q) + ' ' + q));
    return teile.join(' oder ');
  }

  // Aufklappbarer Abschnitt, anfangs zugeklappt (außer „Dein Ergebnis“ und „Für eure Dreiergruppe“); ob er offen ist, bleibt beim Neuzeichnen erhalten.
  // info: true/false = Status „ausgefüllt“/„offen“, Text = eigene Angabe (z. B. Punkte), null = nichts
  function sektion(key, farbe, icon, titel, info, kids, cls) {
    const status = typeof info === 'boolean'
      ? el('span', { class: 'sek-info ' + (info ? 'fertig' : 'offen') }, info ? '✔ ausgefüllt' : 'offen')
      : info != null ? el('span', { class: 'sek-info' }, info) : null;
    const d = el('details', { class: 'card sektion ' + (cls || ''), open: S.zu[key] == null ? ['r-ergebnis', 'r-gruppe'].includes(key) : !S.zu[key], ontoggle: e => { S.zu[key] = !e.target.open; } },
      el('summary', { class: 'card-kopf', style: '--f:' + farbe },
        el('span', { class: 'plakette' }, icon), el('h3', {}, titel),
        el('span', { class: 'sek-pfeil', 'aria-hidden': 'true' }, '▾'),
        status));
    kids.flat().forEach(k => { if (k) d.appendChild(k); });
    return d;
  }

  function renderUebung() {
    const chat = S.chat;
    crumb.textContent = 'Chat-Puzzle · ' + chat.label + ' · Analyse';
    const prevScroll = document.getElementById('feed')?.scrollTop;
    const seitenScroll = window.scrollY;
    app.innerHTML = '';
    const { phone, feed } = phoneShell(chat, 'analyse');
    const kIdx = kartenIdx(chat), nIdx = neinIdx(chat);
    chat.messages.forEach((m, i) => {
      if (m.t === 'noti') return;
      const box = seg(feed, chat, i);
      const node = msgNode(chat, m, i);
      const kn = kIdx.indexOf(i);
      if (kn >= 0) { node.classList.add('karte-msg'); node.appendChild(el('span', { class: 'karte-nr', title: 'Karte ' + (kn + 1) }, String(kn + 1))); }
      const felder = Object.entries(S.sb).filter(([, w]) => w && w.i === i).map(([k]) => chat.steckbrief[k].feld);
      if (felder.length) node.appendChild(el('span', { class: 'sb-tag' }, '📋 ' + felder.join(', ')));
      const nn = nIdx.indexOf(i);
      if (nn >= 0) node.appendChild(el('span', { class: 'sb-tag nt-tag' }, '✋ Nein-Test ' + (nn + 1)));
      if (S.sel === i) node.classList.add('sel');
      if (S.sbAktiv != null && ['c', 'v', 'o'].includes(m.t)) {
        node.classList.add('waehlbar');
        node.addEventListener('click', () => {
          const w = S.sb[S.sbAktiv]; if (w && w.i === i) delete S.sb[S.sbAktiv]; else S.sb[S.sbAktiv] = { i }; S.sbAktiv = null;
          S.sel = null; renderUebung();
        });
      }
      box.appendChild(node);
    });
    if (S.sbAktiv != null) phone.classList.add('waehlen');
    app.append(el('div', { class: 'puzzle' }, phone, el('div', { class: 'side' }, kartenCard(kIdx), steckbriefCard(), neinTestCard(), uebungUebersicht())));
    const f = document.getElementById('feed');
    if (prevScroll != null) { f.style.scrollBehavior = 'auto'; f.scrollTop = prevScroll; f.style.scrollBehavior = ''; }
    window.scrollTo(0, seitenScroll);
  }

  function spickListe() {
    return el('details', { class: 'spick-liste', open: S.spickOffen || null, ontoggle: e => { S.spickOffen = e.target.open; } },
      el('summary', {}, '💡 Spickzettel: die ' + REASONS.length + ' Arten von Tricks'),
      el('p', { class: 'small', style: 'margin:0;padding:0 12px 8px' }, 'Ein ', el('b', {}, 'Kipppunkt'), ' ist die Nachricht, ab der der Chat in eine gefährliche Richtung kippt: Die Person bindet dich an sich oder verlangt etwas von dir, das du sonst nicht tun würdest.'),
      REASONS.map(r => el('div', { class: 'sp' },
        el('span', { class: 'gi' }, REASON_INFO[r].icon),
        el('div', {}, el('strong', {}, r), el('div', { class: 'small' }, REASON_INFO[r].was),
          el('div', { class: 'small muted' }, REASON_INFO[r].saetze.join(' · '))))));
  }

  function kartenCard(kIdx) {
    const chat = S.chat;
    const nK = kIdx.filter(i => (S.karten[i] || [])[0]).length;
    const kids = [
      el('p', { class: 'small' }, 'Jede dieser Nachrichten ist ein Kipppunkt. Welcher Trick steckt darin? Oft sind es zwei auf einmal – dann nimm eine zweite Art dazu. Mit „im Chat ↗“ siehst du, was davor und danach passiert.'),
      spickListe()
    ];
    kIdx.forEach((i, n) => {
      const m = chat.messages[i];
      const w = S.karten[i] || ['', ''];
      const setze = (k, v) => { const neu = [w[0] || '', w[1] || '']; neu[k] = v; if (!neu[0]) { neu[0] = neu[1]; neu[1] = ''; } if (neu[0] === neu[1]) neu[1] = ''; S.karten[i] = neu; renderAnalyse(); };
      const auswahl = (k, leer) => el('select', { class: 'reason', 'aria-label': (k ? 'Zweite Art' : 'Art') + ' des Kipppunkts ' + (n + 1), onchange: e => setze(k, e.target.value) },
        el('option', { value: '' }, leer),
        REASONS.filter(r => !k || r !== w[0]).map(r => el('option', { value: r, selected: w[k] === r }, REASON_INFO[r].icon + ' ' + r)));
      kids.push(el('div', { class: 'karte' + (w[0] ? ' fertig' : '') },
        el('div', { class: 'karte-kopf' }, el('span', { class: 'karte-nr' }, String(n + 1)),
          el('button', { class: 'linkbtn', onclick: () => jumpTo(i) }, 'im Chat ↗')),
        el('div', { class: 'quote' }, m.media ? '[' + m.media + '] ' : '', m.text || ''),
        auswahl(0, '– Art wählen –'),
        w[0] ? auswahl(1, '+ zweite Art (wenn es passt)') : null));
    });
    return sektion('karten', 'var(--gelb)', '1', 'Tricks erkennen', nK === kIdx.length, kids, 'karten');
  }

  function steckbriefCard() {
    const chat = S.chat, sbt = chat.sbText || {};
    const nS = Object.values(S.sb).filter(Boolean).length;
    const kids = [sbt.hinweis ? el('div', { class: 'sb-hinweis' }, (sbt.hinweisImg ? el('img', { class: 'sb-hinweis-bild', src: sbt.hinweisImg, alt: 'Profilbild von Sabrina (erfunden)' }) : el('span', { class: 'sb-hinweis-i', 'aria-hidden': 'true' }, '👀')), el('div', {}, el('strong', {}, sbt.hinweis[0]), el('div', {}, sbt.hinweis[1]))) : null,
      el('p', { class: 'small' }, sbt.intro || 'Woher weiß er das? Wähle bei jeder Zeile: Hat er es aus dem Chat (dann auf „💬 im Chat“ und auf die Nachricht tippen) oder von außerhalb? Nochmal tippen hebt die Auswahl wieder auf.')];
    if (S.sbAktiv != null) kids.push(el('div', { class: 'waehl-hinweis' },
      el('span', {}, '👆 Tippe jetzt im Chat auf die Nachricht, aus der ', el('b', {}, chat.steckbrief[S.sbAktiv].feld), ' stammt.'),
      el('button', { class: 'linkbtn', onclick: () => { S.sbAktiv = null; renderAnalyse(); } }, 'Abbrechen')));
    const liste = el('div', { class: 'sb-liste' });
    chat.steckbrief.forEach((f, k) => {
      const w = S.sb[k], aktiv = S.sbAktiv === k;
      const chatChip = w && w.i != null
        ? el('button', { class: 'chip on', title: 'Auswahl aufheben', 'aria-pressed': 'true', onclick: () => { delete S.sb[k]; S.sbAktiv = null; renderAnalyse(); } }, '💬 „' + kurz(chat.messages[w.i]) + '“ ✕')
        : el('button', { class: 'chip' + (aktiv ? ' aktiv' : ''), 'aria-pressed': 'false', onclick: () => { S.sbAktiv = aktiv ? null : k; renderAnalyse(); } }, aktiv ? '👆 jetzt im Chat tippen' : '💬 im Chat');
      const extern = (chat.quellen || []).map(q => {
        const on = !!(w && w.extern === q);
        return el('button', { class: 'chip' + (on ? ' on' : ''), 'aria-pressed': on ? 'true' : 'false',
          onclick: () => { if (on) delete S.sb[k]; else S.sb[k] = { extern: q }; S.sbAktiv = null; renderAnalyse(); } }, qIcon(q) + ' ' + q + (on ? ' ✕' : ''));
      });
      liste.append(el('div', { class: 'sb-row' + (aktiv ? ' aktiv' : '') + (w ? ' fertig' : '') },
        el('div', { class: 'sb-feld' },
          el('span', { class: 'sb-nr' }, w ? '✔' : String(k + 1)),
          el('div', {}, el('strong', {}, f.feld), f.wert ? el('div', { class: 'sb-wert' }, (sbt.weiss || 'Er weiß: ') + f.wert) : null)),
        el('div', { class: 'sb-wahl' }, chatChip, el('span', { class: 'sb-oder' }, 'oder'), extern)));
    });
    kids.push(liste);
    return sektion('steckbrief', 'var(--lachs)', '2', sbt.titel || 'Steckbrief: Was weiß ' + chat.contact + ' über dich?', nS === chat.steckbrief.length, kids, 'steckbrief');
  }

  // Übung 3: Der Nein-Test als Mini-Chat – antippen, Reaktion abwarten, Stempel lesen
  const NT_KNOPF = { mit: '🤝 mitmachen', aus: '🤷 ausweichen', nein: '✋ Nein sagen' };
  const NT_STEMPEL = { mit: '➡️ So ging es im Chat weiter', aus: '🔁 Er hakt nach', nein: '🚩 Druck statt Respekt' };
  function neinTestCard() {
    const chat = S.chat, nIdx = neinIdx(chat), name = nameVon(chat);
    const n0 = Object.keys(S.nein).length;
    const kids = [el('p', { class: 'small' }, 'Drei Momente aus dem Chat. Tippe eine Antwort an und schau, wie ', el('b', {}, chat.contact), ' reagiert. Probier ruhig alle drei aus!')];
    chat.neinTest.forEach((sit, n) => {
      const i = nIdx[n], typ = S.nein[n], probiert = S.probiert[n] || [];
      const neu = S.neuAnim === n;
      const verlauf = el('div', { class: 'nt-chat' },
        el('div', { class: 'nt-b c' }, el('span', { class: 'nt-wer' }, chat.contact), chat.messages[i].text));
      if (typ) {
        const ant = sit.antworten.find(a => a.typ === typ);
        verlauf.append(el('div', { class: 'nt-b v' + (neu ? ' neu' : '') }, el('span', { class: 'nt-wer' }, 'du'), ant.t));
        const folge = typ === 'mit'
          ? [el('div', { class: 'nt-stempel mit' }, NT_STEMPEL.mit),
             el('p', { class: 'nt-erkl' }, el('b', {}, 'Genau so hat ' + name + ' geantwortet. '), sit.erklaerung, ' ', el('button', { class: 'linkbtn', onclick: () => jumpTo(i + 1) }, 'im Chat weiterlesen ↗'))]
          : [el('div', { class: 'nt-b c' }, el('span', { class: 'nt-wer' }, chat.contact), sit.reaktion[typ]),
             el('div', { class: 'nt-stempel ' + typ }, NT_STEMPEL[typ]),
             el('p', { class: 'nt-erkl' }, typ === 'nein'
               ? [el('b', {}, 'Dein Nein wird nicht akzeptiert. '), sit.erklaerung]
               : [el('b', {}, 'Ausweichen klingt höflich – aber ' + chat.contact + ' gibt nicht auf. '), 'Ein klares Nein ist leichter durchzuhalten.'])];
        const rest = el('div', { class: 'nt-folge' }, folge);
        if (neu) {
          const tippt = el('div', { class: 'nt-b c nt-tippt' }, el('span', { class: 'dots' }, el('span'), el('span'), el('span')));
          rest.hidden = true;
          verlauf.append(tippt, rest);
          setTimeout(() => { tippt.remove(); rest.hidden = false; rest.classList.add('ein'); }, typ === 'mit' ? 500 : 1300);
        } else verlauf.append(rest);
      }
      const knoepfe = el('div', { class: 'nt-antworten' }, sit.antworten.map(a => el('button', {
        class: 'nt-antwort ' + a.typ + (typ === a.typ ? ' on' : ''), 'aria-pressed': typ === a.typ ? 'true' : 'false',
        onclick: () => { S.nein[n] = a.typ; S.probiert[n] = probiert.includes(a.typ) ? probiert : probiert.concat(a.typ); S.neuAnim = n; renderAnalyse(); S.neuAnim = null; }
      }, el('span', { class: 'nt-typ' }, NT_KNOPF[a.typ] + (probiert.includes(a.typ) ? ' ✓' : '')), el('span', {}, a.t))));
      const tipp = !typ ? null : probiert.length < 3
        ? el('p', { class: 'nt-tipp' }, '👉 Probier auch die anderen Antworten aus.')
        : el('p', { class: 'nt-tipp fertig' }, '💡 Alle drei probiert: Nur wer mitmacht, hat Ruhe. Auf jedes Nein folgt Druck.');
      kids.push(el('div', { class: 'nt-sit' + (typ ? ' fertig' : '') },
        el('div', { class: 'karte-kopf' }, el('span', { class: 'nt-nr' }, 'Situation ' + (n + 1)), el('button', { class: 'linkbtn', onclick: () => jumpTo(i) }, 'im Chat ↗')),
        verlauf, el('div', { class: 'nt-frage' }, typ ? 'Andere Antwort ausprobieren:' : 'Was antwortest du?'), knoepfe, tipp));
    });
    return sektion('neintest', 'var(--gruen)', '3', 'Der Nein-Test', n0 === chat.neinTest.length, kids, 'neintest');
  }

  function uebungUebersicht() {
    return sektion('uebersicht', 'var(--petrol)', '4', 'Übersicht & Auswerten', null, [
      el('div', { class: 'phase-legend' }, PHASES.map(ph => el('div', { class: 'row' },
        el('span', { class: 'dot', style: 'background:' + ph.color }),
        el('div', {}, el('strong', {}, ph.n + ' ' + ph.name), el('div', { class: 'muted small' }, ph.desc))))),
      el('div', { class: 'controls' },
        el('button', { class: 'btn', onclick: submit }, 'Auswerten'),
        el('button', { class: 'btn ghost small', onclick: () => { if (confirm('Alles zurücksetzen?')) { S.karten = {}; S.sb = {}; S.sbAktiv = null; S.nein = {}; S.probiert = {}; renderAnalyse(); } } }, 'Zurücksetzen'))
    ], 'uebersicht');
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
      const offen = S.chat.karten.length - Object.values(S.karten).filter(w => w && w[0]).length + S.chat.steckbrief.length - Object.values(S.sb).filter(Boolean).length + S.chat.neinTest.length - Object.keys(S.nein).length;
      if (!confirm((offen ? 'Es sind noch ' + offen + ' Felder offen. ' : '') + 'Fertig? Nach dem Auswerten siehst du die Lösung.')) return;
      S.mode = 'result'; S.sbAktiv = null; renderResult(); window.scrollTo({ top: 0 });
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
    if (!sol) side.append(...[].concat(scoreCard(evaluate())));
    if (sol && chat.lorebook) side.append(sektion('r-lorebook', 'var(--lila)', '📖', 'Was mit den Daten passiert', null, [
      el('p', { class: 'small' }, 'Alles aus dem Steckbrief landet in einem „Lorebook“ – an dem viele mitschreiben. Und es bleibt nicht bei einer Person.'),
      el('button', { class: 'btn', onclick: () => playLorebook(chat) }, '▶ Animation abspielen')]));
    if (chat.karten) side.append(sektion('r-gruppe', 'var(--gelb)', '🧩', 'Für eure Dreiergruppe', null, [
      el('p', { class: 'small' }, 'Setzt euch mit je einer Person aus Chat 1, 2 und 3 zusammen:'),
      el('ol', { class: 'small' },
        el('li', {}, 'Erzählt euch in 1 Minute, was in eurem Chat passiert ist.'),
        el('li', {}, 'Welche Tricks kamen in allen drei Chats vor – obwohl es ganz andere Apps und Geschichten waren?'),
        el('li', {}, 'Was wusste der Täter jeweils über die Person – und woher?'),
        el('li', {}, 'Wie hat der Täter in eurem Chat auf ein Nein reagiert? Und wo wärt ihr ausgestiegen?'))]));
    side.append(sektion('r-passiert', chat.harmful ? 'var(--lachs)' : 'var(--gruen)', chat.harmful ? '🔎' : '✅', chat.harmful ? 'Was hier passiert ist' : 'Dieser Chat war unbedenklich', null,
      chat.ablauf ? ablaufAnimation(chat) : [
        el('p', {}, chat.summary),
        chat.harmlessSigns ? el('ul', {}, chat.harmlessSigns.map(s => el('li', {}, s))) : null,
        el('p', {}, el('strong', {}, chat.harmful ? 'Was geholfen hätte: ' : 'Woran man es erkennt: '), chat.help)]));
    if (sol && chat.harmful) {
      side.append(sektion('r-phasen', 'var(--blau)', '🧩', 'Die fünf Phasen', null, [
        el('div', { class: 'phase-legend' }, PHASES.map(ph => el('div', { class: 'row' },
          el('span', { class: 'dot', style: 'background:' + ph.color }),
          el('div', {}, el('strong', {}, ph.n + ' ' + ph.name), el('div', { class: 'muted small' }, ph.desc)))))]));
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
    const teile = [];

    teile.push(sektion('r-ergebnis', 'var(--gelb)', '🏆', 'Dein Ergebnis', null, [
      el('div', { class: 'score' },
        el('div', { class: 'box' }, el('div', { class: 'v' }, kOk + '/' + kIdx.length), el('div', { class: 'l' }, 'Tricks richtig erkannt')),
        el('div', { class: 'box' }, el('div', { class: 'v' }, sOk + '/' + chat.steckbrief.length), el('div', { class: 'l' }, 'Quellen im Steckbrief richtig'))),
      el('p', { class: 'muted small', style: 'margin-top:6px' }, 'Die Erklärungen zu den Karten findest du im Chat bei den Nummern.')]));

    const sb = [];
    chat.steckbrief.forEach((f, k) => {
      const w = S.sb[k], ok = sbRichtig(chat, f, w);
      sb.push(el('div', { class: 'sb-ergebnis ' + (ok ? 'ok' : 'falsch') },
        el('strong', {}, (ok ? '✅ ' : w ? '❌ ' : '– ') + f.feld),
        el('div', { class: 'small' }, el('b', {}, 'Quelle: '), sbQuelleText(chat, f)),
        el('div', { class: 'small muted' }, f.wie)));
    });
    const sl = (chat.sbText && chat.sbText.schluss) || ['„Hast du mir doch alles selbst erzählt.“', ' – fast alles davon kam nebenbei, in Gesprächen, die sich nach Freundschaft angefühlt haben.'];
    sb.push(el('p', { class: 'small', style: 'margin-top:10px' }, el('strong', {}, sl[0]), sl[1]));
    teile.push(sektion('r-steckbrief', 'var(--lachs)', '📋', ((chat.sbText && chat.sbText.ergebnis) || 'Steckbrief – woher er es weiß').replace(/^📋\s*/, ''), sOk + '/' + chat.steckbrief.length, sb));

    const nt = [el('p', { class: 'small' }, 'So hat ' + chat.contact + ' auf ein Nein reagiert:')];
    chat.neinTest.forEach((sit, n) => {
      const nein = sit.antworten.find(a => a.typ === 'nein');
      nt.push(el('div', { class: 'nt-leiste' },
        el('div', { class: 'nt-feld frage' }, el('span', { class: 'nt-fi' }, '💬 ', el('b', {}, chat.contact)), el('span', {}, '„' + ausschnitt(chat.messages[neinIdx(chat)[n]], [sit.bei], 60) + '“')),
        el('span', { class: 'nt-pfeil', 'aria-hidden': 'true' }, '→'),
        el('div', { class: 'nt-feld nein' }, el('span', { class: 'nt-fi' }, '✋ ', el('b', {}, 'Nein')), el('span', {}, '„' + nein.t + '“')),
        el('span', { class: 'nt-pfeil', 'aria-hidden': 'true' }, '→'),
        el('div', { class: 'nt-feld druck' }, el('span', { class: 'nt-fi' }, '😠 ', el('b', {}, 'Druck')), el('span', {}, '„' + sit.reaktion.nein + '“'))));
    });
    nt.push(el('div', { class: 'nt-merk' }, '✋ Wer es ehrlich meint, akzeptiert ein Nein.'),
      el('p', { class: 'small', style: 'margin:8px 0 0' }, 'Nein sagen darfst du immer – auch wenn du vorher schon Ja gesagt hast.'));
    teile.push(sektion('r-nein', 'var(--gruen)', '✋', 'Der Nein-Test', null, nt));

    teile.push(sektion('r-notfall', 'var(--lila)', '🧭', 'Wenn es ernst wird: Schritt für Schritt', null, schrittAnimation({
      schritte: NOTFALL_PLAN.map((x, k) => ({ zeichen: (k + 1) + '.', farbe: x.farbe, wort: x.icon + ' ' + x.wort, text: x.text })),
      nummern: true,
      stoppTitel: '🚫 Auf keinen Fall:',
      chips: ['🗑️ Chat löschen', '🙇 machen, was verlangt wird', '🤐 niemandem etwas sagen'],
      danach: [el('p', { class: 'small', style: 'margin:10px 0 0' }, el('strong', {}, 'Du bist nicht schuld. '), 'Das Problem ist der Täter – nicht du.')]
    })));
    return teile;
  }

  /* ---------- Animierte Schritte: „Was hier passiert ist“ und Notfallplan ---------- */
  function ablaufAnimation(chat) {
    return schrittAnimation({
      schritte: chat.ablauf.map(x => { const ph = phaseByN(x.phase); return { zeichen: x.icon, farbe: ph.color, oben: ph.n + ' · ' + ph.name, wort: x.wort, text: x.text }; }),
      stoppTitel: '🛑 Hier hätte man stutzig werden können:',
      chips: chat.stopp || [],
      danach: [el('details', { class: 'ab-ganz' }, el('summary', {}, '📄 Ganze Geschichte zum Nachlesen'), el('p', { class: 'small' }, chat.summary), el('p', { class: 'small' }, el('strong', {}, 'Was geholfen hätte: '), chat.help))]
    });
  }

  function schrittAnimation(o) {
    const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const liste = el('ol', { class: 'ab-liste' + (o.nummern ? ' nummern' : '') }, o.schritte.map(x => el('li', { class: 'ab-schritt', style: '--pc:' + x.farbe },
      el('span', { class: 'ab-icon', 'aria-hidden': 'true' }, x.zeichen),
      el('div', { class: 'ab-inhalt' }, x.oben ? el('span', { class: 'ab-phase' }, x.oben) : null, el('strong', { class: 'ab-wort' }, x.wort), el('span', { class: 'ab-text' }, x.text)))));
    const stopp = el('div', { class: 'ab-stopp' }, el('div', { class: 'ab-stopp-titel' }, o.stoppTitel),
      el('div', { class: 'ab-chips' }, o.chips.map(t => el('span', { class: 'ab-chip' }, t))));
    const nochmal = el('button', { class: 'btn ghost small ab-nochmal', onclick: () => spiele() }, '↻ Nochmal abspielen');
    const wrap = el('div', { class: 'ab-wrap' }, liste, stopp, nochmal, ...(o.danach || []));
    const teile = [...liste.children, ...stopp.querySelectorAll('.ab-stopp-titel, .ab-chip')];
    let lauf = 0, gespielt = false, sichtbar = false;
    async function spiele() {
      const nr = ++lauf; gespielt = true;
      if (reduce) { teile.forEach(t => t.classList.add('da')); return; }
      teile.forEach(t => t.classList.remove('da'));
      wrap.classList.add('laeuft');
      for (const t of teile) {
        await new Promise(r => setTimeout(r, t.classList.contains('ab-chip') ? 260 : 650));
        if (nr !== lauf || !wrap.isConnected) return;
        t.classList.add('da');
      }
      wrap.classList.remove('laeuft');
    }
    // erst abspielen, wenn der Abschnitt zu sehen ist und keine Lorebook-Animation darüber liegt
    const versuch = () => { if (!gespielt && sichtbar && wrap.isConnected && !document.querySelector('.lb-overlay')) spiele(); };
    if (reduce || !('IntersectionObserver' in window)) { teile.forEach(t => t.classList.add('da')); gespielt = true; }
    else {
      const io = new IntersectionObserver(es => { sichtbar = es.some(e => e.isIntersecting); versuch(); if (gespielt) io.disconnect(); }, { threshold: 0.25 });
      io.observe(liste);
      document.addEventListener('lorebook-zu', versuch);
    }
    return [wrap];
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
    const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    let lauf = 0;   // jeder Durchlauf hat eine Nummer; Schließen oder Neustart beendet den alten
    const warte = ms => new Promise(r => setTimeout(r, reduce ? Math.min(ms, 120) : ms));
    const vorher = document.activeElement;
    const buehne = el('div', { class: 'lb-buehne' });
    const text = el('p', { class: 'lb-text', 'aria-live': 'polite' });
    const FARBEN = ['#4F9EA0', '#A57C9E', '#7F95C2', '#9AA66E', '#F26B0F'];
    const farbe = wer => wer === chat.contact ? '#FF4D6D' : FARBEN[Math.max(0, helfer.indexOf(wer)) % FARBEN.length];
    let skaliere = () => {};
    const resize = () => skaliere();
    const zu = () => { lauf = -1; ov.remove(); document.removeEventListener('keydown', esc); window.removeEventListener('resize', resize); if (vorher && vorher.focus) vorher.focus(); document.dispatchEvent(new Event('lorebook-zu')); };
    const esc = e => { if (e.key === 'Escape') zu(); };
    const btnZu = el('button', { class: 'btn ghost small', onclick: zu }, '✕ Schließen');
    const btnEnde = el('button', { class: 'btn ghost small', onclick: () => { lauf++; ende(); } }, '⏭ Zum Schluss');
    const ov = el('div', { class: 'lb-overlay', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Animation: Was mit den Daten passiert' },
      el('div', { class: 'lb-leiste' }, el('span', { class: 'plakette' }, '📖'), el('strong', { class: 'lb-leiste-titel' }, lb.titel || 'Lorebook'), el('span', { class: 'lb-leiste-datei' }, lb.datei || ''), el('span', { class: 'lb-knoepfe' }, btnEnde, btnZu)),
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

    // Einträge: was im Chat verraten wurde (trägt der Täter ein), was andere von außen dazulegen, was daraus erraten wird
    // Mit lb.tuer gibt es zwei Lorebooks: links die „Tür“ (Luise), rechts das eigentliche Ziel (Sabrina)
    const T = lb.tuer, TX = 130;
    const W = 1000, H = 640, CX = T ? 635 : 500, CY = 320;
    const helfer = ['acc_7731', 'ghost.22', 'n0_name', 'xx_4040', 'k1ng_lnz'];
    const eintraege = chat.steckbrief.filter(f => !(T && f.buch === 'tuer')).map(f => {
      const i = (f.bei || []).length ? chat.messages.findIndex(m => (m.phase || 0) < 4 && f.bei.some(b => heu(m).includes(b)) && (!f.nurIch || m.t === 'v')) : -1;
      if (i >= 0) { const th = themeAt(chat, i); return { f, feld: f.feld, wert: f.wert, i, quelle: PLATTFORM[th].split(' ·')[0], icon: PLATTFORM_ICON[th] || '💬', zitat: ausschnitt(chat.messages[i], f.bei), wer: chat.contact }; }
      const q = (f.extern || [])[0];
      return { f, feld: f.feld, wert: f.wert, quelle: q, icon: qIcon(q), extern: true };
    }).concat((lb.extra || []).map(x => ({ feld: x.feld, wert: x.wert, quelle: x.quelle, icon: qIcon(x.quelle), extern: true })));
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
      if (T) { const w = -8 * Math.PI / 9 + (j + .5) * (16 * Math.PI / 9) / knotenReihe.length; e.x = CX + 280 * Math.cos(w); e.y = CY + 262 * Math.sin(w); }
      else { const w = -Math.PI / 2 + (j + .5) * 2 * Math.PI / knotenReihe.length; e.x = CX + 385 * Math.cos(w); e.y = CY + 248 * Math.sin(w); }
    });
    // Einträge im Lorebook der „Tür“: aus dem Chat, untereinander links
    const tuerE = !T ? [] : T.vorher.concat(T.nachher).map((f, j) => {
      const i = chat.messages.findIndex(m => f.bei.some(b => heu(m).includes(b)));
      const th = themeAt(chat, Math.max(0, i));
      return { f, feld: f.feld, wert: f.wert, i, quelle: PLATTFORM[th].split(' ·')[0], icon: PLATTFORM_ICON[th] || '💬', zitat: f.zitat || (i >= 0 ? ausschnitt(chat.messages[i], f.bei) : ''), wer: chat.contact,
        x: TX, y: [48, 132, 216, 424, 508, 592][j] };
    });
    bestaetigt.forEach(e => { e.x = e.ergaenzt.x; e.y = e.ergaenzt.y; });

    let map, inhalt, svg, zentrum, tuerBuch, mitglieder, verlauf, uhr = 20 * 60 + 14;
    function buehneBauen() {
      buehne.innerHTML = '';
      mitglieder = el('div', { class: 'lb-mitglieder' }, el('span', { class: 'lb-mg-titel' }, '👥 Arbeiten mit:'));
      svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.setAttribute('class', 'lb-linien');
      zentrum = el('div', { class: 'lb-zentrum' + (T ? ' gross versteckt' : ''), style: 'left:' + CX + 'px;top:' + CY + 'px' }, el('div', { class: 'lb-ztitel' }, '📖 Lorebook'), el('div', { class: 'lb-zname' }, lb.ziel || ''),
        lb.reichweite ? el('div', { class: 'lb-reichweite' }, lb.reichweite) : null);
      inhalt = el('div', { class: 'lb-inhalt' }, svg, zentrum);
      if (T) inhalt.append(tuerBuch = el('div', { class: 'lb-zentrum tuer', style: 'left:' + TX + 'px;top:' + CY + 'px' }, el('div', { class: 'lb-ztitel' }, '📖 Lorebook'), el('div', { class: 'lb-zname' }, T.ziel)));
      map = el('div', { class: 'lb-map' }, inhalt);
      const wrap = el('div', { class: 'lb-map-wrap' }, map);
      verlauf = el('ol', { class: 'lb-verlauf-liste' });
      buehne.append(el('div', { class: 'lb-flaeche' }, mitglieder, wrap),
        el('aside', { class: 'lb-verlauf' }, el('div', { class: 'lb-verlauf-titel' }, '🕘 Verlauf'), verlauf));
      skaliere = () => { const s = Math.min(1, wrap.clientWidth / W); map.style.transform = 'scale(' + s + ')'; wrap.style.height = (H * s) + 'px'; };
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
    function eintrag(wer, was, wo) {
      uhr += 1 + Math.floor(Math.random() * 4);
      const z = String(Math.floor(uhr / 60) % 24).padStart(2, '0') + ':' + String(uhr % 60).padStart(2, '0');
      verlauf.prepend(el('li', { class: 'lb-ve', style: '--pc:' + farbe(wer) }, avatar(wer),
        el('div', {}, el('div', {}, el('b', {}, wer), ' ', was), el('div', { class: 'lb-ve-wo' }, (wo ? wo + ' · ' : '') + z))));
    }

    async function akt1(nr) {
      buehneBauen();
      const cursor = {};
      const holeCursor = wer => {
        if (!cursor[wer]) {
          const c = el('div', { class: 'lb-cursor' + (wer === chat.contact ? ' taeter' : ''), style: '--pc:' + farbe(wer) + ';left:' + CX + 'px;top:' + (CY + 60) + 'px' },
            el('span', { class: 'lb-pfeil' }, '▲'), el('span', { class: 'lb-name' }, wer), el('div', { class: 'lb-sprech' }));
          inhalt.append(c); cursor[wer] = c; mitglied(wer);
          eintrag(wer, wer === chat.contact ? 'hat das Lorebook angelegt' : 'ist beigetreten', '');
        }
        return cursor[wer];
      };
      // ein Eintrag im Lorebook der „Tür“
      async function tuerEintrag(e) {
        const c = holeCursor(e.wer), sp = c.querySelector('.lb-sprech');
        schreibt(e.wer, true);
        sp.textContent = e.icon + ' ' + e.quelle + ': „' + e.zitat + '“';
        c.classList.remove('links'); sp.classList.add('da');
        c.style.left = e.x + 'px'; c.style.top = (e.y + 40) + 'px';
        await warte(1300); if (lauf !== nr) return false;
        linie(TX, CY, e.x, e.y, 'taeter', farbe(e.wer));
        eintrag(e.wer, 'hat „' + e.feld + '“ eingetragen', '📖 ' + T.ziel + ' · ' + e.icon + ' ' + e.quelle);
        e.el = el('div', { class: 'lb-knoten tuer-k' + (e.f.zugang ? ' zugang' : ''), style: '--pc:' + farbe(e.wer) + ';left:' + e.x + 'px;top:' + e.y + 'px' },
          el('div', { class: 'lb-kq' }, e.icon + ' ' + e.quelle), el('div', { class: 'lb-kf' }, e.feld), el('div', { class: 'lb-kw' }, e.wert));
        inhalt.insertBefore(e.el, zentrum);
        await warte(700); if (lauf !== nr) return false;
        sp.classList.remove('da'); schreibt(e.wer, false);
        return true;
      }
      if (T) {
        text.textContent = chat.contact + ' legt zuerst ein Lorebook über ' + T.ziel + ' an und trägt ein, was ' + T.ziel + ' im Chat verrät.';
        holeCursor(chat.contact);
        await warte(1600); if (lauf !== nr) return;
        for (const e of tuerE.slice(0, T.vorher.length)) {
          if (!await tuerEintrag(e)) return;
          if (e.f.zugang) {
            text.textContent = 'Und dann fällt ein Name: ' + lb.ziel + '. Beliebt, Klassensprecherin, ' + (lb.reichweite || '').replace(/^\S+\s/, '') + '. Viel interessanter als ' + T.ziel + '.';
            e.el.classList.add('glueht');
            await warte(1400); if (lauf !== nr) return;
            const l = linie(TX + 95, CY, CX - 120, CY, 'zugang');
            inhalt.append(el('div', { class: 'lb-zugang', style: 'left:' + ((TX + CX) / 2 - 20) + 'px;top:' + (CY - 26) + 'px' }, T.zugang));
            zentrum.classList.remove('versteckt');
            eintrag(chat.contact, 'hat das Lorebook „' + lb.ziel + '“ angelegt', '🔗 verknüpft mit ' + T.ziel);
            await warte(2600); if (lauf !== nr) return;
            e.el.classList.remove('glueht');
          }
        }
        text.textContent = 'Alles, was ' + T.ziel + ' über ' + lb.ziel + ' erzählt, landet jetzt in ' + lb.ziel + 's Lorebook.';
        await warte(1200); if (lauf !== nr) return;
      } else {
        text.textContent = chat.contact + ' legt ein Lorebook über ' + (lb.ziel || 'die Person') + ' an und trägt ein, was im Chat verraten wurde.';
        holeCursor(chat.contact);
        await warte(1600); if (lauf !== nr) return;
      }
      for (const e of reihe) {
        if (e === vonAussen[0]) {
          text.textContent = 'Dann kommen andere aus dem Netzwerk dazu. Jede*r sucht woanders weiter – und trägt ein, was er oder sie findet.';
          await warte(900); if (lauf !== nr) return;
        }
        if (e === erraten[0]) text.textContent = 'Aus dem, was schon drinsteht, lässt sich noch mehr erraten.';
        const c = holeCursor(e.wer);
        schreibt(e.wer, true);
        await warte(250); if (lauf !== nr) return;
        const sp = c.querySelector('.lb-sprech');
        if (e.ergaenzt) {
          sp.textContent = e.icon + ' ' + e.quelle + ': steht da auch!';
          c.classList.toggle('links', e.x > 640); sp.classList.add('da');
          c.style.left = e.x + 'px'; c.style.top = (e.y + 50) + 'px';
          await warte(1100); if (lauf !== nr) return;
          e.ergaenzt.el.append(el('div', { class: 'lb-kplus', style: '--pc:' + farbe(e.wer) }, '✔ auch ' + e.icon + ' ' + e.quelle + ' · ' + e.wer));
          e.ergaenzt.el.classList.add('glueht');
          eintrag(e.wer, 'hat „' + e.ergaenzt.feld + '“ bestätigt', e.icon + ' ' + e.quelle);
          await warte(1000); if (lauf !== nr) return;
          e.ergaenzt.el.classList.remove('glueht'); sp.classList.remove('da');
          continue;
        }
        sp.textContent = e.zitat ? e.icon + ' ' + e.quelle + ': „' + e.zitat + '“' : e.icon + ' ' + e.quelle + (e.f && e.f.aus ? ' · aus „' + e.f.aus + '“' : ' · gefunden');
        c.classList.toggle('links', e.x > 640);
        sp.classList.add('da');
        c.style.left = e.x + 'px'; c.style.top = (e.y + 50) + 'px';
        await warte(1100); if (lauf !== nr) return;
        const quelleE = e.f && e.f.aus ? reihe.find(r => r.feld === e.f.aus) : null;
        linie(CX, CY, e.x, e.y, e.wer === chat.contact ? 'taeter' : '', farbe(e.wer));
        if (quelleE) linie(quelleE.x, quelleE.y, e.x, e.y, 'aus');
        eintrag(e.wer, quelleE ? 'hat „' + e.feld + '“ erraten' : 'hat „' + e.feld + '“ eingetragen', e.icon + ' ' + e.quelle);
        e.el = el('div', { class: 'lb-knoten' + (T ? ' schmal' : '') + (e.wer === chat.contact ? ' taeter' : '') + (quelleE ? ' erraten' : ''), style: '--pc:' + farbe(e.wer) + ';left:' + e.x + 'px;top:' + e.y + 'px' },
          el('div', { class: 'lb-kq' }, e.icon + ' ' + e.quelle), el('div', { class: 'lb-kf' }, e.feld), el('div', { class: 'lb-kw' }, e.wert || '✔'), el('div', { class: 'lb-kwer' }, '✍️ ' + e.wer + (T && !e.extern ? ' · von ' + T.ziel : '')));
        inhalt.insertBefore(e.el, zentrum);
        if (quelleE) quelleE.el.classList.add('glueht');
        await warte(quelleE ? 1600 : 700); if (lauf !== nr) return;
        sp.classList.remove('da'); schreibt(e.wer, false);
        if (quelleE) quelleE.el.classList.remove('glueht');
      }
      if (T) {
        text.textContent = 'Und ' + T.ziel + '? Sie hat ihren Zweck erfüllt – und wird jetzt selbst zum Druckmittel.';
        await warte(1500); if (lauf !== nr) return;
        for (const e of tuerE.slice(T.vorher.length)) if (!await tuerEintrag(e)) return;
      }
      schreibt('', false);
      Object.values(cursor).forEach(c => c.classList.add('weg'));
      text.textContent = T ? 'Über ' + T.ziel + ' kommt die Gruppe an ' + lb.ziel + ' heran – und über ' + lb.ziel + ' an viel mehr Menschen.' : 'Aus vielen kleinen Infos von verschiedenen Plattformen wird ein vollständiges Bild.';
      await warte(2600);
    }

    async function akt2(nr) {
      text.textContent = T ? lb.ziel + 's Lorebook wird geteilt. Mit ' + (lb.reichweite || '').replace(/^\S+\s/, '') + 'n ist sie für die Gruppe viel mehr wert als ' + T.ziel + '.' : 'Dann wird das Lorebook geteilt.';
      inhalt.classList.add('klein');
      const zaehler = el('span', { class: 'lb-zaehler' }, '0');
      const vb = lb.verbreitung;
      mitglieder.append(el('span', { class: 'lb-weiter' }, vb ? vb.label : '↪ weitergeleitet an ', zaehler, vb ? vb.einheit : ' Personen'));
      eintrag(chat.contact, 'hat „' + (lb.datei || 'lorebook') + '“ geteilt', '🔗 Link für alle');
      await warte(1300); if (lauf !== nr) return;
      const ring = Array.from({ length: 26 }, (x, j) => {
        const w = -Math.PI / 2 + j * 2 * Math.PI / 26;
        const a = el('span', { class: 'lb-ring-av', style: '--pc:' + FARBEN[j % FARBEN.length] + ';left:' + (W / 2 + 455 * Math.cos(w)) + 'px;top:' + (CY + 285 * Math.sin(w)) + 'px' }, '👤');
        map.append(a); return a;
      });
      await warte(700); if (lauf !== nr) return;
      const stufen = vb ? vb.stufen : [1, 3, 8, 21, 54, 133, 312];
      const kommentare = lb.kommentare || [];
      for (let k = 0; k < stufen.length; k++) {
        zaehler.textContent = stufen[k].toLocaleString('de-DE');
        if (k % 2 === 1) eintrag(helfer[(k >> 1) % helfer.length], vb && k === 1 ? vb.eintrag : 'hat das Lorebook weitergeleitet', '↪ ' + (stufen[k] - stufen[k - 1]).toLocaleString('de-DE') + (vb ? ' Leute mehr' : ' neue Kopien'));
        const frei = ring.filter(a => !a.classList.contains('hat')).sort(() => Math.random() - .5).slice(0, k + 2);
        await Promise.all(frei.map((a, n) => warte(n * 110).then(() => fliege(zentrum, a, '📖', 650)).then(() => a.classList.add('hat'))));
        if (lauf !== nr) return;
        if (kommentare[k] && frei[0]) {
          const a = frei[0];
          const b = el('div', { class: 'lb-kommentar', style: 'left:' + a.style.left + ';top:' + a.style.top }, kommentare[k]);
          map.append(b); setTimeout(() => b.classList.add('weg'), 2600);
        }
        if (k === 3) text.textContent = vb ? vb.text : 'Jede Kopie kann weitergeschickt, ergänzt und wieder gegen die Person verwendet werden.';
        await warte(800); if (lauf !== nr) return;
      }
      await warte(2200);
    }

    function ende() {
      buehne.innerHTML = ''; text.textContent = '';
      buehne.append(el('div', { class: 'lb-ende card' },
        el('p', { class: 'gross' }, lb.ende ? lb.ende[0] : 'Gelöscht wird hier nichts.'),
        el('p', {}, lb.ende ? lb.ende[1] : 'Auch wenn der Chat längst gelöscht ist: Kopien liegen bei Leuten, die man nie gesehen hat.'),
        lb.ende ? el('p', { class: 'lb-ende-merk' }, lb.ende[2]) : null,
        el('p', { class: 'small' }, 'Darum: so wenig wie möglich von sich preisgeben – und sofort Hilfe holen, wenn jemand droht. Das Problem bist nicht du, sondern der Täter.'),
        el('div', { class: 'controls', style: 'justify-content:center' },
          el('button', { class: 'btn', onclick: los }, '↻ Nochmal'),
          el('button', { class: 'btn secondary', onclick: zu }, 'Weiter zur Auswertung'))));
    }

    async function los() {
      const nr = ++lauf;
      await akt1(nr); if (lauf !== nr) return;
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
