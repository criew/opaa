---
stand: 2026-12-06
gilt-fuer: main
erzeugung: redaktionell
rechtsstand: 2026-10-13
pruefvermerk: nicht rechtlich geprüft
naechste-durchsicht: 2027-04-23
---

# Sicherheitsnachweise

> Nicht rechtlich geprüft. Kann als Vorlage dienen; die Verantwortung bleibt bei der Behörde.

**Gilt für:** alle Behörden.

Für ihr Sicherheitskonzept, eine Prüfung der Lieferkette oder eine Vergabe braucht eine Behörde
Belege, wie das Projekt opaa absichert. Diese Seite sagt, wo sie stehen; gepflegt werden sie mit dem
Code. Die Nachweise belegen das Verfahren des Projekts, sie sind keine Zertifizierung und kein Testat.

## Was opaa liefert

| Nachweis | Was er belegt | Wo er steht |
|---|---|---|
| Härtung | welche Maßnahmen zwingend sind, je Betriebsweg | [Härtung](../../handbuch/betrieb/netz-und-sicherheit.md#härtung-für-erreichbare-deployments), [Docker Compose](../../handbuch/betrieb/docker-compose.md#härtung-des-compose-stapels), [Kubernetes](../../handbuch/betrieb/kubernetes.md#netz-und-sicherheit), [Keycloak](../../handbuch/betrieb/authentifizierung.md#härtung-des-mitgelieferten-keycloak); Voreinstellungen in {{faktenblatt:voreinstellungen}} |
| Protokollierung | Log, Nachweisprotokoll über Handlungen von Personen, Metriken und Alarme | [Logs und Metriken](../../handbuch/betrieb/ueberwachung-und-fehlerbehebung.md#logs-und-metriken), {{faktenblatt:protokollereignisse}}, {{faktenblatt:fristen}} |
| Integrität des Revisionsprotokolls | Prüfsummenkette je Protokollmonat mit Siegel, das an das Sicherheitsmonitoring geht; Prüfweg der Revision je Monat ohne Datenbankzugang | [Prüfsummenkette und Monatssiegel](../../handbuch/betrieb/nachvollziehbarkeit.md#prüfsummenkette-und-monatssiegel), {{faktenblatt:protokollereignisse#audit-log-month-sealed}} |
| Agenten und Sandbox | Werkzeuge der Agenten in Rechteklassen: lesend mit den Rechten der aufrufenden Person, isoliert in einer Sandbox ohne Zugriff auf den Bestand, unter Kubernetes mit einem CNI, das NetworkPolicies durchsetzt, ohne Internetzugang, nur mit Verbindungen vom Sandbox-Dienst und von anderen Sandboxen getrennt, unter Docker Compose ohne Internetzugang, aber gleichzeitige Sandboxen erreichen sich gegenseitig; ein schreibendes Werkzeug gibt es nicht. Code des Modells und das Füllen von Vorlagen laufen nur dort, Ausgaben werden wie ein Upload geprüft; die Isolationsstärke legt die Plattform des Betriebs fest | [Sandbox für Agenten](../../handbuch/betrieb/sandbox.md), [Agenten betreiben](../../handbuch/betrieb/agenten-betreiben.md), [Schutz gegen Prompt-Injection](../../handbuch/betrieb/netz-und-sicherheit.md#schutz-gegen-prompt-injection), {{faktenblatt:datenfluesse#code-sandbox}} |
| Software-Stückliste (SBOM) | woraus jedes Image besteht, auch die optionalen Images für Texterkennung mit ihren eingebauten Modellen und für die Sandbox der Agenten; Provenance, Lizenzprüfung | [Provenance und Software-Stückliste](../../handbuch/betrieb/releases-und-nachweise.md#provenance-und-software-stückliste), [Was ein Release liefert](../../handbuch/betrieb/releases-und-nachweise.md#was-ein-release-liefert) |
| Prüfung des Codes | Review jeder Änderung vor dem Merge, automatische Prüfungen in jedem Pull Request, wöchentliche Prüfung der Änderungen, Tiefen-Audit zweimal im Jahr und bei Anlass; bisher keine Prüfung durch Dritte | [Wie das Projekt seinen Code prüft](../../../SECURITY.md#wie-das-projekt-seinen-code-prüft), [Prüfrhythmus](../../security-pruefung.md#prüfrhythmus), [Schwachstellen](../../handbuch/betrieb/releases-und-nachweise.md#schwachstellen) |
| Schwachstellen | Erkennung in Abhängigkeiten und Images, die Images für Texterkennung und Sandbox eingeschlossen; Reaktionszeiten nach Schwere | [Schwachstellen](../../handbuch/betrieb/releases-und-nachweise.md#schwachstellen), [`SECURITY.md`](../../../SECURITY.md#ablauf) |
| Sicherheitsupdates | Patch-Releases je unterstützter Linie, Supportzeiträume, veröffentlichte Lücken | [Sicherheitsupdates](../../handbuch/betrieb/releases-und-nachweise.md#sicherheitsupdates), [Linien und Supportzeiträume](../../handbuch/betrieb/releases-und-nachweise.md#linien-und-supportzeiträume), [Security Advisories](https://github.com/criew/opaa/security/advisories) |
| Pflichten des Projekts | Rolle nach dem Cyber Resilience Act | [Rollenklärung](rollenklaerung-cra.md) |

## Aufgaben der Behörde

1. **Härtungstabelle abarbeiten:** jede Zeile umgesetzt oder begründet als nicht zutreffend
   vermerkt; das Ergebnis gehört zum [IT-Grundschutz](grundschutz-modellierung.md)-Check.
2. **Protokolle einsammeln und aufbewahren.** opaa schreibt das Log auf die
   Standardausgabe; ein Log-Sammler des Betriebs nimmt es dort ab.
3. **Auswertung regeln:** Wer Protokolle wie auswerten darf, gehört in die [Dienstvereinbarung](../05-mitbestimmung/dienstvereinbarung.md).
4. **Updates zeitnah einspielen** und vor dem Supportende der eingesetzten Linie wechseln.
   Sicherheitskorrekturen erhalten `main` und jede unterstützte Linie
   ([unterstützte Versionen](../../../SECURITY.md#unterstützte-versionen)).
5. **Lücken vertraulich melden** über den [Meldeweg](../../../SECURITY.md#meldeweg), nie in einem
   öffentlichen Issue.

## Gut zu wissen

- Eine Sicherheitsuntersuchung oder einen Penetrationstest durch Dritte gab es bisher nicht; die
  Prüfungen führt das Projekt selbst durch. Wer einen unabhängigen Nachweis braucht, beauftragt ihn
  selbst oder über einen Dienstleister.
- Gemeldete Lücken bearbeitet das Projekt nach bestem Bemühen, ohne zugesagte Frist. Wer eine Version
  länger festhalten muss oder Fristen braucht, vereinbart das mit einem Dienstleister.
- Ältere Linien bekommen Korrekturen über eigene Wartungsbranches; der Schwachstellen-Scan prüft
  `main` und das jüngste Patch-Release jeder unterstützten Linie.
- Geprüfte Artefakte eines Release sind die Images von Backend, Frontend, Texterkennung und
  Sandbox, das Helm-Chart, das Update-Paket, die SBOMs und das Offline-Bündel; jedes trägt eine
  signierte Provenance ([Was ein Release liefert](../../handbuch/betrieb/releases-und-nachweise.md#was-ein-release-liefert)).
- Schreibt das Log ausführlicher als auf Stufe `INFO`, kann es Inhalte enthalten und
  ist entsprechend zu schützen ([Logs und Metriken](../../handbuch/betrieb/ueberwachung-und-fehlerbehebung.md#logs-und-metriken)).
- Das Nachweisprotokoll lässt sich an ein zentrales Sicherheitsmonitoring ausleiten, als Syslog mit
  CEF und ohne Pseudonyme; fehlgeschlagene Anmeldungen und ähnliche Ereignisse stehen nur im Log
  ([Ausleitung](../../handbuch/betrieb/ueberwachung-und-fehlerbehebung.md#ausleitung-an-ein-sicherheitsmonitoring)).

## Zum Nachlesen

**Arbeitshilfen:**

- [`SECURITY.md`](../../../SECURITY.md): Meldeweg, unterstützte Versionen und Ablauf bis zur
  Veröffentlichung einer Lücke.
- [Releases und Nachweise](../../handbuch/betrieb/releases-und-nachweise.md#sicherheitsupdates): wie schnell das Projekt
  auf Befunde des eigenen Scans reagiert.

**Rechtsgrundlagen:**

| Worum es geht | Fundstelle |
|---|---|
| Pflichten des Projekts als Open-Source-Steward | Art. 24 [Cyber Resilience Act](https://eur-lex.europa.eu/eli/reg/2024/2847/oj/deu), siehe [Rollenklärung](rollenklaerung-cra.md) |
