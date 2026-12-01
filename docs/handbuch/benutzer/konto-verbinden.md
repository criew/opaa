# Konto verbinden

**Ziel:** Ihre eigenen Zugangsdaten für einen Anbieter sind hinterlegt.
{: .kopf }

opaa nutzt sie nur für Ihre [privaten Bibliotheken](private-bibliothek.md). Das Verbinden ist
freiwillig. Verbinden lässt sich nur, was die Systemverwaltung als Zugang für Personen freigegeben
hat. Den Bereich „Verbundene Konten“ gibt es erst, wenn ein solcher Zugang für Sie freigegeben ist
oder Sie schon ein Konto verbunden haben; den Block „Konto verbinden“ nur, solange es etwas zu
verbinden gibt. Ein Konto lässt sich auch gleich beim Anlegen einer privaten Bibliothek verbinden.

1. „Einstellungen“, dann „Verbundene Konten“ öffnen.
2. Unter **„Konto verbinden“** beim Zugang „Verbinden“ wählen.
3. Anmelden, je nach Zugang:
   - mit **„App-Passwort oder Token“** oder Benutzername und Passwort: opaa prüft die Anmeldung
     beim Anbieter und speichert die Daten nur, wenn sie gelingt;
   - **beim Anbieter** (etwa Microsoft bei OneDrive): opaa leitet weiter, Sie melden sich dort an,
     stimmen zu und landen wieder auf dieser Seite.
4. Die Verbindung steht unter **„Ihre Konten“** mit dem Zustand „Verbunden“. Darüber bietet opaa
   **„Bibliothek anlegen“** an: Der Assistent beginnt mit einer privaten Bibliothek auf diesem
   Konto. „Später“ blendet das Angebot aus.

Jede Zeile unter „Ihre Konten“ nennt Zustand, Kontonamen und die Bibliotheken, die das Konto
nutzen; Quellart, Anmeldeart und Daten stehen unter „Details“. Fehlt ein Zugang, sagt die Zeile
„Warum fehlt mein Zugang?“ unten, wer ihn einrichtet.

**Zustände einer Verbindung:**

| Anzeige | Bedeutung | Was Sie tun |
|---|---|---|
| „Verbunden“ | Zugangsdaten gültig | nichts; nach einem Passwortwechsel beim Anbieter „Neu verbinden“ |
| „Abgelaufen“ | der Anbieter lehnt die Daten ab; Ihre Bibliotheken bleiben durchsuchbar, werden aber nicht aktualisiert | „Neu verbinden“ |
| „Getrennt“ | Zugangsdaten gelöscht; die Bibliotheken ruhen | „Neu verbinden“ |
| „Zustimmung endet am …“ | die Zustimmung beim Anbieter läuft in höchstens 14 Tagen ab | vorher „Neu verbinden“, dann hervorgehoben |
| „Nicht mehr freigegeben“ | die Verbindung läuft weiter, ein neues Konto auf dem Zugang geht nicht mehr | wie oben |
| „Zugang gesperrt“ | die Systemverwaltung hat den Zugang gesperrt | nur Trennen |

Läuft eine Verbindung ab oder endet sie durch die Systemverwaltung, erhalten Sie eine
Benachrichtigung, die auf diese Seite führt.

## Trennen

„Trennen“ geht immer und **löscht die Zugangsdaten sofort**. Die Rückfrage nennt Ihre Bibliotheken
auf dieser Verbindung; sie ruhen danach, bis Sie wieder verbinden.

**Gut zu wissen:**

- Gespeicherte Zugangsdaten zeigt opaa nie wieder an, auch nicht der Systemverwaltung.
- Bei einer Anmeldung beim Anbieter zieht opaa die Zustimmung dort mit zurück, wo der Anbieter das
  erlaubt. Microsoft erlaubt es nicht: Bei OneDrive entziehen Sie die Zustimmung zusätzlich in Ihrem
  Microsoft-Konto.
- Die Meldungen beim Verbinden nennen die Ursache und die zuständige Stelle.
