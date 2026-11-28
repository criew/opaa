# Thema principal

Personen- und Gruppenauswahl: Auswahlfelder für Konten, Gruppen und „Alle Konten“, Gruppenmitglieder-Offenlegung, Beschriftung von Gruppenherkunft und -alter sowie die lesenden Such- und Nachschlage-Aufrufe dahinter. Regeln für alle Themen: [frontend/AGENTS.md](../../../AGENTS.md).

- **Grenze:** keine Seiten, kein `routes.ts`. `index.ts` gibt die Auswahlbausteine, die Auswahl-Helfer (`subjectSelection`), `useMyGroups`, `useRequiredChoice` mit den Feldmeldungen einer fehlenden Auswahl, die Gruppen-Nachschlagefunktionen und die Herkunftsbeschriftungen frei. Gruppen anlegen und verwalten gehört zu `group`, Kontenverwaltung zu `user`.
- **Spec-Tags:** lesende Operationen aus `user` (`GET /api/v1/users`) und `group` (`GET /api/v1/groups/selectable`, `GET /api/v1/me/groups`); eigene Spec-Datei gibt es nicht.
- **Backend-Modul:** identity (Paket `io.opaa.auth`), rights (Paket `io.opaa.group`).
- **Erlaubte Abhängigkeiten:** keine.
- **Genutzt von:** `space`, `asset`, `library`, `agent`, `document-template`, `group`, `succession`, `capability`, `directory-sync`, `external-access`.
