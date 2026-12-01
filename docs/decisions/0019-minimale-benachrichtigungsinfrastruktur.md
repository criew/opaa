# ADR-0019: Minimale Benachrichtigungsinfrastruktur

## Status

Akzeptiert · zuletzt geändert 2026-12-01 · ergänzt durch ADR-0033 (Entscheidung 10) und ADR-0039

## Kontext

Verlangt ist, dass der Eigentümer eines Assets aktiv benachrichtigt wird, wenn es in
einem Space bereitgestellt wird, dessen Mitglieder nicht alle Lesezugriff darauf haben, ohne
Zustimmungspflicht.
Dafür gab es keine Infrastruktur: kein Modell, keine Ablage,
keine Anzeige. Weitere Zusagen derselben Art standen bereits in der Spezifikation (Erweiterung des
Leserkreises, neue Version eines Originals, Prüfaufforderungen), was ein gemeinsames In-App-Postfach
mit Todos nahelegte. Ein solches Postfach war aber nirgends spezifiziert. Die Frage war, wie schmal die
eine Benachrichtigung gebaut werden kann, ohne eine spätere Zusammenführung zu erschweren.

## Entscheidung

### 1. Eine schmale Tabelle, vier Endpunkte, eine Glocke mit Panel

Die Tabelle `notifications` (`io.opaa.notification.Notification`) trägt `recipientUserId`, `type`,
`objectType`/`objectId` (Bezug auf das betroffene Objekt, wiederverwendet aus `AuditObjectType`),
`title`, `body`, `readAt`, `createdAt`. Dazu `GET /v1/notifications` (eigene Benachrichtigungen,
neueste zuerst, mit `limit`), `POST /v1/notifications/{id}/read`, `POST /v1/notifications/read-all`
und `DELETE /v1/notifications/{id}`. Jede Operation betrifft nur die eigenen Benachrichtigungen;
eine fremde antwortet wie eine fehlende mit 404. Im Frontend öffnet die Glocke mit Ungelesen-Badge
(`NotificationBell`) ein Seitenpanel nach dem Muster des Belegfensters: Liste, gelesen markieren
(einzeln und alle), löschen, Klick führt zum Objekt, wo es eine Seite hat.

### 1a. Kategorien nur zur Anzeige

Die Filter des Panels gruppieren die Arten in Konto & Rechte, Wissen & Teilen, Verbindungen,
Systemverwaltung und Revision. Die Zuordnung steht allein im Frontend (`notificationCategory`,
erschöpfend über `NotificationType`), nicht in Spec oder Tabelle: Sie ist Darstellung, kein
Vertrag, und eine neue Art kompiliert erst, wenn sie eingeordnet ist. Ein Filter erscheint nur
für Arten, die in der Liste vorkommen; wer keine Admin-Benachrichtigungen hat, sieht keinen
Filter „Systemverwaltung“.

### 1b. Löschen durch die Person

Die empfangende Person darf ihre Benachrichtigungen jederzeit löschen, gelesen oder nicht. Eine
Benachrichtigung ist Kommunikation, kein Nachweis: Was nachweispflichtig ist, steht im
Revisionsprotokoll, das vom Löschen unberührt bleibt. Die Aufbewahrung im Fakten-Manifest nennt
das Löschen durch die Person als ersten Endpunkt; eine gelöschte Benachrichtigung fehlt danach
auch in der Selbstauskunft.

### 2. Ein geschlossenes, wachsendes Typ-Vokabular

`type` ist das Enum `NotificationType` (`io.opaa.api.types`), nach dem Muster von `AuditEventType`.
Eine neue Benachrichtigungszusage ergänzt einen Wert, wenn sie umgesetzt wird, nicht vorab.
Es gibt keinen `CHECK` in der Datenbank, das Enum allein ist der Schreibschutz, eine Migration
entfällt; braucht eine Art weitere Spalten, kommen sie mit ihr. Die Zuordnung zu einem gemischten
Space ist typneutral `ASSET_ASSOCIATED_TO_MIXED_SPACE` und wird beim Anlegen eines Space mit vielen
Zuordnungen je Eigentümer gebündelt; die gebündelte Benachrichtigung bezieht sich auf den Space, die
einzelne auf das Asset (ADR-0039, #2097).

### 3. Nicht gebaut

Keine Todo-Achse, keine Gruppierung nach Objekt oder Auslöser, kein Push (die Glocke lädt beim
Start und bei jedem Öffnen), keine Zustellungsgarantie über den Datenbank-Insert hinaus, keine
Einstellung je Art und Kanal. Ein Todo-Feld kommt mit der Notwendigkeit.

### 4. Kanal E-Mail ist möglich, nicht beschlossen

Mit ADR-0033 Entscheidung 10 gibt es das Subsystem `io.opaa.mail` (SMTP-Einstellungen in der
Datenbank, `MailService` mit Versandergebnis statt Ausnahme, Vorlagen-Registry mit Überschreibung).
Ob und für welche Typen zusätzlich eine Mail geht, entscheidet das Benachrichtigungs-Epic (#1297);
ein solcher Kanal ergänzt Vorlagen und ruft `MailService`, ohne zweites Versandsubsystem und ohne
den Vertrag von `MailService.send` zu ändern. Der Versand ist synchron, ohne Outbox und ohne
Wiederholung; ein Digest könnte eine Warteschlange davor setzen, ohne diesen Vertrag zu ändern.

## Konsequenzen

**Einfacher:** Jede weitere Benachrichtigungsart nutzt Tabelle und Endpunkte und ergänzt in der
Regel nur einen Enum-Wert.

**Schwieriger:** Der Ereigniskatalog (welche Ereignisse wen erreichen) ist weiterhin offen (#1297). Ob ein einzelnes
`objectType`/`objectId`-Paar für jede Art reicht, bleibt offen, bis eine Art mehrere Objektbezüge
braucht.

## Verworfene Alternativen

- Postfach mit Todos vorab — Festlegung ohne Anforderungsbasis.
- Kategorie als Feld in Spec und Tabelle — eine Anzeigegruppe als API-Vertrag; die Art bestimmt
  sie eindeutig.
- Löschen nur gelesener Benachrichtigungen — zwingt zu einem Klick ohne Nutzen.

## Offen

- Zusätzlicher Mail-Kanal und Digest (#1297).
