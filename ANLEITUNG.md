# Media Manager weiterbauen

Diese Anleitung ist für dich oder eine Person, die dir hilft. Du brauchst dafür kein Claude Pro, nur dein GitHub-Konto.

## Was ohne dein Zutun weiterläuft

Die App liegt bei GitHub Pages: https://syreleroy.github.io/media-manager/. Sie kostet nichts und hängt nicht an Claude. Deine Titel liegen nur auf deinen Geräten, deshalb ist die Sicherungsdatei wichtig: „Profil“, „Einstellungen“, dann „Sicherungsdatei speichern“.

## Eine fertige Änderung online stellen (Pull Request)

1. Speichere in der App zuerst eine Sicherungsdatei.
2. Öffne https://github.com/Syreleroy/media-manager/pulls, melde dich an und tippe auf den Pull Request.
3. Tippe unten auf „Merge pull request“ und dann auf „Confirm merge“.
4. Warte etwa zwei Minuten und öffne die App. Oben steht dann „Version … ist da“. Tippe auf „Aktualisieren“.

Das kostet nichts und geht auch am Handy im Browser.

## Privatmodus: nur für dich oder für alle

Die App ist gerade im Privatmodus. Auf Geräten, auf denen schon Titel liegen, läuft sie normal. Alle anderen brauchen den Zugangscode. Das hält Fremde fern, ist aber kein Tresor: Der Code der App bleibt bei GitHub sichtbar. Deine Titel stehen nirgends im Netz.

So veröffentlichst du sie wieder:

1. In `zugang.js` in der zweiten Zeile `true` durch `false` ersetzen: `var PRIVAT = false;`
2. In `version.js` und `sw.js` die Nummern erhöhen, wie unten beschrieben.
3. In `README.md` den Titel, den Kasten ganz oben und die Sätze zur privaten Testphase anpassen, dazu die Kurzbeschreibung rechts auf der Projektseite (Zahnrad neben „About“).

Mit `true` wird sie genauso wieder privat. Auf einem neuen Gerät erst den Code eingeben, dann unter „Profil“, „Sicherung“ deine Datei laden.

## Deine Titel sichern

- **Von selbst:** Die App legt jeden Tag, an dem du sie öffnest, eine Kopie an und behält die letzten sieben. Du findest sie unter „Profil“, „Sicherung“.
- **Mit einem Knopf:** „Profil“, dann „Jetzt sichern“. Lege die Datei in iCloud Drive, Google Drive oder schick sie dir selbst per Mail. Die App erinnert dich jede Woche daran, wenn sich etwas geändert hat.
- **Wichtig:** Lösche die App nicht vom Home-Bildschirm. Dann sind Titel und automatische Kopien weg, nur die Datei hilft noch.
- **Listen von IMDb, Letterboxd oder MyAnimeList:** „Profil“, „Sicherung“, „Datei auswählen“. Bei IMDb ist es die CSV-Datei, bei Letterboxd die ZIP-Datei, bei MyAnimeList die Dateien mit der Endung .xml.gz.
- **Neues Handy:** App installieren, „Profil“, „Sicherung“, „Sicherungsdatei laden“.

## Etwas ändern, ohne Programme zu installieren

1. Öffne https://github.com/Syreleroy/media-manager und melde dich an.
2. Tippe auf die Datei, dann auf den Stift („Edit this file“).
3. Ändere den Text und bestätige mit „Commit changes“.
4. Nach etwa einer Minute ist die Änderung online.

Bei jeder Änderung müssen zwei Dateien mit, sonst bekommt niemand das Update:

- `version.js`: die Nummer bei `"nr"` erhöhen und bei `"neu"` kurz sagen, was neu ist.
- `sw.js`: die Zahl in `media-manager-36` um eins erhöhen. Neue Dateien zusätzlich bei `FILES` eintragen.

## Etwas rückgängig machen

Auf der Projektseite auf die Zahl der „Commits“ tippen, die letzte gute Fassung öffnen und die betroffenen Dateien von dort übernehmen. Danach `version.js` und `sw.js` wieder erhöhen.

## Welche Datei macht was

| Datei | Aufgabe |
|---|---|
| `index.html` | Grundgerüst, lädt alle anderen Dateien |
| `app.css` | Aussehen |
| `aussehen.js` | Legt hell, dunkel, Schriftgröße und Kontrast schon vor dem ersten Bild fest |
| `app.js` | Seiten, Knöpfe und Abläufe |
| `store.js` | Speichert Titel, Ranglisten, eigene Listen, Statistik und Sicherungen auf dem Gerät |
| `sources.js` | Suche bei TVmaze, MangaBaka, Wikidata, Open Library, Nationalbibliothek und Podcast-Verzeichnissen |
| `scanner.js`, `strichcode.js` | ISBN-Scanner |
| `rueckblick.js` | Jahresrückblick |
| `kopien.js` | Tägliche automatische Kopien der Titelliste |
| `pictures.js` | Eigene Bilder |
| `tmdb.js` | Filmplakate von TMDB, nur mit eigenem Schlüssel |
| `profil.js` | Name, Figuren und Farben für das Profilbild |
| `lang.js`, `namen.js` | Sechs Sprachen. Der deutsche Text ist der Schlüssel |
| `beliebt.js`, `katalog.js`, `personen.js` | Fest eingebaute Titel und Namen |
| `uebersetzer.js`, `uebersetzer/` | Übersetzer auf dem Gerät |
| `sw.js` | Hält die App ohne Internet bereit und verteilt Updates |
| `zugang.js` | Privatmodus: sperrt die App für andere oder gibt sie frei |
| `version.js` | Versionsnummer und Neuigkeiten |

## Regeln, die gelten sollten

- Niemals Schlüssel, Passwörter oder die eigene Sicherungsdatei in das Projekt bei GitHub legen, es ist öffentlich.
- Die Seite „Quellen und Lizenzen“ und den Hinweis von TMDB nicht entfernen, das verlangen die Dienste.
- Die App kostenlos und ohne Werbung lassen. MangaBaka und TMDB erlauben nur nicht-kommerzielle Nutzung.
- Skripte nur als eigene Dateien einbinden, nie direkt in `index.html` oder von fremden Adressen. Die Schutzregel am Anfang von `index.html` blockiert alles andere.
- Text von fremden Diensten in `app.js` immer mit `esc(…)` ausgeben.
- Einfaches JavaScript ohne `?.` und `??` schreiben, sonst startet die App auf älteren iPads nicht.
- Neue Texte in `lang.js` in allen Sprachen ergänzen.
- Nach jeder Änderung auf große Schrift, starken Kontrast und VoiceOver achten.

## Am Computer ausprobieren, bevor es online geht

Das Projekt bei GitHub über „Code“, „Download ZIP“ herunterladen und entpacken. Im entpackten Ordner ein Terminal öffnen und `python3 -m http.server 8000` starten. Danach zeigt http://localhost:8000 die App. Ein Doppelklick auf `index.html` reicht nicht.

## Wenn etwas kaputtgeht

- **Suche findet nichts mehr:** Wahrscheinlich hat ein Dienst seine Adresse geändert. Die Abfragen stehen in `sources.js`.
- **Cover fehlen:** Meist ist der Dienst kurz weg. Die App versucht es von selbst wieder.
- **Update kommt nicht an:** Zahl in `sw.js` vergessen, oder App einmal ganz schließen und zweimal öffnen.

- **Nach einem Merge geht etwas nicht:** Den gemergten Pull Request öffnen und auf „Revert“ tippen, dann den neuen Pull Request mergen. Danach in `version.js` und `sw.js` eine höhere Nummer als zuletzt eintragen, sonst bemerken die Geräte die Änderung nicht.

## Mit einer KI weiterarbeiten

Das geht auch mit einem kostenlosen Zugang. Gib ihr diese Anleitung und nur die Datei, um die es geht. Lass dir immer die ganze geänderte Stelle zeigen und probiere sie aus, bevor sie online geht.

