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

const SECURE_STEPS = {
  google: [
    'Such nach dir selbst: „Vorname Nachname“, „Vorname Nachname + Ort“ und deinen Benutzernamen (in Anführungszeichen).',
    'Funde auf Seiten von Verein, Schule oder Zeitung: gemeinsam mit Eltern oder Trainer*in bitten, Name oder Foto zu entfernen. Danach verschwindet es auch bei Google.',
    'In der EU kann man bei Google die Entfernung von Suchergebnissen mit persönlichen Daten beantragen („Recht auf Vergessenwerden“) – am besten gemeinsam mit den Eltern.'
  ],
  gbilder: [
    'Such in Google Bilder nach deinem Namen (nur Text, kein Foto hochladen).',
    'Fotos von Vereins- oder Schulseiten: um Entfernung oder Unkenntlichmachung bitten.'
  ],
  instagram: [
    'Privates Konto einschalten (Einstellungen → Kontoprivatsphäre).',
    'Festlegen, wer dir Nachrichten schicken darf – Anfragen von Fremden nicht annehmen.',
    'Markierungen und Erwähnungen nur von Personen, denen du folgst – oder manuell genehmigen.',
    'Bio prüfen: kein Ort, keine Schule oder Klasse, kein Geburtsdatum.',
    'Story-Highlights und alte Posts durchsehen: Standort-Tags, Schulgebäude, Vereinstrikots.',
    'Aktivitätsstatus ausschalten (dann sieht niemand, wann du online bist).'
  ],
  tiktok: [
    'Privates Konto einschalten (Einstellungen → Privatsphäre).',
    'Direktnachrichten nur von Freund*innen oder niemandem erlauben.',
    '„Konto anderen vorschlagen“ ausschalten.',
    'Duett, Stitch und Downloads deiner Videos einschränken.',
    'Alte Videos prüfen: Hintergrund (Fenster, Straße, Schule), was du über Orte sagst.'
  ],
  facebook: [
    'Mit Eltern und Verwandten reden: Welche Fotos und Infos über dich sind bei ihnen öffentlich? Bitten, sie auf „Freunde“ zu stellen oder zu löschen.',
    'Falls du selbst ein Profil hast: Beiträge nur für Freunde, Freundesliste verbergen, Profil nicht über Suchmaschinen auffindbar.'
  ],
  snapchat: [
    'Snap Map: Ghost-Modus einschalten, damit niemand deinen Standort sieht.',
    '„Wer kann mich kontaktieren“ auf „Freunde“ stellen.',
    '„Schnell hinzufügen“ ausschalten, damit dich Fremde nicht vorgeschlagen bekommen.',
    'Deinen Benutzernamen nicht öffentlich in anderen Profilen verlinken.'
  ],
  youtube: [
    'Abos und Playlists auf privat stellen.',
    'Kanal-Info ohne Ort und Schule, alte Videos und Kommentare durchsehen.'
  ],
  gaming: [
    'Discord: Direktnachrichten von Server-Mitgliedern ausschalten (Privatsphäre & Sicherheit), Freundschaftsanfragen einschränken.',
    'Roblox & Co.: einstellen, dass nur Freund*innen mit dir chatten dürfen – die Elterneinstellungen gemeinsam mit den Eltern anschauen.',
    'Beim Spielen einen anderen Benutzernamen als auf Instagram oder TikTok verwenden.',
    'Keine Einladungen in private Server von Leuten, die du nur aus dem Spiel kennst.'
  ],
  whatsapp: [
    'Datenschutz: Profilbild, Info und Status nur für „Meine Kontakte“.',
    'Gruppen: nur „Meine Kontakte“ dürfen dich hinzufügen.',
    '„Unbekannte Anrufer stummschalten“ einschalten.'
  ]
};

/* ---------- Übungsprofil (frei erfunden) ---------- */
const PRACTICE = {
  name: 'Sarah K., 14',
  intro: 'Sarah ist 14 und wohnt in Linz. Du hast „Sarah Kranzl“ gezogen. Unten siehst du, was eine Suche über sie ergibt. (Alles frei erfunden.)',
  findable: ['name', 'schule', 'wohnort', 'geburtstag', 'hobby', 'gesicht', 'freunde', 'familie', 'routinen', 'username', 'umfeld', 'zuhause'],
  platforms: ['google', 'gbilder', 'instagram', 'tiktok', 'facebook', 'snapchat', 'gaming'],
  results: [
    { platform: 'google', items: [
      { title: 'Ergebnisse Hallen-Cup U14 – Volleyball-Landesliga', url: 'volleyball-ooe.example/hallencup-u14', text: '… 2. Platz: VC Donaupark Linz (Sarah Kranzl, Lisa Mayr, …) – Trainingszeiten der U14: Di & Do 17:00–18:30, Halle Donaupark …' },
      { title: 'Projekttage der 4B – Schule am Fluss Linz', url: 'schule-am-fluss.example/news/projekttage-4b', text: 'Die 4B war drei Tage im Mühlviertel. Auf dem Foto: Lisa M., Sarah K., Jonas P. …' }
    ]},
    { platform: 'gbilder', items: [
      { title: 'Mannschaftsfoto VC Donaupark U14 (Bildersuche mit dem Namen)', url: 'vc-donaupark.example/team', text: '🖼️ Teamfoto, Bildunterschrift: „Hintere Reihe, 3. von links: Sarah K.“' }
    ]},
    { platform: 'instagram', items: [
      { title: '@sarah.kr_2012 · öffentliches Profil', url: '', text: 'Bio: 🏐 VC Donaupark | Linz-Urfahr | 4B 💙 | 14.05. 🎂 · snap: sarah.kr_2012' },
      { title: 'Story-Highlight „Training 💪“', url: '', text: '„Di & Do 17:00 – Halle Donaupark, wer kommt zuschauen? 🏐“' },
      { title: 'Post mit Standort „Freibad Urfahr“', url: '', text: 'Markiert von @lisa.mayr_ · „Beste Freundin forever 💕“' }
    ]},
    { platform: 'tiktok', items: [
      { title: '@sarahkr_2012 · „Room Tour 🏠“', url: '', text: 'Im Hintergrund: Fenster mit Blick auf einen markanten Kirchturm und ein Straßenschild.' },
      { title: '„GRWM für die Schule ⏰ 6:45“', url: '', text: '„… und dann um 7:15 mit Lisa in den Bus, Linie 33 🚌“' }
    ]},
    { platform: 'facebook', items: [
      { title: 'Andrea Kranzl (Mutter) · öffentlicher Beitrag', url: '', text: '„Alles Gute zum 14. Geburtstag, meine Große! 🎂❤️ 14.05.“ – mit Foto von Sarah und ihrem kleinen Bruder Max (9).' }
    ]},
    { platform: 'snapchat', items: [
      { title: 'Benutzername sarah.kr_2012', url: '', text: 'Steht öffentlich in der Instagram-Bio – jede*r kann sie hinzufügen.' }
    ]},
    { platform: 'gaming', items: [
      { title: 'Roblox: sarahkr_2012', url: '', text: 'Gleicher Benutzername wie auf TikTok und Snapchat.' }
    ]},
    { platform: 'youtube', items: [
      { title: 'Keine Treffer', url: '', text: 'Hier war nichts über Sarah zu finden.' }
    ]}
  ]
};
