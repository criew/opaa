---
stand: 2026-12-06
gilt-fuer: main
erzeugung: redaktionell
rechtsstand: 2026-10-13
pruefvermerk: nicht rechtlich geprüft
naechste-durchsicht: 2027-04-23
---

# IT-Grundschutz

> Nicht rechtlich geprüft. Kann als Vorlage dienen; die Verantwortung bleibt bei der Behörde.

**Gilt für:** Einrichtungen der Bundesverwaltung verpflichtend; andere Behörden, wenn Landesrecht
oder das eigene Haus den IT-Grundschutz vorgibt oder sie ihn freiwillig anwenden.

Der IT-Grundschutz ist die Methode des BSI, mit der eine Behörde ihr Sicherheitskonzept aufstellt.
Die oder der Informationssicherheitsbeauftragte (ISB) nimmt opaa darin auf und *modelliert* die
Installation, ordnet also jedem ihrer Teile die passenden *Bausteine* zu – Kapitel des
IT-Grundschutz-Kompendiums mit Anforderungen zu einem Thema wie Datenbanken oder Protokollierung.
Verantwortlich ist die Behörde; opaa beschreibt, was das Produkt dazu beiträgt.

## Was opaa liefert

- **Teile einer Installation** (Zielobjekte): Anwendung, Datenbank, Originalablage, Modelldienste,
  auf Wunsch der mitgelieferte Texterkennungsdienst, Container-Plattform, dazu Identitätsanbieter
  und Quellen des Hauses
  ([Betrieb](../../handbuch/betrieb/README.md#bausteine)).
- **Daten und Voreinstellungen:** {{faktenblatt:datenkatalog}},
  {{faktenblatt:voreinstellungen}}; Nachweise des Projekts in den
  [Sicherheitsnachweisen](sicherheitsnachweise.md).
- **Je Release ein [Update-Paket](../../handbuch/betrieb/releases-und-nachweise.md#das-update-paket)**, das bei jeder Änderung angibt,
  ob das Sicherheitskonzept fortzuschreiben ist.

Bausteine, zu denen das Produkt beiträgt, nach den Schichten des Kompendiums (Edition 2023):

| Schicht | Baustein | Beitrag von opaa |
|---|---|---|
| ORP – Organisation und Personal | ORP.4 Identitäts- und Berechtigungsmanagement | [Berechtigungen](../../handbuch/referenz/rechte-matrix.md), {{faktenblatt:rollensicht}}, Zugangstokens ([Externe KI-Werkzeuge](../../handbuch/administration/externe-ki-werkzeuge.md)), [Dienstkonten](../../handbuch/administration/externe-ki-werkzeuge.md#dienstkonten) mit verantwortlicher Person |
| CON – Konzepte und Vorgehensweisen | CON.1 Kryptokonzept | [Schlüssel und Geheimnisse](../../handbuch/betrieb/netz-und-sicherheit.md#schlüssel-und-geheimnisse) |
|  | CON.2 Datenschutz | [Pseudonymisierung im Protokoll](../../handbuch/betrieb/nachvollziehbarkeit.md#pseudonymisierung-im-protokoll), [Auskunft über die Datenerhebung](../../handbuch/betrieb/nachvollziehbarkeit.md#auskunft-über-die-datenerhebung-einer-installation), Vorlagen unter [Datenschutz](../04-datenschutz/README.md) |
|  | CON.3 Datensicherungskonzept | [Sicherung und Wiederherstellung](../../handbuch/betrieb/sicherung-und-wiederherstellung.md), [Originalablage sichern](../../handbuch/betrieb/originalablage.md#sicherung-und-wiederherstellung), [Wiederherstellungsprobe](../09-betrieb-update/wiederherstellungsprobe.md) |
|  | CON.6 Löschen und Vernichten | {{faktenblatt:fristen}}, [Löschkonzept](../04-datenschutz/loeschkonzept.md), [Löschen oder sperren](../../handbuch/administration/konten.md#sperren-statt-löschen) |
|  | CON.9 Informationsaustausch (je nach Einsatz) | externe KI-Werkzeuge: [Freigabe je Bibliothek](../../handbuch/benutzer/arbeitsmittel-teilen.md#für-externe-ki-werkzeuge-freigeben), [Kontingent und Abflussalarm](../../handbuch/administration/externe-ki-werkzeuge.md#tokens-verwalten); Fachverfahren: [Zustimmung je Dienstkonto](../../handbuch/benutzer/arbeitsmittel-teilen.md#dienstkonto-aufnehmen) |
| OPS – Betrieb | OPS.1.1.2 Ordnungsgemäße IT-Administration | [Systemverwalter-Konto beim Erststart](../../handbuch/betrieb/authentifizierung.md#erststart-und-systemverwalter-konto), [Rollen](../../handbuch/administration/systemrollen.md), [Notfallzugang](../../handbuch/betrieb/authentifizierung.md#notfallprozedur-wieder-hereinkommen) |
|  | OPS.1.1.3 Patch- und Änderungsmanagement | [Sicherheitsupdates](../../handbuch/betrieb/releases-und-nachweise.md#sicherheitsupdates), [Update-Paket](../../handbuch/betrieb/releases-und-nachweise.md#das-update-paket) |
|  | OPS.1.1.4 Schutz vor Schadprogrammen | nur zugelassene Formate, nach Inhalt geprüft ([Zugelassene Formate](../../handbuch/referenz/formate/README.md#zugelassene-formate)); zuschaltbare Virenprüfung jeder aufgenommenen Datei über einen clamd-Dienst der Behörde, vor dem Lesen und vor der Ablage des Originals, Befund im Revisionsprotokoll, Verhalten bei Ausfall des Scanners einstellbar; ab Werk aus, Seiteninhalte einer Quelle ohne Datei werden nicht geprüft; „Original öffnen“ liefert bei Quellen die aktuelle Fassung, die erst beim nächsten Lauf geprüft wird; bei Dateisystem-Quellen ist ein Austausch der Datei zwischen Prüfung und Verarbeitung möglich; Anhänge einer später befallenen Mail bleiben im Index, ihr Abruf ist gesperrt ([Virenprüfung](../../handbuch/betrieb/netz-und-sicherheit.md#virenprüfung-der-aufgenommenen-dateien), {{faktenblatt:datenfluesse}}) |
|  | OPS.1.1.5 Protokollierung | [Logs und Metriken](../../handbuch/betrieb/ueberwachung-und-fehlerbehebung.md#logs-und-metriken), {{faktenblatt:protokollereignisse}}; Nachweisprotokoll auf Wunsch laufend an das zentrale Sicherheitsmonitoring ([Ausleitung](../../handbuch/betrieb/ueberwachung-und-fehlerbehebung.md#ausleitung-an-ein-sicherheitsmonitoring)); Prüfsummenkette je Protokollmonat mit Siegel im Sicherheitsmonitoring, Prüfweg der Revision ohne Datenbankzugang ([Prüfsummenkette](../../handbuch/betrieb/nachvollziehbarkeit.md#prüfsummenkette-und-monatssiegel)) |
|  | OPS.1.1.6 Software-Tests und -Freigaben | [Update-Paket](../../handbuch/betrieb/releases-und-nachweise.md#das-update-paket), [Aktualisierung und Rückweg](../../handbuch/betrieb/kubernetes.md#aktualisierung-und-rückweg), [Wiederherstellungsprobe](../../handbuch/betrieb/sicherung-und-wiederherstellung.md#wiederherstellungsprobe) |
|  | OPS.2.2 Cloud-Nutzung, OPS.2.3 Nutzung von Outsourcing | bei externem Modellanbieter oder Betrieb durch einen Dienstleister; Ziele in {{faktenblatt:datenfluesse}} |
| DER – Detektion und Reaktion | DER.1 Detektion von sicherheitsrelevanten Ereignissen | [Logs und Metriken](../../handbuch/betrieb/ueberwachung-und-fehlerbehebung.md#logs-und-metriken); zuschaltbare Ausleitung des Nachweisprotokolls als Syslog mit CEF, ohne Pseudonyme ([Ausleitung](../../handbuch/betrieb/ueberwachung-und-fehlerbehebung.md#ausleitung-an-ein-sicherheitsmonitoring), {{faktenblatt:datenfluesse#siem-export}}); Sicherheitsereignisse des Logs über die Log-Sammlung der Behörde |
|  | DER.2.1 Behandlung von Sicherheitsvorfällen | Meldeweg zum Projekt in [`SECURITY.md`](../../../SECURITY.md), [Schwachstellen](../../handbuch/betrieb/releases-und-nachweise.md#schwachstellen), [Sicherheitsupdates](../../handbuch/betrieb/releases-und-nachweise.md#sicherheitsupdates) |
|  | DER.4 Notfallmanagement | [Notfallkonzept](../09-betrieb-update/notfallkonzept.md), [Notfallzugang](../../handbuch/betrieb/authentifizierung.md#notfallprozedur-wieder-hereinkommen), [Ausfall einer Instanz](../../handbuch/betrieb/mehrere-instanzen.md#wenn-eine-instanz-ausfällt) |
| APP – Anwendungen | APP.2.1 Allgemeiner Verzeichnisdienst (nur mit mitgeliefertem Keycloak) | [Härtung des mitgelieferten Keycloak](../../handbuch/betrieb/authentifizierung.md#härtung-des-mitgelieferten-keycloak) |
|  | APP.3.1 Webanwendungen und Webservices | [Härtung](../../handbuch/betrieb/netz-und-sicherheit.md#härtung-für-erreichbare-deployments) |
|  | APP.3.2 Webserver | [Frontend-Laufzeitimage](../../handbuch/betrieb/images-und-laufzeit.md#frontend-laufzeitimage), [Sicherheits-Header](../../handbuch/betrieb/netz-und-sicherheit.md#sicherheits-header-und-strict-transport-security) |
|  | APP.4.3 Relationale Datenbanken | [Eigene PostgreSQL](../../handbuch/betrieb/datenbank.md#voraussetzungen-einer-eigenen-postgresql) |
|  | APP.4.4 Kubernetes | [Netz und Sicherheit](../../handbuch/betrieb/kubernetes.md#netz-und-sicherheit) |
|  | APP.5.3 Allgemeiner E-Mail-Client und -Server (nur mit Mailversand) | [Einrichtung](../../handbuch/administration/e-mail.md#einrichtung), [Zustellung über die Warteschlange](../../handbuch/administration/e-mail.md#zustellung-über-die-warteschlange) |
|  | APP.6 Allgemeine Software | [Provenance und Software-Stückliste](../../handbuch/betrieb/releases-und-nachweise.md#provenance-und-software-stückliste), [Lizenzen](../../handbuch/betrieb/releases-und-nachweise.md#lizenzen) |
| SYS – IT-Systeme | SYS.1.6 Containerisierung | [Laufzeitimage](../../handbuch/betrieb/images-und-laufzeit.md#backend-laufzeitimage), [Härtung des Compose-Stapels](../../handbuch/betrieb/docker-compose.md#härtung-des-compose-stapels); der zuschaltbare Texterkennungsdienst `opaa-ocr` ist ein weiterer Container aus dem eigenen Release, ohne Zustand und ohne Root, mit Pflichtschlüssel ([Texterkennung](../../handbuch/betrieb/texterkennung.md)); die zuschaltbare Sandbox für Agenten startet je Lauf einen Wegwerf-Container ohne Internetzugang, in dem Skripte ohne Root laufen; unter Kubernetes kommt er aus dem Image `opaa-sandbox` des eigenen Release und ist nur mit einem CNI, das NetworkPolicies durchsetzt, ohne Ausgang und von anderen Sandboxen getrennt; unter Docker Compose erreichen sich gleichzeitige Sandboxen gegenseitig, und der Sandbox-Dienst startet die Container über den Docker-Socket des Hosts, der Stapel gehört deshalb auf eine eigene VM ([Sandbox für Agenten](../../handbuch/betrieb/sandbox.md), {{faktenblatt:datenfluesse#code-sandbox}}) |
| NET – Netze und Kommunikation | NET.1.1 Netzarchitektur und -design, NET.3.2 Firewall | Regelvorlage aus {{faktenblatt:datenfluesse}}, [Ausgangsproxy](../../handbuch/betrieb/netz-und-sicherheit.md#ausgangsproxy); Netztrennung des Texterkennungsdienstes: nur das Backend erreicht ihn, er selbst hat keinen Ausgang, im Compose-Stapel ein internes Netz ohne veröffentlichten Port, in Kubernetes eine NetworkPolicy ([Netz der Texterkennung](../../handbuch/betrieb/texterkennung.md#netz), Datenfluss {{faktenblatt:datenfluesse#text-recognition-model}}) |

Allein beim Betrieb liegen unter anderem ISMS.1, ORP.1 bis ORP.3 und ORP.5, OPS.1.2.5 Fernwartung,
DER.2.2, DER.2.3 und DER.3.1, die Bausteine für Server, Speicher und Virtualisierung (SYS.1.1, SYS.1.3,
SYS.1.5, SYS.1.8), die Clients (SYS.2), Webbrowser (APP.1.2), Active Directory (APP.2.2), Fileserver der
angebundenen Quellen (APP.3.3, APP.3.4), DNS (APP.3.6), Netzbausteine (NET.1.2, NET.3.1, NET.3.3) und die
Räume (INF). Die Originalablage ist eine Kopie der Quellen, kein Archiv; OPS.1.2.2 Archivierung passt
nicht.

Ein Baustein ist nicht erfüllt, nur weil opaa seinen Anteil liefert; der Grundschutz-Check bewertet
das laufende System.

## Vorschlag zum Schutzbedarf

Der Schutzbedarf wird je Schutzziel festgelegt und von den Daten auf die Systeme vererbt. Für einen
typischen Einsatz als Wissensassistent:

| Schutzziel | Vorschlag | Begründung |
|---|---|---|
| Vertraulichkeit | hoch | folgt den sensibelsten angebundenen Dokumenten; Chats zeigen, wer was gefragt hat |
| Integrität | normal bis hoch | falsche oder veränderte Antworten können in Entscheidungen einfließen |
| Verfügbarkeit | normal | Hilfsmittel, kein zeitkritisches Fachverfahren; die Arbeit geht ohne opaa weiter |

Ab „hoch“ verlangt der IT-Grundschutz zusätzlich eine Risikoanalyse.

## KI-Risiken

Für KI-Risiken gibt es keinen Baustein; sie gehören in die Risikoanalyse.

| Risiko | Was opaa mitbringt | Was die Behörde festlegt |
|---|---|---|
| Falsche oder erfundene Antworten | Antworten mit Fundstellen ([Suche](../../handbuch/referenz/wie-die-suche-arbeitet.md#belege-prüfen)) | Regel „Antwort ist ein Entwurf“ in der [Nutzungsrichtlinie](../08-nutzung/nutzungsrichtlinie.md) |
| Prompt-Injection: in Dokumenten versteckte Anweisungen an das Modell | Unabhängig vom Modell wirksam: Links in Antworten nur zu erlaubten Zielen, keine Bilder, Suche nur in lesbaren Dokumenten, Belege zeigen auf das präparierte Dokument. Als Hilfe für das Modell, ohne gemessene Senkung der Angriffsrate: Fundstellen im Prompt als Daten gekennzeichnet, unsichtbare Steuerzeichen beim Aufnehmen entfernt und auffällige Muster gemeldet, Treffer für externe KI-Werkzeuge als Fremdinhalt gekennzeichnet. Dazu ein Testsatz zum Messen des eigenen Modells ([Schutz gegen Prompt-Injection](../../handbuch/betrieb/netz-und-sicherheit.md#schutz-gegen-prompt-injection)). Grenzen: keine vollständige Erkennung, versteckter Text wie weiße Schrift oder verborgener Text wird nicht erkannt, eine falsche Angabe im sichtbaren Text hält keine Kennzeichnung auf | nur geprüfte Quellen anbinden, Schreibrechte an Quellen begrenzen, [erlaubte Linkziele](../../handbuch/betrieb/netz-und-sicherheit.md#erlaubte-linkziele-in-antworten) pflegen, Modell anhand der [Messung](../../handbuch/betrieb/modell-endpunkte.md#modell-gegen-prompt-injection-messen) wählen, Regel „Antwort ist ein Entwurf“ in der [Nutzungsrichtlinie](../08-nutzung/nutzungsrichtlinie.md) |
| Abfluss von Inhalten an einen Modellanbieter | Modelle im Haus betreibbar, Ziele in {{faktenblatt:datenfluesse}} | Wahl des Anbieters, Vertrag, Netzregeln |
| Antworten aus Dokumenten ohne Leserecht | Suche nur in Dokumenten, die die Person lesen darf ([Berechtigungen](../../handbuch/referenz/rechte-matrix.md)) | Rechtevergabe je Bibliothek |

## Aufgaben der Behörde

1. **Zielobjekte und Schutzbedarf festlegen**, etwa nach dem Vorschlag oben.
2. **Bausteine zuordnen** und den Anteil des Betriebs im Grundschutz-Check prüfen, etwa jede Zeile
   der Härtungstabelle im Handbuch.
3. **Risikoanalyse durchführen**, mindestens für die KI-Risiken oben.
4. **Bei jedem Update fortschreiben:** Release-Notizen und Update-Paket lesen, ein neues Ziel in den
   Datenflüssen als neue Verbindung aufnehmen, vorher sichern.

## Ergebnis festhalten

```text
Anwendung:           [Name der Installation], opaa-Version [X.Y.Z], eingespielt am [Datum]
Betrieb:             [Docker Compose / Kubernetes], durch [Stelle oder Dienstleister]
Modelldienste:       [im Haus / extern bei Anbieter]
Schutzbedarf:        [normal / hoch / sehr hoch], begründet mit [ ]
Bausteine:           [Liste aus der Tabelle, angepasst]
KI-Risikoanalyse:    Stand [Datum]
Nächste Fortschreibung: mit dem nächsten Update, spätestens [Datum]
```

## Gut zu wissen

- opaa hat keine Zulassung für Verschlusssachen, auch nicht für VS-NfD.
- Die Bausteinnamen folgen dem Kompendium, Edition 2023, der aktuellen Fassung. Das BSI führt
  schrittweise den Nachfolger Grundschutz++ ein; die Behörde gleicht ab, welche Fassung sie anwendet.
- Wer opaa in einer Cloud betreiben lässt, braucht zusätzlich [C5](c5-cloud-betrieb.md).

## Zum Nachlesen

**Arbeitshilfen** für die oder den ISB:

- [IT-Grundschutz-Kompendium](https://www.bsi.bund.de/DE/Themen/Unternehmen-und-Organisationen/Standards-und-Zertifizierung/IT-Grundschutz/IT-Grundschutz-Kompendium/it-grundschutz-kompendium_node.html):
  die Bausteine mit ihren Anforderungen.
- [BSI-Standards 200-2 bis 200-4](https://www.bsi.bund.de/DE/Themen/Unternehmen-und-Organisationen/Standards-und-Zertifizierung/IT-Grundschutz/BSI-Standards/bsi-standards_node.html):
  Vorgehen bei der Modellierung (200-2), Risikoanalyse für Themen ohne Baustein (200-3) und
  Notfallmanagement (200-4).
- [AIC4](https://www.bsi.bund.de/DE/Themen/Unternehmen-und-Organisationen/Informationen-und-Empfehlungen/Kuenstliche-Intelligenz/AIC4/aic4.html):
  Prüfkatalog des BSI für KI-Cloud-Dienste, als Ideengeber für die KI-Risikoanalyse; opaa ist danach
  nicht geprüft, ebenso wenig nach dem neueren Prüfkatalog A5.
- [Basisschutz gegen Indirect Prompt Injections in dokumentbasierten LLM-Chats](https://www.bsi.bund.de/SharedDocs/Downloads/DE/BSI/KI/Basisschutz_Indirect-Prompt-Injections_LLM.pdf?__blob=publicationFile&v=6):
  die fünf Basismaßnahmen des BSI, als Gliederung für die Zeile „Prompt-Injection“ der
  Risikoanalyse. opaa setzt um: Eingabe-Bereinigung (2.1) ohne Erkennung versteckten Texts,
  Kennzeichnung der Dokumentinhalte im Prompt und gehärteter System-Prompt (2.2, 2.3), ein Testsatz für die
  Modellauswahl (2.4) und den Egress-Filter für Links und Bilder (2.5, Schritt 4).
- [Releases und Nachweise](../../handbuch/betrieb/releases-und-nachweise.md#was-ein-release-liefert): wie Release-Notizen
  datenrelevante Änderungen kennzeichnen.

**Rechtsgrundlagen:**

| Worum es geht | Fundstelle |
|---|---|
| IT-Grundschutz und Mindeststandards als Mindestanforderung der Bundesverwaltung | [§ 44 Abs. 1 BSIG](https://www.gesetze-im-internet.de/bsig_2025/__44.html) |
| Länder und Kommunen | Landesrecht, zu prüfen |
