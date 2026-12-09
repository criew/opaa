# Design-Guidelines

Verbindliche Gestaltungsregeln der opaa-Weboberfläche. Sie gelten für jedes UI-Issue und jeden
Frontend-PR; Abweichungen werden im PR begründet. Dieses Dokument ist die Quelle der Werte;
die Zielbild-Beschreibung ([redesign-prompt.md](./redesign-prompt.md)) liefert den Hintergrund. Die technische Umsetzung als Token-Ebene und
MUI-Theme ist Gegenstand von Issue #581; die Barrierefreiheits-Richtlinie
([accessibility.md](./accessibility.md)) ergänzt dieses Dokument um die verbindliche Prüfliste.

**Beide Farbschemata sind gleichrangig.** Jede Regel in diesem Dokument definiert das helle und
das dunkle Schema. Ein PR, der nur eines von beiden gestaltet, ist unvollständig.

---

## 1 · Grundhaltung

**Ruhig und wertig.** Sachlich, mit Sorgfalt in Typografie, Weißraum und Detail — ein gut
gemachtes Werkzeug, kein verordnetes Fachverfahren. Daraus folgen vier Grundsätze:

1. **Rahmen statt Schatten.** Flächen trennen sich durch 1-px-Rahmen und abgestufte
   Flächenfarben, nicht durch Schlagschatten. Schatten sind schwebenden Ebenen vorbehalten
   (Menüs, Dialoge, Belegfenster).
2. **Farbe ist Bedeutung.** Blau markiert Handlung und Bezug (Schaltflächen, Links,
   Fußnoten-Ziffern, aktive Zustände). Die Semantikfarben stehen ausschließlich für Erfolg,
   Warnung und Gefahr. Nichts davon wird dekorativ eingesetzt.
3. **Hierarchie durch Größe und Gewicht,** nicht durch zusätzliche Farben oder Kästen.
4. **Bewegung erklärt, sie schmückt nicht.** Kurz, gerichtet, abschaltbar
   (`prefers-reduced-motion`).

---

## 2 · Farben

### 2.1 Skalen

Die Skalen sind der Vorrat, aus dem die semantischen Rollen (2.2) schöpfen. **Komponenten greifen
nie direkt auf Skalenwerte zu** — sie verwenden Rollen. Ausnahmen sind in 2.3 abschließend
aufgezählt.

Die Ankerwerte stammen aus dem Markenkonzept: Dunkelblau `#242855`, Hellblau `#009DDB`,
Mittelblau `#0055A4`, Hellblaugrau `#EEF3FB`, Grau `#555A78` und Weiß. Die übrigen Stufen sind
daraus abgeleitet.

**Blau** — Akzent- und Handlungsfarbe:

| Stufe | Wert      | Stufe | Wert                                                    |
| ----- | --------- | ----- | ------------------------------------------------------- |
| 50    | `#EBF7FC` | 500   | `#009DDB` _(Hellblau: Akzentlinie, Großschrift)_        |
| 100   | `#CCEBF8` | 600   | `#0079C0`                                               |
| 200   | `#99D8F1` | 700   | `#0055A4` _(Mittelblau: Akzent-Text hell, Aktionsfläche)_ |
| 300   | `#66C4E9` | 800   | `#004686` _(Hover)_                                     |
| 400   | `#33B1E2` | 900   | `#00386C` _(Gedrückt)_                                  |

Weiß auf Hellblau erreicht nur 3,07:1: **Hellblau ist nie Fläche unter weißer Schrift.** Weiß auf
Mittelblau erreicht 7,41:1, deshalb ist Mittelblau die Aktionsfläche im hellen Schema; im dunklen ist sie Weiß (2.2).

**Navy** (Dunkelblau) — Struktur- und Textfarbe:

| Name     | Wert      | Verwendung                                                 |
| -------- | --------- | ---------------------------------------------------------- |
| Navy-950 | `#151731` | Schreibtisch der Dokumentansicht dunkel, Überlagerungen    |
| Navy-900 | `#1B1E40` | globale Leiste hell, Karte der Dokumentansicht dunkel      |
| Navy-800 | `#242855` | Dunkelblau: Primärtext hell, Seitengrund dunkel            |
| Navy-700 | `#2F335E` | Aktivkachel der Rail, Tooltip hell                         |
| Navy-600 | `#3E4269` | Standardrahmen dunkel, Tooltip dunkel                      |
| Navy-500 | `#666888` | betonter Rahmen dunkel, Diagramme                          |

**Grau** (kühl, um das Grau `#555A78` des Markenkonzepts): `#E7E8EC` (100), `#CFD1D9` (200),
`#AAACBC` (300), `#80839A` (400), `#555A78` (500), `#3F4468` (600), `#30345E` (700),
`#20244C` (800).

**Weißtöne:** Weiß `#FFFFFF` · Off-White `#F6F8FB` (helle erhöhte Fläche) · Smoke `#EEF3FB`
(Hellblaugrau: gedämpfte Fläche, Trennlinien).

**Semantik:** Gefahr, Warnung und Erfolg sind Rollen je Schema (`danger`, `warning`, `success`,
siehe 2.2), weil sie auch als Textfarbe dienen. Gefahr: Hell `#CE2C31`, Dunkel `#FF7A80` (#2150;
der frühere gemeinsame Wert `#E5484D` erreichte als Text auf Weiß nur 3,91:1). Warnung: Hell
`#8F5A00`, Dunkel `#F5B83D`; Erfolg: Hell `#11774F`, Dunkel `#38C18F` (#2493; die früher in
beiden Schemata gemeinsamen Werte `#F5B83D` und `#16B77B` erreichten als Text auf Weiß nur
1,78:1 bzw. 2,59:1).

### 2.2 Semantische Rollen

Die Rollen sind das Vokabular aller Komponenten. Werte je Schema:

| Rolle            | Bedeutung                                                        | Hell                | Dunkel               |
| ---------------- | ---------------------------------------------------------------- | ------------------- | -------------------- |
| `bg-1`           | Seitengrund                                                      | Weiß `#FFFFFF`      | Navy-800 `#242855`   |
| `bg-2`           | erhöhte Fläche (Karte, Kopfzeile)                                | Off-White `#F6F8FB` | `#2F3466`            |
| `bg-3`           | gedämpfte Fläche (Eingabefeld, Tabellenkopf)                     | Smoke `#EEF3FB`     | `#2A2E5E`            |
| `fg-1`           | Primärtext                                                       | Navy-800 `#242855`  | Weiß `#FFFFFF`       |
| `fg-2`           | Sekundärtext                                                     | Grau-600 `#3F4468`  | `#C9DBF2`            |
| `fg-3`           | Tertiärtext, Metadaten                                           | Grau-500 `#555A78`  | `#A9B6D6`            |
| `accent`         | Handlung, Bezug, aktiver Zustand (Text, Ziffern, Rahmen)         | Blau-700 `#0055A4`  | Blau-400 `#33B1E2`   |
| `accent-surface` | Fläche gefüllter Aktionen (primäre Schaltfläche, gefüllter Chip) | Blau-700 `#0055A4`  | Weiß `#FFFFFF`       |
| `accent-fg`      | Text auf `accent-surface`                                        | Weiß                | Navy-800 `#242855`   |
| `border`         | Standardrahmen                                                   | Grau-100 `#E7E8EC`  | Navy-600 `#3E4269`   |
| `border-strong`  | betonter Rahmen (Eingaben, Tabellen)                             | Grau-200 `#CFD1D9`  | Navy-500 `#666888`   |
| `danger`         | Gefahr: zerstörende Aktion, Fehler (Text, Icon, gefüllte Fläche) | `#CE2C31`           | `#FF7A80`            |
| `danger-hover`   | Hover/Gedrückt gefüllter Gefahrflächen, gefüllte Fehlermeldung   | `#901E22`           | `#FF8287`            |
| `danger-soft`    | hellere Gefahr-Variante (MUI `error.light`)                      | `#D23B40`           | `#FF9095`            |
| `warning`        | Warnung: folgenreich, aber umkehrbar (Text, Icon, Kante, Fläche) | `#8F5A00`           | `#F5B83D`            |
| `success`        | Erfolg: abgeschlossen, in Ordnung (Text, Icon, Punkt, Fläche)    | `#11774F`           | `#38C18F`            |

`warning` und `success` führen wie `danger` je eine Hover- und eine hellere Stufe (MUI `dark` und
`light`): Warnung hell `#6B4300`/`#9A6100`, dunkel `#F7C35D`/`#F8CC73`; Erfolg hell
`#0B5A3B`/`#0E7A52`, dunkel `#5BCB9F`/`#7DD5B1`. Die Werte stehen in
`frontend/src/shared/theme/tokens.ts` (`SignalTones`).

Das dunkle Schema steht auf Dunkelblau, nicht auf neutralem Grau: Es spiegelt die Logofassung für
dunkle Flächen (Style Guide des Marketings): Seitengrund Dunkelblau, Karten (`bg-2`) eine Stufe
heller (`#2F3466`), gedämpfte Flächen (`bg-3`) dazwischen, Texte Weiß und `#C9DBF2`. Der
Zwischenton `#2A2E5E` steht nicht im Style Guide; er hält Eingabefelder und Tabellenköpfe von
Seite und Karte auseinander. Gefüllte Schaltflächen sind **weiß mit dunkelblauer
Schrift**, weil Mittelblau auf Dunkelblau nur 1,9:1 erreicht. Hellblau selbst erreicht auf
Dunkelblau 4,53:1, auf den Karten aber nur 3,79:1; der Akzent als Text ist deshalb Blau-400
(mindestens 4,73:1 auf allen dunklen Flächen), Hellblau bleibt Linien und Icons vorbehalten.

`fg-3` im hellen Schema ist Grau-500, nicht Grau-400 (#725): Grau-400 (`#80839A`) erreicht gegen
Weiß nur 3,73:1 — unter der 4,5:1-Anforderung für Fließtext (2.4). Grau-500 erreicht 6,73:1 gegen
Weiß und bleibt auch gegen `bg-2`/`bg-3` klar über 4,5:1.

Das Rollenset auf Navy-Basis (`navyRoles`: Flächen Navy-800/700/600, Text
Weiß/`#C8C9D4`/`#A3A5B8`) trägt seit #1922 nur noch **den Markenblock der Anmeldeseite**
(`AuthLayout.tsx`). Die Seitenleiste des Space nutzt es nicht mehr (siehe 2.3).

Die globale Leiste (Rail, #786) verwendet im hellen Schema das Rollenset `railRoles`
(Grund Navy-900, Hover Navy-800, Aktivkachel Navy-700 mit Navy-600-Rahmen, Text
Weiß/`#C8C9D4`/`#A3A5B8`) — sie ist damit die einzige dunkle Navigationsebene und hebt sich von
allem rechts davon ab. Im dunklen Schema folgt die Rail dem dunklen Schema; die Trennung übernimmt
der Standardrahmen.

Auf den helleren Navy-Stufen von `navyRoles` und `railRoles` fiele Hellblau unter 4,5:1 (auf
Navy-700 3,90:1). Beide Rollensets führen deshalb Blau-300 `#66C4E9` als `accent`.

`fg-3` (`#A3A5B8`) erreicht in `navyRoles` gegen `bg-1` 5,72:1, gegen `bg-2` 4,92:1 und gegen
`bg-3` 3,94:1; in `railRoles` (eine Stufe dunklere Flächen) gegen `bg-1` 6,61:1, gegen `bg-2`
5,72:1 und gegen `bg-3` 4,92:1 — nur `bg-3` von `navyRoles` unterschreitet die 4,5:1-Schwelle
(#853). Das ist folgenlos, weil `fg-3` dort nie als Text auf Hover- oder Aktivflächen landet:
Rail-Kacheln zeigen im Hover `fg-2` (inaktiv) bzw. `fg-1` (aktiv, Weiß) — nie `fg-3`. Eine
künftige Komponente, die `fg-3` als Text auf `bg-3` von `navyRoles` einsetzt, verletzt 2.4 und
braucht einen helleren Ton oder eine andere Rolle.

### 2.3 Regeln

- **Nur Rollen in Komponenten.** Kein Hex-Wert und kein Skalenwert in Komponenten-Code; alles
  läuft über die Rollen aus 2.2. Zulässige Ausnahmen: der Markenblock der Anmeldeseite und die
  globale Leiste (siehe nächste Punkte), Diagramm-Farbreihen, Hover-/Aktiv-Stufen von Blau in
  Schaltflächen-Definitionen.
- **Untermenüleisten sind hell und überall gleich** (#1922). Die Seitenleiste des Space und die
  Sekundärspalte der globalen Bereiche tragen dieselben Rollen des Anwendungsschemas: Fläche
  `bg-2`, Kante `border-strong`, angehobene Karte auf `bg-1`: der Aktiveintrag, in der festen
  Spalte des Space also die Zeile des aktiven Space (5.13); der Space-Umschalter gilt als
  angehobene Karte nur noch in der Schublade.
  Text läuft über `text.secondary` (= `fg-2`), nicht über hart codierte Weißtöne. Bis #1922 war
  die Seitenleiste im hellen Schema ein Navy-Block mit eigenem Rollenset (`navyRoles`) und zwei
  hart codierten Alpha-Weißtönen; beides ist ersatzlos entfallen — ein Navy-Block neben einer
  hellen Bereichsspalte las sich als zwei verschiedene Anwendungen.
- **Die globale Leiste ist die einzige dunkle Navigationsebene** (Rollenset `railRoles`, #786;
  seit #1922 ohne den Navy-Block der Seitenleiste daneben, der bis dahin die Zwischenstufe
  bildete). Ihre Aktivkachel (Navy-700 auf Navy-900, Rahmen Navy-600) liegt als Flächenkontrast
  unter 3:1 — zulässig, weil der Zustand nicht allein über die Fläche getragen wird: die
  Textfarbe wechselt auf Weiß und `aria-current` zeichnet den Eintrag programmatisch aus
  (siehe 2.4).
- **Der globale Verwaltungsrahmen** (#787) nutzt ausschließlich die Rollen aus 2.2:
  Sekundärspalte auf `bg-2`, Aktivkarte auf `bg-1` mit `border-strong`-Rahmen. Auch hier liegt
  die Zustandsfläche unter 3:1 — getragen wird der Zustand wie bei der Rail über Textfarbe,
  Schriftgewicht und `aria-current`. Das **„Global"-Badge** ist ein Etikett wie jedes andere
  (5.5): Umriss in `border-strong`, Text in `fg-2`; der Geltungsbereich steht als sichtbares Wort,
  nie als Farbe.
- **Akzent ist austauschbar.** Die Branding-Konfiguration (Issues #582/#583) darf `accent`
  ersetzen. Deshalb darf keine Komponente sich auf „Blau" verlassen (z. B. Blau hart mit einem
  Icon mischen) — sie verlässt sich auf die Rolle.
- **Semantikfarben tragen Bedeutung, keine Stimmung.** Ein als nicht bestätigt gekennzeichneter Beleg
  ist keine Warnung und erhält keine Signalfarbe (siehe redesign-prompt.md §4).
- **Signalfarbe markiert, der Satz spricht.** In Zuständen, Hinweisen und Bestätigungen steht
  die Signalfarbe in Punkt, Symbol oder Kante; der Fließtext daneben bleibt in `fg-*`. Die
  Bedeutung trägt der Satz, die Farbe zeigt nur, wo er hingehört. Ausnahme ist ein knapper
  Zustand ohne eigenes Zeichen, etwa der Grund unter einer gesperrten Kachel (5.11) — dort ist
  die Rolle selbst die Textfarbe und hält 2.4.
- **Markierung von Suchtreffern** im Chat liegt auf dem eigenen Ton `markHighlight` (blasses
  Amber zu 25 %, in beiden Schemata gleich), nicht auf einer Signalrolle; der Text darauf bleibt
  `fg-1`. Die Fundstelle in der Dokumentansicht trägt ihn nicht, sie folgt dem Belegfenster
  (nächster Punkt).
- **Die Dokumentansicht hat ein eigenes Rollenset `documentView`** (#3876), das den Lesemodus
  für Originale und Textfassungen trägt (5.6):

  | Rolle    | Verwendung                                             | Hell                 | Dunkel               |
  |----------|--------------------------------------------------------|----------------------|----------------------|
  | `desk`   | Grund des Lesemodus hinter dem Papier                  | Grau-100 `#E7E8EC`   | Navy-950 `#151731`   |
  | `paper`  | Papier des Dokuments, in beiden Schemata hell          | Weiß                 | Weiß                 |
  | `band`   | Fläche der Fundstelle, im PDF multipliziert            | Blau-100 `#CCEBF8`   | Blau-100 `#CCEBF8`   |
  | `edge`   | Kante links der Fundstelle, Fläche des Etiketts        | Blau-700 `#0055A4`   | Blau-700 `#0055A4`   |
  | `edgeFg` | Text des Etiketts „Fundstelle“                         | Weiß                 | Weiß                 |
  | `card`   | Fundstellen-Karte und Panels neben dem Papier          | Weiß                 | Navy-900 `#1B1E40`   |

  Das Papier bleibt auch im dunklen Schema hell: Ein Dokument sieht in der Ansicht aus wie
  gedruckt, Text darauf steht im hellen Schema (`fg-1`), und das Papier trägt dafür das helle
  Theme in sich. Die Fundstelle ist Fläche `band` plus 4 px Kante `edge` — dasselbe Zeichen wie
  beim markierten Beleg im Belegfenster (5.8), nur auf dem Papier statt in der Leiste. Das
  Etikett „Fundstelle“ steht genau einmal je Fundstelle, in der Typostufe `label`, links neben der
  Kante im Rand, wo dieser reicht, sonst darüber; deckt es im PDF Text, entfällt es, Kante und
  Fläche bleiben. Nachweis: `fg-1` auf `band` 11,13:1, `edgeFg` auf `edge` 7,41:1, `edge` gegen
  `paper` 7,41:1 und gegen `band` 5,93:1; Text des Schemas auf `desk` und `card` hält die Werte
  aus 2.4 (`frontend/src/shared/theme/theme.test.ts`). Im Modus „Erzwungene Farben“ werden Fläche
  und Kante zu `Mark` und `Highlight`.

### 2.4 Kontrast

Text mindestens 4,5:1 gegen seine Fläche, große Schrift (ab 24 px bzw. 19 px fett) und
UI-Komponenten/Grafik mindestens 3:1 — in beiden Schemata. Die Rollen aus 2.2 erfüllen das in
den vorgesehenen Kombinationen (`fg-*` auf `bg-*`, `accent-fg` auf `accent-surface`, `accent`,
`danger`, `warning` bzw. `success` als Text auf `bg-1..3` des eigenen Schemas, `bg-1` als Text
auf jeder Stufe von `danger`, `warning` und `success`); wer andere Kombinationen bildet, weist
den Kontrast im PR nach.

**Hinweis-, Warn- und Statusfarben sind Textfarben.** Text in `danger`, `warning` oder `success`
— Sperrgründe, Hinweise, Etiketten — erreicht mindestens 4,5:1 (große Schrift 3:1) gegen seine
Fläche, im hellen und im dunklen Schema. Er steht in der Rolle selbst, nie in einem Skalenwert,
einem Alpha-Ton oder unter gesenkter Deckkraft; ein gesperrtes Element darf ausgegraut sein,
seine Begründung nicht (5.11). Wann Signalfarbe überhaupt im Text steht, regelt 2.3.
`frontend/src/shared/theme/theme.test.ts` weist die Rollen nach, die Barrierefreiheitsprüfung der
E2E-Suite misst die gescannten Seiten (#2493).

Der Hover-Zustand gefüllter Flächen zählt mit: Er behält die Textfarbe der Fläche, und
deshalb wird er bei dunklem Text heller statt dunkler. Im hellen Schema tragen Gefahr, Warnung
und Erfolg Weiß, ihr Hover ist dunkler (`danger-hover` `#901E22` mit 8,77:1); im dunklen Schema
tragen sie dunklen Text (`bg-1`), ihr Hover ist heller (`danger-hover` `#FF8287` mit 5,83:1)
(#2150, #2493). `accent-fg` auf `accent` ist seit #634 **keine** nachgewiesene Kombination;
gefüllte Flächen liegen deshalb auf `accent-surface`: hell Blau-700 mit Weiß (7,41:1), dunkel
Weiß mit Navy-800 (13,9:1). Das helle Schema führt `accent` selbst als Blau-700, damit Akzent-Text
auf Weiß 4,5:1 hält; das dunkle führt Blau-400 (5,65:1 auf `bg-1`, 4,73:1 auf `bg-2`). Ein
Bedienelement, das wie eine gefüllte Schaltfläche aussieht, aber keine ist (Senden-Knopf des
Chats), nimmt die Palette `actionSurface`, nie `primary.main`. Ausnahme: `fg-3` in `navyRoles` erfüllt das nicht gegen `bg-3` (siehe 2.2) —
dort ist `fg-3` als Text ausgeschlossen, nicht nachgewiesen. Details regelt die [Barrierefreiheits-Richtlinie](./accessibility.md).

---

## 3 · Typografie

### 3.1 Schriftentscheidung

| Rolle                            | Schrift            | Lizenz                                                   |
| -------------------------------- | ------------------ | -------------------------------------------------------- |
| Fließtext & Überschriften        | **Barlow**         | SIL Open Font License — im Repo via `@fontsource/barlow` |
| Mono (Aktenzeichen, Werte, Code) | **JetBrains Mono** | SIL Open Font License                                    |

Barlow ist die Produktschrift nach dem Style Guide des Markenkonzepts: leicht gerundete
Groteske mit ruhiger Laufweite, gut lesbar auch in 11–12 px. Sie gilt in der Anwendung, im
Handbuch und auf der Homepage, jeweils aus eigenen Dateien ausgeliefert (kein Abruf bei
Fremdservern, Air-Gap-tauglich); der OFL-Text liegt neben jeder Schriftdatei außerhalb von
npm-Paketen. Die Anwendung lädt die Schnitte 400, 500, 600, 700 und 400 kursiv.

**Kennungen stehen in Mono.** Barlow unterscheidet I, l und 1 kaum. Aktenzeichen, IDs,
Kontokennungen ohne Anzeigenamen, Schlüssel, Prüfsummen, Platzhalter und Code setzen deshalb
`fontFamily.mono` (JetBrains Mono, Nullstrich), nie Barlow und nie das generische `monospace`.

Eine Firmenschrift kann ein Betreiber später über die Branding-Konfiguration nachladen; die
Schriftstapel enden deshalb immer in `system-ui, sans-serif`.

### 3.2 Skala

Sechs Schriftstufen in ganzen Pixeln, benannt im Theme (`fontSize` in
`frontend/src/shared/theme/tokens.ts`). Andere Größen gibt es nicht, auch keine halben Pixel:

| Stufe         | Größe | Verwendung                                                                 |
| ------------- | ----- | -------------------------------------------------------------------------- |
| `label`       | 11 px | Versal-Etiketten, Abschnittsüberschriften (4.6), Tabellenköpfe, Fußnotenzeichen |
| `meta`        | 12 px | Chips und Etiketten (5.5), Metadaten neben einem Wert, Hilfetext am Feld    |
| `text`        | 14 px | Fließtext, Feldwerte, Schaltflächen, Menüeinträge, Listen                   |
| `title`       | 16 px | Titel von Bereichsseite, Dialog und Seitenpanel; Chat-Text                  |
| `detailTitle` | 20 px | Titel einer Detailseite                                                    |
| `wizardTitle` | 24 px | Schritttitel im Assistenten, Einzweckseiten (Installation, Fehlerseite)     |

Frage und Antwort im Chat stehen in 16 px (`MarkdownRenderer` mit `reading`), weil Antworten
Lesetext sind; die übrige Oberfläche bleibt bei 14 px. **Kein Thema schreibt eine Schriftgröße als
Zahl**: Komponenten nennen eine Stufe (`fontSize.meta`), Icons eine Icongröße (`iconSize`, 14–48
px). ESLint weist eine Zahl als `fontSize` unter `features/` und `app/` ab, ein Theme-Test hält
Stufen und Typografie-Varianten fest.

**Titel einer Detailseite** (Asset, Space, Lauf): 20 px ab 600 px Breite, darunter 16 px. Er
steht ungekürzt und trennt lange Wörter (`hyphens: auto`), reserviert aber keine Leerzeilen. Bei
320 px beginnt die Reiterleiste spätestens 360 px unter der Oberkante.

### 3.3 Gewichte, Zeilenhöhen, Laufweiten

- **Gewichte:** 400 (Regular, Fließtext) · 500 (Medium, Betonung, Schaltflächen,
  Tabellenköpfe) · 600 (SemiBold, Überschriften in Arbeitsflächen) · 700 (Bold, Seitentitel,
  Markenblock). Keine Gewichte über 700.
- **Zeilenhöhen:** 1.1 (Überschriften ab 2xl) · 1.25 (Überschriften bis xl, mehrzeilige
  UI-Texte) · 1.5 (Fließtext) · 1.7 (lange Lesetexte, z. B. Chat-Antworten).
- **Laufweiten:** −0.02em (Überschriften ab xl) · −0.005em (Fließtext) · +0.08em
  (Versal-Etiketten).
- **Eyebrow-Muster** (Etikett über Überschriften und Tabellenspalten, Abschnittskopf): 11–12 px,
  Versalien, +0.08em, Gewicht 500, Farbe `fg-2` bzw. `fg-3` in Tabellen. Nie `accent`: Blau bleibt
  Handlung und Zustand vorbehalten (2.3), auch auf den Seiten vor der Anmeldung und im
  Installationsassistenten.

---

## 4 · Abstände, Radien, Ebenen, Bewegung

### 4.1 Abstände

4-px-Raster, verbindliche Stufen: 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96, 128.
Zwischenwerte sind unzulässig. Rhythmus statt Gleichmaß: Zusammengehöriges eng (4–12),
Gruppen deutlich getrennt (24–48).

### 4.2 Radien

| Stufe  | Wert      | Verwendung                                    |
| ------ | --------- | --------------------------------------------- |
| xs     | 4 px      | kleine Chips, Tastenkürzel                    |
| sm     | 6 px      | Schaltflächen, Menüeinträge (#658) |
| **md** | **10 px** | **Standard: Karten, Eingaben, Dialoge**       |
| lg     | 16 px     | große Karten, Nachrichtenblasen               |
| xl     | 24 px     | Bühnenflächen                                 |
| pill   | 999 px    | Rollen- und Statuschips                       |

### 4.3 Ebenen: Rahmen statt Schatten

- Ebene 0/1 (Seite, Karte): Trennung ausschließlich über `border` und `bg`-Abstufung. **Kein
  Schatten auf ruhenden Karten.**
- Ebene 2 (schwebend: Menü, Popover, @-Vorschlagsliste): Rahmen **plus** dezenter Schatten
  `0 2px 6px rgba(36,40,85,0.08)`.
- Ebene 3 (Dialog, Belegfenster): Rahmen plus `0 8px 24px rgba(36,40,85,0.10)`. Der Grund
  dahinter tritt unter einem Schleier mit 2 px Unschärfe zurück; der Schleier trägt den Ton des
  Schemas — hell `navy-900` mit 42 %, dunkel das tiefere `navy-950` mit 72 %.
- Im dunklen Schema bleiben die Schattenwerte gleich; die Trennung leisten dort vor allem die
  helleren Flächenstufen.
- Im Lesemodus der Dokumentansicht (5.6) liegt das Papier wie ein Blatt auf dem Grund `desk`
  und trägt deshalb den Schatten der Ebene 2, ebenso die schwebende Werkzeugpille des PDF; unter
  600 px füllt das Papier die Breite und trägt keinen Schatten.

### 4.4 Fokus

Sichtbarer Fokusring für jedes interaktive Element: eine **deckende Linie von 2 px in `accent`
mit 2 px Abstand** zum Element (`outline: 2px solid` plus `outline-offset: 2px`), in beiden
Schemata gleich. Fokus wird nie unterdrückt, nur gestaltet.

**Ausnahme: umrandete Eingaben.** Formularfelder, Auswahllisten, Autocomplete und der Eingaberahmen
des Chats zeigen den Fokus nur über ihren eigenen Rahmen: 2 px in `accent`, mit Fehler 2 px in
`danger` (5.2), ohne Ring. Ein Ring um das Feld liefe durch das Label, das auf der oberen Kante
sitzt. Der Rahmen erreicht als `accent` bzw. `danger` 4,5:1 gegen `bg-1` bis `bg-3` und wechselt
gegenüber der Ruhe Farbe und Breite.

Warum so:

- **Deckend, weil der Ring ein grafisches Kennzeichen ist.** Er braucht 3:1 gegen jede Farbe, an
  die er grenzt (2.4). `accent` erreicht als Textfarbe 4,5:1 gegen `bg-1` bis `bg-3` jedes
  Schemas; eine deckende Linie in `accent` erbt diesen Nachweis, auch für eine konfigurierte
  Hausfarbe, die je Schema abgeleitet wird (7). Ein halbtransparenter Ring nimmt die Farbe der
  Fläche an und blieb mit 32 % Deckung bei etwa 1,6:1.
- **Mit Abstand, weil Akzentflächen den Ring sonst schlucken.** Auf einer primären Schaltfläche
  träfe `accent` auf `accent-surface`, also auf sich selbst. Der Abstand zeigt den Grund, auf dem
  das Element steht, und der Ring grenzt innen wie außen an diesen Grund. In gefüllten Hinweisen
  und Popup-Benachrichtigungen legt MUI unter Abstand und Ring einen 4 px breiten Schatten in
  `bg-1`: Der Abstand und die Innenkante des Rings liegen auf `bg-1`, die Außenkante grenzt an die
  Füllfarbe des Hinweises. Diesen Fall deckt der Kontrasttest nicht ab.
- **Kein weicher Außenring.** Ein Schleier außen an der Linie senkt deren Kontrast genau an der
  Kante, an der er gemessen wird; in `danger` fiel er dort unter 3:1.
- **Nach innen, wo ein Behälter abschneidet.** Menüeinträge, Listeneinträge, Reiter, Optionen
  einer Vorschlagsliste und Zeilen in scrollenden Bereichen tragen den Ring innerhalb ihrer
  Fläche (negativer Abstand); er grenzt dann an deren eigene Füllung, auch getönt bei Auswahl oder
  Hover, und hält dort ebenfalls 3:1. Ein Behälter, der Text kürzt, lässt um seinen Inhalt
  4 px Raum für den Ring.
- **Ohne Layoutversatz.** `outline` nimmt keinen Platz ein. Der Rahmen eines Felds ist absolut
  positioniert und wird ohne Versatz breiter; der Eingaberahmen des Chats legt das zweite Pixel
  als inneren Schatten an (`focusFrameStyle`).

**Ausnahme: Überschriften, die nur das Programm fokussiert.** Seitentitel (`PageHeading`) und
Schritttitel eines Assistenten tragen `tabIndex={-1}` und erhalten den Fokus beim Ankommen und
nach „Weiter“, damit ein Screenreader die neue Seite ansagt. Sie sind kein Bedienelement, man
erreicht sie nicht mit Tab, und sie zeigen deshalb keinen Ring; der Fokus selbst bleibt. Die Regel
steht global im Theme (`h1`–`h6` mit `tabindex="-1"`); geprüft in
`frontend/src/shared/theme/programmaticFocus.test.tsx`. Ein Akkordeon nennt die Ebene seiner
Überschrift ausdrücklich (`slotProps.heading`, unter dem Seitentitel `h2`), weil MUI sonst `h3`
setzt und eine Ebene überspringt (`frontend/src/shared/ui/ariaSource.test.ts`).

Umsetzung: `focusVisible` im MUI-Theme und `*:focus-visible` für alle übrigen Elemente
(`frontend/src/shared/theme/theme.ts`), Werte in `tokens.ts`; Nachweis gegen alle Flächenrollen in
`frontend/src/shared/theme/focusRing.contrast.test.ts`. Prüfung:
[Barrierefreiheits-Richtlinie](./accessibility.md).

### 4.5 Bewegung

Dauern 120 ms (klein: Hover, Chips), 200 ms (Standard: Menüs, Einblendungen), 360 ms (groß:
Belegfenster, Drawer); Kurve `cubic-bezier(0.22, 1, 0.36, 1)` (ease-out). Nur `transform` und
`opacity` animieren. Unter `prefers-reduced-motion` entfallen Bewegungen bzw. schrumpfen auf
Zustandswechsel.

### 4.6 Seitenraster

**Seitenkopf.** Jede Bereichsseite – eine Seite hinter einer Bereichsnavigation, etwa in
Administration, Anbindungen, Revision oder „Ihre Einstellungen" – beginnt mit `AreaPageHeader`
(`frontend/src/shared/ui/AreaPageHeader.tsx`): Zeichen und Titel, daneben die Anzahl der Liste,
rechts der Anlege-Knopf (5.1), darunter höchstens zwei Zeilen Beschreibung. Zwischen Kopf und
Inhalt stehen nur Reiter, Hinweise und die Filterzeile.

- **Anzahl:** mit Substantiv neben dem Titel („3 Anbieter", „1 Konto"); solange ein Filter die
  Liste kürzt, „12 von 40 Konten". Sie steht nicht über der Tabelle, nicht in der Fußzeile und
  nicht im Reiter (Prüfliste P2).
- **Seiten mit Reitern:** Anzahl und Anlege-Knopf gehören zum gewählten Reiter, stehen aber im
  Kopf und wechseln mit dem Reiter. Der Inhalt des Reiters schreibt dafür `AreaPageCount` und
  `CreateButton`; beide erscheinen im Kopf der Seite, gleich wo sie im Reiter stehen.

**Drei Inhaltsbreiten** (`contentWidth` in `frontend/src/shared/theme/tokens.ts`):

| Token    | Breite  | Seitentyp                                                         |
| -------- | ------- | ----------------------------------------------------------------- |
| `form`   | 720 px  | Formular, Assistent, Seite aus Lesetext (Hinweis, kein Zugriff)   |
| `detail` | 880 px  | Detailseite eines Arbeitsmittels oder Space, samt Einstellungen   |
| `list`   | 1180 px | Bereichsseite mit Liste oder Tabelle                              |

Seiten derselben Art haben dieselbe Breite; die rechte Kante springt nicht beim Wechsel zwischen
zwei Menüpunkten (Prüfliste P46). **Kein Thema schreibt eine Breite als Zahl.** Ein einzelnes
Feld oder ein kleiner Block, der seinen Behälter nicht füllen soll, nimmt eine Stufe aus
`fieldWidth` (240, 360, 480 px). Formulare haben eigene Breiten aus `formWidth` (5.2):
`formWidth.number` für Zahlenfelder, `formWidth.column` für die Spalte eines
Einstellungsformulars.

**Erklärtexte in Lesebreite.** Ein erklärender Absatz ist höchstens 72 Zeichen breit
(`readingWidth`), auch über einer breiten Tabelle. Die Beschreibung im Seitenkopf und unter einer
Abschnittsüberschrift hält das von selbst ein.

**Eine Abschnittsüberschrift.** Abschnitte einer Seite beginnen mit `SectionHead`: Versalien in
11 px auf einer Haarlinie. `PageSection` (Bereichsseite) und `DetailSection` (Reiter einer
Detailseite) setzen sie mit Beschreibung und Aktion zusammen. Eine fette Zeile als zweite Form
gibt es nicht. Den Abstand zum Inhalt davor (32 px) setzt der Baustein, nicht die Seite.

Ein Quelltext-Test (`frontend/src/shared/ui/pageGrid.test.tsx`) hält Breiten, Plus-Icon und
Reiter ohne Zähler fest; `AreaPageHeader.test.tsx` führt die Liste der Bereichsseiten.

### 4.7 Telefon und schmale Fenster

**Zwei Schwellen, 600 und 900 px** (`sm` und `md` im Theme). Darunter ändert sich die Form, nicht
nur die Breite:

| Unter | Was sich ändert |
| --- | --- |
| 900 px | Die Seitenleiste wird zur Schublade hinter „Menü öffnen“. Die Bereichsnavigation steht als eine Zeile über der Seite. Jede Liste aus `AdminList` ist eine Kartenliste (5.3); eine `<table>` ist nicht sichtbar. Die Schrittliste des Installationsassistenten zeigt nur „Schritt 2 von 12 · Erstes Konto“ (5.17). |
| 600 px | Dialoge und Seitenpanels füllen den Bildschirm, die Fußzeile steht unten (5.6). Der Anlege-Knopf steht in voller Breite in einer eigenen Zeile unter dem Titel (`AreaPageHeader`, 4.6). Die Schrittleiste der übrigen Assistenten (`WizardStepBar`) nennt nur beim aktiven Schritt den Namen, die anderen zeigen ihre Nummer; vorgelesen werden alle mit Namen (5.15). |

**Bereichsnavigation in einer Zeile** (`frontend/src/app/shell/AreaSectionRow.tsx`): Unter 900 px
stehen die Einträge von Administration und Revision nebeneinander in einer Zeile, die sich
waagerecht scrollen lässt. Der aktive Eintrag steht beim Öffnen einer Seite in der Mitte; ein
Verlauf am Rand zeigt, dass dort weitere Einträge folgen. Die Einträge bleiben Links einer Liste,
der Tabulator scrollt sie herein. Titel und Kennzeichen „Global“ der Spalte entfallen, die
Landmarke behält den Namen. Nur diese Datei kennt die schmale Form; wer sie ändert, ändert nur
sie.

**Inhalt oben.** Bei 360 px beginnt der Seitentitel spätestens 200 px unter der Oberkante.

**Beschriftungen brechen nie um.** Knöpfe, Reiter und Einträge der Bereichsnavigation bleiben
einzeilig. Passt eine Fußzeile nicht in eine Zeile, brechen die Knöpfe als Ganzes in die nächste
Zeile, nicht ihr Text.

**Zwei Breiten, zwei Zwecke:**

- **320 px** ist die Untergrenze für Reflow nach WCAG 1.4.10
  ([Barrierefreiheit](./accessibility.md), 2.5): Nichts bricht, nichts ist abgeschnitten,
  nichts scrollt waagerecht. Gemessen in `e2e/ui-lab/capture.mjs` (`overflowX`, `clippedText`),
  in `mobile-pass.mjs` (`overflowX`, `cutOff`) und in der E2E-Suite
  (`admin-area-navigation.spec.ts`).
- **360 px** ist das Telefon, an dem die Regeln dieses Abschnitts gemessen und Screenshots
  bewertet werden: `e2e/ui-lab/mobile-pass.mjs` lädt alle Verwaltungs- und Hauptseiten mit den
  Mock-Profilen `admin`, `user` und `auditor` und misst Inhaltsbeginn, waagerechtes Scrollen,
  sichtbare Tabellen, umbrechende Beschriftungen, Anlege-Knopf und den Dialog, den er öffnet
  (Prüfliste P25).

---

## 5 · Komponentenregeln

### 5.1 Schaltflächen

| Variante           | Ruhe                                      | Hover                      | Aktiv            |
| ------------------ | ----------------------------------------- | -------------------------- | ---------------- |
| Primär             | `accent-surface`-Fläche, `accent-fg`-Text | hell Blau-800, dunkel `#E3EAF6` | hell Blau-900, dunkel `#C9DBF2` |
| Sekundär           | `bg-1` mit `border-strong`                | `bg-2`                     | `bg-3`           |
| Still (Text/Ghost) | transparent, `accent`-Text                | `bg-2`                     | `bg-3`           |

Radius sm, Gewicht 500, 14 px, Höhe 36 px (kompakt 32 px, `controlHeight` im Theme),
Beschriftung als Verb („Fragen", „Anlegen", „Speichern"). Genau eine primäre Schaltfläche je Fläche:
der Anlege-Knopf oder „Speichern". Was nur ein Panel oder einen Dialog öffnet („Einstellungen"), ist
sekundär; stehen zwei Handlungen gleichen Rangs auf einer Seite, ist nur die dringlichere primär. Auf den
Navy-Flächen von Anmeldeseite und Rail im hellen Schema bleibt die Primärfläche Blau-700 mit Weiß
(`navyRoles`, `railRoles`). Zerstörende Aktionen: Sekundär-Variante mit Gefahr-Text, niemals eine
rote Primärfläche als Standardaktion. Einzige Ausnahme ist die Handlung einer Bestätigung im Ton
`danger` (5.10).

**Ausnahme Auswahlliste gleichrangiger Angebote:** Eine Liste, deren Zeilen je genau eine
gleichrangige Handlung anbieten und die sonst keine Handlung trägt („Konto verbinden“ unter
„Verbundene Konten“), darf diese Handlung in jeder Zeile primär zeigen. Keine Zeile ist dringlicher
als die andere, und eine Person wählt eine davon; sekundär wirkten sie wie Nebenhandlungen der Seite.

**Kompakte Schaltflächen** (`size="small"`) stehen nur in Tabellenzeilen, Abschnittsköpfen,
Filterzeilen und Werkzeugleisten. Seitenkopf, Formular- und Dialogfußzeile tragen die normale
Größe.

**Nur-Icon-Schaltflächen** tragen immer beides: ein deutsches `aria-label` mit konkretem Bezug
(„Original von bescheid.pdf öffnen") **und** einen `Tooltip`, der die Funktion beim Zeigen mit
der Maus erklärt („Original öffnen"). Ein Icon allein ist keine Beschriftung — weder für
Sehende, die das Symbol nicht kennen, noch für Screenreader.

**Anlege-Knöpfe** — die Schaltfläche, die ein neues Objekt anlegt — stehen rechts im Seitenkopf
(4.6), nie unter Reitern, neben einem Hinweis oder Erklärtext oder im Abschnittskopf. Sie kommen
aus `CreateButton` (`frontend/src/shared/ui/CreateButton.tsx`), tragen das Plus-Icon (`Add`) vor
der Beschriftung und sind die primäre Schaltfläche der Seite. **Ein Knopf mit Plus-Icon steht nur
im Seitenkopf, in der Seitenleiste und im Leerzustand** (dort sekundär, `placement="empty"`). Ist
der Knopf gesperrt, nennt ein Tooltip den Grund (`disabledReason`). Die Beschriftung nennt das
Objekt: „Konto anlegen", „Gruppe anlegen", „Neuer Space", „Neues
Modell", „Neuer Katalogeintrag". Ein bloßes „Neu" oder „Anlegen" genügt nicht; das Icon ist Zierde
und ersetzt die Beschriftung nicht. Folgt eine Typwahl, nennt die Beschriftung den Oberbegriff.
Je Objekt gibt es eine Beschriftung: Seitenkopf, Leerzustand und Menüeinträge wie der
Space-Umschalter der Seitenleiste tragen denselben Text („Neuer Space", „Gruppe anlegen", „Neuer
Anbieter"). Ausgenommen sind die Köpfe „Spaces" und „Chats" der Seitenleiste des Space: Dort steht
das Plus als Nur-Icon-Knopf, dessen zugänglicher Name das Objekt nennt („Neuer Space", „Neuer
Chat"; 5.13).

**Hinzufügen in einem Abschnitt.** Fügt eine Aktion einem bestehenden Objekt etwas hinzu
(Freigabe, Zuordnung, Feld, Ordner), steht sie als Textaktion rechts im Abschnittskopf der
Detailseite (`DetailSection` mit `TextAction`): ohne Plus-Icon, als Verb mit Objekt, wo das Verb
allein nicht eindeutig ist („Freigeben", „In Space verwenden", „Feld anlegen"). Je Abschnitt gibt es
höchstens eine. Ergänzt die Aktion eine Liste innerhalb einer Zeile („Wert ergänzen"), ist sie
ebenfalls eine `TextAction`. Eine Aktion, die den Zustand eines Hinweises behebt („Zugang
zuordnen"), bleibt die Aktion dieses Hinweises.

**Personen und Gruppen hinzufügen.** Die Schaltfläche der Formularzeile aus 5.2 heißt
„Hinzufügen" — in den Space-Mitgliedern, in „Meine Gruppen" und im Mitgliederdialog der
Gruppenverwaltung. Fachlich begründet sind drei andere Verben:

- „Vormerken" im Assistenten (Space, Wissensbibliothek, Prompt-Bibliothek, Vorlage, Agent; 5.15):
  Gespeichert wird erst mit dem Anlegen.
- „Freigeben" an einem bestehenden Arbeitsmittel: Die Handlung erteilt eine Berechtigung mit Rolle
  und Befristung, keine Mitgliedschaft.
- „Als verantwortlich benennen" bei internen Gruppen: Verantwortliche werden nicht Mitglied.

Die Schaltfläche bleibt ohne Auswahl aktiv (Prüfliste P28). Fehlt die Auswahl, steht „Bitte eine
Person oder Gruppe auswählen." (bzw. „Bitte eine Person auswählen.") am Suchfeld, und der Fokus geht
hinein. Primär ist sie nur, wo sie die einzige Handlung der Fläche ist (Space-Mitglieder,
Mitgliederdialog); im Assistenten, bei den Verantwortlichen und neben „Speichern" ist sie
sekundär. Eine eigene Überschrift „Mitglied hinzufügen" trägt die Zeile nur, wo sonst keine
Überschrift sie gliedert (Reiter „Mitglieder", 5.12); unter einer Liste mit eigener Überschrift
(„Mitglieder" in „Meine Gruppen") gehört sie zu dieser.

**Link oder Schaltfläche.** Was an einen anderen Ort führt, ist im Code ein Link (`href` oder
Router-Link). Was auf der Seite etwas auslöst (Dialog öffnen, speichern, starten, abbrechen), ist
eine Schaltfläche, auch wenn sie wie ein Link aussieht (`component="button"`). Link-Optik für eine
Schaltfläche steht für die Hinzufügen-Aktion im Abschnittskopf, für „Ändern" in einer Wertzeile
(5.12), zum Auf- und Zuklappen („alle anzeigen", „Mitglieder ausblenden") und für kleine Schritte
in einer Liste oder einem Auswahldialog, die nichts speichern („Auswahl ansehen", „Suche
zurücksetzen", „Filter zurücksetzen"). Sie kommt aus `TextAction`
(`frontend/src/shared/ui/DetailSection.tsx`), nicht aus einem Nachbau je Thema. Was einen Lauf
startet oder Daten ändert, ist eine sichtbare Schaltfläche, auch im Abschnittskopf: „Vollabgleich
starten" steht wie „Jetzt indizieren" als kompakte Sekundär-Schaltfläche. Ein Umschalter in einer
Wertzeile („Sperren"/„Entsperren") bleibt Textaktion. „Abbrechen" ist in Assistenten, Formularen
und Dialogen überall ein stiller Text-Knopf (Still-Variante, `Button variant="text"`), auch im
Bibliotheksassistenten und in den Zeilen des Reiters „Quelle", nie ein Textlink.

**Verweise im Inhalt sehen aus wie ein Link.** Ein frei stehender Verweis im Inhalt einer Seite,
eines Panels oder einer Zeile, der an einen anderen Ort führt, ist ein Textlink aus `TextLink`
(ebenfalls `DetailSection.tsx`): Schrift, Gewicht und Mindestgröße wie `TextAction`, unterstrichen
beim Zeigen („Zugang ansehen", „Passwort ändern", „Zur Gruppenverwaltung"). Ein Link im Fließtext
übernimmt dessen Schrift und bleibt unterstrichen, damit er nicht allein an der Farbe zu erkennen
ist. Wie eine Schaltfläche sieht ein solcher Verweis nur aus, wenn er die eine Handlung eines
Hinweises oder Leerzustands ist (5.7): als Aktion eines `Alert` still in dessen Farbe („Wissen
zuordnen"), in einem Hinweisfenster als Sekundär-Schaltfläche („Zum Verzeichnisabgleich").
Anlege-Knöpfe (auch das Plus in 5.13) und der Schritt am Ende eines Ablaufs ohne Formular
(„Zur Anmeldung" nach Installation, Kontoübergabe und gescheiterter Rückkehr vom Anbieter)
sind Handlungen und bleiben Schaltflächen. Reiter, globale Leiste, Zeilen der Seitenleiste und von
Listen, Menüeinträge und Kacheln haben ihre eigene Form.

**Linktexte** nennen das Ziel oder was dort zu tun ist, ohne Pfeil am Ende („Verbindung ändern",
nicht „Verbindung ändern ›"). Ausgenommen sind die Kennzahlen im Detailkopf („eine Gruppe ›"):
Dort zeigt ein „›" (`aria-hidden`), dass die Zahl zu ihrer Liste führt. Ein Ort in opaa wird als
Pfad mit „→" geschrieben („Einstellungen → Zugangstokens", „Suche & Indexierung → Indexstatus").

**Seiten vor der Anmeldung** (Anmelden, Systemanmeldung, Registrieren, Passwort vergessen,
Passwort festlegen, E-Mail-Adresse bestätigen, Kontoübergabe) folgen denselben Regeln und
Bausteinen wie die Anwendung (`FormField`, `SecretField`, `TextLink`, `SectionHead`):

- Die Primärschaltfläche trägt das Verb der Seite, nicht ihren Titel: „Anmelden", „Registrieren",
  „Link anfordern", „Passwort festlegen".
- Der Rückweg heißt überall „Zur Anmeldung" und steht als Textlink unter dem Formular, nach einem
  Ergebnishinweis unter diesem. Andere Wortlaute („Zurück zur Anmeldung", „Sie haben schon ein
  Konto?") gibt es nicht.
- Frei stehende Verweise („Passwort vergessen?", „Anmeldung für die Systemverwaltung", „Neuen Link
  anfordern") sind Textlinks in 14 px, unterstrichen beim Zeigen; nur der Link im Satz („Noch kein
  Konto? Konto registrieren") bleibt dauerhaft unterstrichen.
- Identitätsanbieter stehen zuerst, der vorgeschlagene gefüllt; die lokale Anmeldung darunter ist
  dann sekundär (eine primäre Schaltfläche je Fläche).

`preSignInRules.test.ts` prüft Wortlaut, Bausteine und Verben im Quelltext.

### 5.2 Formularfelder

Jedes Eingabefeld – Text, Auswahl, Autocomplete, Datum – kommt aus dem Baustein `FormField`
(`frontend/src/shared/ui/form/`). Kein Thema setzt `label=` direkt an ein MUI-Feld; das prüft
`FormField.test.tsx` am Quelltext.

Bewusste Ausnahmen: Felder ohne sichtbare Beschriftung, die ihren Namen über `aria-label` tragen
und in einer Tabellenzeile, einer Titelzeile oder einem Such-Baustein stehen (`ListSearch`,
`SubjectPicker`, `UserPicker`, `GroupPicker`, die Gruppenwahl in `AssetOwnerFields` unter der
Beschriftung „Eigentümer"), bleiben MUI-Felder. Der Installationsassistent und die
Einstellungsseiten, die dasselbe abfragen, nehmen ihre Felder aus den Feldblöcken (5.17).

**Beschriftung.** Oberhalb als eigenständiges Label (12 px, `fg-2`, 5 px Abstand — kein
schwebendes Label im Feld), mit dem Feld verbunden (`htmlFor`, bei einer Auswahl
`aria-labelledby`). Pflichtfelder tragen kein Sternchen, auch nicht über `required`; optionale
Felder tragen „(optional)" (Eigenschaft `optional`). Ein Bedienelement, das `FormField` nicht
umschließen kann (Optionsgruppe, Kachelauswahl), bekommt dieselbe Beschriftung über
`FormFieldLabel`.

**Feld.** Das Feld liegt auf `bg-1` mit `border-strong`, Radius sm,
Haarlinien-Schatten und Höhe 36 px für jedes einzeilige Feld, gleich welche MUI-Größe
(`controlHeight` im Theme, geprüft in `frontend/src/shared/theme/fieldHeight.test.tsx`) — keine
gefüllte Grau-Fläche; im Dunkel-Schema hebt sich
das Feld stattdessen eine Flächenstufe ab (`bg-2`, ohne Schatten). Ein mehrzeiliges Feld beginnt
mit drei Zeilen und wächst mit dem Inhalt. Ein leeres Feld zeigt höchstens ein Beispiel als
Platzhalter, nie seine eigene Beschriftung.

**Such- und Filterfelder** über einer Liste tragen keine sichtbare Beschriftung
(`FormField hideLabel`): Beim Suchfeld nennt der Platzhalter den Inhalt, beim Filter der
Vorgabewert („Alle Zustände"); das `aria-label` nennt die Dimension („Zustand").

**Hilfetext und Fehler.** Hilfetext unterhalb in `fg-3`, bündig mit der linken Feldkante wie die
Beschriftung. Fokus: Rahmen 2 px in `accent`, ohne Fokusring (Ausnahme aus 4.4).
Fehler:
Rahmen und Meldungstext in Gefahr, Meldung programmatisch dem Feld zugeordnet
(Details: [Barrierefreiheits-Richtlinie](./accessibility.md), 2.7). Der Fehlerrahmen bleibt
auch bei Hover und Fokus in `danger`; den Fokus zeigt dann ein 2 px breiter Rahmen in `danger`
ohne Fokusring, für Textfelder, Auswahllisten und Autocomplete
gleichermaßen (`frontend/src/shared/theme/fieldErrorFocus.test.tsx`). Ein deaktiviertes Feld
behält auch mit Fehler den grauen Rahmen des deaktivierten Zustands.

**Geheimnisse.** Passwort, Schlüssel und Token haben ein Feld: `SecretField`
(`frontend/src/shared/ui/form/SecretField.tsx`). Es ist verdeckt und trägt ein Auge, das die
Eingabe zeigt; das Auge nennt sein Feld („Passwort anzeigen") und bleibt in der Tabreihenfolge.
Ein hinterlegtes Geheimnis wird nie zurückgespiegelt: Das Feld zeigt „Gesetzt" mit „Ersetzen",
erst „Ersetzen" öffnet ein leeres Feld, „Gespeicherten Wert behalten" nimmt das zurück. Lässt
sich ein hinterlegtes Geheimnis löschen, steht dafür eine Textaktion am Feld („Gespeichertes
Passwort löschen"), still und nicht rot; ein leeres Feld löscht nie. Einen zweiten Baustein für
Geheimnisse gibt es nicht (`setupRules.test.ts`).

**Breite und Anordnung.** Formulare auf Einstellungsseiten sind einspaltig und 640 px breit
(`formWidth.column` im Theme). Nebeneinander stehen nur Wertepaare, die als ein
Wert gelesen werden (Server und Port, `FormFieldRow`). Die Schaltfläche, die ein einzelnes Feld
absendet, steht direkt neben dessen Feld, zwischen Beschriftung und Hilfetext
(`FormField action`). Ein
reines Zahlenfeld ist 160 px breit (`formWidth.number`, `FormField numeric` oder
`type="number"`); Beschriftung und Hilfetext behalten die Spaltenbreite. In Dialogen gilt die
Breite des Dialogs.

**Personen- und Gruppensuche.** Wo Personen und Gruppen Empfänger sein können (Freigaben,
Space-Mitglieder, Eigentum), gibt es **ein** Suchfeld ohne Umschalter „Person / Gruppe"
(`SubjectPicker`, Platzhalter und `aria-label` „Person oder Gruppe suchen"). Die Treffer stehen
gemischt in einer Liste, die passendsten zuerst. Eine Person trägt ein Kopf-Symbol, eine Gruppe
ein Gruppen-Symbol und zusätzlich „Gruppe" im Text, damit die Art auch ohne Symbol erkennbar ist;
die Gruppe eines externen Anbieters trägt ein eigenes Warnsymbol. „Alle Konten" erscheint nur, wo
es diesen Empfänger gibt (Freigaben an einem bestehenden Asset), als eigener Eintrag mit
Welt-Symbol. Das Formular dazu steht in einer Zeile: Suche (breit), Rolle (schmal), Schaltfläche in
normaler Breite (`SubjectFormRow`); unter 600 px steht die Suche allein oben, Rolle und
Schaltfläche darunter. Dieselbe Zeile gilt, wo nur Personen in Frage kommen (`UserPicker`,
Platzhalter „Person suchen …") und die Rolle entfällt: Mitglieder und Verantwortliche einer Gruppe.

### 5.3 Tabellen

Spaltenköpfe im Eyebrow-Muster (`fg-3`), Zeilen durch `border` getrennt, keine Zebrastreifen.
Zeilen-Hover `bg-2`; ist die Zeile Navigationsziel (z. B. Gruppenverwaltung → Gruppe),
ist die **ganze Zeile ein Link** mit einer Tab-Position. **Übersichten von Assets sind keine
Tabellen**: Der Katalog zeigt Wissen, Prompts und künftige Asset-Arten ausschließlich als Kacheln
(5.4, [ADR-0039](../decisions/0039-ein-katalog-und-ausdrueckliche-space-zuordnung.md)); Tabellen
bleiben Verwaltungslisten vorbehalten. Zahlen rechtsbündig in Mono, Stände
und Metadaten in `fg-3`. Unterhalb Tablet-Breite werden breite Tabellen zu Kartenlisten
(Issue #595).

**Ein Baustein für jede Verwaltungsliste** (#3730). Jede Tabelle entsteht aus `AdminList`
(`frontend/src/shared/ui/list/`): ab Tablet-Breite Tabelle, darunter Kartenliste mit denselben
Spalten. ESLint verbietet `Table` und seine Teile außerhalb von `shared/ui`. Der Baustein setzt
diese Regeln um:

1. **Zeile als Link.** Führt eine Zeile in eine Detailansicht, ist die ganze Zeile das Ziel, mit
   einer Tab-Position und dem Namen des Eintrags als zugänglichem Namen. Kein unterstrichener
   Name, kein Chevron, keine Schaltfläche „Details“ oder „Beheben“. Öffnet die Zeile Einzelheiten
   an Ort und Stelle, trägt sie `aria-expanded`.
2. **Höchstens eine sichtbare Handlung je Zeile**: kompakt, sekundär, mit Verb (`RowAction`). Nie
   primär, nie roter Text. Alles Weitere, auch Löschen und Widerrufen, steht hinter „⋯“
   (`RowMenu`). Ausnahme: Ist die Reihenfolge der Zeilen selbst der Inhalt (Identitätsanbieter
   auf der Anmeldeseite), stehen die beiden Pfeile zum Verschieben als Symbolschaltflächen neben
   „⋯“; sie zählen zusammen als die eine Handlung. Zweite Ausnahme ist die Entscheidungszeile
   (unten).
3. **Anzahl neben dem Seitentitel** (`AreaPageCount`), bei gefilterter Liste „12 von 40“. Die Zahl
   steht nicht über oder unter der Tabelle.
4. **Blättern in einer Form** (`ListPager`): unten rechts „Seite 2 von 5“ mit Pfeilen; bei einer
   Seite entfällt die Leiste. Kennt die Schnittstelle die Gesamtzahl nicht, steht „Seite 2“.
   „Weitere laden“ bleibt Ereignislisten und Auswahldialogen vorbehalten.
5. **Sortierbar** sind Namens- und Datumsspalten, sobald die Liste blättert und die Schnittstelle
   sortiert.
6. **Höchstens sieben Spalten** bei 1280 px, Spaltenkopf einzeilig; eine Erläuterung zum Kopf
   steht im Info-Symbol daneben. Jede Spalte ist mindestens so breit wie ihr Kopf samt
   Sortierpfeil; reicht der Platz unterhalb von 1280 px nicht, scrollt die Tabelle in ihrem
   Bereich seitlich (`minWidth`), statt Köpfe zu stauchen. Ein Kopf läuft nie in die Nachbarspalte,
   im Notfall endet er mit „…“. Was nicht passt, wandert in die Einzelheiten der Zeile oder auf
   die Detailseite (Beispiel: Indexstatus zeigt fünf Spalten, die Indexstände stehen in den
   Einzelheiten).
7. **Zellen brechen nicht um, und nichts wird stumm abgeschnitten.** Namen werden gekürzt und
   tragen den vollen Text als Tooltip (`ListText`); Badges einzeilig, höchstens zwei je Zelle.
   Mehrere Zustände derselben Art werden ein Badge („Zugang und Quellart gesperrt“). Auch ein
   Zustandswort (`StateDot`) und ein Badge (`MetaBadge`) enden in einer zu schmalen Spalte mit
   „…“ und Tooltip. Ausnahme ist eine Spalte für ein Ergebnis oder eine Meldung (`wrap`, etwa
   „Letzter Lauf“ und „Handlungsbedarf“): Dort bricht das Zustandswort unter seinem Punkt um, die
   Erläuterung darunter bleibt einzeilig. Die Spaltenbreiten sind so gewählt, dass bei 1280 px
   Namen und Zustandswörter der Beispieldaten ganz stehen; was zuerst weicht, ist eine Nebenangabe
   wie der Server eines Zugangs. Ein Monogramm oder Symbol vor dem Namen steht in der führenden
   Spalte (`leading`), nicht im Link der Zeile, sonst passt dessen sichtbarer Text nicht mehr zu
   seinem Namen (WCAG 2.5.3).
8. **Filterzeile:** Suche links, danach Auswahlfelder; ein Schalter nur für ein einzelnes Ja/Nein.

Die Zählbudgets `tableColumns` und `rowPrimaryButtons` der
[UI-Prüfliste](./ui-pruefliste.md#zählbudgets) messen Spaltenzahl und Primärschaltflächen in
Zeilen.

**Abfrage vor der Liste** (#3742). Zeigt eine Seite erst nach einer Abfrage etwas
(Stichtagsauskunft, Verbindungsprotokoll), steht über der Liste ein Abfrageformular aus
`QueryForm` (`frontend/src/shared/ui/list/QueryForm.tsx`):

1. Das Formular ist 720 px breit (`contentWidth.form`), die Felder kommen aus `FormField`, der
   Zeitraum steht als Wertepaar „Von“ und „Bis“ nebeneinander (`QueryPeriod`). Es gibt genau eine
   primäre Schaltfläche mit Verb („Auskunft erstellen“), immer aktiv; was fehlt, nennt das Feld
   nach dem Klick.
2. Das Ergebnis erscheint darunter als `AdminList`. Vor der ersten Abfrage steht an seiner Stelle
   ein Satz, was erscheinen wird (`QueryPrompt`), kein leerer Rahmen.
3. Die Pflichtangabe „Anlass“ heißt auf allen Revisionsseiten gleich und trägt denselben Hilfetext
   (`QueryReason`).

**Entscheidungszeile.** Verlangt eine Zeile eine Antwort aus zwei Möglichkeiten (Rollenanträge),
trägt sie beide sichtbar, beide als kompakte Sekundär-Schaltfläche mit Verb, die annehmende zuerst:
„Bestätigen“, „Ablehnen“ (`RowDecision`). Das ist neben den Verschiebepfeilen die einzige
Ausnahme von Regel 2; ein „⋯“ steht dann nicht in der Zeile.

**Filter nur, wenn er kürzt.** Ein Listenfilter erscheint erst ab 5 Einträgen und nur, wenn er die
Liste tatsächlich kürzt; zeigt jede Wahl dieselbe Liste, entfällt er. Beispiel: „Alle · Nur mit
Fehlern (n)" fehlt, wenn alle oder keiner der Einträge Fehler haben.

### 5.4 Karten

`bg-1` oder `bg-2` mit `border`, Radius md–lg, Innenabstand 16–24 px, kein Schatten. Klickbare
Karten heben sich im Hover über `border-strong` und `bg-2` ab, nicht über Schatten oder
Skalierung.

**Kopf einer Übersicht.** Jede Übersicht aus Kacheln (Katalog, Spaces) trägt denselben Kopf
(`OverviewPage`): den Seitennamen als Überschrift, daneben still in `fg-2` die Zahl der Einträge
(„1 Eintrag", „11 Einträge"), rechts die Schaltfläche zum Anlegen. Einen Untertitel gibt es nicht;
die Zahl gehört nicht in die Überschrift.

**Space-Kachel.** Name, Beschreibung (auf zwei Zeilen gekürzt) und die Zahl der Chats, dazu nur
Zustände wie „Archiviert" oder „Nachfolge offen". Eigene Rolle und Mitglieder stehen nicht auf der
Kachel, sondern in den Einstellungen des Space.

**Asset-Kachel.** Eine Kachel für jedes Asset, im Katalog wie in jeder Auswahl (`AssetTile`, #2131).
Kompakt und überall mit demselben Inhalt (#3262, #3305): Es zählt nur, was ein Asset ist, wie groß
es ist und ob ein Zustand Aufmerksamkeit braucht. Kopfzeile: links die Asset-Art (Icon und Wort),
daneben „Privat"/„Wird gelöscht", rechts der Favoriten-Stern. Darunter Name, Beschreibung (auf zwei
Zeilen gekürzt, ohne die Art noch einmal zu nennen), Umfang ohne Zahl der Spaces („12 Dokumente"),
ein Zustand mit Punkt (auch „Nachfolge offen") und eine Zeile, die die Quelle beisteuert (etwa eine
gesperrte Quelle oder das Ende einer Freigabe). Zuständige Stelle, „Aktualisiert am", Zahl der
Spaces, Welt-Symbol und eigene Rolle stehen nicht auf der Kachel, nur auf der Detailseite. Was eine
Quelle nicht kennt (die Token-Auswahl kennt etwa keine Zahlen), lässt die Kachel weg; zugeordnete
Assets zeigt sie mit den Daten des Katalogs. Weil die Kachel eigene Bedienelemente
trägt, ist sie **kein umschließendes Bedienelement**: Ihr Hauptelement ist der Name, seine
Klickfläche wird über die Kachel gestreckt, und der Stern liegt darüber als eigene Tab-Position.
Alles, was beim Überfahren etwas zeigt (Tooltip), liegt ebenfalls über der
gestreckten Fläche (`position: relative`, `z-index`), sonst fängt sie den Zeiger ab und der Tooltip
erscheint nie.

- **Im Katalog** ist der Name ein Link zur Detailseite. Nur hier steht neben dem Stern „⋯" für
  weitere Aktionen („In Space verwenden"); es heißt nach 5.6 „Weitere Aktionen für „<Name>"" und
  öffnet ein Menü.
- **In einer Auswahl** ist der Name ein Umschalter (`role="checkbox"`,
  `aria-checked`), dessen Beschreibung der Rest der Kachel ist. Gewählt zeigt allein das Zeichen
  links oben: gefülltes Häkchen in `accent` statt leerem Kreis in `fg-2` — ein Unterschied der Form,
  nicht nur der Farbe, beide mit mindestens 3:1 gegen die Fläche (2.4). Rahmen und Fläche bleiben
  die einer ungewählten Kachel, **kein `accent`-Rahmen**. Ein Klick auf die Kachel wählt, ein Klick
  auf den Stern setzt nur den Favoriten.
- **„Nachfolge offen" sperrt die neue Wahl** (#3276): Solange die Nachfolge offen ist, lehnt das
  Backend jede neue Zuordnung ab (ADR-0036, Entscheidung 6). Eine nicht gewählte Kachel ist deshalb
  nach 5.11 gesperrt: ausgegraut, `aria-disabled`, aber weiter eine Tab-Position, damit der Grund
  hörbar bleibt; Klick und Leertaste wählen nicht. Unter dem Zustand steht der Grund „Lässt sich
  nicht neu zuordnen, solange die Nachfolge offen ist." in `warning`, nicht ausgegraut, außerhalb des
  Umschalters und als `aria-describedby` angebunden. Die Beschreibung des Umschalters folgt der
  sichtbaren Reihenfolge, Zustandszeilen eingeschlossen. Eine gewählte Kachel ist eine bestehende
  Zuordnung: Sie lässt sich entfernen und nennt denselben Grund vorab; nach dem Entfernen ist sie
  gesperrt. Wo das Entfernen sofort wirkt (Reiter „Inhalte"), bietet die Meldung kein „Rückgängig" an, sondern sagt,
  dass die Zuordnung bis zum Abschluss der Nachfolge nicht wiederherzustellen ist. Im
  Space-Assistenten ist jede Wahl neu: Eine Vorauswahl aus „In Space verwenden" mit offener
  Nachfolge übernimmt er nicht, sagt das im Schritt „Inhalte" als Warnung und legt den Space erst an,
  wenn der Zustand der Vorauswahl bekannt ist. Im Dialog „In Space verwenden" selbst sind dann alle
  Space-Einträge und „Neuen Space damit anlegen" ebenso gesperrt, mit dem Grund über der Liste.

### 5.5 Chips und Etiketten

Pill-Radius, 12 px, Gewicht 500, dezent — Umriss (`border-strong` + `fg-2`) oder stille
Tintfläche (`bg-3`), **keine Signalfarben und kein Akzent**: weder `danger`/`error`, `warning` noch
`success` und auch nicht `accent` als Fläche, Rahmen oder Text. Das gilt für hervorgehobene
Etiketten ebenso („Standard", die eigene Rolle, „Archiviert", „extern", „Sicherheitsrelevant",
„Global", „Alle Konten"): Die Bedeutung trägt das Wort. Akzentfarbene Chips bleiben
Bedienelementen vorbehalten (Filter-Chips, Bereichs-Chips der Chat-Eingabe). Ein **Zustand**
(verbunden, abgelaufen, gesperrt, Index unvollständig, Stufe übersprungen, „lange offen") ist kein
Etikett, sondern ein Punkt vor dem Wort (`StateDot`, 2.3); ein Symbol im Etikett darf die
Signalfarbe tragen, Rahmen und Text nicht („Wird gelöscht"). „lange offen" trägt den Ton
`warning`, weil es einen Zustand markiert, der Aufmerksamkeit verdient, ohne etwas auszulösen
(keine Frist, keine Erinnerung); die Farbe trägt diese Bedeutung, keine Stimmung (2.3). Feste
Wortlisten:

- **Rollen:** Leser · Bearbeiter · Verwalter · Eigentümer
- **Sichtbarkeit:** kein Textetikett. Ein öffentliches Asset (Spezifikation: öffentlich, an alle
  Konten freigegeben) trägt im Kopf der Detailseite ein Welt-Symbol mit Tooltip und `aria-label`
  „Für alle Konten freigegeben"; ein geschlossenes trägt nichts, insbesondere kein Schloss. Auf der
  Asset-Kachel entfällt es (5.4). Abgeleitet aus den Freigaben, nie eingestellt
- **Stand:** „Aktualisiert am TT.MM.JJJJ" ohne Punkt, wenn bereit; ein farbiger Punkt nur vor
  „Wird aktualisiert", „Aktualisierung fehlgeschlagen", „Noch kein Inhalt" und „Nachfolge offen".
  „Nachfolge offen" ist auf der Kachel eine eigene Zustandszeile ohne „zuständig:"; den Adressaten
  nennt die Detailseite. „Aktualisiert am" steht nur auf der Detailseite, die Kachel zeigt nur
  Zustände mit Punkt
- **Herkunft:** Upload · Dateisystem · Webverzeichnis · RSS-Feed · Confluence · S3-Objektspeicher;
  als Badge auf Kacheln die Kurzform Upload · Dateisystem · Web · Feed · Confluence · S3
- **Asset-Art:** Wissen · Prompts — im Filter wie als Etikett, stets mit dem Icon der Art

Ein laufender Vorgang („Lauf läuft · 62 %") ist Text mit Fortschrittsangabe in `fg-2`, kein
farbiger Chip.

**Ein Etikett, eine Form.** Die Regel gilt für jedes Etikett, ob MUI-`Chip` oder selbst gebaut
(Rolle in Tabelle und Kopf, Asset-Art auf der Kachel, „Privat", „Global", Hinweis-Etiketten in
Listen und Vorschlagslisten). Ein eckiges oder fettes Etikett ist ein Fehler. Selbst gebaute
Etiketten nehmen Radius, Größe (12 px, `fontSize.meta`) und Gewicht aus `badgeShape`
(`frontend/src/shared/theme/tokens.ts`), den Umriss aus `outlinedBadgeSx`
(`frontend/src/shared/ui/badgeStyles.ts`); für ein reines Textetikett gibt es `MetaBadge`, das
`MuiChip` des Themes hat dieselben Werte. Passt ein Etikett nicht in eine schmale Tabellenspalte,
bricht es um (`MetaBadge wrap`), statt abgeschnitten zu werden. Geprüft in
`frontend/src/shared/ui/badgeShape.test.tsx` und `labels.test.ts`.

**Kontrast** (2.4): `fg-2` auf der Fläche des Etiketts erreicht hell 9,21:1 (`bg-1`), 8,66:1
(`bg-2`) und 8,19:1 (`bg-3`), dunkel 9,93:1, 8,28:1 und 8,98:1. Auf den Flächen, auf denen
Etiketten tatsächlich stehen: überfahrene Tabellenzeile (`bg-2`) wie oben; MUI-Hovertönung über
`bg-1` hell 8,45:1, dunkel 7,76:1, über `bg-3` hell 7,48:1, dunkel 7,10:1; Akzent-Auswahltönung
von `ListItemButton` und `MenuItem` über `bg-1` hell 8,22:1, dunkel 7,53:1, gewählt und
überfahren hell 7,81:1, dunkel 6,48:1. Die Auswahltönung über `bg-3` erreicht dunkel gewählt und
überfahren 6,06:1, neutrales `action.selected` 5,52:1; wer im hellen Schema ein Etikett dorthin
setzt, weist den Kontrast im PR nach. Der Umriss in `border-strong` ist Schmuck,
kein Erkennungsmerkmal — das Wort macht das Etikett erkennbar, deshalb gilt für ihn keine
3:1-Anforderung.

### 5.6 Menüs und Overlays

`bg-1`, `border`, Radius md, Schatten der Ebene 2/3, Einträge 14 px mit 8–12 px Innenabstand,
Hover `bg-2`, zerstörende Einträge in Gefahr-Text am Ende, durch Trennlinie abgesetzt.
Gefahr-Text (`danger`) erreicht im hellen Schema 5,21:1 gegen `bg-1`, 4,90:1 gegen `bg-2` und
4,64:1 gegen `bg-3`, im dunklen Schema 5,56:1 / 4,63:1 / 5,02:1 (#2150).
Vollständige Tastaturbedienung (Pfeile, Enter, Escape) ist Teil der Komponente, nicht der Kür.

**Weitere Aktionen hinter „⋯".** Seltenere Aktionen einer Zeile, Kachel oder Detailseite öffnet
ein Nur-Icon-Knopf mit den waagrechten drei Punkten (`MoreHoriz`), nie den senkrechten. Jedes
„⋯"-Menü rendert der Baustein `RowMenu` (`frontend/src/shared/ui/RowMenu.tsx`); kein Thema baut
Auslöser oder Menü nach. Der Baustein legt fest:

- **Zugänglicher Name:** „Weitere Aktionen für „<Name>"" – der Name des Objekts, wie Zeile, Kachel
  oder Seitenkopf ihn zeigen, ohne Objektart („Weitere Aktionen für „bescheid.pdf"", nicht
  „Aktionen für Dokument bescheid.pdf"). Unterscheidet der Name allein die Zeilen einer Seite
  nicht, folgt ein kurzer Zusatz nach dem Anführungszeichen („Weitere Aktionen für „Claude Code"
  von Maria Musterfrau"). Das Menü trägt denselben Namen; ein Eintrag heißt wie sein sichtbarer
  Text, ohne das Objekt zu wiederholen.
- **Auslöser:** Tooltip „Weitere Aktionen" (5.1), `aria-haspopup="menu"`, `aria-expanded` und,
  solange das Menü offen ist, `aria-controls`. Während eine Aktion der Zeile läuft, ist er
  deaktiviert. Das Icon misst 20 px in Listen, Kacheln und Detailköpfen, 16 px nur in der dichten
  Chat-Liste der Seitenleiste.
- **Aufbau:** Zerstörende Einträge – die, deren Bestätigung den Ton `danger` trägt (5.10) – stehen
  am Ende, durch eine Trennlinie abgesetzt, in Gefahr-Text; kein anderer Eintrag ist rot. Ein
  dauerhaft gesperrter Eintrag (wegen Rolle oder Zustand des Objekts) nennt seinen Grund als Text
  im Menü und liest ihn mit vor (`aria-describedby`); ein Eintrag, der nur gesperrt ist, solange
  eine Aktion läuft, braucht keinen. Einträge ohne Icons: Einen zerstörenden Eintrag erkennt man
  an Trennlinie und Gefahr-Text. Was an einen anderen Ort führt, ist ein Link-Eintrag (5.1).
- **Tastatur:** Pfeile, Enter, Escape; beim Schließen kehrt der Fokus auf den Auslöser zurück.

Geprüft in `frontend/src/shared/ui/RowMenu.test.tsx` und `frontend/src/shared/ui/moreActionsTrigger.test.ts`.

**Dialoge.** Jeder Dialog ist einer der Bausteine unter `frontend/src/shared/ui/dialog/`; kein
Thema baut `Dialog` oder `Drawer` selbst zusammen (ESLint, `no-restricted-imports`).

| Baustein | Wofür | Schließen | Fußzeile |
| --- | --- | --- | --- |
| `FormDialog` | anlegen, bearbeiten, eine Wahl treffen | „Abbrechen", kein ✕ | links höchstens eine Nebenhandlung, rechts „Abbrechen" und die Handlung |
| `ViewDialog` | Ansicht, Vorschau, Ereignisliste | ✕ im Titel, kein „Schließen" | keine |
| `SecretDialog` | ein Geheimnis, das nur einmal erscheint | nur „Schließen" | „Kopieren" und „Schließen" |
| `SidePanel` | Seitenpanel (siehe unten) | wie der Dialog gleicher Art | – |

Die Bestätigung bleibt das Overlay aus 5.10.

1. **Titel.** Der Titel ist wörtlich die Beschriftung des Knopfs, der den Dialog öffnet („Gruppe
   anlegen" öffnet „Gruppe anlegen", „Neuer Anbieter" öffnet „Neuer Anbieter"). Beim Bearbeiten
   heißt er „„<Name>" bearbeiten", bei einem Menüeintrag ohne Objekt („Umbenennen") entsprechend
   „„<Name>" umbenennen". Der Dialog zu einer Wertzeile (5.12) trägt den Titel der Zeile. Größe
   und Gewicht kommen aus dem Baustein: Stufe Titel (16 px), 600.
2. **Handlung.** Die Handlung in der Fußzeile ist das Verb allein: „Anlegen" oder „Speichern",
   bei anderen Handlungen deren Verb („Zuordnen", „Übertragen", „Umbenennen"). Kein Objekt („Prompt
   speichern"), kein Fortschrittstext als Beschriftung („Wird gespeichert …").
3. **Fußzeile.** Links steht höchstens eine Nebenhandlung als Sekundär-Schaltfläche („Verbindung
   testen", „Vorschau erstellen", eine zerstörende mit Gefahr-Text), rechts „Abbrechen" (still) und
   die Handlung (primär). Die Handlung ist nur gesperrt, solange sie läuft – nie wegen fehlender
   oder unveränderter Eingaben (Prüfliste P28). Fehlt etwas, steht es nach dem Absenden am Feld,
   und der Fokus geht in das erste solche Feld; in Formularen mit vielen bedingten Feldern nennt
   ein Hinweis über dem Formular die fehlenden Felder. Ist nichts geändert, schließt „Speichern"
   den Dialog. Die Handlung ist das Absenden des Formulars: Enter in einem Zeilenfeld löst sie
   aus, außer das Feld filtert oder ergänzt eine Liste (Auswahldialog).
4. **Schließen.** Formulardialoge schließen über „Abbrechen" und tragen kein ✕; Ansichten tragen
   rechts im Titel ein ✕ mit `aria-label` „Schließen" und Tooltip (5.1) und keinen Knopf
   „Schließen". Einzige Ausnahme ist der Dialog, der ein Geheimnis nur einmal zeigt (Token,
   erzeugtes Passwort, Einrichtungslink): Er trägt „Kopieren" (sekundär) und „Schließen" (primär)
   und schließt weder über Escape noch über einen Klick daneben. Alle anderen Dialoge schließen
   Escape und ein Klick daneben weiterhin (bei Änderungen nach Rückfrage, 5.10), außer während die
   Handlung läuft.
5. **Startfokus.** Ein Formulardialog öffnet mit dem Fokus im ersten Feld (auch einem Suchfeld
   über dem Inhalt, bei Optionsfeldern auf dem gewählten), nicht auf dem Dialog selbst; ein Feld,
   das der Inhalt mit `autoFocus` wählt, behält ihn. Eine Bestätigung mit `tone="danger"` öffnet
   mit dem Fokus auf „Abbrechen“ (5.10), eine mit `tone="caution"` und ein Dialog ohne Feld auf dem
   Dialog selbst.
6. **Breite.** 600 px für Formulare und einfache Ansichten, 900 px nur für einen Editor mit
   Vorschau, eine Dokumentvorschau oder eine Liste (`width="editor"`). 444 px bleibt der
   Bestätigung vorbehalten – dem Overlay aus 5.10 und der Bestätigung, die erst ihre Folgen lädt
   (`width="confirm"` mit `tone`). Unter 600 px Bildschirmbreite füllt jeder Dialog den Bildschirm.
7. **Keine Trennlinien** an Titel und Fußzeile, auch nicht über `dividers`.
8. **Dialog oder Seitenpanel.** Anlegen und Bearbeiten geschehen im Dialog. Ein Seitenpanel
   (`SidePanel`) steht nur, wenn die Liste dahinter beim Arbeiten gebraucht wird – zum Vergleichen
   oder um mehrere Einträge nacheinander zu ändern: Anlegerechte, Zugang und Quellart in
   „Verbindungen". Es folgt denselben Regeln: Der Titel nennt das Objekt, eine Ansicht schließt
   über das ✕ ohne „Schließen", ein Formular über „Abbrechen" ohne ✕, keine Trennlinie am Titel,
   unter 600 px bildschirmfüllend. Das Muster für eine Ansicht im Seitenpanel ist das Belegfenster
   des Chats (5.8): ✕ im Titel, Suche ohne Beschriftung, Stand unten.

Geprüft in `frontend/src/shared/ui/dialog/*.test.tsx`; das Zählbudget `disabledSubmits` = 0 der
[Prüfliste](./ui-pruefliste.md) misst gesperrtes Absenden im UI-Lab.

**Ansichten im Seitenpanel folgen dem Belegfenster des Chats** (5.8). Das Panel öffnet rechts
neben dem Inhalt, der dahinter lesbar bleibt, und ist unter 600 px Bildschirmbreite
bildschirmfüllend. Sein Kopf trägt nur den Titel der Ansicht und rechts das ✕ mit einem Namen,
der das Panel nennt („Belegfenster schließen“); eine Trennlinie setzt den Kopf vom Inhalt ab.
Darunter folgen, wo die Ansicht sie braucht, ein Suchfeld über der Liste und die Liste selbst; keine
Fußzeile mit „Schließen“. Das Panel ist ein benannter Dialog (`role="dialog"` mit `aria-label`);
öffnet es an einer bestimmten Stelle, liegt der Fokus dort, beim Schließen kehrt er auf den
Auslöser zurück. Escape und ein Klick daneben schließen es.

**Ein Dokument liest man im Lesemodus** (`ReadingModeDialog`, #3876). Er füllt den Bildschirm
auf dem Grund `desk` (2.3). Sein Kopf trägt links den Rückweg, benannt nach dem Ziel („Zurück zur
Antwort“, unter 600 px nur der Pfeil mit diesem Namen), daneben den Dateinamen als Titel und
rechts die Aktionen der Ansicht und das ✕; Escape schließt ebenfalls. Darunter steht links die
**Fundstellen-Karte** mit Fundort, Zitat ohne Auszeichnungszeichen, der Statuszeile und „Zur
Fundstelle“, rechts das Dokument auf hellem Papier mit der markierten Fundstelle. Ab 1440 px
lässt sich die Kartenspalte über einen Trenner verbreitern, auch per Pfeiltasten, Pos1 und Ende.
Unter 600 px wird die Karte zu einer Leiste über dem Dokument, die mit einer Zeile den Fundort
nennt und für das Zitat aufklappt. Jede Ansicht hat genau eine Statusmeldung
(`role="status"`). Die Werkzeuge des PDF (Gliederung, Blättern, Zoom, Seitenbreite, erkannter
Text) schweben als Pille über den Seiten (Ebene 2, 4.3); unter 600 px trägt sie nur Blättern und
Zoom, Gliederung und erkannter Text liegen in der Leiste.

### 5.7 Leer-, Lade- und Fehlerzustände

Jeder Bereich, der Daten lädt, kennt fünf Zustände: lädt, erstmals leer, kein Treffer, kein
Zugriff, Ladefehler. Sie sehen überall gleich aus und kommen aus drei Bausteinen unter
`frontend/src/shared/ui/states/`, nicht aus einem Nachbau je Thema:

| Baustein | Zustand |
|---|---|
| `LoadingState` | lädt: Skeleton in der Form des Inhalts (`rows`, `lines`, `cards`, `detail`, `block`, `inline`) |
| `EmptyState` | erstmals leer (`initial`), kein Treffer (`noMatch`), kein Zugriff (`noAccess`) |
| `LoadError` | Ladefehler mit „Erneut laden“ |

1. **Laden:** ein Skeleton in der Form des Inhalts, das erst nach 300 ms erscheint; was schneller
   da ist, flackert nicht. Ein Spinner steht nur im Knopf, der den Vorgang ausgelöst hat
   (`Button`/`IconButton` mit `loading`), nie frei auf der Fläche. „Wird geladen“ ist nie als
   Text sichtbar; Screenreader hören es aus der Statusregion des Skeletons. Ein Fortschrittsbalken
   steht nur, wo er Fortschritt misst (`variant="determinate"`).
2. **Erstmals leer:** „Noch keine <Objekte>.“ plus die Anlege-Handlung mit derselben Beschriftung
   wie im Kopf, als Sekundär-Schaltfläche (die Primäre bleibt die im Kopf). Wer nichts anlegen darf,
   liest stattdessen, wer es kann: „Noch keine Dokumente. Hochladen kann, wer die Bibliothek
   verwaltet.“
3. **Kein Treffer:** „Keine Treffer.“ plus „Filter zurücksetzen“, das Suche und Filter auf den
   Ausgangsstand stellt. Suche und Filter bleiben dabei stehen; der Fokus geht danach ins
   Suchfeld.
4. **Kein Zugriff:** was fehlt und wer zuständig ist, etwa „Zugänge kann nur abrufen, wer
   Konnektorbibliotheken anlegen darf. Dieses Anlegerecht erteilt die Systemverwaltung.“ Ein 403
   ist kein Ladefehler und bekommt kein „Erneut laden“.
5. **Leertexte sind ganze Sätze mit Punkt** — auch in Auswahllisten, Menüs und Feldern. Keine
   Illustrationen.
6. **Ladefehler:** „<Objekte> konnten nicht geladen werden.“ (für ein Objekt „… konnte …“) als
   Hinweis mit „Erneut laden“ an der Stelle des Inhalts. Die Ursache des Servers darf folgen, wo
   sie mehr sagt. Nie roter Fließtext, nie zusammen mit einem Leertext: „fehlgeschlagen“ und „leer“
   sind nicht zu verwechseln. Nach „Erneut laden“ steht der Fokus auf dem Inhaltsbereich. Ist
   schon Inhalt geladen, bleibt er stehen; ein Fehler beim Nachladen erscheint unter ihm. In
   einer schmalen Spalte wie der Seitenleiste steht der Hinweis dicht (`LoadError dense`): nur der
   Satz, ohne Symbol und ohne Ursache des Servers, „Erneut laden“ darunter statt daneben.
7. **„Erneut laden“ nach einem Ladefehler, „Erneut versuchen“ nach einer fehlgeschlagenen
   Aktion** (Speichern, Senden, Hochladen). „Neu laden“ gibt es nicht; die Fehlerseite der
   Anwendung bietet „Seite neu laden“.
8. **Hintergrundvorgänge** (Indizierung, Export, Abgleich) melden Ende und Fehler über `notify`
   (5.9), nie über eine eigene Snackbar; ihr laufender Zustand bleibt am Ort sichtbar und über
   Seitenwechsel erhalten.

**Ausnahme:** Die Statuszeile der laufenden Chat-Antwort (`ChatStatusLine` in
`frontend/src/features/chat/components/`) ist die einzige Stelle mit Spinner und sichtbarem Text.
Sie ist eine Auskunft, kein Ladezustand: Spinner und ein kurzer Satz, was gerade geschieht („Denkt
nach …“, „Antwort wird geschrieben …“, bei Agenten der laufende Schritt). Sie bleibt von der Frage
bis zur fertigen Antwort stehen und wechselt nur ihren Text, den ein Screenreader höflich ansagt;
Spinnergröße und Abstände ändern sich dabei nicht. Anmeldung und Installation stehen vor der
Anwendung und folgen eigenen Mustern. Der Quelltext-Test nimmt die Statuszeile nur von der
Spinner-Regel aus, Anmeldung und Installation von allen Regeln.

Das Satzformat prüft schon der Compiler: `EmptyState` nimmt nur Texte mit Punkt, `LoadError` nur
Sätze auf „… nicht geladen werden.“. Den Rest prüft der Quelltext-Test
`frontend/src/shared/ui/states/stateRules.test.ts` über alle Dateien unter `frontend/src/`: kein
Skeleton und kein freier Spinner außerhalb der Bausteine, kein unbestimmter Fortschrittsbalken,
kein sichtbares „wird geladen“, „Erneut laden“ nur über `LoadError`, Leertexte mit Punkt, keine
eigene Snackbar.

**Ansehen im Mock-Modus:** Die Szenarien `?mockScenario=empty`, `slow` und `failed` wirken auf
alle Themen (`frontend/src/app/mocks/scenarioHandler.ts`): `empty` leert jede Liste, `failed`
beantwortet jede Liste mit 502, `slow` verzögert jede lesende Anfrage um drei Sekunden (länger mit
`opaa.mockSlowMs` im sessionStorage). Anmeldung, Health, Branding, Installation, die eigenen Rechte
(`me/capabilities`) und die erlaubten Linkziele bleiben unberührt.

### 5.8 Fußnoten und Fundstellen (Signaturmuster des Chats)

Belege erscheinen im Antworttext als **Fußnotenmarken**: die Ziffer in Mono und `accent` in einem
Kreis mit 10 % `accent`-Fläche (dunkel 22 %), hochgestellt über der x-Höhe, ohne den
Zeilenabstand zu ändern; ein Bereich „1–3" wird zur Pille.
Beim Hover oder Fokus füllt sich die Marke in `accent-press` mit `accent-fg` als Ziffer (hell
Weiß auf Blau-900, dunkel Navy-800 auf `#C9DBF2`; `accent` selbst ist keine Fläche für die Ziffer); die Ziffer der ruhenden Marke rückt, wo die
Tönung sie unter 4,5:1 drückt, wie jeder Akzenttext vom Grund weg, und ein Tooltip nennt je Fundstelle
Ziffer, Dokumentname und Fundort; erst ein Klick öffnet das Belegfenster.
Unter der Antwort steht keine Quellenliste. Eine 1-px-Haarlinie in `border`, nach rechts
auslaufend, schließt den Antworttext ab; darunter folgt der Knopf **„Belege anzeigen"** als
Pille (Rahmen `border`, Radius `pill`). Er trägt links die Fußnotenmarken der Antwort, überlappend — dieselben Marken wie im
Text, ab der vierten als „+n" —, rechts einen Pfeil in `accent`. Beim Hover fächern die Marken leicht auf und der Pfeil
rückt 2 px nach (120 ms, nur `transform`). Daneben die Zählzeile „n Stellen in m Dokumenten ·
k weitere geprüft" in `fg-2`, mit dem Knopf per `aria-describedby` verbunden. Die Antwort bleibt
Fließtext, auch in langen Gesprächen. Alle Fundstellen stehen im **Belegfenster** rechts. Sein Kopf
trägt nur „Belege dieser Antwort", darunter das Suchfeld „In Belegen suchen". Es öffnet mit den
zitierten Belegen in Zitatreihenfolge; die geprüften, nicht zitierten blendet der Link
**„Nicht zitierte anzeigen"** unter der Liste ein und wieder aus. Er folgt dem Disclosure-Muster:
Die Beschriftung bleibt, nur `aria-expanded` und ein Chevron wechseln; eine höfliche Statusmeldung
(„3 nicht zitierte Belege eingeblendet") sagt die neuen Zeilen an, die oberhalb des Links
erscheinen. Eine Suche durchsucht immer alle Belege; solange sie läuft, tritt der Link zurück.
Eingeblendete nicht zitierte Zeilen stehen nach 24 px Abstand unter der Zwischenüberschrift
„Nicht zitierte Belege" (Typostufe `meta`, Gewicht 600, wie „Ohne Fundstelle"), auch in
Suchergebnissen; sie tragen dieselbe Typografie wie die zitierten und werden weder über Farbe
noch über Deckkraft ausgegraut, das las sich schlecht und wirkte deaktiviert. Je Dokument stehen
Ziffern + Titel (Gewicht 500) + Fundort und die Aktion „Dokument öffnen"; Rang,
Indexierungsdatum, Metadatenzeile und Quelladresse zeigt das Belegfenster nicht — sie sind
Fehlersuche, nicht Nachschlagen. Ein Klick auf eine Fußnote öffnet das
Belegfenster an ihrer Fundstelle und markiert sie dort (Fläche `accent` 7 %, Akzentkante links) —
markiert wird der Beleg, nicht der Antworttext. Ein Beleg, den die Belegvalidierung nicht
bestätigt, trägt einen dezenten Hinweis in normaler Beleg-Typografie — kein Banner, keine
Signalfarbe (Ausgestaltung: Issues #590/#592/#1449/#3259).

**Während die Antwort entsteht** steht sie vorläufig unter der Statuszeile (5.7), ohne Fußnoten,
Belegknopf und Aktionen. Der Hinweis, dass die Belege noch nicht geprüft sind, steht genau einmal,
in der Statuszeile; die fertige Antwort ersetzt die vorläufige an derselben Stelle. Das gilt auch
für Agentenläufe: Ihre Schritte stehen unter derselben Statuszeile, die den laufenden Schritt nennt.

**Kopf des Chats.** Der Kopf steht von Anfang an, auch im leeren Chat, mit „Neuer Chat“ als
Titel, bis der Chat einen eigenen hat; hat er nach der ersten Runde keinen, zeigt der Kopf
„Unbenannter Chat“ wie die Chatliste. Nichts rutscht, wenn die erste Antwort fertig ist oder der
Titel eintrifft: Die erste Nachricht steht während der laufenden und nach der fertigen Antwort an
derselben Stelle (geprüft in `e2e/tests/chat-streaming.spec.ts`).

**KI-Hinweis einmal je Fläche.** Der Hinweis auf die KI-Nutzung steht im leeren Chat einmal in
der Mitte, sobald eine Frage gestellt ist, einmal als ruhige Zeile unter dem Eingabefeld – nie an
beiden Stellen zugleich. Im leeren Chat ist er eine hinterlegte Infobox: Fläche `bg-3`, Radius
`md`, kein Randstrich, links das Info-Symbol (ⓘ) in `fg-2`, der Satz in `fg-1`. Das Roboter-Symbol
steht dort nur einmal, groß über der Begrüßung.

### 5.9 Popup-Benachrichtigungen

Rückmeldungen auf einmalige Aktionen — ein fehlgeschlagener oder gestarteter Download, ein
abgeschlossener Hintergrundschritt — erscheinen als **Popup-Benachrichtigung** oben mittig
(Ebene 2: Rahmen plus Schatten auf `bg-1`), dort, wo der Blick ohnehin liegt. Auf schmalen
Bildschirmen beginnt sie unter der mobilen Kopfzeile und verdeckt weder Menü noch Glocke. Mehrere
Meldungen erscheinen nacheinander an derselben Stelle. Eine Meldung wird nach sechs Sekunden
automatisch ausgeblendet und ist jederzeit per Schließen-Knopf verwerfbar.
**Der Timer steht still, solange der Mauszeiger oder der Tastaturfokus auf der Meldung liegt**, und
läuft erst nach dem Verlassen weiter (WCAG 2.2.1). Sie laufen über den globalen Mechanismus
(`frontend/src/shared/stores/notificationStore.ts` → `notify(message, severity)`, gerendert genau
einmal durch `NotificationHost` in der AppShell) — nie über eine komponenteneigene Snackbar und
**nie als Inline-Alert, der über einer Tabelle oder Liste eingeschoben wird** und dabei fremden
Inhalt verdrängt.

Eine Benachrichtigung darf **eine** Aktion tragen, etwa „Rückgängig" nach einer sofort wirksamen
Änderung (`notify(message, severity, { label, onClick })`). Die Aktion ist nie der einzige Weg: Was
sie rückgängig macht, lässt sich auch am Ort der Änderung zurücknehmen, weil die Meldung nach
sechs Sekunden verschwindet.

**Was ein Popup sagen darf.** Es quittiert, es trägt keine Information, die man noch braucht:

- **Fehler, die eine Handlung verlangen, stehen nie nur im Popup.** Muss die Person etwas
  korrigieren, erneut versuchen oder nachtragen, steht der Fehler auch am Ort — am Feld, an der
  Zeile, im Bereich — und bleibt dort, bis er behoben ist. Das Popup darf ihn zusätzlich melden.
- **Ein Popup wiederholt keine Aussage, die schon auf der Seite steht.** Zeigt die Seite das
  Ergebnis selbst (neuer Zustand, neue Zeile, Inline-Hinweis), entfällt das Popup.

Inline-`Alert`s bleiben Zuständen vorbehalten, die an ihren Ort gebunden sind und dort bestehen
bleiben: der Validierungsfehler am Formular, der Ladefehler des Bereichs, ein dauerhafter
Zustandshinweis („nur Leserechte"). Faustregel: Was nach einem Seitenwechsel noch gilt, ist ein
Inline-Zustand — was einen Klick quittiert, ist eine Benachrichtigung.

### 5.10 Bestätigungen

Eine folgenreiche Handlung wird über das **Bestätigungs-Overlay** der Anwendung abgesichert, nie
über `window.confirm` (#1610). Der Browser-Dialog stellt seine Frage in Systemschrift, presst die
Folge in denselben Textklumpen und lässt mit „OK" bestätigen — er benennt also genau das nicht,
was zugesagt wird.

Der Mechanismus ist derselbe wie bei den Benachrichtigungen: `confirmAction(options)` aus
`frontend/src/shared/stores/confirmStore.ts`, gerendert genau einmal durch `ConfirmHost` in der
AppShell. Der Aufruf bleibt dadurch so kurz wie der ersetzte:

```ts
if (!(await confirmAction({ question, consequence, confirmLabel, tone }))) return
```

**Aufbau.** Die **Folge ist der Hauptinhalt**, nicht die Frage. Die Frage steht als Titel darüber
in 16 px, die Folge darunter in 14 px `fg-2` in Lesebreite. Links trägt der Dialog eine 3 px
starke Signalkante, bei gewichtigen Tönen zusätzlich ein Symbol neben dem Titel.

**Die Frage** lautet „`<Name>`“ `<Verb>`? — mit typografischen Anführungszeichen, ohne Objektart
davor und ohne „wirklich“: `„Dienstanweisungen“ löschen?`, nicht
`Bibliothek "Dienstanweisungen" wirklich löschen?`. Hat das Objekt keinen Namen, steht „Diesen Chat löschen?“.

**Die Folge nennt, was verloren geht oder wen es trifft**, mit Zahl, wo sie bekannt ist („Der
Ordner wird mit 7 Dokumenten darin gelöscht.“). „Diese Aktion kann nicht rückgängig gemacht
werden“ allein ist keine Folge; das sagt der Ton `danger` bereits. Jede Bestätigung hat eine Folge.

**Die Schaltfläche trägt genau das Verb aus der Frage** — „Löschen“, „Ausschalten“, „Verwerfen“,
„Sperren“, nach der Verbliste in Abschnitt 6. Nie „OK“, „Ja“, „Weiter“, „Fortfahren“ oder
„Bestätigen“. Wer nur die Schaltfläche liest, muss trotzdem wissen, was er zusagt.

**Drei Töne**, mehr nicht:

| Ton | Wofür | Kante | Vorgabefokus |
| --- | --- | --- | --- |
| `danger` | unwiderruflich: löschen, Freigabe widerrufen | Gefahr | **Abbrechen** |
| `caution` | folgenreich, aber umkehrbar: ausschalten, einschalten | Warnung | die Handlung |
| `neutral` | Eingaben verwerfen, Zuordnung entfernen | Rahmen | die Handlung |

Bei `danger` liegt der Fokus bewusst auf „Abbrechen": Ein Enter aus dem Reflex heraus bricht dann
ab, statt zu löschen. Deshalb ist die Handlung dort eine rote Gefahr-Fläche, als einzige Ausnahme
von 5.1.

`frontend/src/shared/stores/confirmTexts.test.ts` liest jeden Aufruf von `confirmAction` aus dem
Quelltext und prüft Frage, Folge und Schaltfläche gegen diese Regeln und die Verbliste.

**Abbruch ist die sichere Antwort.** Escape, ein Klick daneben und eine verdrängende zweite
Anfrage lösen alle zu „nein" auf. Eine Bestätigung entsteht nur durch den Klick auf die
benannte Handlung.

Die Signalfarbe steht in Kante und Symbol, nie im Fließtext (2.3).

**Wann überhaupt bestätigen?** Nur, wenn die Handlung nicht folgenlos rückgängig zu machen ist
oder fremde Arbeit trifft. Eine Bestätigung, die reflexhaft weggeklickt wird, schützt nichts und
kostet jeden Vorgang einen Klick.

### 5.11 Auswahl aus einer Menge

**Wie eine Wahl aussieht, entscheidet die Art der Menge**
([ADR-0039](../decisions/0039-ein-katalog-und-ausdrueckliche-space-zuordnung.md), Entscheidung 1).
Es gibt drei Mengenarten:

| Mengenart | Darstellung | Beispiele |
| --- | --- | --- |
| **Geschlossene Artenmenge** — Arten mit eigenem Icon | Kacheln mit Icon | Asset-Art, Quellart |
| **Assets** — eigene Objekte aus dem Katalog | Asset-Kacheln (5.4) mit Filterzeile | Zuordnung zu einem Space, Bibliotheken eines Zugangstokens |
| **Fremde Objekte aus einer Quelle** — was ein angebundenes System liefert | Liste oder Baum mit Suche, **nie Kacheln** | Sites, Spaces, Buckets, Ordner |

Die Wahlen im Einzelnen:

| Wahl | Mengenart | Auswahl | Wo |
| --- | --- | --- | --- |
| **Asset-Art** beim Anlegen | Arten | einfach | erster Schritt von „Neuer Katalogeintrag" im Katalog; nur Arten mit Anlegerecht |
| **Quellart** einer Wissensbibliothek | Arten | einfach | Assistent „Neue Wissensbibliothek" |
| **Zuordnung** von Assets zu einem Space | Assets | mehrfach | Space-Assistent, Space-Einstellungen, „In Space verwenden" |
| **Bibliotheken eines Zugangstokens** | Assets | mehrfach | Ausstellung eines Zugangstokens für externe KI-Werkzeuge |
| **Umfang** einer Bibliothek (Sites, Spaces, Buckets, Ordner) | fremde Objekte | mehrfach | Quellteil des Assistenten „Neue Wissensbibliothek" und der Bibliothekseinstellungen |

Weitere Wahlen dieser Art folgen dem Muster ohne eigene Entscheidung. Ein **Dropdown** bleibt
richtig, wo die Menge lang und homogen ist und kein Icon unterscheidet (Rolle, Sprache, Zeitraum).

**Geschlossene Artenmengen** haben keine feste Obergrenze an Kacheln. Ab etwa zwölf Arten werden
sie gruppiert (je Gruppe ein sichtbarer Titel), damit die Wahl überschaubar bleibt.

**Gleichartige Wahl ohne unterscheidendes Icon** — etwa zwischen mehreren Zugängen derselben
Quellart, die sich nur im Namen unterscheiden — erscheint als **Radioliste**, nicht als Kacheln: Ein Icon,
das bei allen Optionen gleich wäre, unterscheidet nichts. Gibt es nur **eine** Option, gibt es keine
Wahl: Sie steht als einfache Zeile da, ohne Radioknopf. Ausgenommen ist der private Weg einer
Quellart, die Bibliotheken **und** Personen zulässt: Er bleibt auch als einzige Option ein Radio, das
die Person ausdrücklich wählt, denn „privat“ lässt sich später nicht ändern
([ADR-0049](../decisions/0049-private-bibliotheken-und-kontingente.md), Entscheidung 1). Bei einer
Quellart nur für Personen (OneDrive) ist schon die Wahl der Quellart diese ausdrückliche Wahl; ihr
einziger Zugang steht als Zeile da, mit dem Hinweis „nur für Sie, später nicht änderbar“.

**Fremde Objekte aus einer Quelle** erscheinen als Liste oder Baum, nie als Kacheln — ihre Zahl und
Benennung bestimmt das fremde System, nicht opaa. Die Schwelle:

- **Bis sieben Einträge der obersten Ebene** stehen als Checkboxen direkt in der Zeile, ohne
  Suche — auch bei hierarchischen Quellen wie Nextcloud, SMB, Dropbox oder S3.
  So bleibt der häufige kleine Fall mit zwei, drei Ordnern ohne Dialog.
- **Tiefere Ebenen und Mengen ab acht Einträgen** laufen immer über den **gemeinsamen
  Auswahldialog**, derselbe für jede Quellart: Breadcrumb für die Ebene, Suche und Teilauswahl
  (ein Knoten, dessen Kinder nur zum Teil gewählt sind, zeigt das als gemischten Zustand,
  `aria-checked="mixed"`). Die Zeile fasst danach die Wahl zusammen („3 von 42 Spaces").
- **Bei hierarchischen Quellen** steht unter den Checkboxen der obersten Ebene ein Textlink
  „<Objekte> auswählen …" (etwa „Ordner auswählen …"); er öffnet den Dialog für die tieferen
  Ebenen. Ab acht Einträgen ersetzt die Liste mit demselben Link die Checkboxen.

**Aufbau der Kacheln.** Jede Kachel trägt ein Icon (dekorativ, `aria-hidden`), ein Wort als Namen
und einen kurzen Satz darunter in `fg-2`; bei Assets die Asset-Art (5.5).
Die Kachel hat Kartenform (5.4). **Gewählt** zeigt sich bei Artenkacheln an Rahmen in `accent`
**und** einem Häkchen-Symbol — nie allein über Farbe. Asset-Kacheln zeigen gewählt allein am
gefüllten Häkchen statt leerem Kreis, ohne Rahmen (5.4) — ein Unterschied der Form, nicht der Farbe. Eine **gesperrte** Kachel (fehlendes Recht, nicht
verfügbare Quellart) bleibt sichtbar, ausgegraut, mit dem Grund im Satz darunter, wenn ihr Fehlen
sonst Fragen aufwirft; Arten ohne Anlegerecht werden dagegen gar nicht angeboten. Der Grund steht
in `warning`, nicht ausgegraut und außerhalb des gesperrten Bedienelements, das ihn als
Beschreibung (`aria-describedby`) trägt — so gilt für ihn die Textschwelle aus 2.4.

**Bedienung und Ansage.** Einfachauswahl ist eine `radiogroup`: eine Tab-Position für die Gruppe,
Pfeiltasten wechseln (gesperrte Kacheln werden übersprungen), Leertaste und Enter wählen.
Mehrfachauswahl ist eine beschriftete Gruppe von Umschaltern (`role="checkbox"` je Kachel), jede
Kachel eine eigene Tab-Position, Leertaste schaltet. Radioliste und Checkboxen fremder Objekte
folgen denselben Regeln mit nativen Elementen. Die Gruppe trägt einen sichtbaren Titel, der
zugleich ihr zugänglicher Name ist. Die ganze Kachel bzw. Zeile ist Klickfläche; Fokus nach 4.4
([Barrierefreiheits-Richtlinie](./accessibility.md)).

**Große Mengen von Assets: eine Filterzeile.** Katalog, Zuordnung und Token-Auswahl haben dieselbe Zeile
(`AssetFilterBar`), in dieser Reihenfolge: **Suche → Asset-Art → Favoriten**. Die Asset-Art ist eine
Umschaltgruppe ohne sichtbaren Titel; ihr zugänglicher Name ist „Typ" (`aria-label`), und sie
erscheint nur, wo mehr als eine Art angeboten wird.
„Favoriten" ist ein Umschalter mit Stern-Icon, gefüllt, wenn aktiv, und durch einen senkrechten
Trenner von der Typgruppe abgesetzt, damit er nicht wie eine weitere Art wirkt. Wo gewählt wird,
folgt „Nur ausgewählte" — es zeigt die Auswahl zum Zeitpunkt des Einschaltens — und die Zahl „n
ausgewählt". Die Umschalter verbinden sich mit UND; keiner gedrückt heißt „alle". Auf schmalen
Bildschirmen bricht die Zeile als Einheit um: Die Suche steht oben, Typgruppe und Umschalter darunter;
ein Umschalter steht nie allein in einer Zeile. Unter etwa 600 px Breite entfallen die Icons der
Typknöpfe, Knöpfe und Chips rücken enger zusammen, der Trennstrich entfällt und der
Favoriten-Chip zeigt nur noch den Stern, mit „Favoriten" als zugänglichem Namen und Tooltip
(5.1, Nur-Icon-Schaltflächen), damit Typgruppe und Favoriten bis hinab zu 320 px (Reflow-Breite
nach WCAG 1.4.10) in eine Zeile passen. Weitere Filter (Sichtbarkeit, Gruppenherkunft) und eine
Sortierauswahl gibt es nicht; die Reihenfolge ist fest: Favoriten zuerst, dann nach Name — auch
unter „Nur ausgewählte" bzw. „Nur zugeordnete". Angeboten
wird nur, was die Person lesen darf. Über „Weitere laden" steht „n von m angezeigt".

**Ein Baustein je Art von Kachel.** Die Wahl von Arten und Quellen ist im Frontend eine Komponente
(`ChoiceTileGroup`, #2094). Assets – im Katalog, in der Zuordnung zu einem Space und in der
Token-Auswahl – zeigt immer die Asset-Kachel aus 5.4 (`AssetTile`, #2131), nie ein Nachbau je Stelle.
Fremde Objekte wählt jede Quellart über denselben Auswahldialog, nie über einen eigenen.

### 5.12 Reiter und Überschriften

**Keine Überschrift wiederholt den Reiternamen.** Unter dem Reiter „Stammdaten" steht keine
Abschnittsüberschrift „Stammdaten", unter „Inhalte" keine „Inhalte"; der gewählte Reiter benennt das
Panel bereits. Eine Überschrift im Panel steht nur dort, wo sie etwas Eigenes gliedert, etwa
„Mitglied hinzufügen" oder „Gefahrenbereich". Die Gliederung bleibt lückenlos: Die erste Überschrift
eines Panels ist eine h2 unter der h1 der Seite (siehe
[Barrierefreiheits-Richtlinie](./accessibility.md), 2.3). Ein Panel braucht keine Überschrift, wenn
es nichts weiter zu gliedern gibt.

**Eine Form der Abschnittsüberschrift.** Wo eine Überschrift gliedert, ist sie ein `SectionHead`
(4.6), auf Bereichs- wie auf Detailseiten.

**Einzelwerte als Wertzeile.** Ein einzelner Wert mit höchstens einer Handlung steht als Zeile
„Titel · Wert · Textaktion" (etwa „Zuständig · Referat 21 · Ändern"), nicht als Abschnitt mit
eigener Überschrift. Die Textaktion steht als `TextAction` an der rechten Kante (Prüfliste P45, P48).
Eine einzelne Einstellung mit Feld ist dieselbe Zeile aus `SettingValueRow` (5.16).

**Abschnittsköpfe sind überall grau.** Der Versal-Abschnittskopf (`SectionHead`, Eyebrow-Muster
aus 3.3) steht in `fg-2`, auch auf den Seiten vor der Anmeldung („Identitätsanbieter", „Konto
dieser Installation") und über dem Schritttitel des Installationsassistenten. Akzentfarbe an einem
Abschnittskopf gibt es nicht (2.3; Prüfliste P54, geprüft durch `preSignInRules.test.ts`).

### 5.13 Seitenleiste des Space

Entschieden in #3266 (Prototyp #3280, Variante B). Ab dem Breakpoint `md` (900 px, `AppShell`)
steht die Seitenleiste fest als Spalte, darunter öffnet sie als Schublade.

**Space-Liste nur in der festen Spalte.** Spaces-Bereich und Space-Zeilen gelten nur, solange die
Seitenleiste fest steht. In der Schublade bleibt der Space-Wechsel das Space-Menü
(Space-Umschalter, Menü-Knopf nach 5.6): Dort ist die Höhe knapp, fünf Space-Zeilen nähmen den
Chats zu viel weg. Für die Schublade gilt außerdem:

- Plus und Lupe im Kopf „Chats" wie in der Spalte;
- Zähler in den Köpfen „Angeheftet" und „Zuletzt verwendet";
- die Suche öffnet im Inhaltsbereich, auch „Alle Spaces anzeigen" aus dem Space-Menü.

**Zwei Bereiche, die Chats scrollen.** Oben steht der Bereich **Spaces**, darunter, durch eine
Trennlinie abgesetzt, der Bereich **Chats**. Der Spaces-Bereich nimmt höchstens knapp die Hälfte
der Spaltenhöhe ein und scrollt nur in sich, wenn diese Höhe für seine Zeilen nicht reicht; die
Chats sind die einzige Fläche, die im Normalfall scrollt. So bleibt der Space-Kontext sichtbar,
wie weit man in den Chats auch scrollt.

**Spaces als Zeilen statt Menü.** Der Spaces-Bereich zeigt bis zu fünf Spaces als Zeilen
(Kürzelkästchen und Name). Ausgewählt werden die zuletzt genutzten, aufgefüllt in Listenreihenfolge;
angezeigt werden sie in fester Reihenfolge, privater Bereich zuerst, dann nach Name, damit eine
angeklickte Zeile nicht unter dem Zeiger springt. Der aktive Space ist immer dabei, trägt
`aria-current` und ist der Aktiveintrag nach 2.3 (`bg-1`, `border-strong`). Ein archivierter Space
erscheint nur, wenn er zuletzt genutzt wurde, mit dem Hinweis „archiviert". Unter den Zeilen
deckt ein Textknopf wie bei den Chats alle übrigen auf („3 weitere", zugänglicher Name „3 weitere
Spaces anzeigen", `aria-expanded`); derselbe Knopf heißt dann „Weniger" und klappt zurück, der Fokus
bleibt auf ihm. Jeder Wechsel des aktiven Space klappt die Liste wieder zu, ob aus der Liste, über
die Suche oder einen Link anderswo; der gewählte Space bleibt als aktiver Eintrag sichtbar, die
Chats rücken wieder nach oben. Die Lupe im
Kopf sucht weiterhin über alle Spaces. Eine Zeile führt in einen neuen Chat des Space, bei einem
archivierten Space auf seine Übersicht.

**Ein „⋯" für Space- und Chat-Zeilen.** Space- und Chat-Zeilen tragen rechts dasselbe „⋯" nach 5.6
(`RowMenu`, dichte Form), neben der Zeile, nicht in ihr. Es erscheint beim Zeigen auf die Zeile, bei
Tastaturfokus in der Zeile und solange sein Menü offen ist; auf Geräten ohne Zeigen
(`hover: none`) steht es immer da. In der Tabreihenfolge bleibt es in jedem Fall
(`rowActionsOnHoverSx`).
Das Space-Menü bietet nur, was die Person darf: „Umbenennen" für den *Administrator* eines nicht
archivierten Space, „Einstellungen" (erster Reiter) für jedes Mitglied; wer nicht verwalten darf,
liest die Einstellungen nur. Ohne Rolle am Space gibt es kein „⋯", nie ein leeres Menü.
„Umbenennen" ersetzt die Zeile durch ein Namensfeld wie bei Chats: Enter speichert, Escape verwirft,
beide geben den Fokus an das „⋯" zurück; Verlassen des Felds speichert. In der Schublade steht das
„⋯" des aktiven Space immer sichtbar neben dem Space-Umschalter, das Namensfeld tritt beim
Umbenennen an die Stelle des Umschalters. Einen Fuß mit Einträgen hat die Spalte nicht, ein Zahnrad
auch nicht.

**Gleichrangige, zuklappbare Gruppenköpfe mit Zählern.** Die Köpfe „Spaces", „Angeheftet" und
„Zuletzt verwendet" sind Disclosure-Köpfe mit Chevron, `aria-expanded` und `aria-controls`. Der
Klappzustand bleibt im Browser gespeichert, wie die Spaltenbreite. Ist „Spaces" zugeklappt, bleibt
die Zeile des aktiven Space sichtbar. Jeder dieser Köpfe trägt einen Zähler als Text hinter der
Beschriftung („Angeheftet 8"), kein abweichendes `aria-label`, damit sichtbarer und zugänglicher
Name übereinstimmen. Der Zähler nennt die ganze Gruppe, auch was erst „… weitere" aufdeckt: bei
„Spaces" die Zeilen der aufgeklappten Liste (die nicht archivierten Spaces der Person und zuletzt
genutzte archivierte), bei „Zuletzt verwendet" alle Chats der Gruppe. Die Pinnadel
steht einmal im Kopf „Angeheftet" zwischen Chevron und Beschriftung (dekorativ, `aria-hidden`), nicht
an jeder angehefteten Chat-Zeile: Die Gruppe sagt schon, was ihre Zeilen sind.

**Ein Aktionsmuster für beide Bereiche.** Die Köpfe „Spaces" und „Chats" tragen rechts dasselbe
Paar aus Nur-Icon-Knöpfen nach 5.1 (`aria-label` und Tooltip): Plus („Neuer Space", „Neuer Chat")
und Lupe („Alle Spaces anzeigen und durchsuchen", „Chats durchsuchen"). Das Plus ist die in 5.1
genannte Ausnahme von den Anlege-Knöpfen; sein Name ist derselbe wie überall sonst für das Objekt.
Kein Text „Neu", keine umrandete Schaltfläche „Neuer Chat". In einem archivierten Space ist das
Plus der Chats gesperrt, der Tooltip nennt den Grund.

**Die Suche öffnet im Inhaltsbereich.** Beide Lupen öffnen ihre Suche im Inhaltsbereich; die
Seitenleiste mit Spaces und Chats bleibt dabei stehen. Die Space-Suche ersetzt die Seitenleiste
nicht durch die Spalte eines globalen Bereichs.

**Der Rail-Eintrag heißt „Chat".** Der Eintrag der globalen Leiste, der zu dieser Seitenleiste
führt, heißt „Chat" (Singular) und trägt ein Sprechblasen-Icon; die Leiste lautet damit
Chat · Katalog · Admin (für Prüfende „Revision" statt „Admin"). Er ist für `/spaces` und `/chat`
aktiv und führt auf `/chat`, nicht auf die Space-Übersicht: Das öffnet einen neuen Chat im zuletzt
genutzten nicht archivierten Space, ohne einen solchen im privaten Bereich. Die Übersicht erreicht
man in der Spalte über die Lupe im Kopf „Spaces", in der Schublade über „Alle Spaces anzeigen" im
Space-Menü.

### 5.15 Assistenten

Ein Assistent legt ein Objekt in mehreren Schritten an: Space, Wissensbibliothek,
Prompt-Bibliothek, Vorlage, Agent. Alle rendern denselben Rahmen `WizardLayout`
(`frontend/src/shared/ui/wizard/WizardLayout.tsx`); kein Thema baut Kopf, Schrittleiste oder
Fußzeile selbst nach.

- **Kopf.** Über dem Titel steht als Dachzeile das Objekt („Neuer Space", „Neue Vorlage"), sie ist
  die Seitenüberschrift. Der Titel ist der Name des aktuellen Schritts, darunter die Schrittleiste.
  Der Inhalt ist 720 px breit, die Felder nutzen die volle Breite.
- **Schrittnamen** bestehen aus einem Wort. Der erste Schritt heißt „Stammdaten" (Name und
  Beschreibung), der letzte „Prüfen". Davor darf eine Typwahl stehen („Quellart"). „Grunddaten",
  „Name" und „Zusammenfassung" gibt es nicht. Wo Eigentum und Freigaben abgefragt werden, heißt
  der Schritt „Freigaben", die Quelle einer Bibliothek „Quelle". Der Typ `WizardSteps`
  (`wizardSteps.ts`) lässt nur Schrittlisten zu, die so beginnen und enden.
- **Fußzeile.** Links „Abbrechen" (still), rechts „Zurück" (sekundär, ab dem zweiten Schritt) und
  „Weiter" (primär); im letzten Schritt heißt die Handlung „Anlegen". Beschriftungen wie „Weiter zu
  Rechten", „Zur Prüfung" oder „Space anlegen" entfallen. Eine Zählung wie „2 Freigaben
  vorgemerkt" steht still links neben den Knöpfen.
- **„Weiter" und „Anlegen" sind immer aktiv.** Fehlt eine Eingabe, steht der Fehler am Feld, und
  der Fokus geht hinein (`useFieldError`); der Seitentitel beginnt dann mit „Fehler: ". Der
  Fehlertext ist ein kurzer Satz in einer Form: „<Feld> fehlt" („Name fehlt", „Gruppe fehlt",
  „Word-Datei fehlt"). Lehnt der Server ein Feld ab, führt der Assistent zu dessen Schritt, setzt
  die Meldung des Servers an das Feld und den Fokus hinein, auch wenn ein Schritt mehrere Felder
  zugleich meldet. Einzige Ausnahme ist der Schritt „Quelle" einer Wissensbibliothek: Seine Zeilen
  und der Verbindungstest melden über eine Fehlerzusammenfassung über dem Schritt (P29).
  Fehlt das Anlegerecht, steht der Grund als Hinweis über dem Schritt, und „Anlegen" führt den
  Fokus dorthin, statt gesperrt zu sein. Während das Anlegen läuft, schluckt der Knopf weitere Klicks.
- **Prüfen.** Ein Assistent hat mindestens drei Schritte und endet mit „Prüfen": jede Antwort in
  einer Zeile Titel | Inhalt | „Ändern" (`WizardReview`). „Ändern" führt zum Schritt der Antwort,
  „Weiter" von dort zurück zu „Prüfen". Was mit weniger Schritten auskommt, ist ein Dialog (5.6).
- **Navigation.** Der Assistent erscheint in der Navigation des Bereichs, in dem das Objekt danach
  liegt: der Space-Assistent neben der Seitenleiste des Space (5.13), die Assistenten der
  Arbeitsmittel im Rahmen des Katalogs, nie neben einer fremden Seitenleiste.
- **Nach dem Anlegen** öffnet sich die Detailseite des neuen Objekts, und ein Popup (5.9) nennt
  es beim Namen, etwa: „Bauamt" wurde angelegt.

Der Messlauf des UI-Labs prüft, dass kein Assistent „Weiter" oder „Anlegen" sperrt (Prüfliste,
Zählbudget `disabledSubmits`).

### 5.16 Einstellungen: Speichern, Schalter, Verbindungstest

Eine Einstellungsseite, ein Reiter oder ein Abschnitt mit eigenem Speichern ist entweder ein
Formular oder eine Wertzeile. Beides kommt aus `frontend/src/shared/ui/settings/`; kein Thema baut
die Fußzeile eines Einstellungsformulars selbst.

- **Mehrere Felder sind ein Formular mit genau einem „Speichern"** (`SettingsForm`): primär, unten
  links, immer aktiv. Die Beschriftung ist nur „Speichern", nie „Regeln speichern" oder „Zugang
  speichern". Fehlt oder stimmt eine Eingabe nicht, steht der Fehler am Feld, und der Fokus geht
  hinein. Ohne Änderung speichert „Speichern" nichts und sagt das im Popup.
- **„Verwerfen" steht still daneben, nur solange etwas geändert ist**, und stellt den gespeicherten
  Stand wieder her. Wer die Seite mit Änderungen über einen Link verlässt, wird gefragt:
  „Änderungen verwerfen?" (Ton `neutral`, Handlung „Verwerfen"); beim Schließen oder Neuladen des
  Tabs fragt der Browser. Die Zurück-Taste des Browsers fängt die Nachfrage nicht ab: Abfangen
  ließe sie sich nur mit `useBlocker`, und der setzt einen Daten-Router voraus, den die
  Anwendung nicht nutzt (`BrowserRouter`). Wer zurückgeht, verliert die Eingaben ohne Frage.
- **Ein einzelner Wert ist eine Wertzeile mit „Ändern"** (`SettingValueRow`, 5.12): Titel, Wert,
  rechts „Ändern". „Ändern" öffnet das Feld unter dem Wert mit „Speichern" (primär, kompakt) und
  „Abbrechen" (still). Neben einem Feld steht kein Speichern-Knopf. Der Weg zurück zur
  Werkseinstellung steht in der geschlossenen Zeile unter dem Wert.
- **Ein Schalter wirkt immer sofort** und meldet das per Popup (5.9). Ist die Wirkung folgenreich,
  fragt er vorher (Ton `caution`, 5.10). Was erst mit „Speichern" oder „Anlegen" gilt, ist ein
  Auswahlkästchen; in einem `SettingsForm` steht deshalb nie ein Schalter. Ausgenommen ist der
  Schalter als Filter über einer Liste (5.3).
- **Rückmeldung nach dem Speichern ist das Popup**, kein Erfolgshinweis in der Seite. Fehler stehen
  am Feld; ein Fehler ohne Feld (Server nicht erreichbar) steht als Hinweis unter der Fußzeile, bis
  der nächste Versuch gelingt.
- **„Verbindung testen"** (`ConnectionTestButton`) ist sekundär und immer aktiv: auf Seiten neben
  „Speichern", in Dialogen links in der Fußzeile. Der Test nimmt die Eingaben, wie sie stehen,
  gespeichert oder nicht; fehlt ihm eine Angabe, steht das am Feld. Das Ergebnis steht inline
  unter der Fußzeile, in Dialogen im Inhalt, nie im Popup. Im Assistenten gilt P33 der
  [Prüfliste](./ui-pruefliste.md).
- **Reihenfolge der Fußzeile:** „Speichern", dann höchstens eine Nebenhandlung, dann „Verwerfen".
  „Verwerfen" steht zuletzt, damit sein Erscheinen nichts verschiebt.

Geprüft in `frontend/src/shared/ui/settings/*.test.ts(x)`: `settingsSource.test.ts` lässt keine
Beschriftung „… speichern" außer „Speichern", keinen an Eingaben gebundenen gesperrten
Speichern-Knopf, keinen `Switch` in einem `SettingsForm` und „Verbindung testen" nur aus dem
Baustein zu. Das Zählbudget `disabledSubmits` = 0 der Prüfliste gilt damit auch für
Einstellungsseiten.

### 5.17 Einrichten und Verwalten

Der Installationsassistent fragt ab, was die Verwaltung danach pflegt: Chat-Modell, Einbettung,
Reranking, Spracheingabe, Texterkennung, Virenprüfung, E-Mail und Branding. Beide zeigen dafür
dasselbe Formular.

1. **Ein Feldblock je Einstellung.** Was Assistent und Verwaltung beide abfragen, kommt aus einem
   Feldblock unter `frontend/src/shared/ui/setup/` (`SmtpFields`, `MalwareScanFields`,
   `BrandingFields`, `ModelEndpointFields` mit `ModelParameterFields`, `TranscriptionFields`,
   `TextRecognitionFields`): dieselben Felder in derselben Reihenfolge, mit denselben
   Beschriftungen, Hilfetexten und Bedienelementen. Der Rahmen unterscheidet sich (Schritt oder
   Einstellungsseite), der Inhalt nicht. Kein Schritt und keine dieser Einstellungsseiten baut
   ein Feld daneben aus `TextField`; ein Feld, das es nur auf einer Seite gibt, nimmt `SetupField`
   oder `FormField`.
2. **Unterschiede nur durch Weglassen.** Der Assistent darf ein Feld weglassen, wenn sein Text
   sagt, wo es später steht („später unter Modelle", „… lädt die Systemverwaltung später unter
   „Administration → Allgemein & Branding" hoch"). Verschiedene Bedienelemente für denselben Wert
   gibt es nicht. Was nur eine Seite kennt, steht außerhalb des Blocks: im Assistenten
   „Testnachricht an" (vor dem Abschluss gibt es kein Konto, an das die Verwaltung testen
   könnte), in der Verwaltung das Auswahlkästchen, das eine Funktion einschaltet, und ihr Zustand.
3. **Ein Name je Einstellung.** Der Schritt heißt wie der Reiter oder der Eintrag der Verwaltung:
   Identitätsanbieter, Chat-Modell, Einbettung, Reranking, Spracheingabe, Texterkennung,
   Virenprüfung, E-Mail, Branding (`SETUP_NAMES` in `setupNames.ts`, Begriffe in Abschnitt 6).
4. **Geheimnisse** stehen im `SecretField` (5.2).
5. **Schaltflächen sind immer aktiv.** „Prüfen und weiter", „Installation abschließen" und
   „Modelle abrufen" sind nie gesperrt. Fehlt eine Eingabe, steht der Grund am Feld, und der Fokus
   geht hinein. Hält ein Schritt den Abschluss auf, nennt ein Hinweis über der Übersicht die
   Schritte als Links. Jede Zeile der Abschlussübersicht ist ein Link zu ihrem Schritt.
6. **Fußzeile eines Schritts.** Rechts „Zurück" (sekundär), bei optionalen Schritten
   „Überspringen" (still) und die Primärschaltfläche „Prüfen und weiter". Einen Schalter gibt es
   in einem Schritt nicht: Was mit der Schaltfläche wirksam wird, ist ein Auswahlkästchen.
7. **Schrittliste.** Eine Schrittliste mit mehr als fünf Schritten steht ab 900 px Breite links
   als Liste. Darunter zeigt sie nur Position und Namen („Schritt 2 von 12 · Erstes Konto") und
   klappt auf Antippen auf; die Wahl eines Schritts klappt sie wieder zu.
8. **Einleitung.** Höchstens zwei Sätze: was hier eingestellt wird und was passiert, wenn man den
   Schritt überspringt. Alles Weitere steht im Handbuch hinter dem „?" neben der Dachzeile.

`setupRules.test.ts` prüft die Regeln 1, 3 und 4 am Quelltext, `fieldBlocks.test.tsx` jeden
Feldblock einmal.

---

## 6 · Sprache und Begriffe

UI-Sprache ist Deutsch, Anrede „Sie", `aria-label` deutsch.

**Eigener Begriff oder Herstellerbegriff.** Für die Wahl eines Begriffs gilt:

- **Eigene Konzepte tragen überall denselben eigenen Begriff** — bei jeder Quellart, in jedem
  Assistenten und jeder Einstellung: Verbindung, Umfang, Zeitplan, Zugang, „Gesetzt · Ersetzen".
- **Werte, die man aus einem Herstellerportal abschreibt oder dort wiederfinden muss, tragen den
  Begriff des Herstellers** in dessen offiziellem Deutsch: API-Token, App-Passwort, Access Key,
  Secret Key, Endpoint, Space, Dokumentbibliothek, Geteilte Ablage. Wer den Wert sucht, findet ihn
  unter genau diesem Wort.
- **Keine Doppel-Labels** in Klammern („Token (Kennwort)") und kein künstlich allgemeines
  „Kennwort" für ein Token.

**Datum und Zeit.** Ein Datum steht als „TT.MM.JJJJ“, ein Zeitpunkt als „TT.MM.JJJJ, HH:MM“,
beide mit führender Null und in der Zeitzone des Browsers; Sekunden nur in Protokollen (Revision,
Verbindungsprotokoll). Relative Angaben („vor 3 Tagen“) nur, wo die Dauer die Aussage ist, der
genaue Zeitpunkt dann im Tooltip. Fehlt ein Wert, steht „–“; für kein Ablaufdatum steht
„unbefristet“. Alle Formen kommen aus `frontend/src/shared/utils/formatDate.ts` (dort auch
`formatNumber` für Zahlen); ESLint weist `toLocaleString`, `toLocaleDateString`,
`toLocaleTimeString` und `Intl.DateTimeFormat` an jeder anderen Stelle ab.

**Erklärtexte knapp.** Die Beschreibung unter einem Seiten- oder Abschnittstitel sagt in einem Satz,
wofür die Seite da ist, höchstens zwei Zeilen bei 1280 px. Ein Hilfetext am Feld hat eine Zeile
und sagt nur, was einen wahrscheinlichen Fehler verhindert oder wo man einen Wert findet
([UI-Prüfliste](./ui-pruefliste.md), P13). Hintergrund, Ausnahmen und Folgen stehen im
[Produkthandbuch](../handbuch/README.md), nicht in der Oberfläche.

Verbindliche Begriffe:

| Begriff                   | Bedeutung / Regel                                                                            |
| ------------------------- | -------------------------------------------------------------------------------------------- |
| **Space**                 | Arbeitsraum mit Datenquellen, Chats, Mitgliedern. Bleibt unübersetzt.                        |
| **Chat**                  | in sich geschlossene Unterhaltung in einem Space; benennbar                                  |
| **Wissensbibliothek**     | benannter Wissensbestand; kurz „Bibliothek", im Fließtext auch „Bestand"                     |
| **Datenquellen**          | die einem Space zugeordneten Bibliotheken                                                    |
| **Katalog**               | der eine Einstieg für alle Assets (Wissen, Prompts, später Skills und Agenten); zeigt nur Lesbares, nur als Kacheln |
| **Zuordnung / zuordnen**  | ein Asset einem Space bereitstellen; die harte Grenze dessen, was der Space im Chat nutzt. Nicht „assoziieren" in Nutzertexten |
| **Favorit**               | persönliche Markierung an einem Asset, nur für die Person selbst sichtbar                    |
| **@Space-Wissen**         | der vorbelegte Chip am Eingabefeld: das dem Space zugeordnete, für die Person lesbare Wissen |
| **Sichtbarkeit**          | öffentlich (an alle Konten freigegeben) · geschlossen; Beschriftung in der Oberfläche siehe 5.5 |
| **Herkunft**              | woher eine Bibliothek ihre Dokumente bezieht (Upload, Dateisystem, Webverzeichnis, RSS-Feed, Confluence, S3-Objektspeicher) |
| **Verbindung**            | die Anbindung einer Bibliothek an ihre Quelle: Adresse und Anmeldung, selbst eingetragen oder über einen Zugang; bei jeder Quellart derselbe Begriff |
| **Zugang**                | eine von der Systemverwaltung angelegte und freigegebene, benannte Anbindung an ein Quellsystem (etwa „Microsoft 365 Rheinfurt"), die man beim Anlegen einer Bibliothek nur noch auswählt ([Glossar](../handbuch/referenz/glossar.md)) |
| **Umfang**                | was eine Bibliothek aus ihrer Quelle aufnimmt (Sites, Spaces, Buckets, Ordner; Auswahl nach 5.11) |
| **Zeitplan**              | wann eine Bibliothek ihre Quelle erneut liest                                                |
| **Gesetzt · Ersetzen**    | Anzeige eines hinterlegten Geheimnisses: „Gesetzt" statt des Werts, daneben die Aktion „Ersetzen"; nie zurückgespiegelt |
| **Identitätsanbieter**    | der Dienst, über den sich Konten anmelden (OIDC); Schritt und Eintrag der Verwaltung heißen so. Nicht „Anmeldeverfahren", nicht „OIDC-Anbieter" |
| **Einbettung**            | Name von Schritt und Reiter für das Modell, das Inhalte und Fragen in Vektoren umsetzt. Nicht „Embedding-Modell" als Name der Einstellung |
| **Reranking**             | Name von Schritt und Reiter für das Neuordnen der Suchkandidaten. Nicht „Rerank-Modell" als Name der Einstellung |
| **Spracheingabe**         | Name von Schritt und Reiter für Diktat und Live-Transkript. Nicht „Transkriptionsmodell" als Name der Einstellung |
| **Texterkennung**         | Name von Schritt und Reiter für das Lesen gescannter PDFs (OCR)                              |
| **API-Schlüssel**         | das Geheimnis, mit dem sich opaa an einem Modell-Endpunkt ausweist. Nicht „Zugangsschlüssel" |
| **Testnachricht**         | die E-Mail, die den Versand prüft. Nicht „Testmail"                                          |
| **Geltungsbereich**       | ein Eintrag im Umfang einer S3-Bibliothek: ein Bucket mit optionalem Präfix; eine Bibliothek hat einen bis fünfzig, die sich nicht überschneiden |
| **Endpoint**              | Herstellerbegriff: die Adresse eines S3-Objektspeichers (`https://host[:port]`, ohne Pfad) |
| **Rolle**                 | Leser · Bearbeiter · Verwalter · Eigentümer                                                  |
| **Fundstellen**           | die Stellen in Dokumenten, auf die sich eine Antwort stützt                                  |
| **Belege / Belegfenster** | alle Fundstellen einer Antwort in der seitlichen Leiste                                      |
| **Systemverwaltung**      | Admin-Bereich und -Rolle                                                                     |
| **Anmeldung / Kennung**   | nie „Login"/„Username" in Nutzertexten                                                       |
| **Kontozustand**          | Eingeladen · Aktiv · Gesperrt · Abgelaufen — als Punkt **und** Wort, nie als farbiger Chip; die Sperre nennt ihren Grund in Klammern (Verwalter · Fehlversuche · Inaktivität) |
| **Anlagegrund**           | der dienstliche Anlass eines lokalen Kontos; Pflichtangabe, für die betroffene Person einsehbar |
| **Aktivität**             | nie · länger als 90 Tage nicht · aktiv — nur diese Klassen, nie ein Zeitstempel und nie ein Sortierkriterium |
| **opaa**                  | der Produktname, immer klein, auch am Satzanfang (holpert es, den Satz umstellen). Nie „OPAA" oder „Opaa"; technische Bezeichner wie `OPAA_*`, `io.opaa` und Metriknamen bleiben |
| Claim                     | „opaa weiß, was war, und hilft bei dem, was kommt." (Standard aus dem Markenkonzept)                           |

**Verben für Handlungen.** Für diese Handlungen gelten in Schaltflächen und Bestätigungen (5.10)
genau diese Verben; Ändern, Festlegen, Zurücksetzen, Übertragen und Ähnliches bleiben daneben
erlaubt:

| Verb | Wann |
| --- | --- |
| Löschen | das Objekt gibt es danach nicht mehr |
| Entfernen | das Objekt bleibt, es verschwindet aus einer Liste oder Zuordnung |
| Widerrufen | ein Token, eine Einladung oder eine Freigabe endet |
| Trennen | die Verbindung zu einem fremden System endet |
| Ausschalten · Einschalten | eine Funktion |
| Sperren · Entsperren | ein Konto, ein Zugang, eine Quellart |
| Verwerfen | ungespeicherte Eingaben |

„Abschalten“, „Lösen“ (außer als Gegenstück zu „Anheften“), „Entziehen“ und „Beenden“ entfallen.

Nicht verwendet werden: „Workspace", „Library", „Datei-Upload" (stattdessen „Upload"),
„User", englische Mischformen in Nutzertexten. Technische Enum-Werte und API-Felder bleiben
englisch (Projektsprache, siehe AGENTS.md).

---

## 7 · Branding-Überschreibbarkeit

Von Anfang an gilt: **Produktname, Claim, Logo und Akzentfarbe sind
Konfiguration**, nicht Code (Issues #582/#583). Daraus folgt für jede Komponente:

- Name, Claim und Logo werden nie hart eingebettet, sondern aus der Branding-Quelle bezogen
  (mit opaa-Standard als Fallback).
- Akzentfarbe nur über die Rollen `accent`/`accent-surface`; die Fläche gefüllter Aktionen wird
  aus der konfigurierten Farbe abgeleitet (#634): unverändert, wenn Weiß darauf 4,5:1 erreicht,
  sonst in −8-%-Schritten abgedunkelt (höchstens sechs Schritte). Hover (−8 %), Aktiv (−16 %)
  und Fokusring (deckend in der abgeleiteten Textfarbe, 4.4) werden berechnet, nicht aus
  Blau-800/900 fest verdrahtet.
- Die Kontrastprüfung der konfigurierten Farbe warnt, blockiert aber nicht (#583); sie prüft
  die Beschriftung gegen die tatsächlich abgeleitete Fläche.

### 7.1 Das opaa-Standardlogo

Das Logo ist die **Wortmarke „opaa“** aus den Originaldateien des Marketings (Style Guide der
VISION). Das erste a und der Balken darunter stehen in Hellblau, der Rest in der Textfarbe der
Fläche. Das Logo wird nicht nachgebaut: Alle Dateien entstehen aus den Originalen. Es ist der
Fallback, solange ein Betreiber kein eigenes Logo konfiguriert.

| Bestandteil        | Farbe                                                       |
| ------------------ | ----------------------------------------------------------- |
| „op“ und letztes a | Dunkelblau auf hellen Flächen, Weiß auf dunklen             |
| erstes a, Balken   | Hellblau `#009DDB`, auf jeder Fläche                        |
| Zeichen (Icon)     | hellblaues a mit Balken auf dunkelblauer (bzw. weißer) Kachel |

- **Ohne Unterzeile:** Die Langform „open project ai assistant“ steht nicht im Logo der Software.
  Auf dunklen Flächen steht die Wortmarke ohne weißen Kasten.
- **In der globalen Leiste** steht die Wortmarke dekorativ und auf 44 px Breite verkleinert.
- **Zeichen** für Favicon, App- und Touch-Icon und `og:image`: das hellblaue a mit Balken auf einer
  dunkelblauen Kachel mit abgerundeten Ecken; die Fassung auf Weiß nur, wo eine helle Fläche
  verlangt ist. Die Raster-PNGs sind vollflächig ohne Rundung, weil Betriebssysteme Icons selbst
  maskieren. Das Zeichen ersetzt nie das Logo, wo Platz für die Wortmarke ist.
- **In der App** zeigt `BrandMark` mit dem Standardnamen „opaa“ die Wortmarke statt Name und Marke
  und gibt den Namen als zugänglichen Namen mit. Trägt die Installation einen eigenen Namen, aber
  kein Logo, steht das Zeichen ohne Kachel neben dem Namen. Ein konfiguriertes Logo ersetzt beides.
- Schutzraum mindestens so hoch wie das hellblaue a. Nicht verzerren, nicht drehen, nicht umfärben,
  keine Schatten oder Verläufe. Hellblau ist hier Bildmarke, keine Textfarbe; die Kontrastregel für
  Text (2.4) gilt für Logos nicht.

Das Zeichen ist im Style Guide noch als Vorschlag markiert; seine Reinzeichnung ersetzt später nur
die Dateien.

Die Originale liegen in [`logo/original/`](./logo/original/) (`wortmarke.svg`,
`wortmarke-auf-blau.svg`, `zeichen-dunkel.svg`, `zeichen-hell.svg`). Daraus erzeugt
`logo/original/build_logo.py` die Dateien in [`logo/`](./logo/) (`opaa-wortmarke.svg` mit
`-hell`-Fassung, `opaa-icon.svg`, `opaa-icon-weiss.svg`, Icon-Raster in 32, 180, 192 und 512 px),
die Kopien für App, Handbuch und Homepage und die Pfade, die `BrandMark` zeichnet. Kommt eine neue
Reinzeichnung, werden nur die Originale getauscht und das Skript erneut ausgeführt.

---

## 8 · Geltung und Pflege

- Diese Guidelines sind Prüfmaßstab für jedes Frontend-Review; das PR-Template verweist auf die
  [Barrierefreiheits-Prüfliste](./accessibility.md).
- Änderungen an den Guidelines laufen als eigener PR mit Begründung; Wertänderungen werden mit
  der Token-Ebene (#581) synchron gehalten — die Token-Datei setzt um, dieses Dokument
  entscheidet.
