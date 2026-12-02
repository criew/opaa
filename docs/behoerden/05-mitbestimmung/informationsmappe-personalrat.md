---
stand: 2026-12-02
gilt-fuer: main
erzeugung: redaktionell
rechtsstand: 2026-10-24
pruefvermerk: nicht rechtlich geprüft
naechste-durchsicht: 2027-04-23
---

# Informationsmappe für den Personalrat

> Nicht rechtlich geprüft. Kann als Vorlage dienen; die Verantwortung bleibt bei der Behörde.

**Gilt für:** Behörden mit Personalrat, als Grundlage für die Beratung der
[Dienstvereinbarung](dienstvereinbarung.md).

Die Mappe erklärt dem Personalrat in Alltagssprache, was opaa über Beschäftigte speichert, wer es
sieht und was sich damit auswerten lässt und was nicht. Die Dienststelle stellt sie zusammen und
übergibt sie mit den Faktenblättern der eingesetzten Version, bevor über die Dienstvereinbarung
verhandelt wird.

## Was opaa liefert

- Die Faktenblätter der eingesetzten Version im Update-Paket am GitHub-Release; jede Frage unten
  verweist auf das passende Blatt.
- Die [Auskunft über die Datenerhebung](../../handbuch/betrieb/nachvollziehbarkeit.md#auskunft-über-die-datenerhebung-einer-installation)
  der eigenen Installation mit dem Auszug für die Personalvertretung.
- Das [Glossar](../../handbuch/referenz/glossar.md) im Handbuch.

## Aufgaben der Behörde

1. **Faktenblätter der eingesetzten Version beilegen** und die Version auf der Mappe vermerken.
2. **Kurzüberblick und eckige Klammern ausfüllen.**
3. **Testinstanz bereitstellen**, siehe Abschnitt 7.
4. **Bei jedem Update** prüfen, ob sich ein Abschnitt ändert; das Delta im Update-Paket nennt die
   Änderungen.

## 1. Kurzüberblick dieser Installation

| Frage | Antwort |
|---|---|
| Eingesetzte Version, Linie, Supportende | [X.Y.Z, Linie X.Y, bis TT.MM.JJJJ] |
| Wo läuft das Sprachmodell? | [im eigenen Haus / bei Anbieter …] |
| Wo läuft das Einbettungsmodell? | [im eigenen Haus / bei Anbieter …] |
| Angebundene Quellen | [ … ] |
| Abgeschaltete Funktionen | [ … ] |
| Wer ist Systemverwaltung, Revision, Datenbankbetrieb? | [ … ] |
| Sperre lokaler Konten nach Inaktivität | [Frist] |
| Testinstanz | [Adresse, Ansprechperson] |

## 2. Was wer über mich sieht

Jede Person sieht ihre eigenen Daten. Was andere sehen, hängt an ihrer Rolle in opaa. Die vollständige
Antwort steht in der Matrix der {{faktenblatt:rollensicht#matrix}}; die Tabelle hilft beim Durchgehen.

| Wer | Worauf achten | Nachschlagen |
|---|---|---|
| Kolleginnen und Kollegen | wer Chats, Bibliotheken und Mitgliedschaften sieht | {{faktenblatt:rollensicht#user}}, Sichtbarkeit in {{faktenblatt:datenkatalog#chats}} |
| Verwaltung einer Bibliothek, Gruppe oder eines Space | Mitglieder und Rechte am eigenen Objekt | {{faktenblatt:rollensicht#faehigkeiten}}, [Wer welche Gruppe sieht](../../handbuch/administration/gruppen.md#wer-eine-gruppe-sieht) |
| Systemverwaltung | verwaltet Konten und Rechte; sieht, welche lokalen Konten länger nicht genutzt wurden; liest fremde Inhalte nur, wenn sie sich selbst ein Recht gibt, das für alle nachlesbar gespeichert wird; kann mit „Sicht als“ befristet und begründet prüfen, was eine Person sehen würde; liest für die Fehlersuche das Schritt- und Sandboxprotokoll eines einzelnen Agentenlaufs nur mit dessen Laufkennung und Begründung, ohne Konto und Inhalte, ohne Liste oder Suche nach Personen, jeder Abruf im Protokoll | {{faktenblatt:rollensicht#system-admin}}, {{faktenblatt:datenkatalog#agent-run-logs}}, [Systemrollen und Vollmachten](../../handbuch/administration/systemrollen.md) |
| Revision | liest Revisions- und Verbindungsprotokoll ohne Namen und ohne Kennungen von Personen, sieht dort nur, dass eine Person gehandelt hat, und kann darin nicht nach Personen suchen. Ausnahmen: Die Stichtagsauskunft zu einem Objekt nennt, wer es zu einem Zeitpunkt lesen durfte, mit Namen; das Diagnoseprotokoll nennt bei „Sicht als“ die handelnde Systemverwaltung mit ihrem Pseudonym, weil es gerade deren Handeln kontrolliert; die offenen Anträge auf die Rolle Revision nennen Name und Adresse des Kontos und die beantragende Person, weil die Revision die Person vor der Bestätigung prüft | {{faktenblatt:rollensicht#auditor}}, [Pseudonymisierung im Protokoll](../../handbuch/betrieb/nachvollziehbarkeit.md#pseudonymisierung-im-protokoll) |
| Vorgesetzte | haben als Vorgesetzte keine eigene Rolle; sie sehen, was ihnen eine Rolle in opaa (etwa Systemverwaltung) oder eine Mitgliedschaft gibt, wie alle anderen auch | {{faktenblatt:rollensicht#systemrollen}} |
| Betrieb von Datenbank, Sicherungen und Logs | technisch alles; das Produkt kann es nicht verhindern | Dienstvereinbarung, Nummer 7 |
| Ich selbst | meine Daten über die Selbstauskunft, im Umfang der Kategorien, die die eingesetzte Version ausgibt; die Übersicht der Auskunft nennt die fehlenden | {{faktenblatt:datenkatalog#self-disclosure}} |

Systemverwaltung und Revision sind getrennt, auch bei der Vergabe: Weder die Systemverwaltung noch
ein Identitätsanbieter kann die Rolle Revision allein vergeben; wirksam wird sie erst, wenn eine
Person der Revision bestätigt. Die erste Person der Revision bestimmt der Betrieb über eine
hinterlegte Adresse, und ihren Zugangslink erhält der Betrieb, nicht die Systemverwaltung. Die
Zugangsdaten eines Revisionskontos laufen nie über die Systemverwaltung, auch nicht über die von ihr
eingestellten E-Mail-Wege: Den Link für das Passwort übergibt die bestätigende Person der Revision
selbst. Jede Vergabe und jeder Entzug der Rolle, und jede Änderung von E-Mail-Einstellungen und
Mailvorlagen durch die Systemverwaltung, erfahren alle Personen der Revision. Antrag und Entscheidung
stehen im Protokoll ({{faktenblatt:protokollereignisse#auditor-role-requested}},
{{faktenblatt:protokollereignisse#auditor-role-granted}}); offene Anträge stehen in
{{faktenblatt:datenkatalog#auditor-role-requests}}. So kann niemand aus der Systemverwaltung mit
eigenen Revisionskonten das Protokoll lesen oder eine Klärung allein freigeben. Nicht verhindern
kann das Produkt, dass dieselbe Person Systemverwaltung und Betrieb ausübt; das regelt die
Dienstvereinbarung. Ebenfalls nicht technisch verhindern kann es, dass die Systemverwaltung die
Signaturschlüssel eines externen Identitätsanbieters (die JWK-Set-URI; bei einem Anbieter ohne
Konten auch den Issuer) auf einen eigenen Server umstellt und sich so als
ein bestehendes Revisionskonto dieses Anbieters anmeldet. Eine solche Änderung erfahren aber alle
Personen der Revision sofort, und sie steht im Protokoll; Revisionskonten, die sich lokal bei opaa
anmelden, sind davon nicht betroffen.

## 3. Beispiele möglicher und ausgeschlossener Auswertungen

**Möglich, mit Zweck:**

- Die Revision prüft, wer im März Rechte an der Bibliothek „Haushalt“ geändert hat; sie fragt nach
  Objekt und Zeitraum und sieht, dass Personen gehandelt haben, aber nicht welche.
- Nach einem Sicherheitsvorfall klärt die Revision, was ein bestimmtes Konto an einem Tag verwaltet
  hat: nur als anlassbezogene Klärung für einen zurückliegenden, begrenzten Zeitraum
  ({{faktenblatt:voreinstellungen#opaa-audit-incident-scope-max-days}}), mit Freigabe durch eine
  zweite Person. Antrag und Freigabe stehen selbst im Protokoll
  ({{faktenblatt:protokollereignisse#incident-scope-requested}},
  {{faktenblatt:protokollereignisse#incident-scope-approved}}).
- Die Systemverwaltung findet lokale Konten, mit denen sich lange niemand angemeldet hat, um sie zu
  sperren oder zu löschen; nach einer Frist sperrt opaa sie selbst
  ({{faktenblatt:voreinstellungen#local-auth-settings-inactive-days}}).
- Der Personalrat erhält jährlich die Zahl der anlassbezogenen Klärungen nach Zweck und die Zahl
  der angehaltenen Chat-Löschungen gesperrter Konten, diese ebenfalls nach Zweck mit Anträgen,
  Freigaben, Verlängerungen, Ablehnungen und Abläufen, ohne Namen.
- Die Systemverwaltung hält die Löschung der Chats eines gesperrten Kontos nur befristet an, mit
  Zweck aus fester Liste, Begründung und Freigabe durch eine zweite Person; ein disziplinarischer
  Zweck ist nicht wählbar
  ({{faktenblatt:datenkatalog#chat-cleanup-holds}},
  {{faktenblatt:voreinstellungen#opaa-chat-locked-account-cleanup-hold-max-days}}). Antrag,
  Freigabe, Verlängerung, Ablehnung, Ablauf und Aufheben stehen im Protokoll
  ({{faktenblatt:protokollereignisse#locked-account-chat-cleanup-hold-requested}},
  {{faktenblatt:protokollereignisse#locked-account-chat-cleanup-held}}).

Was technisch möglich ist, steht je Datum im {{faktenblatt:datenkatalog}}, Spalte „Auswertungen“.
Erlaubt ist nur, was die Dienstvereinbarung vereinbart.

**Ausgeschlossen:**

- Wer stellt die meisten Fragen? Fragen werden als Chat der Person gespeichert, nicht im Protokoll;
  eine Auswertung nach Person gibt es dafür nicht.
- Rangliste der aktivsten Beschäftigten: gibt es nicht, auch nicht als Spielelement.
- Was eine Person über Monate verwaltet hat, aus vielen Abfragen der Revision zusammensetzen: Keine
  Antwort aus Revisions- oder Verbindungsprotokoll nennt eine Person, auch nicht mit einer Kennung,
  an der sich Antworten verbinden ließen. Eine anlassbezogene Klärung blickt nur zurück, ist je
  Klärung begrenzt und beobachtet niemanden fortlaufend; mehrere Klärungen nacheinander brauchen je
  eigene Freigabe, eine Obergrenze für die Summe setzt nur die Dienstvereinbarung. Nicht davon
  erfasst sind die Stichtagsauskunft (wer ein Objekt lesen durfte, mit Namen) und das
  Diagnoseprotokoll (welche Systemverwaltung „Sicht als“ genutzt hat).
- Wann jemand zuletzt angemeldet war, zeigt die Kontenliste nicht als Datum.
- Wer hat eine Selbstauskunft abgerufen? Nur Nachweis und Missbrauchserkennung, keine Auswertung.
- Auswertungen direkt in der Datenbank: technisch möglich, durch die Dienstvereinbarung verboten.

## 4. Was zum Modellanbieter geht

Für jede Antwort schickt opaa die Frage mit dem bisherigen Gesprächsverlauf, den gefundenen
Textstellen samt Titeln und dem System-Prompt an das Sprachmodell; für Chattitel und Notizen auch
Chatinhalte. Die Frage geht außerdem als Suchanfrage an das Einbettungsmodell. Wer Namen oder
Personendaten in den Chat schreibt, schickt sie mit. Vollständig steht das je Modell in
{{faktenblatt:datenfluesse#chat-model}}, {{faktenblatt:datenfluesse#embedding-model}} und den
übrigen Einträgen der {{faktenblatt:datenfluesse}}.

**Texterkennung gescannter Dokumente.** Hat ein PDF keine Textebene, kann opaa es beim Indizieren
von einem Texterkennungsdienst lesen lassen und damit durchsuchbar machen. Das ist ab Werk zweifach
ausgeschaltet ({{faktenblatt:voreinstellungen#opaa-ocr-enabled}}). Der Dienst bekommt ganze Seiten
mit allem, was darauf steht ({{faktenblatt:datenfluesse#text-recognition-model}}). Nach dem Einschalten werden
auch bereits vorhandene gescannte Dokumente nachträglich erkannt und damit durchsuchbar. Die
Erkennung holt nur nach, was im Dokument steht: Das Original bleibt maßgeblich und abrufbar, der erkannte Text
dient der Suche ({{faktenblatt:voreinstellungen#ki-funktion-text-recognition}}). Sie bewertet weder
Personen noch Leistung und zählt nichts je Person. Läuft der Dienst außerhalb des Hauses, stimmen
Behörde, Personalrat und DSB das vorher ab.

## 5. Wie lange bleibt was gespeichert

- Chats bleiben, bis die Person sie löscht, sofern der Space keine automatische Bereinigung hat.
- Protokoll, Rechtehistorie und anlassbezogene Klärungen werden nach Fristen gelöscht, die die
  Installation in Grenzen einstellen kann. Ausnahme: Ist der Personenbezug eines Kontos entfernt,
  bleiben die noch offenen Zeiträume seiner Rechtehistorie ohne Frist an dem namenlosen Konto stehen.
- Sicherungen enthalten gelöschte Daten, bis sie selbst ablaufen.

Alle Fristen mit Voreinstellung stehen in {{faktenblatt:fristen}}; was die Installation abweichend
eingestellt hat, in der Auskunft über die Datenerhebung.

## 6. Was das Abschalten bewirkt

- Manche Funktionen lassen sich für die ganze Installation abschalten, etwa die Spracheingabe. Eine
  abgeschaltete Funktion verschwindet aus Oberfläche und Schnittstelle; ihre Daten bleiben
  unverändert liegen und werden nur nicht mehr beachtet. Wird sie wieder eingeschaltet, ist der
  frühere Stand wieder da ([Funktionen abschalten](../../handbuch/referenz/konfiguration.md#funktionen-abschalten)).
- Was schaltbar ist und wie es voreingestellt ist, steht in {{faktenblatt:voreinstellungen}}.
- Die Selbstauskunft hat statt eines Schalters eine Notabschaltung
  ({{faktenblatt:voreinstellungen#self-disclosure-settings-enabled}}); jede Änderung steht im
  Protokoll.

## 7. Testinstanz

Der Personalrat kann opaa in einer Testinstanz der eingesetzten Version selbst ausprobieren, mit
Testkonten je Rolle und ohne echte Daten. So lässt sich etwa prüfen, was die Revision im Protokoll
sieht. Vor dem Wechsel auf eine neue Linie läuft dort deren Release-Kandidat.

## 8. Das Stufenmodell in Alltagssprache

Jedes Update kommt mit einer Liste seiner Änderungen. Für jede schlägt opaa eine Stufe vor:

- **Bagatelle:** nur Kleinigkeiten ohne Bezug zu Personen; der Personalrat erfährt davon.
- **Anzeige:** Beschäftigte merken etwas, es wird aber nicht mehr über sie gespeichert oder gezeigt,
  etwa eine kürzere Frist. Der Personalrat kann widersprechen.
- **Zustimmung:** neue Daten, neue Einsicht, neue Auswertung, längere Frist oder neuer Weg nach
  außen. Das Update wartet auf die Zustimmung, oder die neue Funktion bleibt bis dahin aus.

Im Zweifel gilt Zustimmung. Sicherheitsupdates ohne neue Funktion werden sofort eingespielt, der
Personalrat erfährt es danach.

## 9. Agenten

Ein Agent beantwortet eine Frage in mehreren Schritten: Er sucht, liest nach und antwortet mit
Belegen, auf Wunsch auch als Word-Datei nach einer Vorlage. Ab Werk sind Agenten und Vorlagen
ausgeschaltet ({{faktenblatt:voreinstellungen#ki-funktion-agent-run}},
{{faktenblatt:voreinstellungen#document-template-settings-enabled}}); jedes Ein- und Ausschalten
steht im Protokoll ({{faktenblatt:protokollereignisse#agent-settings-changed}}).

- **Wer Agenten anlegt:** nur, wem die Systemverwaltung das Anlegerecht gibt; ab Werk niemand
  außer ihr ({{faktenblatt:rollensicht#create-agent}}, {{faktenblatt:rollensicht#create-template}}).
  Anlegen, Ändern und Löschen eines Agenten stehen im Protokoll, ohne seinen Auftrag
  ({{faktenblatt:protokollereignisse#agent-changed}}).
- **Mitgelieferter Agent „Recherche“:** Beim ersten Einschalten legt opaa ihn einmal je
  Organisation an ({{faktenblatt:voreinstellungen#prompt-agent-research}}). Ab dann ist er für
  alle Konten nutzbar und kann alle eingeschalteten Werkzeuge verwenden. Er gehört der Person
  aus der Systemverwaltung, die die Agenten eingeschaltet hat, und lässt sich wie jeder Agent
  ändern, einschränken oder löschen; ein gelöschter kommt nicht zurück.
- **Was ein Agent liest:** nie mehr als die Person, die ihn aufruft.
- **Entwurfscharakter:** Jede Antwort eines Agenten trägt „KI-generierter Entwurf, nicht geprüft“
  mit dem Fassungsstempel: Agent und Fassung, durchsuchbare Bibliotheken, Vorlagen und Modell. Den
  Stempel sieht nur die Person an ihrer Antwort und in ihrer Selbstauskunft. Eine Datei nach
  Vorlage zeigt in der Fußzeile die kurze Zeile mit dem Agenten und nimmt den vollständigen Stempel
  in ihren Dokumenteigenschaften beim Weitergeben mit; Dateien, die ein Agent mit eigenem Code
  erzeugt, tragen ihn nur an der Antwort, an der sie hängen
  ([Agentenergebnis prüfen](../../handbuch/benutzer/agentenergebnis-pruefen.md)).
- **Keine Nutzungserhebung je Person:** Die Nutzung je Person, je Space und je angelegtem Agenten
  wird nicht erhoben; die Betriebsmetriken zählen Agentenläufe nur installationsweit: Ergebnis,
  Laufdauer und nicht belegbare Quellenangaben, getrennt nach mitgeliefertem und angelegten
  Agenten, dazu Werkzeugaufrufe je Werkzeug, Abweisungen nach Grund sowie belegte und verfügbare
  Plätze für gleichzeitige Läufe im Zeitverlauf, nichts davon je Person
  ({{faktenblatt:datenkatalog#operational-metrics}}). Wer wann welchen Agenten aufgerufen hat,
  steht nur an der Antwort im Chat der Person, nicht im Protokoll. Einzige Ausnahme ist die Dauer
  eines Laufs: Solange er läuft, steht in der Datenbank, wer ihn gestartet hat, damit gleichzeitige
  Läufe je Person begrenzt sind und nur diese Person ihn stoppen kann. Mit dem Ende des Laufs,
  bricht eine Instanz ab, spätestens mit Ablauf der Reservierung, verschwindet der Eintrag; die
  Oberfläche zeigt ihn nie ({{faktenblatt:datenkatalog#agent-run-reservations}}).
- **Schritt- und Sandboxprotokoll:** für die Fehlersuche, ohne Konto, ohne Teilfrage, ohne
  Skript und ohne Inhalte, mit kurzer Frist; die Systemverwaltung liest es nur für einen Lauf mit
  Laufkennung und Begründung, jeder Abruf steht im Protokoll ({{faktenblatt:datenkatalog#agent-run-logs}}).
  Die Auskunft über die Datenerhebung führt beide Protokolle und den Fassungsstempel Feld für Feld
  mit Zweck, Frist und den Abfragewegen, die es gibt und nicht gibt.
- **Datenfluss:** Ein Agent schickt dem Sprachmodell wie der Chat Frage, Verlauf und Textstellen,
  dazu die Ergebnisse seiner Schritte ({{faktenblatt:datenfluesse#chat-model}}). Code eines Agenten
  läuft nur in einer abgeschotteten Sandbox: unter Kubernetes mit einem CNI, das NetworkPolicies
  durchsetzt, ohne Internetzugang, nur mit Verbindungen vom Sandbox-Dienst und von anderen
  Sandboxen getrennt; unter Docker Compose ohne Internetzugang, aber gleichzeitig laufende
  Sandboxen erreichen sich gegenseitig, auch die anderer Personen
  ({{faktenblatt:datenfluesse#code-sandbox}}).

- **Agentenverzeichnis:** Welche Agenten und Vorlagen es gibt und was sie tun, zeigt opaa selbst:
  je Agent Zweck, Anweisung, die Namen seiner Bibliotheken, Werkzeuge, Grenzen, Vorlagen,
  verantwortliche Stelle, Fassung und ob er gesperrt ist, ohne Inhalte der Bibliotheken, ohne
  Eigentümer und ohne Angaben zur Nutzung. Die Systemverwaltung gibt das Recht dazu einer Person
  oder Gruppe, etwa dem Personalrat; ab Werk hat es niemand außer ihr
  ({{faktenblatt:rollensicht#view-agent-directory}}). Das Verzeichnis lässt sich als Tabelle für
  die Anlage einer Dienstvereinbarung exportieren; jedes Ansehen und jeder Export steht im
  Protokoll ({{faktenblatt:protokollereignisse#agent-directory-accessed}},
  [Agentenverzeichnis einsehen](../../handbuch/administration/agentenverzeichnis.md)).

## 10. Glossar

| Begriff | Bedeutung |
|---|---|
| Faktenblatt | aus dem Programmcode erzeugte Übersicht einer Version, etwa über Daten, Rollen oder Fristen |
| Manifest | Beschreibung im Programmcode, aus der die Faktenblätter entstehen; Prüfungen halten sie mit dem Code gleich |
| Update-Paket | Unterlagen zu jedem Release: Faktenblätter, Delta, Betriebsfolgen |
| Delta | Liste der Änderungen gegenüber einer früheren Version, je Änderung mit Stufenvorschlag |
| Linie, LTS | Versionen einer Reihe, die Sicherheitsupdates ohne neue Funktionen bekommen sollen; LTS ist die Linie mit dem längsten Support |
| Release-Kandidat | Vorabfassung einer Version, an der die Beteiligung beginnen kann |
| Space | Arbeitsbereich mit Chats und den ihm zugeordneten Bibliotheken |
| System-Prompt | feste Anweisung von opaa an das Sprachmodell, die bei jeder Frage mitgeht |
| Standardmodell | das Sprachmodell, das opaa ohne andere Einstellung verwendet |
| Protokoll | Nachweis über Handlungen in opaa, etwa vergebene Rechte, geänderte Einstellungen oder den Abruf einer Selbstauskunft; nicht über Fragen und Antworten |
| Pseudonym | Kennung statt Name im Protokoll |
| Rechtehistorie | gespeicherter Verlauf, wer wann welches Recht hatte |
| Anlassbezogene Klärung | einziger Weg, das Protokoll nach einer Person zu durchsuchen; nur mit Freigabe durch eine zweite Person |
| Sicht als | Prüfung durch die Systemverwaltung, was eine bestimmte Person sehen würde; befristet, begründet, protokolliert |
| Selbstauskunft | Download der Daten zur eigenen Person, nur durch die Person selbst |
| Notabschaltung | Schalter der Systemverwaltung, mit dem die Selbstauskunft bei einer Störung vorübergehend abgeschaltet wird |
| Auskunft über die Datenerhebung | Abruf der Einstellungen einer Installation mit der Beschreibung des Protokolls (Auszug für die Personalvertretung) |
| Agent | Arbeitsmittel mit Auftrag, Wissen und Werkzeugen, das eine Frage in mehreren Schritten beantwortet; seine Antwort ist ein Entwurf |
| Fassungsstempel | Angabe an einer Agentenantwort, mit welchem Agenten in welcher Fassung, welchen Bibliotheken, Vorlagen und welchem Modell sie entstand |
| Schrittprotokoll | kurzlebiges technisches Protokoll eines Agentenlaufs für die Fehlersuche, ohne Konto und ohne Inhalte |
| Mindestgruppengröße | hat eine Gruppe weniger aktive Konten, nennt die Auswahl eines Empfängers ihre Größe nicht, und „Sicht als“ sowie die Diagnose mit Space-Kontext sind für sie gesperrt; an bestehenden Freigaben und für die Systemverwaltung bleiben Zahl und Mitglieder sichtbar |

## Gut zu wissen

- Die Mappe beschreibt die eingesetzte Version. Nach einem Update mit Änderungen der Stufe Anzeige
  oder Zustimmung gehört eine überarbeitete Fassung zum Update-Vermerk.
- Rückfragen zu einzelnen Einträgen der Faktenblätter beantwortet die Systemverwaltung.

## Zum Nachlesen

**Arbeitshilfen** für den Personalrat:

- [Dienstvereinbarung](dienstvereinbarung.md): Mustertext mit Stufenmodell.
- [Nachvollziehbarkeit](../../handbuch/betrieb/nachvollziehbarkeit.md) im Handbuch: wie die
  Faktenblätter entstehen und geprüft werden.
- [Update-Vermerk](../09-betrieb-update/update-vermerk.md): wie ein Update bewertet wird.

**Rechtsgrundlagen:**

| Worum es geht | Fundstelle |
|---|---|
| Unterrichtung des Personalrats mit den erforderlichen Unterlagen | § 66 Abs. 1 [BPersVG](https://www.gesetze-im-internet.de/bpersvg_2021/__66.html) |
| Mitbestimmung bei technischen Einrichtungen zur Überwachung | § 80 Abs. 1 Nr. 21 [BPersVG](https://www.gesetze-im-internet.de/bpersvg_2021/__80.html) |
| Personalvertretungsgesetz des Landes | [Personalvertretungsrecht der Länder](personalvertretungsrecht-der-laender.md) |
