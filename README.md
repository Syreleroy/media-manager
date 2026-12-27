# Media Manager

Eine App für den Home-Bildschirm: Filme, Serien, Anime, Manga, Bücher, Podcasts und Spiele auf einer Watchlist sammeln, Folgen mitzählen, bewerten und ein Ranking führen.

Die Titel liegen nur auf dem eigenen Gerät. Es gibt kein Konto und keinen Server.

- Aufbau: reines HTML, CSS und JavaScript ohne Baukasten. `store.js` speichert, `sources.js` sucht, `beliebt.js` enthält die Auswahl zum Stöbern, `app.js` zeigt an.
- Ausprobieren: `python3 -m http.server` in diesem Ordner starten und `http://localhost:8000` öffnen.
- Serien und Anime: [TVmaze](https://www.tvmaze.com/api), Lizenz [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.de). Das gilt auch für diese Einträge in `beliebt.js`.
- Filme, Manga, Podcasts und Spiele: [Wikidata](https://www.wikidata.org/wiki/Wikidata:Licensing), CC0.
- Bücher sowie Cover für Bücher und Manga: [Open Library](https://openlibrary.org).
- Schrift: Inter (SIL Open Font License, siehe `fonts/LICENSE.txt`). Symbole: Lucide (ISC).
