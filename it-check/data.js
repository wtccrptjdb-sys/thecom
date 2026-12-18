/*
 * Inhalte für den IT-Sicherheitscheck.
 * Das Übungsprofil „Sarah K.“ ist frei erfunden – alle Namen, Vereine und Schulen sind ausgedacht.
 */

const PLATFORMS = [
  { id: 'google',   name: 'Google (Web)',  icon: '🔎' },
  { id: 'gbilder',  name: 'Google Bilder', icon: '🖼️' },
  { id: 'instagram',name: 'Instagram',     icon: '📸' },
  { id: 'tiktok',   name: 'TikTok',        icon: '🎵' },
  { id: 'facebook', name: 'Facebook',      icon: '👥' },
  { id: 'snapchat', name: 'Snapchat',      icon: '👻' },
  { id: 'youtube',  name: 'YouTube',       icon: '▶️' },
  { id: 'gaming',   name: 'Discord / Roblox / Spiele', icon: '🎮' },
  { id: 'whatsapp', name: 'WhatsApp',      icon: '💬' }
];

/* Plattformen, die bei der Recherche gezogen werden können (WhatsApp nur beim Absichern) */
const RESEARCH_PLATFORMS = ['google', 'gbilder', 'instagram', 'tiktok', 'facebook', 'snapchat', 'youtube', 'gaming'];

const CATEGORIES = [
  { id: 'name', label: 'Voller Name', icon: '🪪',
    misuse: 'Mit deinem vollen Namen kann man dich auf allen anderen Plattformen, bei Google und in Vereins- oder Schullisten wiederfinden.',
    quote: '„Bist du nicht die Sarah K. vom Volleyball? 😄“',
    fix: 'Nur Vor- oder Spitznamen verwenden, den Nachnamen weglassen.' },
  { id: 'schule', label: 'Schule / Klasse', icon: '🏫',
    misuse: 'Wer deine Schule kennt, wirkt sofort glaubwürdig – und kann damit drohen.',
    quote: '„Ich geh auch auf deine Schule, nur in eine andere Klasse.“ · „Soll ich das an deine Schule schicken?“',
    fix: 'Schule und Klasse aus Bio und Posts entfernen, keine Fotos mit Schulgebäude, Logo oder Klassenschild.' },
  { id: 'wohnort', label: 'Wohnort / Wohngegend', icon: '📍',
    misuse: 'Nähe schafft Vertrauen – und macht Drohungen realer.',
    quote: '„Ich wohn eh gleich in der Nähe 😊“ · „Ich weiß, wo du wohnst.“',
    fix: 'Ort aus der Bio löschen, keine Standort-Markierungen, Standortzugriff für Kamera und Apps ausschalten.' },
  { id: 'geburtstag', label: 'Geburtstag / Alter', icon: '🎂',
    misuse: 'Das Alter zeigt, wen man gezielt anschreiben kann. Der Geburtstag ist ein guter Vorwand – und oft Teil von Passwörtern.',
    quote: '„Happy Birthday 🎉 du kennst mich nicht, aber…“',
    fix: 'Geburtsdatum verbergen, nicht in Bio oder Benutzername, nie als Passwort.' },
  { id: 'hobby', label: 'Verein / Hobby mit Ort oder Uhrzeit', icon: '⚽',
    misuse: 'Ein gemeinsames Hobby ist der perfekte Einstieg. Mit Ort und Uhrzeit weiß man, wo du wann bist.',
    quote: '„Hab dich gestern beim Training gesehen 😊“ · „Dienstag 17 Uhr, oder?“',
    fix: 'Keine Trainingszeiten, Hallen oder Spielpläne posten. Fotos lieber erst im Nachhinein.' },
  { id: 'gesicht', label: 'Gesicht (Fotos)', icon: '🙂',
    misuse: 'Fotos können für Fake-Profile oder für gefälschte Bilder (Fotomontagen, Deepfakes) zur Erpressung missbraucht werden. Mit einem einzigen Foto lassen sich über eine Bildersuche oft weitere Profile finden – deshalb ist die Gesichtssuche in diesem Workshop verboten.',
    quote: '„Ich hab da ein Bild von dir… willst du, dass das alle sehen?“',
    fix: 'Fotos nur für Freund*innen sichtbar, Profilbild ohne erkennbares Gesicht.' },
  { id: 'freunde', label: 'Freundeskreis', icon: '👯',
    misuse: 'Wer deine Freund*innen kennt, kann so tun, als gehöre er dazu – oder dich bei ihnen schlechtmachen.',
    quote: '„Lisa hat mir von dir erzählt 😊“',
    fix: 'Freundes- und Followerliste verbergen, Markierungen nur nach Freigabe.' },
  { id: 'familie', label: 'Familienmitglieder', icon: '👨‍👩‍👧',
    misuse: 'Familie ist ein starkes Druckmittel. Jüngere Geschwister können zu weiteren Zielen werden.',
    quote: '„Soll ich das deiner Mama schicken?“',
    fix: 'Mit Eltern und Verwandten reden, welche Fotos und Infos sie öffentlich posten.' },
  { id: 'routinen', label: 'Gewohnheiten & Routinen', icon: '🕒',
    misuse: 'Wann du wo bist, wann du allein bist, wann du online bist – das ermöglicht gezielte Kontaktaufnahme.',
    quote: '„Fährst du eh wieder um 7:15 mit dem Bus?“',
    fix: 'Nicht live posten, wo du gerade bist. Keine Schulweg- oder Tagesablauf-Videos.' },
  { id: 'kontakt', label: 'Telefonnummer / weitere Konten', icon: '📱',
    misuse: 'Damit kann man dich auf anderen Kanälen anschreiben – auch wenn du jemanden schon blockiert hast.',
    quote: '„Du hast mich blockiert? Kein Problem 😉“',
    fix: 'Telefonnummer nirgends öffentlich, Kontaktsynchronisierung ausschalten.' },
  { id: 'username', label: 'Gleicher Benutzername auf mehreren Plattformen', icon: '🔗',
    misuse: 'Ein gleicher Benutzername verknüpft alle Profile – so entsteht aus vielen kleinen Infos ein vollständiges Bild von dir.',
    quote: '„Ich hab dich auch auf Roblox gefunden 😄“',
    fix: 'Unterschiedliche Benutzernamen verwenden – vor allem bei Spielen und auf Discord.' },
  { id: 'umfeld', label: 'Gefunden über Familie oder Freund*innen', icon: '🕸️',
    misuse: 'Auch wenn dein eigenes Profil privat ist: Über die Profile von Eltern oder Freund*innen kommt man trotzdem an Infos.',
    quote: '„Deine Mama postet echt viel 😂“',
    fix: 'Familie und Freund*innen bitten, dich nicht ohne Frage zu markieren oder Fotos von dir öffentlich zu posten.' },
  { id: 'zuhause', label: 'Einblick ins Zuhause (Zimmer, Haus, Straße)', icon: '🏠',
    misuse: 'Fenster, Hausnummern, Straßenschilder oder die Aussicht verraten, wo du wohnst.',
    quote: '„Schöne Aussicht auf die Kirche 😉“',
    fix: 'Vor dem Posten den Hintergrund prüfen: Fenster, Straße, Hausnummer, Briefe, Schulsachen.' }
];

/* Konten absichern: pro Plattform nur die wichtigsten Schritte.
   schalter: true = Einstellung in der App (wird als Schalter gezeigt), sonst eine Aufgabe. */
const SECURE = {
  google: [
    { s: 'Nach dir selbst googeln', wo: '„Vorname Nachname“ und deinen Benutzernamen – in Anführungszeichen' },
    { s: 'Verein oder Schule bitten, Name und Foto zu entfernen', wo: 'am besten gemeinsam mit Eltern oder Trainer*in' },
    { s: 'Suchergebnis bei Google entfernen lassen', wo: '„Recht auf Vergessenwerden“ – gemeinsam mit den Eltern' }
  ],
  gbilder: [
    { s: 'Google Bilder nach deinem Namen durchsuchen', wo: 'nur Text eingeben – nie ein Foto hochladen' },
    { s: 'Fotos auf Vereins- oder Schulseiten entfernen lassen', wo: 'oder bitten, dass dein Gesicht unkenntlich gemacht wird' }
  ],
  instagram: [
    { s: 'Privates Konto', wo: 'Einstellungen und Privatsphäre → Konto-Privatsphäre', schalter: true },
    { s: 'Keine Nachrichten von Fremden', wo: 'Nachrichten und Story-Antworten → Einstellungen für Nachrichten → Keine Anfragen erhalten', schalter: true },
    { s: 'Zweistufige Authentifizierung', wo: 'Kontenübersicht → Passwort und Sicherheit', schalter: true }
  ],
  tiktok: [
    { s: 'Privates Konto', wo: 'Einstellungen und Datenschutz → Datenschutz', schalter: true },
    { s: 'Nachrichten nur von Freund*innen', wo: 'Datenschutz → Nachrichten senden', schalter: true },
    { s: '„Konto anderen vorschlagen“ aus', wo: 'Datenschutz → Konto anderen vorschlagen', schalter: true }
  ],
  facebook: [
    { s: 'Mit Eltern über öffentliche Posts reden', wo: 'Welche Fotos und Infos über dich sind bei ihnen öffentlich?' },
    { s: 'Beiträge nur für Freunde', wo: 'Einstellungen → Privatsphäre', schalter: true }
  ],
  snapchat: [
    { s: 'Geistmodus auf der Snap Map', wo: 'Datenschutzkontrolle → Meinen Standort anzeigen', schalter: true },
    { s: 'Kontakt nur von Freund*innen', wo: 'Datenschutzkontrolle → Mich kontaktieren → Freunde', schalter: true },
    { s: '2-Faktoren-Bestätigung', wo: 'Einstellungen → 2-Faktoren-Bestätigung', schalter: true }
  ],
  youtube: [
    { s: 'Abos und Playlists privat', wo: 'Einstellungen → Datenschutz', schalter: true },
    { s: 'Kanal-Info ohne Ort und Schule', wo: 'alte Videos und Kommentare durchsehen' }
  ],
  gaming: [
    { s: 'Discord: Nachrichten von Server-Mitgliedern aus', wo: 'Einstellungen → Privatsphäre & Sicherheit', schalter: true },
    { s: 'Roblox: Chat nur mit Freund*innen', wo: 'Einstellungen → Privatsphäre – gemeinsam mit den Eltern', schalter: true },
    { s: 'Anderer Benutzername als auf Instagram oder TikTok', wo: 'damit niemand deine Profile verknüpfen kann' }
  ],
  whatsapp: [
    { s: 'Verifizierung in zwei Schritten', wo: 'Einstellungen → Konto → PIN und E-Mail festlegen', schalter: true },
    { s: 'Profilbild nur für Kontakte', wo: 'Einstellungen → Datenschutz → Profilbild', schalter: true },
    { s: 'Gruppen: nur Kontakte dürfen dich hinzufügen', wo: 'Einstellungen → Datenschutz → Gruppen', schalter: true }
  ]
};

/* Aus den Funden baut sich in der Enthüllung die erste Nachricht eines Täters.
   real: Text mit [Balken] – der Inhalt ist der Seite unbekannt und wird geschwärzt.
   ueb: ausgeschrieben für das Übungsprofil. Reihenfolge = Priorität. */
const NACHRICHT = [
  { cat: 'name',       real: '[Vorname] oder? 😄', ueb: 'sarah oder? 😄' },
  { cat: 'hobby',      real: 'hab dich [Tag] beim [Hobby] gesehen', ueb: 'hab dich dienstag beim volleyball in der halle donaupark gesehen' },
  { cat: 'routinen',   real: 'fährst du eh wieder um [Uhrzeit] mit dem [Bus]?', ueb: 'fährst du morgen eh wieder um 7:15 mit dem 33er?' },
  { cat: 'schule',     real: 'ich geh auch auf die [Schule], nur andere klasse', ueb: 'ich geh auch auf die schule am fluss, nur andere klasse' },
  { cat: 'freunde',    real: '[Freundin] hat mir von dir erzählt', ueb: 'lisa hat mir von dir erzählt' },
  { cat: 'zuhause',    real: 'schöne aussicht bei dir übrigens 😉', ueb: 'schöne aussicht auf die kirche übrigens 😉' },
  { cat: 'familie',    real: 'grüß [Geschwister] von mir', ueb: 'grüß den kleinen max von mir' },
  { cat: 'wohnort',    real: 'wohn eh gleich in [Ort] 😊', ueb: 'wohn eh gleich in urfahr 😊' },
  { cat: 'username',   real: 'hab dich auch auf [Plattform] gefunden', ueb: 'hab dich auch auf roblox gefunden' },
  { cat: 'kontakt',    real: 'hab dich auf [App] geaddet', ueb: 'hab dich auf snap geaddet' },
  { cat: 'geburtstag', real: 'und happy birthday nachträglich 🎉', ueb: 'und happy birthday nachträglich 🎉' },
  { cat: 'umfeld',     real: '[Person] postet echt viel über dich 😂', ueb: 'deine mama postet echt viel 😂' },
  { cat: 'gesicht',    real: 'dein profilbild is echt nice', ueb: 'dein profilbild is echt nice' }
];

/* ---------- Übungsprofil (frei erfunden) ---------- */
const PRACTICE = {
  name: 'Sarah K.',
  findable: ['name', 'schule', 'wohnort', 'geburtstag', 'hobby', 'gesicht', 'freunde', 'familie', 'routinen', 'kontakt', 'username', 'umfeld', 'zuhause'],
  platforms: ['google', 'gbilder', 'instagram', 'tiktok', 'facebook', 'snapchat', 'gaming', 'whatsapp'],
  /* Was im Lorebook über Sarah steht */
  eintrag: {
    name: 'Sarah Kranzl',
    schule: 'Schule am Fluss, 4B',
    wohnort: 'Linz-Urfahr',
    geburtstag: '14.05. – ist gerade 14 geworden',
    hobby: 'Volleyball · Di & Do 17:00 · Halle Donaupark',
    gesicht: 'Profilbild + Teamfoto',
    freunde: 'beste Freundin: Lisa Mayr',
    familie: 'Mama Andrea · Bruder Max (9)',
    routinen: '7:15 · Bus 33 · mit Lisa',
    kontakt: 'Snapchat: sarah.kr_2012',
    username: 'sarahkr_2012 auch auf Roblox',
    umfeld: 'Mama postet öffentlich auf Facebook',
    zuhause: 'Fenster mit Kirchturm + Straßenschild'
  }
};

/* ===================== Selbstcheck (15 Minuten) =====================
   Jede Frage mit „Ja“ oder „Weiß nicht“ wird ein Eintrag im eigenen Lorebook –
   in der Farbe, wie Täter an die Info kommen (wie im Lorebook im Chat-Puzzle).
   Die Antworten bleiben im Browser und werden nirgends gespeichert. */
const KATS = {
  gefunden: { icon: '🔎', label: 'woanders gefunden', f: '#4F9EA0', hell: '#DDEEEE' },
  erraten:  { icon: '🔑', label: 'erraten',           f: '#A57C9E', hell: '#EFE4EC' },
  geholt:   { icon: '🔓', label: 'mit dem Passwort geholt', f: '#D94F7C', hell: '#F9DDE6' },
  erzaehlt: { icon: '💬', label: 'selbst erzählt',    f: '#FF8A5B', hell: '#FFE3D6' }
};

/* APPS für den Selbstcheck – die vier mit eigener Anleitung auf privatsphaere/ */
const MEINE_APPS = [
  { id: 'instagram', name: 'Instagram', icon: '📷' },
  { id: 'whatsapp',  name: 'WhatsApp',  icon: '💬' },
  { id: 'snapchat',  name: 'Snapchat',  icon: '👻' },
  { id: 'tiktok',    name: 'TikTok',    icon: '🎵' },
  { id: 'gaming',    name: 'Discord / Roblox / Spiele', icon: '🎮' }
];

/* fix: app = nur zeigen, wenn diese App gewählt ist (sonst immer); sonst = nur, wenn kein App-Schritt passt.
   wo: Weg in den Einstellungen (Android, nach saferinternet.at), such: Suchwort.
   prio: Reihenfolge im Gegenschlag (klein = zuerst), top: ⭐ zuerst erledigen. */
const SELBST = [
  { id: 'username', kat: 'gefunden', prio: 6,
    frage: 'Hast du auf mehreren Apps oder in Spielen denselben Benutzernamen?',
    eintrag: 'Alle Profile verknüpft – überall derselbe Name',
    chat: 'Stefan hieß im Spiel stef_thegoat11409, auf TikTok und Instagram stef_11409. So hat die Gruppe seine Profile verknüpft – und sein Geburtsdatum stand gleich mit drin.',
    fix: [
      { t: 'In Spielen und auf Discord einen anderen Namen nehmen', wo: 'Profil → Anzeigename bzw. Benutzername ändern' },
      { t: 'Nichts Persönliches im Benutzernamen', wo: 'kein Geburtsjahr, keine Klasse, nicht Vor- und Nachname – z. B. _2012 oder 4b weglassen' }
    ] },
  { id: 'oeffentlich', kat: 'gefunden', prio: 4, top: true,
    frage: 'Ist mindestens eines deiner Profile öffentlich – also für alle sichtbar?',
    eintrag: 'Fotos, Freund*innen, Follower – für alle sichtbar',
    chat: 'Bei Patrizia war Instagram öffentlich. Aus der Follower-Liste hat jay.k ihre Freundinnen gefunden.',
    fix: [
      { app: 'instagram', t: 'Instagram: Privates Konto', wo: 'Einstellungen und Privatsphäre → Konto-Privatsphäre → Privates Konto', such: 'privat' },
      { app: 'tiktok', t: 'TikTok: Privates Konto', wo: 'Einstellungen und Datenschutz → Datenschutz → Privates Konto', such: 'privat' },
      { app: 'snapchat', t: 'Snapchat: Story nur für Freund*innen', wo: 'Datenschutzkontrolle → Meine Story anschauen → Nur Freunde', such: 'Story' },
      { app: 'whatsapp', t: 'WhatsApp: Profilbild nur für Kontakte', wo: 'Einstellungen → Datenschutz → Profilbild → Meine Kontakte', such: 'Profilbild' },
      { sonst: true, t: 'Profil auf privat stellen', wo: 'in den Einstellungen der App nach „privat“ suchen', such: 'privat' }
    ] },
  { id: 'bio', kat: 'gefunden', prio: 7,
    frage: 'Steht in einer Bio deine Schule, Klasse, dein Ort oder dein Alter?',
    eintrag: 'Schule, Ort oder Alter in der Bio',
    chat: 'Patrizias Schule kannte jay.k erst nach vielen Nachrichten. Steht sie in der Bio, braucht es dafür keinen einzigen Chat.',
    fix: [
      { t: 'Schule, Klasse, Ort und Alter aus der Bio löschen', wo: 'Profil → Profil bearbeiten → Bio' },
      { t: 'Keine Fotos mit Schulgebäude, Logo oder Klassenschild', wo: 'alte Posts durchsehen und archivieren' }
    ] },
  { id: 'standort', kat: 'gefunden', prio: 3, top: true,
    frage: 'Können andere sehen, wo du gerade bist – auf der Snap Map, über Standort-Sticker oder einen geteilten Live-Standort?',
    eintrag: 'Wo du gerade bist',
    chat: 'Über die Snap Map wusste jay.k, wo Patrizia wohnt. In Sabrinas Storys standen Sporthalle, Eisdiele, Schule.',
    fix: [
      { app: 'snapchat', t: 'Snapchat: Geistmodus einschalten', wo: 'Datenschutzkontrolle → Meinen Standort anzeigen → Geistmodus → Bis zum Ausschalten', such: 'Standort' },
      { t: 'Standort für Kamera und Apps aus', wo: 'Handy-Einstellungen → Apps → App wählen → Berechtigungen → Standort → Nicht zulassen', such: 'Standort' },
      { t: 'Keine Standort-Sticker, nicht live posten', wo: 'Fotos lieber erst posten, wenn du schon weg bist' }
    ] },
  { id: 'umfeld', kat: 'gefunden', prio: 8,
    frage: 'Gibt es Fotos von dir mit deinem vollen Namen – bei dir, bei deinen Eltern, bei Schule oder Verein? Oder wirst du auf Bildern markiert?',
    eintrag: 'Fotos mit vollem Namen und Markierungen',
    chat: 'Patrizias Mama postete öffentlich auf Facebook, die Volksschule hatte ein Klassenfoto mit allen Namen.',
    fix: [
      { t: 'Keine Bilder von dir mit vollständigem Namen', wo: 'weder bei dir noch bei Eltern, Schule oder Verein – mit den Eltern gemeinsam durchsehen' },
      { t: 'Verein bitten, deinen Nachnamen zu entfernen', wo: 'auf Vereinsseiten reicht der erste Buchstabe des Nachnamens, z. B. „Patrizia L.“' },
      { t: 'Markierungen auf Bildern nicht zulassen', wo: 'Instagram: Einstellungen und Privatsphäre → Markierungen und Erwähnungen → Markierungen manuell genehmigen; in anderen Apps ebenso', such: 'Markierungen' },
      { t: 'Keine Bilder von dir im WhatsApp-Status', wo: 'Status nur für ausgewählte Kontakte: Einstellungen → Datenschutz → Status', such: 'Status' },
      { t: 'Mit den Eltern reden: Posts über dich nur für Freunde', wo: 'gemeinsam ansehen, was über dich öffentlich ist' }
    ] },
  { id: 'kontakte', kat: 'gefunden', prio: 5, top: true,
    frage: 'Hast du einer App erlaubt, deine Kontakte (dein Adressbuch) hochzuladen?',
    eintrag: 'Wen du kennst – Freundschaftsvorschläge',
    chat: 'Luise hat ihre Kontakte synchronisiert. So kam mara zu Jana aus Steyr – dem nächsten Ziel.',
    fix: [
      { t: 'Zugriff auf Kontakte wegnehmen', wo: 'Handy-Einstellungen → Apps → App wählen → Berechtigungen → Kontakte → Nicht zulassen', such: 'Kontakte' },
      { app: 'tiktok', t: 'TikTok: Konto nicht anderen vorschlagen', wo: 'Datenschutz → Konto anderen vorschlagen → alles aus', such: 'vorschlagen' },
      { app: 'snapchat', t: 'Snapchat: nicht unter Vorschläge auftauchen', wo: 'Datenschutzkontrolle → Mich unter Vorschläge finden → aus', such: 'Vorschläge' }
    ] },
  { id: 'passwort', kat: 'erraten', prio: 2, top: true,
    frage: 'Steckt in einem deiner Passwörter etwas über dich – dein Vor- oder Nachname, ein Spitzname, dein Geburtsdatum oder Geburtsjahr, dein Haustier?',
    eintrag: 'Passwort lässt sich erraten',
    chat: 'Stefans Passwort war Kurzname + Geburtsdatum, Sabrinas Spitzname + Geburtsjahr. Beides stand schon im Lorebook.',
    fix: [
      { t: 'Nichts Persönliches im Passwort', wo: 'kein Geburtsdatum, kein Geburtsjahr, kein Spitzname, der auf deinen Vornamen schließen lässt (wie „Sabsi“ oder „Stef“), keine Kombination aus Vor- und Nachname, kein Haustier, keine Hausnummer' },
      { t: 'Sicheres Passwort: ein Passwort-Satz mit mindestens 12 Zeichen', wo: 'Anfangsbuchstaben eines Satzes, z. B. „Ich esse morgens vor der Schule am liebsten Cornflakes mit Milch!“ → IemvdSalCmM! – dann ein paar Buchstaben durch Zahlen ersetzen (nicht dieses Beispiel nehmen)' },
      { t: 'Zuerst die E-Mail ändern, dann die anderen Konten', wo: 'über die E-Mail lässt sich jedes andere Passwort zurücksetzen' }
    ] },
  { id: 'gleich', kat: 'geholt', prio: 1, top: true,
    frage: 'Verwendest du dasselbe Passwort für mehrere Konten?',
    eintrag: 'Ein Passwort öffnet mehrere Konten',
    chat: 'Mit Stefans einem Passwort kam die Gruppe in Roblox, Discord, Instagram – und in die E-Mail. Darüber ließ sich jedes andere Konto übernehmen.',
    fix: [
      { t: 'Für jedes Konto ein eigenes Passwort – die E-Mail zuerst', wo: 'dann Instagram, Snapchat, TikTok … Ein erratenes Passwort sperrt sonst alle Türen auf' },
      { t: 'Einen Passwort-Manager verwenden', wo: 'er merkt sich alle Passwörter und erfindet sichere für dich. Der im Handy reicht: iPhone App „Passwörter“, Android „Google Passwortmanager“ – am besten mit den Eltern einrichten', such: 'Passwörter' },
      { t: 'Passwörter nie weitergeben – auch nicht an Freund*innen', wo: 'auch nicht „nur kurz“ oder als Liebesbeweis' }
    ] },
  { id: 'zweifaktor', kat: 'geholt', prio: 0, top: true,
    frage: 'Ist bei deinen wichtigsten Konten die Zwei-Faktor-Bestätigung (Code aufs Handy) aus – oder weißt du es nicht?',
    eintrag: 'Kein zweites Schloss',
    chat: 'Zu blieben nur die Konten mit Code vom Handy: Patrizias Schul-Account, Stefans Steam, Sabrinas WhatsApp.',
    fix: [
      { app: 'whatsapp', t: 'WhatsApp: Verifizierung in zwei Schritten', wo: 'Einstellungen → Konto → Verifizierung in zwei Schritten → Aktivieren', such: 'zwei Schritten' },
      { app: 'instagram', t: 'Instagram: Zweistufige Authentifizierung', wo: 'Kontenübersicht → Passwort und Sicherheit → Zweistufige Authentifizierung', such: 'zweistufig' },
      { app: 'snapchat', t: 'Snapchat: 2-Faktoren-Bestätigung', wo: '⚙️ → 2-Faktoren-Bestätigung', such: '2-Faktor' },
      { app: 'tiktok', t: 'TikTok: 2-Stufen-Verifizierung', wo: 'Einstellungen und Datenschutz → Sicherheit → 2-Stufen-Verifizierung', such: '2-Stufen' },
      { t: 'E-Mail: Bestätigung in zwei Schritten', wo: 'im E-Mail-Konto unter Sicherheit – am besten mit den Eltern', such: 'zwei' }
    ] },
  { id: 'fremde', kat: 'erzaehlt', prio: 9,
    frage: 'Erzählst du Leuten, die du nur online kennst, Dinge aus deinem Leben – auch einfach so nebenbei? Wo du wohnst oder zur Schule gehst, was bei dir daheim los ist, wann du wo bist, wie es dir gerade geht …',
    eintrag: 'Dinge aus deinem Leben – selbst erzählt',
    chat: 'Patrizia, Stefan und Luise haben im Chat nach und nach alles selbst erzählt – meist nebenbei und weil es sich nett angefühlt hat.',
    fix: [
      { app: 'instagram', t: 'Instagram: keine Nachrichten von Fremden', wo: 'Nachrichten und Story-Antworten → Einstellungen für Nachrichten → Keine Anfragen erhalten', such: 'Nachrichten' },
      { app: 'tiktok', t: 'TikTok: Nachrichten nur von Freund*innen', wo: 'Datenschutz → Nachrichten senden', such: 'Nachrichten' },
      { app: 'snapchat', t: 'Snapchat: Kontakt nur von Freund*innen', wo: 'Datenschutzkontrolle → Mich kontaktieren → Freunde', such: 'kontaktieren' },
      { app: 'gaming', t: 'Discord: Direktnachrichten von Server-Mitgliedern aus', wo: 'Einstellungen → Privatsphäre & Sicherheit', such: 'Direktnachrichten' },
      { t: 'Meine Regel: Wer mich nur online kennt, erfährt nichts über mein Leben', wo: 'auch nicht nebenbei: kein Wohnort, keine Schule, keine Familie, keine Uhrzeiten, keine Sorgen – auch wenn die Person nett ist' }
    ] }
];
