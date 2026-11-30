# Gruppierung der Bausteine nach Themenbereichen — Zeitraum 31.10.–30.11.2026

Gruppiert wird wie am [Vorgänger-Stichtag](../20261031/gruppierung.md) entlang der **elf
Themenbereiche A–K der [Produktvision](../../VISION.md)**, ergänzt um Produktvision (V), Projekt als
Produkt (P), Projektsetup (T1), Agenten-Organisation (T2) und Testinfrastruktur (T3).

Jeder der 303 geprüften Vorgänge ist genau **einem** Bereich zugeordnet; die 43 Alarm-Issues aus
CI-Läufen stehen gesammelt unter T3. `#N` = Issue, `PR#N` = PR ohne Issue-Verknüpfung.
Befunde stehen in [bausteine.md](./bausteine.md).

**Regel für den Report:** Der Report zeigt nur den **Endzustand** des Zeitraums. Was im Zeitraum
gebaut und wieder ersetzt wurde, ist dort kein Leistungsposten. Das betrifft die Handbuchgliederung
nach Tätigkeit (#3517, PR#3540, PR#3542, abgelöst durch die Gliederung nach Zielgruppe #3564), das
Logo „Fundstelle“ (#3555, abgelöst durch die Wortmarke „opaa“ #3868/#3887), die erste Farbfassung des
Dunkelmodus (#3866, abgelöst durch #3884), den Spike-Zugang `@test` zur Werkzeugschleife (#3584,
#3416) und den Tagesreport auf opaa.io (#3478, #3499).

---

## A · Wissensschicht & Retrieval

Belegstand je Antwort in drei Stufen (Konfidenz-Ersatz), Suchprotokoll mit Dauer je Stufe, Epic Antwortqualität bei Fehlanzeigen (#3888): Lückenregeln, Passagenkopf mit Fundort, deterministische Fehlanzeige-Nachprüfung, Kennungsnormalisierung; ADR-0065.

#2671, #3491, PR#3528, PR#3530, #3551, #3605, PR#3782, #3888, #3891, #3892, #3894, #3895, #3934

(13 Vorgänge, davon 1 mit Befund)

---

## B · Wissensquellen & Konnektoren

Texterkennung gescannter PDFs (Epic #2640) mit PoC und Messung, Tabellen-Titelzeilen, Metadaten-Nachbesserungen, PDF-Parser-Fixes, Schreibwiederholung nach Verbindungsabriss.

#1062, #2640, PR#3597, PR#3599, #3604, PR#3610, #3862, #3877, #3893, #3916

(10 Vorgänge, davon 0 mit Befund)

---

## C · Spaces, Assets & Verteilung

Dokumentvorlage als neuer Asset-Typ, verantwortliche Stelle und Sperre (ADR-0074), Freigabe-Obergrenze je Konnektorbibliothek entfernt.

#3655, PR#3658, PR#3704, #3827

(4 Vorgänge, davon 0 mit Befund)

---

## D · Agenten, Prompts & Werkzeuge

Epic #1747: Werkzeugschleife, Agent als Asset mit `@`-Wahl, Werkzeuge, `run_code` und `fill_template` in der Sandbox, mitgelieferter Agent „Recherche“, Fassungsstempel, Laufgrenzen; Spike-Zugang entfernt.

#1747, #1748, #1750, #1752, #1754, #3416, #3584, #3670, #3671, #3672, #3673, #3674, PR#3676, #3677,
#3678, PR#3706, PR#3708, PR#3746, PR#3766, PR#3777, PR#3784, #3797, #3885, #3889, #3908

(25 Vorgänge, davon 2 mit Befund)

---

## E · Modelle & zentrale Steuerung

Werkzeugfähigkeit am Modelleintrag mit Selbstprüfung, Modellrolle Texterkennung, Modellrollen-Kern statt dreifacher Kopie.

#1749, #1753, #3601, #3603, #3645, #3682, #3823, #3826

(8 Vorgänge, davon 1 mit Befund)

---

## F · Identität, Rechte & Mandanten

Dienstkonten für Fachverfahren (Epic #3587), Vier-Augen-Prinzip beim Anhalten der Chat-Löschung, Token-Rückfall entfernt, Security-Review Anmeldung und Sitzungen.

#2959, #3025, #3488, PR#3489, PR#3536, #3585, #3587, #3588, #3589, #3617, #3713, PR#3776, PR#3779

(13 Vorgänge, davon 0 mit Befund)

---

## G · Sicherheit, Nachweis & Prüfbarkeit

Security-Review vom 10.11. in fünf Paketen, Sicherheitsinvarianten als Tests, Sandbox-Härtung und -Protokoll, Virenprüfung zur Laufzeit einrichtbar, CVE-Triage, Spring-Sicherheitsupdates.

#1751, #3393, #3501, #3630, #3637, #3638, #3639, #3651, #3654, #3681, PR#3703, #3712, #3714, #3715,
#3716, #3733, #3764, #3818, #3819, #3851, #3856, #3927, #3929

(23 Vorgänge, davon 2 mit Befund)

---

## H · Monitoring, Kosten & Governance

Betriebsbeobachtung (Epic #3659, ADR-0071): Request-ID, optionales Tracing, RED- und Pipeline-Metriken, Alarme mit Runbooks, Grafana-Dashboards, Agenten-Panels.

#3659, #3661, #3662, #3663, #3664, #3665, #3666, #3667, #3710, #3840, #3850, #3939

(12 Vorgänge, davon 0 mit Befund)

---

## I · Kanäle & Oberflächen

Streaming, Chat-Anhänge per Drag & Drop, Live-Transkript, Spracheingabe im Eingabefeld, Quick-Tour, Epic Bedien-Konsistenz (#3721, 14 Pakete), Originalansicht als Lesemodus mit Gliederung, Dunkelmodus nach Style Guide.

#2304, #2312, #2615, #2633, #2828, #3490, #3553, #3565, PR#3567, PR#3569, PR#3573, PR#3574, #3626,
#3627, #3656, #3696, #3721, #3722, #3723, #3724, #3725, #3726, #3727, #3728, #3729, #3730, #3731,
#3740, #3741, #3742, #3743, PR#3749, PR#3752, PR#3792, PR#3793, PR#3796, #3872, #3874, #3876,
#3880, #3881, #3884

(42 Vorgänge, davon 1 mit Befund)

---

## J · Betrieb & Deployment

OCR-Image und -Dienst, Baselines zweimal neu gefaltet (#3693, #3941), Betriebsarchitekturen klein/mittel/groß (ADR-0075, ADR-0076), Failover-Erprobung mit replizierter Datenbank, Rolling-Update-Korrekturen.

#1439, #3504, #3598, #3600, #3602, #3633, #3693, #3717, PR#3720, PR#3790, #3805, #3806, #3807,
#3808, #3846, PR#3923, #3928, #3941

(18 Vorgänge, davon 3 mit Befund)

---

## K · Verwaltungs-Spezifika

DSGVO-Kontolöschung Stufe 1 (Anonymisierung), Agentenverzeichnis für die Personalvertretung, Manifest und Behördenunterlagen laufend an neue Funktionen angeglichen.

#3481, #3507, #3590, #3628, #3650, #3679, PR#3763, #3820, #3858, #3930

(10 Vorgänge, davon 0 mit Befund)

---

## T1 · Projektsetup, Build & Werkzeugkette

Code-Vereinfachung vor 0.1.0 (Backend und Frontend), CI-Laufzeit in Shards, Paketzyklen per Architekturtest, Pfadliste datenrelevanter Änderungen.

#921, #3499, #3502, #3508, #3620, #3685, PR#3689, #3691, PR#3769, #3816, #3821, #3824, #3825,
#3848, #3859, #3919, #3920, #3922, PR#3926, #3931

(20 Vorgänge, davon 1 mit Befund)

---

## T2 · Agenten-Organisation & Projektsteuerung

Epic #3512: Repo-Doku auf Code, ADR und Handbuch zurückgeschnitten, Spezifikationen leben im Epic; Agenten-Konfiguration bereinigt.

#3512, #3513, #3514, #3515, PR#3527, PR#3529, PR#3533, PR#3534, #3557, #3581

(10 Vorgänge, davon 0 mit Befund)

---

## T3 · Testinfrastruktur & E2E

E2E für Agenten, Texterkennung und Installationsassistent, neue Eval-Domäne Antwortqualität, Mock-Profile; dazu 43 automatisch geöffnete und geschlossene Alarm-Issues aus nächtlichen Läufen.

#1464, #3480, #3486, #3495, #3506, #3511, #3521, #3523, #3524, #3532, #3538, #3547, #3549, #3563,
#3571, #3575, #3577, #3579, PR#3580, #3606, #3615, #3619, #3622, #3623, #3624, #3625, #3641, #3642,
#3643, #3644, #3680, #3698, #3732, #3747, #3765, PR#3767, PR#3775, #3780, PR#3785, PR#3786,
PR#3789, PR#3791, #3794, PR#3795, PR#3799, PR#3800, #3803, #3809, #3812, #3813, #3814, #3830,
#3833, #3839, #3842, #3843, #3845, #3855, #3864, #3890, #3897, PR#3903, PR#3907, #3910

(64 Vorgänge, davon 1 mit Befund)

---

## V · Produktvision, Strategie & Konzeption

Roadmap statt Concepts (Phasen P1–P4), Monatsbericht Oktober.

#3482, #3516, PR#3531, PR#3596, PR#3669

(5 Vorgänge, davon 1 mit Befund)

---

## P · Projekt als Produkt: Öffentlichkeit, Demo & Governance

Webauftritt auf opaa.io, Handbuch als MkDocs-Website mit Zielgruppen-Kapiteln, Markenkonzept (Farben, Schreibweise „opaa“, Logo), Upgrade-Notiz 0.1.0.

#3478, #3483, #3493, #3517, #3525, PR#3539, PR#3540, PR#3541, PR#3542, PR#3543, PR#3544, PR#3545,
PR#3546, #3550, #3554, #3555, #3562, PR#3564, PR#3566, PR#3568, #3865, #3866, #3867, #3868, #3887,
#3913

(26 Vorgänge, davon 9 mit Befund)
