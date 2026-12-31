# Media Manager weiterbauen

Diese Anleitung ist für dich oder eine Person, die dir hilft. Du brauchst dafür kein Claude Pro, nur dein GitHub-Konto.

## Was ohne dein Zutun weiterläuft

Die App liegt bei GitHub Pages: https://syreleroy.github.io/media-manager/. Sie kostet nichts und hängt nicht an Claude. Deine Titel liegen nur auf deinen Geräten, deshalb ist die Sicherungsdatei wichtig: „Profil“, „Einstellungen“, dann „Sicherungsdatei speichern“.

## Etwas ändern, ohne Programme zu installieren

1. Öffne https://github.com/Syreleroy/media-manager und melde dich an.
2. Tippe auf die Datei, dann auf den Stift („Edit this file“).
3. Ändere den Text und bestätige mit „Commit changes“.
4. Nach etwa einer Minute ist die Änderung online.

Bei jeder Änderung müssen zwei Dateien mit, sonst bekommt niemand das Update:

- `version.js`: die Nummer bei `"nr"` erhöhen und bei `"neu"` kurz sagen, was neu ist.
- `sw.js`: die Zahl in `media-manager-28` um eins erhöhen. Neue Dateien zusätzlich bei `FILES` eintragen.

## Etwas rückgängig machen

Auf der Projektseite auf die Zahl der „Commits“ tippen, die letzte gute Fassung öffnen und die betroffenen Dateien von dort übernehmen. Danach `version.js` und `sw.js` wieder erhöhen.

## Welche Datei macht was

| Datei | Aufgabe |
|---|---|
| `index.html` | Grundgerüst, lädt alle anderen Dateien |
| `app.css` | Aussehen |
| `app.js` | Seiten, Knöpfe und Abläufe |
| `store.js` | Speichert Titel, Ranglisten, eigene Listen, Statistik und Sicherungen auf dem Gerät |
| `sources.js` | Suche bei TVmaze, MangaBaka, Wikidata, Open Library, Nationalbibliothek und Podcast-Verzeichnissen |
| `scanner.js`, `strichcode.js` | ISBN-Scanner |
| `rueckblick.js` | Jahresrückblick |
| `pictures.js` | Eigene Bilder |
| `profil.js` | Name, Figuren und Farben für das Profilbild |
| `coverquellen.js` | Cover von TMDB, MyAnimeList und Apple Books, alles anfangs aus |
| `lang.js`, `namen.js` | Sechs Sprachen. Der deutsche Text ist der Schlüssel |
| `beliebt.js`, `katalog.js`, `personen.js` | Fest eingebaute Titel und Namen |
| `uebersetzer.js`, `uebersetzer/` | Übersetzer auf dem Gerät |
| `sw.js` | Hält die App ohne Internet bereit und verteilt Updates |
| `version.js` | Versionsnummer und Neuigkeiten |

## Regeln, die gelten sollten

- Niemals Schlüssel, Passwörter oder die eigene Sicherungsdatei in das Projekt bei GitHub legen, es ist öffentlich.
- Die Seite „Quellen und Lizenzen“ und den Hinweis von TMDB nicht entfernen, das verlangen die Dienste.
- Die App kostenlos und ohne Werbung lassen. MangaBaka und TMDB erlauben nur nicht-kommerzielle Nutzung.
- Bilder von Apple nur zusammen mit einem Link zu Apple zeigen, das verlangen die Bedingungen.
- MyAnimeList kommt über Jikan, eine inoffizielle Schnittstelle. Deshalb bleibt es ausgeschaltet, bis man es selbst einschaltet.
- Einfaches JavaScript ohne `?.` und `??` schreiben, sonst startet die App auf älteren iPads nicht.
- Neue Texte in `lang.js` in allen Sprachen ergänzen.
- Nach jeder Änderung auf große Schrift, starken Kontrast und VoiceOver achten.

## Am Computer ausprobieren, bevor es online geht

Im Ordner `app` ein Terminal öffnen und `python3 -m http.server 8000` starten. Danach zeigt http://localhost:8000 die App. Ein Doppelklick auf `index.html` reicht nicht.

## Die Tests

Der Ordner `tests` enthält die Prüfungen aus der Entwicklung. Sie brauchen Node, Chrome und `puppeteer-core`. Die Ordnernamen am Anfang jeder Datei (`/home/user/app`, `/tmp/…`) müssen an den eigenen Computer angepasst werden, sie laufen nicht sofort.

## Wenn etwas kaputtgeht

- **Suche findet nichts mehr:** Wahrscheinlich hat ein Dienst seine Adresse geändert. Die Abfragen stehen in `sources.js`.
- **Cover fehlen:** Meist ist der Dienst kurz weg. Die App versucht es von selbst wieder.
- **Update kommt nicht an:** Zahl in `sw.js` vergessen, oder App einmal ganz schließen und zweimal öffnen.

## Mit einer KI weiterarbeiten

Das geht auch mit einem kostenlosen Zugang. Gib ihr diese Anleitung und nur die Datei, um die es geht. Lass dir immer die ganze geänderte Stelle zeigen und probiere sie aus, bevor sie online geht.

