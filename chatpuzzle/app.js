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
      karten: {},                // Übung A: msgIndex -> zugeordnete Art
      sb: {},                    // Übung B: Feldnummer -> { i } oder { extern }
      sbAktiv: null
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
              el('p', {}, 'Du bekommst gleich einen Chatverlauf zu sehen. Lies ihn genau.'),
              el('ol', {},
                el('li', {}, el('strong', {}, 'Entscheide: '), 'Ist das eine Manipulation – oder ein ganz normaler Chat?'),
                el('li', {}, el('strong', {}, 'Phasen: '), 'Wenn es eine Manipulation ist, markiere, wo jede der fünf Phasen beginnt.'),
                el('li', {}, el('strong', {}, 'Kipppunkte: '), 'Markiere die Nachrichten, bei denen man hätte stutzig werden und aussteigen können.')
              ),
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
      if (S.sel === i) node.classList.add('sel');
      if (S.sbAktiv != null && ['c', 'v', 'o'].includes(m.t)) {
        node.classList.add('waehlbar');
        node.addEventListener('click', () => { S.sb[S.sbAktiv] = { i }; S.sbAktiv = null; S.sel = null; renderUebung(); });
      }
      box.appendChild(node);
    });
    if (S.sbAktiv != null) phone.classList.add('waehlen');
    app.append(el('div', { class: 'puzzle' }, phone, el('div', { class: 'side' }, kartenCard(kIdx), steckbriefCard(), spickCard(), uebungUebersicht())));
    const f = document.getElementById('feed');
    if (prevScroll != null) { f.style.scrollBehavior = 'auto'; f.scrollTop = prevScroll; f.style.scrollBehavior = ''; }
  }

  function kartenCard(kIdx) {
    const chat = S.chat;
    const card = el('div', { class: 'card karten' }, kopf('var(--gelb)', '1', 'Kipppunkte zuordnen'));
    card.append(el('p', { class: 'small' }, 'Jede dieser Nachrichten ist ein Kipppunkt. Welche Art ist es? Mit „im Chat ↗“ siehst du, was davor und danach passiert.'));
    kIdx.forEach((i, n) => {
      const m = chat.messages[i];
      card.append(el('div', { class: 'karte' + (S.karten[i] ? ' fertig' : '') },
        el('div', { class: 'karte-kopf' }, el('span', { class: 'karte-nr' }, String(n + 1)),
          el('button', { class: 'linkbtn', onclick: () => jumpTo(i) }, 'im Chat ↗')),
        el('div', { class: 'quote' }, m.media ? '[' + m.media + '] ' : '', m.text || ''),
        el('select', { class: 'reason', 'aria-label': 'Art des Kipppunkts ' + (n + 1), onchange: e => { S.karten[i] = e.target.value; renderAnalyse(); } },
          el('option', { value: '' }, '– Art wählen –'),
          REASONS.map(r => el('option', { value: r, selected: S.karten[i] === r }, REASON_INFO[r].icon + ' ' + r)))));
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
          el('button', { class: 'chip' + (aktiv ? ' on' : ''), onclick: () => { S.sbAktiv = aktiv ? null : k; renderAnalyse(); } }, aktiv ? '👆 jetzt im Chat tippen' : '💬 im Chat'),
          (chat.quellen || []).map(q => el('button', { class: 'chip' + (w && w.extern === q ? ' on' : ''), onclick: () => { S.sb[k] = { extern: q }; S.sbAktiv = null; renderAnalyse(); } }, '🌐 ' + q)))));
    });
    return card;
  }

  function uebungUebersicht() {
    const chat = S.chat;
    const nK = Object.values(S.karten).filter(Boolean).length, nS = Object.values(S.sb).filter(Boolean).length;
    return el('div', { class: 'card' },
      kopf('var(--petrol)', '3', 'Übersicht'),
      el('div', { class: 'phase-legend' }, PHASES.map(ph => el('div', { class: 'row' },
        el('span', { class: 'dot', style: 'background:' + ph.color }),
        el('div', {}, el('strong', {}, ph.n + ' ' + ph.name), el('div', { class: 'muted small' }, ph.desc))))),
      el('p', { style: 'margin-top:12px' }, '🃏 Karten: ', el('strong', {}, nK + '/' + chat.karten.length), ' · 📋 Steckbrief: ', el('strong', {}, nS + '/' + chat.steckbrief.length)),
      el('div', { class: 'controls' },
        el('button', { class: 'btn', onclick: submit }, 'Auswerten'),
        el('button', { class: 'btn ghost small', onclick: () => { if (confirm('Alles zurücksetzen?')) { S.karten = {}; S.sb = {}; S.sbAktiv = null; renderAnalyse(); } } }, 'Zurücksetzen')));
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
    card.append(el('p', { class: 'small' }, 'Ein ', el('b', {}, 'Kipppunkt'), ' ist die Nachricht, ab der der Chat in eine gefährliche Richtung kippt: Die Person verlangt etwas von dir, das du sonst nicht tun würdest. Meist ist es eine einzelne Nachricht des Kontakts – nicht deine Antwort.'));
    const liste = el('details', { class: 'spick-liste', open: S.spickOffen || null, ontoggle: e => { S.spickOffen = e.target.open; } },
      el('summary', {}, 'Die 7 Arten von Kipppunkten'),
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
      const offen = S.chat.karten.length - Object.values(S.karten).filter(Boolean).length + S.chat.steckbrief.length - Object.values(S.sb).filter(Boolean).length;
      if (!confirm((offen ? 'Es sind noch ' + offen + ' Felder offen. ' : '') + 'Fertig? Nach dem Auswerten siehst du die Lösung.')) return;
      S.mode = 'result'; renderResult(); window.scrollTo({ top: 0, behavior: 'smooth' }); return;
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
        const r = S.karten[i], ok = r === m.kipp.reason;
        const head = kn < 0 || sol ? '🚩 Kipppunkt · ' + m.kipp.reason
          : ok ? '✅ Karte ' + (kn + 1) + ' richtig · ' + m.kipp.reason
          : '❌ Karte ' + (kn + 1) + (r ? ' · deine Wahl: ' + r : ' · nicht zugeordnet') + ' · richtig: ' + m.kipp.reason;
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
    const kOk = kIdx.filter(i => S.karten[i] === chat.messages[i].kipp.reason).length;
    const sOk = chat.steckbrief.filter((f, k) => sbRichtig(chat, f, S.sb[k])).length;
    const card = el('div', { class: 'card' }, kopf('var(--gelb)', '🏆', 'Dein Ergebnis'));
    card.append(el('div', { class: 'score' },
      el('div', { class: 'box' }, el('div', { class: 'v' }, kOk + '/' + kIdx.length), el('div', { class: 'l' }, 'Kipppunkte richtig zugeordnet')),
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
    return card;
  }

  /* ---------- Start ---------- */
  const pre = params.get('chat');
  if (pre && CHATS.some(c => c.id === pre)) start(pre); else renderChoose();
})();
