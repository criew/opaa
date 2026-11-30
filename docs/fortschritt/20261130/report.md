# Zeitraumsbericht 31.10.–30.11.2026

> **Bericht zum Stichtag 30.11.2026.** Er beruht auf der Fortschreibung mit Datenstand 30.11.2026
> (`main@58cb94359`, Stand nach der Baseline-Zusammenfassung für `v0.1.0`; 237 geschlossene Issues
> und 244 gemergte PRs im Zeitraum — siehe [anker.md](./anker.md)). Er enthält nur das **Delta zum
> Stichtag 31.10.2026**; den konsolidierten Stand führt [gesamtstand.md](../gesamtstand.md). Jede
> Aussage ist über Issue- und PR-Nummer auf Code rückführbar. Wo Lieferung und Vorgang
> auseinanderfallen, steht die Begründung im [Baustein mit Befund](./bausteine.md). Der Commit, der
> diesen Berichtsstand einführt, trägt das Git-Tag `inventur-20261130`.

## Management Summary

Der November hat die **Restliste von Phase 1 abgearbeitet** und mit den Agenten den Einstieg in
Phase 2 gebaut. Antworten werden gestreamt und tragen einen Belegstand, gescannte PDFs werden per
Texterkennung erschlossen, und die Oberfläche ist nach einem Konsistenz-Epic mit 14 Paketen
einheitlich bedienbar. Dazu kamen Betriebsbeobachtung mit Dashboards, Dienstkonten für
Fachverfahren und die erste Stufe der DSGVO-Kontolöschung. Zum Monatsende ist der Code für das
erste stabile Release vorbereitet: Migrationen neu in Baselines gefaltet, Backend und Frontend
vereinfacht, Upgrade-Notiz für `v0.1.0` geschrieben. Im Zeitraum erschien kein neuer
Release-Kandidat. Mit 244 PRs war der Monat kleiner als der Oktober (725), dafür lagen die PRs dichter
an Produktfunktionen.

**Phase 1 der Produktvision („Souveräner Wissensassistent“) ist zu geschätzt rund 98 % umgesetzt
(Vormonat: rund 90 %).** Herleitung: Von der priorisierten Restliste des Vormonats sind Streaming,
Konfidenz (als Belegstand), die Regelung des Anhaltens der Chat-Löschung und die erste Stufe des
Löschrechts erledigt. Leichte Sprache und das Hardwareprofil für Reranking sind per Roadmap in
Phase 2 verschoben (PR#3531, #3913); die Roadmap führt Phase 1 als gebaut. Offen ist das stabile
Release `v0.1.0` selbst.

**Was nach diesem Zeitraum neu möglich ist:**

- **Antworten live mitlesen und einschätzen:** Antworten erscheinen Wort für Wort (#3490). Jede
  Antwort trägt einen deterministischen Belegstand in drei Stufen (#3491, PR#3530). Fehlanzeigen
  werden gegen den Suchbereich nachgeprüft, bevor das Modell „nichts gefunden“ sagt (#3888).
- **Gescannte Dokumente durchsuchen:** Texterkennung über einen eigenen Offline-Dienst, im
  Assistenten einrichtbar; die Fundstelle wird im Scan als Rahmen markiert, erkannter Text ist
  gekennzeichnet (Epic #2640, ADR-0069).
- **Mit Agenten arbeiten (hinter Schalter):** Agenten als Katalogeintrag mit Wissen, Werkzeugen und
  Vorlage, im Chat per `@` gewählt; Werkzeugschleife mit sichtbaren Schritten, Code in einer Sandbox
  je Lauf, Dokument nach Vorlage als Ergebnisdatei, mitgelieferter Agent „Recherche“. Ergebnisse
  tragen Fassungsstempel und „Entwurf, nicht geprüft“ (Epic #1747, ADR-0070, ADR-0073).
- **Dokumente in den Chat ziehen und diktieren:** Chat-Anhänge per Drag & Drop (#2304),
  Live-Transkript (#2615, ADR-0072), Spracheingabe im Eingabefeld mit Begriffsliste (#3696, #2633).
- **Im Original prüfen:** Originalansicht als Lesemodus mit Fundstellen-Karte, Word, CSV und Mail als
  Original, Gliederung für Word, Markdown und Textfassung (#3876, #3881).
- **Fachverfahren anbinden:** Dienstkonten mit eigener lesender Identität, verantwortlicher Person
  und Zustimmung der Bibliothek (Epic #3587).
- **Betrieb beobachten:** Request-ID, optionales Tracing, Metriken über Pipeline, Indizierung und
  Scheduler, Alarme mit Runbooks und Grafana-Dashboards (Epic #3659, ADR-0071).
- **Neu einsteigen:** Rundgang „Neu hier?“ bei der ersten Anmeldung (#2312), einheitliche Formulare,
  Dialoge und Listen, Verwaltung auch auf dem Telefon (Epic #3721).

---

## 1 · Wissensschicht & Retrieval (A)

- **Belegstand an jeder Antwort** in drei Stufen, deterministisch aus den Belegen berechnet (#3491,
  PR#3530); er ersetzt die geplante Konfidenzaussage.
- **Antwortqualität bei Fehlanzeigen** (Epic #3888): neue Lückenregeln für Chat und Agent (#3891),
  Passagenkopf mit Fundort und „Teil x von n“ (#3892), Titelzeile von Tabellen (#3893),
  deterministische Fehlanzeige-Nachprüfung gegen den Suchbereich (#3894, #3934), Kennungen mit und
  ohne Trenner (#3895), neue Eval-Domäne Antwortqualität (#3890, PR#3903).
- Suchprotokoll mit Dauer je Stufe (#2671); ADR-0065 hält die hybride Suche fest (PR#3528).

## 2 · Wissensquellen & Indizierung (B)

- **Texterkennung gescannter PDFs** (Epic #2640, ADR-0069): Messung an synthetischen und echten
  Scans (#1062, PR#3597, PR#3610), Indexierung über den Texterkennungsdienst (#3604), Rahmen im Scan
  (#3605). Image, Modellrolle und Assistent siehe E und J.
- Metadaten aus XLSX, Dateinamen, HTML-Meta und Mails (#3877); fehlerhafte PDF-Anweisungen brechen
  nicht mehr ab (#3862, #3927).

## 3 · Spaces, Assets & Agenten (C/D)

- **Werkzeugschleife und Agenten** (Epic #1747, ADR-0070): Schleife mit Suche als erstem Werkzeug,
  Grenzen, Platzlimit und Notaus (#1750); Schritte im Antwortstrom (#1752); Agent als Asset mit
  Anlegerecht hinter dem Schalter „Agenten“ (#3670), Wahl per `@` (#3671); lesende Werkzeuge
  (#3672); `run_code` mit einer Sandbox je Lauf (PR#3708, ADR-0073); `fill_template` erzeugt
  Dokumente nach Vorlage (#3673, PR#3746); Agent „Recherche“ mit Planbestätigung (#3674, PR#3777);
  Laufgrenzen je Person (PR#3766).
- **Auflagen der Mitbestimmung an Agenten:** verantwortliche Stelle und Sperre (#3677, ADR-0074),
  Fassungsstempel und Entwurfskennzeichnung (#3678, #3885), Agentenverzeichnis mit CSV-Export für die
  Personalvertretung (#3679), Schritt- und Sandboxprotokoll mit Frist (#1751, #3681).
- **Dokumentvorlage** als neuer Asset-Typ hinter dem Schalter „Vorlagen“ (PR#3704).
- Die Freigabe-Obergrenze je Konnektorbibliothek ist entfernt, es steuert nur das Anlegerecht
  (#3655, PR#3658).

## 4 · Modelle & zentrale Steuerung (E)

- Werkzeugfähigkeit am Modelleintrag mit Selbstprüfung „Werkzeuge prüfen“ in der Modellverwaltung
  (#1749, #1753).
- Modellrolle „Texterkennung“ mit eigenem Reiter (#3601, #3603). Ein gemeinsamer Modellrollen-Kern
  ersetzt drei Kopien, auch für die Live-Transkription (#3645, #3823).

## 5 · Identität, Rechte & Mandanten (F)

- **Dienstkonten für Fachverfahren** (Epic #3587): lesender Fremdzugang ohne Person, mit
  befristeter Zustimmung der Bibliothek und Kontingent (#3588, #3589).
- Anhalten der Chat-Löschung im Vier-Augen-Prinzip, gebunden an den gesehenen Antrag (#3488,
  #3501); Löschfrist auch für vom Verzeichnisabgleich gesperrte Konten (#3025).
- Token-Rückfall ohne Sitzungszähler entfernt (#2959, PR#3489); Fristen verbundener Konten
  festgelegt (#3585).

## 6 · Sicherheit, Nachweis & Prüfbarkeit (G)

- **Security-Review vom 10.11.** in fünf Paketen: Anmeldung und Sitzungen (#3713), Lastgrenzen
  (#3714), LLM-Kette und Export (#3715), Löschreste (#3716), Betriebshärtung (#3717). Dazu der
  Ausbruch über das execd-Token der Sandbox (#3712), Sicherheitsinvarianten als Architekturtests
  (#3733) und eine Versionsspalte gegen veraltetes Zurückschreiben (#3764).
- Funde der wöchentlichen Security-Delta-Prüfung: Grenzen für das Seitenrendering der
  Texterkennung (#3637), Kontingent für Chat-Anhänge (#3638), gehashte Build-Abhängigkeiten (#3639),
  Fremdhosts je Indexierungslauf begrenzt (#3393).
- Virenprüfung im Assistenten und in der Verwaltung einrichtbar, wirksam ohne Neustart (#3654).
- Spring Boot 4.1.3 und Spring AI 2.0.3 (#3856); CVE-Triage für Texterkennung und Sandbox (#3819,
  #3851, #3929).

## 7 · Monitoring & Governance (H)

- **Betriebsbeobachtung** (Epic #3659, ADR-0071): Request-ID und optionales Tracing (#3662),
  Metriken für Chat-Pipeline, ausgehende Dienste, Indizierung und Scheduler (#3663–#3666), Alarme
  mit Runbooks, Grafana-Dashboards und Compose-Monitoring (#3667). Später ergänzt um Agenten,
  Diktat, Anhänge und Fehlanzeige-Nachprüfung (#3840, #3939). Ohne eigene Datenhaltung und ohne
  Personenbezug.

## 8 · Kanäle & Oberflächen (I)

- **Streaming** der Antworten (#3490), **Chat-Anhänge** per Drag & Drop (#2304),
  **Live-Transkript** über WebSocket (#2615, ADR-0072), Spracheingabe im Eingabefeld (#3696) mit
  Begriffsliste (#2633), **Rundgang** für neue Nutzer (#2312, #3626, #3627).
- **Bedien-Konsistenz** (Epic #3721, 14 Pakete A–N): einheitliche Bestätigungstexte, Datum und
  Schriftstufen, Formularfelder, Seitenkopf, Dialoge, Speichern, Assistenten, Leer- und
  Fehlerzustände, Verwaltungslisten, Telefonansicht, Anmelde- und Revisionsseiten (#3722–#3731,
  #3740–#3743); jede Regel mit Baustein und CI-Prüfung.
- **Originalansicht** als Lesemodus mit Fundstellen-Karte (#3874, #3876), Gliederung (#3881),
  PDF-Viewer für ältere Browser (#3872, #3880).
- **Markenkonzept:** Farben, Schreibweise „opaa“, Dunkelmodus nach Style Guide, Logo aus den
  Originaldateien (Epic #3865, #3866, #3867, #3884, #3887).

## 9 · Betrieb & Deployment (J)

- **Texterkennung als Dienst:** eigenes Image mit eingebackenen Modellen und Release-Lieferkette
  (#3600), Compose-Overlay und Helm-Dienst (#3602), Schritt im Installationsassistenten (#3633).
- **Betriebsarchitekturen** klein, mittel und groß (ADR-0076, #3805) und die Entscheidung für einen
  Datenspeicher (ADR-0075, #3806). Failover mit replizierter Datenbank auf einem Mehrknoten-Cluster
  erprobt (#3807); Schreibwiederholung nach Verbindungsabriss (#3916).
- **Migrationen** zweimal neu in Baselines je Modul gefaltet (#3693, PR#3720, PR#3790; #3941).
  Rolling-Update-Korrekturen (#3504, #3846). Upgrade-Notiz für `v0.1.0` (#3913).

## 10 · Verwaltungs-Spezifika (K)

- **DSGVO-Kontolöschung Stufe 1:** Personenbezug eines deaktivierten Kontos wird durch
  Anonymisierung entfernt (#3590).
- Fakten-Manifest und Behördenunterlagen laufend an neue Funktionen angeglichen: Installationsmodus,
  Agenten, Sandbox, Betriebsmetriken, Entwurfsstempel, Fehlanzeige-Nachprüfung (#3507, #3650, PR#3763,
  #3820, #3858, #3930). Der Rundgang ist in der Dienstvereinbarung berücksichtigt (#3628).

## 11 · Technisches Fundament und Arbeitsweise (T1–T3, V, P)

- **Vereinfachung vor 0.1.0:** Backend netto rund 9.700 Zeilen weniger (#3920, #3922), Frontend
  netto rund 2.500 (#3919; Abbau rund 3.800, Zerlegung großer Dateien rund 1.300 dazu); Paketzyklen auch im Quelltext geprüft (#3685); CI-Laufzeit mit fünf
  Backend-Shards verkürzt (#3691).
- **Doku-Schnitt** (Epic #3512): im Repo nur noch Code, ADR und Handbuch, Spezifikationen leben im
  Epic; `docs/features/` ist in ADR-0065 bis ADR-0068 und das Handbuch aufgelöst; die Roadmap ersetzt
  die Konzepte (PR#3531, #3516).
- **Tests:** E2E für Agenten, Texterkennung und alle Schritte des Installationsassistenten (#3680,
  #3606, #3780); Mock-Profile für Rolle und Anmeldezustand (#3732).
- **Projekt als Produkt:** Webauftritt und Handbuch-Website auf opaa.io (#3478, PR#3539, #3550),
  Handbuch nach Zielgruppen neu geschnitten mit Schnellstart (PR#3564). ADRs: 74 gepflegt, 12 davon im
  Zeitraum neu (ADR-0065 bis ADR-0076).

## 12 · Lücken und bewusste Schnitte

- **Kurswechsel im Zeitraum**, im Report nur mit dem Endzustand geführt:
  - Handbuchgliederung nach Tätigkeit nach zwei Tagen durch Gliederung nach Zielgruppe ersetzt
    (#3517, PR#3540, PR#3542)
  - Logo „Fundstelle“ durch die Wortmarke „opaa“ ersetzt (#3555, #3868); erste Farbfassung des
    Dunkelmodus ersetzt (#3866)
  - Spike-Zugang `@test` zur Werkzeugschleife durch den Agentenweg ersetzt (#3584, #3416)
  - Tagesreport auf opaa.io entfernt (#3478, #3499)
- **Zurückgebaut aus Vorzeiträumen:** Freigabe-Obergrenze je Konnektorbibliothek (#3655),
  Farbschema-Vorgabe des Hauses (PR#3569, PR#3573), Konfiguration der Virenprüfung über
  Umgebungsvariablen (#3654), Token-Rückfall ohne Sitzungszähler (#2959).
- **Nicht gebaut:**
  - Getrennte Speicher-Backends für große Installationen, bewusst verworfen (#1439, ADR-0075)
  - Rollen je Backend-Instanz, zurückgestellt (#3808)
  - Ausgangstorprotokoll der Sandbox, weil es kein Ausgangstor gibt (#3681)
  - Fix des Rolling Updates beim Spalten-Drop der Farbschema-Vorgabe; Neuaufsetzen hingenommen (#3598)
- **Teil-Schnitte:**
  - Die Trennung der Sandboxen untereinander unter Compose ist nur als Restrisiko dokumentiert,
    nicht geschlossen (#3818)
  - Werkzeugfähigkeit nur mit einer Cloud-Kombination gemessen statt vier selbst betriebenen; die
    Prüfung liegt jetzt im Produkt (#1753)
  - E2E-Szenario „Datei nach Vorlage“ läuft nicht in der CI (#3680)
  - Wirkung der Fehlanzeigen-Pakete auf Antwortebene nicht in Zahlen belegt (#3888)
  - Wortmarke ohne Unterzeile, Schriftwahl offen (#3865)
- **Datenbank neu aufsetzen:** Die Baselines sind für `v0.1.0` erneut gefaltet; Betreiber eines
  Release-Kandidaten setzen neu auf (#3941, Upgrade-Notiz #3913).

## 13 · Offen für Phase 1 — priorisierte Restliste

Gegen die Phase-1-Definition der [Vision](../../VISION.md). Die [Roadmap](../../ROADMAP.md) führt
Phase 1 seit dem 28.11.2026 als gebaut (#3913); offen ist nur noch:

1. **Stabiles Release `v0.1.0`** — Code, Baselines und Upgrade-Notiz liegen vor, Tag und
   Publish-Lauf stehen aus

Abgleich mit der Restliste des Vormonats:

- **Erledigt:** Streaming (1, #3490), Konfidenz als Belegstand (2, #3491), erste Stufe des
  Löschrechts (5, #3590), Regelung des Anhaltens der Chat-Löschung (6, #3488).
- **Teilweise:** Punkt 7 — `v0.1.0` ist vorbereitet (oben); Failover auf einem Mehrknoten-Cluster
  erprobt (#3807), eine Erprobung auf einem produktiven Cluster ist im Repository nicht belegt;
  getrennte Dienste für große Installationen sind verworfen (#1439, ADR-0075).
- **Nach Phase 2 verschoben:** Textwerkzeuge mit Leichter Sprache (3), Hardwareprofil für Reranking
  (4, Epic #3492), Selbstantrag der Löschung und Selbstauskunft für Protokolldaten über die eigene
  Person hinaus (Rest von 5), Sitzungsverwaltung (9), Antwort-Bewertung (10), Modell-Obergrenzen
  (11) und das Barrierefreiheits-Audit einer veröffentlichten Version (#3006).
- **Phase 4:** Mandantenfähigkeit mit mehreren Organisationen (8, Epic #1442).

**Phase 2:** deutlicher Fortschritt. Werkzeugschleife, Agent als Paket, Sandbox und Dokumentvorlagen
sind gebaut (Epic #1747), alles hinter Schaltern und ab Werk aus. Offen sind u. a. Skills als
Objektart (Epic #1727), MCP-Client mit Zulassungsliste, fremde Werkzeuge mit Bestätigung und die
Ausführungsumgebung je Sitzung (Epic #3583); die Liste führt die [Roadmap](../../ROADMAP.md).

## 14 · Zahlen zum Zeitraum

| | |
|---|---|
| Gemergte Pull Requests | 244, keine Renovate-Updates |
| Geschlossene Issues | 237, davon 2 „not planned“, 1 Duplikat und 43 automatisch geöffnete und wieder geschlossene Alarm-Issues aus CI-Läufen |
| Abgeschlossene Epics | 11 |
| Vorgänge mit Befund | 22 von 303 geprüften (7 %; Vorgänger-Stichtag: 72 von 846) |
| Releases | keine; `v0.1.0` vorbereitet |
| Architecture Decision Records | 74 gepflegt, 12 im Zeitraum neu |
| Produkthandbuch | 108 Seiten unter `docs/handbuch/` (Vorgänger-Stichtag nach derselben Zählung: 58) |
| Themenbereiche ohne Vorgang im Zeitraum | keiner |

---

*Erstellt nach dem Verfahren in [../README.md](../README.md) (Issue #3943). Datenstand:
`main@58cb94359`, GitHub-Abfrage vom 30.11.2026. Folgende Fortschreibungen erheben das Delta ab
den Marken in [anker.md](./anker.md).*
