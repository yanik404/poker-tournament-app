# Poker Tournament App

Eine schlanke, installierbare PWA für private Texas-Hold’em-Turniere. Sie berechnet einen gleichmässigen Startstack aus einem realen Poker-Set, erstellt einen passenden Blind-Plan und stellt eine grosse, handytaugliche Tournament Clock bereit.

## Funktionen

- Das Info-Symbol am Saldo zeigt den Rechenweg in CHF. Tippe auf „Saldo vorher“, um frühere Runden mit der jeweiligen Teamaufteilung zu prüfen. Bei einer Korrektur reicht die Vorschau bis zur bearbeiteten Runde. In der Rangliste zählen die gespeicherten Runden aller Turniere unter demselben Namen. Zahlungen verändern den offenen Betrag, der Spielgewinn bleibt gleich.

- Chip-Berechnung für den vorhandenen Bestand: 100× 25/50/100, 50× 500/1000. Die 5er bleiben bei neuen Turnieren im Koffer. Alle Spieler bekommen gleich viele Chips jeder Farbe. Die Startblinds lassen sich mit diesen Chips legen.
- Blind-Struktur passend zu Startstack, Turnierdauer, Leveldauer und optionaler Pause nach 60 Minuten.
- Grossformatige Uhr mit Start, Pause, Weiter, Level vor/zurück und einstellbarer Restzeit. „Unterbrechen“ sichert die pausierte Runde mit allen Spielern.
- Signalton und Vibration beim automatischen Levelwechsel (falls das Gerät dies unterstützt).
- Persistente Wiederaufnahme: Einstellungen, Struktur, Level, Restzeit und Pausenstatus werden in `localStorage` gespeichert. Die Uhr verwendet einen absoluten Endzeitpunkt, damit ein Reload oder geschlossener Browser korrekt berücksichtigt wird.
- Turnierkasse mit Spielernamen, frei wählbarem Buy-in und einstellbaren Anteilen (standardmässig 50/30/20, zu zweit 100/0).
- Ab vier Spielern sind Zweierteams möglich. Bei ungerader Spielerzahl gibt es genau ein Dreierteam. Der Team-Pot wird pro Spieler erhoben, damit alle exakt gleich viel einzahlen, und vollständig dem Gewinnerteam gutgeschrieben.
- Jede Runde aktualisiert die Turniersalden. Ein neues Turnier beginnt bei null. Der lokale Verlauf pro Name wird separat gespeichert. Alte Spielstände können frühere Salden enthalten und werden entsprechend gekennzeichnet.
- Klarer Rundenabschluss: „Runde beenden“ öffnet die Platzierungen und den Teamgewinner. Danach lässt sich direkt die nächste Runde mit neuen Pot-Beträgen starten oder das Turnier mit einem Zahlungsvorschlag abschliessen.
- Offline-PWA mit Service Worker, Web-App-Manifest und eigenem Poker-Icon.

## Am Spielabend

- Im Plan lassen sich Sitze und Startdealer auslosen. Bei aktivem Team-Pot können auch die Teams ausgelost und anschliessend angepasst werden.
- Auf der Uhr öffnet die Spielerzahl die Tischansicht. „Raus“ und „Zurück“ ändern die verbleibende Spielerzahl und den Durchschnittsstack. Wenn eine Person übrig ist, schlägt die App die Platzierungen vor. Eine Änderung der Ausscheidungen aktualisiert das vorgeschlagene Podium. Das gewählte Gewinnerteam bleibt erhalten. Die nächste Runde startet wieder mit allen Spielern.
- Die sichtbare, laufende Uhr fordert automatisch eine Bildschirmsperre gegen das Einschlafen an. Die Tischansicht zeigt, ob der Browser sie gewährt. Beim Pausieren wird sie freigegeben.
- Hinweise im Plan und auf der Uhr zeigen, wann einzelne Chipwerte für alle weiteren Blinds entbehrlich sind. Der Startwechsel berücksichtigt jeden einzelnen Startstack. Spätere Mengen im Plan sind Obergrenzen für den Tisch. Auf der Uhr die Spielerzahl antippen und „Pro Spieler wechseln“ öffnen. Nur die tatsächlich angebotenen Chips je Person eintragen. Die App zeigt den wertgleichen Tausch und die Restchips an. Erst nach dem Tausch bestätigen. Nur gebuchte Wechsel verändern den tatsächlichen Bestand. Spätere Teilwechsel werden daraus berechnet. Im Wechselprotokoll sind die einzelnen Mengen gespeichert. Beim Zurückspringen über eine Wechselgrenze zeigt die Uhr den Rücktausch an. Ein bestätigter Rücktausch entfernt die entsprechende Buchung. Zu Beginn jeder Runde wird der Chipbestand neu initialisiert.
- In der Schlussabrechnung einzelne Zahlungen abhaken oder wieder öffnen. Ein schneller zweiter Tipp an derselben Stelle wird unterdrückt. Bei Namensgleichheit erhält die Kasse einen Zusatz. Der kopierbare Text unterscheidet offene und bereits bezahlte Beträge. „In WhatsApp öffnen“ übergibt den Text an WhatsApp. Empfänger und Versand wählst du dort selbst.
- Auf der Startseite und am Turnierende zeigt die Rangliste alle im Browser gespeicherten Runden einschliesslich der Sicherungen. Gleiche Namen zählen zusammen. Siege entsprechen ersten Plätzen, Gewinn und Verlust den positiven und negativen Rundensalden inklusive Team-Pot. Auch ohne Hauptpot lässt sich ein Sieger angeben. Alte Überträge ohne Rundendetails zählen hier nicht mit.

## Lokale Installation

```bash
npm install
npm run dev
```

Für einen Produktionsbuild:

```bash
npm run build
```

Tests ausführen:

```bash
npm test
```

## Als App installieren

Die Seite einmal im Browser öffnen. In Chrome auf Android erscheint üblicherweise **„App installieren“** im Browser-Menü; alternativ den Hinweis auf dem Startbildschirm verwenden. Die App wird im Fullscreen-Modus gestartet. Nach dem ersten Aufruf sind die App-Dateien offline im Cache verfügbar.

## Projektstruktur

- `src/logic/` – Chip-Verteilung, Blind-Plan und Speicherung
- `src/hooks/` – robuste, endzeitpunktbasierte Timer-Logik
- `src/components/` – Setup, Plan und Tournament Clock
- `src/types/` – gemeinsame TypeScript-Typen

## Hinweise zur Turnierlogik

Die App berechnet die Blinds aus dem tatsächlichen Startstack und der Spielerzahl. Ziel für den letzten Big Blind ist ungefähr ein Zwanzigstel aller Punkte. Damit hätten bei zwei verbleibenden Spielern beide im Durchschnitt etwa zehn Big Blinds. Die Uhr gibt den Zeitplan vor. Wann das Spiel tatsächlich endet, hängt von den Händen ab.

Der Plan startet frühestens bei 25/50. Alle Blinds sind Vielfache von 25. Bei wenigen Levels steigen die Einstiegsblinds, damit sich die Blinds pro Stufe höchstens verdoppeln. Die App passt die Leveldauer an, falls weniger als 20 Big Blinds zum Start oder zu viele Stufen für eine kleine Runde geplant wären. Die Gesamtdauer bleibt gleich. Alte Pläne werden neu berechnet. Laufende Runden mit unpassenden Blinds lassen sich nach der aktuellen Hand über „Auf 25er-Blinds umstellen“ anpassen.

Die optionale Pause beginnt nach 60 Spielminuten und zählt zur Gesamtdauer. Sie belegt keine Levelnummer. Bei einer Stunde entfällt die Pause. Angefangene letzte Levels nutzen die Restzeit. Die Uhr berücksichtigt auch mehrere verpasste Levels. Ton und Vibration können im Hintergrund vom Gerät blockiert werden. Nach dem erneuten Öffnen einmal tippen.

Beim Speichern verteilt die App die Einsätze auf ganze Rappen. Bei gleichen Bruchteilen entscheidet die Reihenfolge der Plätze bzw. der Teammitglieder. Mit „Nächste Runde“ bleiben die Salden und Spieler erhalten. Die Kasse und offene Einsätze werden getrennt abgerechnet.

## Spielstände und Auszahlung

- Eine laufende Folgerunde lässt sich mit „Runde abbrechen & abrechnen“ auf der Uhr oder bei der Ergebniseingabe verwerfen. Nur gespeicherte Runden zählen. Bereits kassierte Einsätze der abgebrochenen Runde bitte zurückgeben.
- Die Anzeige zählt ganze Sekunden. Beim Pausieren und Fortsetzen bleibt die Restzeit auf Millisekunden genau erhalten.

- Nach der geplanten Zeit läuft die Uhr mit den letzten Blinds weiter und zeigt die Verlängerung an. Die Runde endet erst mit der manuellen Abrechnung. „Zeit ändern“ pausiert während der Eingabe und passt nur das aktuelle Level an.
- „Nächste Runde“ behält Spieler, bisherige Ergebnisse und Salden. Die Dauer lässt sich zwischen 1 und 8 Stunden in halbstündigen Schritten wählen. Die App berechnet den Startstack und den Blindplan neu. Aktive Teams werden neu ausgelost. Auch aus der Abrechnung ist eine weitere Runde möglich.
- Namen und noch offene Ergebnisse bleiben beim Neuladen im Browserprofil gespeichert. Auch nach dem Erstellen eines neuen Plans bleiben frühere Turniere über die Startseite und den neuen Plan erreichbar. Nach mehreren Neustarts stehen ältere Sicherungen unter „Weitere Spielstände“. Das Archiv liegt im lokalen Browserspeicher. Ein gelöschter Browserspeicher lässt sich damit nicht wiederherstellen.
- Wenn der Browser Web Locks unterstützt, bedient nur ein Fenster die Uhr. Andere Fenster zeigen den Stand an. „Hier übernehmen“ wechselt die Steuerung. Ohne Web Locks prüft die App vor dem Speichern, ob sich der Stand inzwischen verändert hat.
- Bei der Übernahme älterer Spielstände fragt die App nach, bevor sie alte Beträge zusätzlich berücksichtigt. Laufende Uhren behalten ihren bisherigen Plan. Frühere Runden ohne gespeicherte Einzelergebnisse lassen sich nicht nachträglich bearbeiten.
- Bei „Am Ende verrechnen“ bleiben alle Einsätze bis zur Schlussabrechnung offen. Bei „Einsätze in der Kasse“ zahlt die Kasse am Schluss die gesamten Gewinne aus. Die Zahlungsart gilt pro Runde. Abgehakte Zahlungen werden bei Korrekturen mitgerechnet. Beim Ändern der Zahlungsart prüfen, welche Einsätze tatsächlich in der Kasse liegen.
- Nur bezahlte Plätze und ein Team mit positivem Team-Pot müssen eingetragen werden. „Ergebnis korrigieren“ ersetzt die ursprüngliche Buchung. Auch auf der Abschlussseite lassen sich einzelne Runden korrigieren.

Beim Laden berechnet die App die Salden auf ganze Rappen aus den gespeicherten Runden und getrennt gesicherten Überträgen. Bereits markierte Zahlungen bleiben separat erhalten. Nicht rekonstruierbare Überträge werden zur Prüfung zurückgestellt. Fehlerhafte Sitzordnungen und Ausscheidungslisten setzt die App beim Laden mit einem Hinweis zurück. Unlesbare Turniere werden einzeln ausgelassen. Vor dem ersten Speichern eines reparierten Spielstands legt die App die ursprünglichen Daten unter einem separaten Schlüssel im lokalen Browserspeicher ab.

## Prüfung

Die Tests decken alle 3’240 Kombinationen aus 2–25 Spielern, 1–8 Stunden in 30-Minuten-Schritten, 10/15/20 Minuten Leveldauer und 0/5/10 Minuten Pause ab. Weitere Tests prüfen die Uhr, Preise, Teams und Zahlungsvorschläge. Für einen Offline-Test zuerst den Produktionsbuild über die Vorschau öffnen und den Service Worker aktivieren lassen. Bei neuen Releases den Cache-Namen in public/sw.js ändern.
