(function () {
  var MANY = { Film: "Filme", Serie: "Serien", Anime: "Anime", Manga: "Manga", Buch: "Bücher", Podcast: "Podcasts", Spiel: "Spiele" };
  var UNIT = { Serie: "Folge", Anime: "Folge", Podcast: "Folge", Manga: "Kapitel", Buch: "Seite", Spiel: "Stunde" };
  var DID = { Serie: "Folge gesehen", Anime: "Folge gesehen", Podcast: "Folge gehört", Manga: "Kapitel gelesen", Spiel: "Stunde gespielt" };
  var COLORS = ["#38434f", "#2f6b62", "#6e2328", "#6b5a2e", "#3f6a45", "#a5522f", "#4d4a63", "#2d5a78"];
  var $nav = document.getElementById("nav"), $main = document.getElementById("main"), $toast = document.getElementById("toast");
  var view = { tab: {}, genre: {}, find: "", q: "", kind: "", hits: {}, mood: { kind: "", short: false }, pick: null, year: null, manual: false };
  var SOURCES = 'Serien und Anime von <a href="https://www.tvmaze.com" target="_blank" rel="noopener">TVmaze</a>, Lizenz <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.de" target="_blank" rel="noopener">CC BY-SA 4.0</a>. '
    + 'Filme, Manga, Podcasts und Spiele von <a href="https://www.wikidata.org" target="_blank" rel="noopener">Wikidata</a>. Bücher und Cover für Bücher und Manga von <a href="https://openlibrary.org" target="_blank" rel="noopener">Open Library</a>. '
    + 'Beschreibungen von <a href="https://de.wikipedia.org" target="_blank" rel="noopener">Wikipedia</a>, Lizenz CC BY-SA 4.0. Bewertungen von IMDb, Rotten Tomatoes und Metacritic stehen so in Wikidata und können älter sein. '
    + "Wikidata hat keine Cover. Bei Filmen, Podcasts und Spielen erscheint der Schriftzug von Wikimedia Commons, wenn es einen gibt. Du kannst unter „Angaben ändern“ selbst eine Bildadresse eintragen.";
  var demo = window.PRIVATE; // nur in der privaten Fassung bei Claude gesetzt, siehe privat.js
  var standalone = window.navigator.standalone || (window.matchMedia && matchMedia("(display-mode: standalone)").matches);
  var ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

  function esc(s) {
    return String(s === null || s === undefined ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function icon(n) {
    return '<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICONS[n] + "</svg>";
  }
  // Seiten heißen #alle, #k-Film oder #t-<Kennung>.
  function link(to) { return "#" + (to ? to.split("/").map(encodeURIComponent).join("-") : "start"); }
  function cover(o, cls) {
    var n = 0;
    for (var i = 0; i < o.title.length; i++) n = (n * 31 + o.title.charCodeAt(i)) % 9973;
    var logo = !o.cover && o.logo && !demo; // ohne Cover hilft der Schriftzug des Titels
    if (logo) return '<div data-cover-of="' + esc(o.id || "") + '" data-size="' + (cls || "") + '" class="cover logo ' + (cls || "") + '" style="background-color:' + COLORS[n % COLORS.length] + '"><b aria-hidden="true">' + esc(o.title) + "</b>" + icon(o.kind)
      + '<img loading="lazy" src="https://commons.wikimedia.org/wiki/Special:FilePath/' + encodeURIComponent(o.logo) + '?width=330" alt=""></div>';
    return '<div data-cover-of="' + esc(o.id || "") + '" data-size="' + (cls || "") + '" class="cover ' + (cls || "") + '" style="background-color:' + COLORS[n % COLORS.length] + '"><b aria-hidden="true">' + esc(o.title) + "</b>" + icon(o.kind)
      + (o.cover ? "<img " + (demo ? 'data-cover="' : 'loading="lazy" referrerpolicy="no-referrer" src="') + esc(o.cover) + '" alt="">' : "") + "</div>";
  }
  function bar(o) {
    return o.total ? '<div class="bar"><i style="width:' + Math.round(o.now / o.total * 100) + '%"></i></div>' : '<div class="bar none"></div>';
  }
  function place(o) {
    if (!UNIT[o.kind]) return "";
    return UNIT[o.kind] + " " + o.now + (o.total ? " von " + o.total : "");
  }
  function info(o) { return esc(o.kind + (o.year ? ", " + o.year : "")); }
  function amount(n, one, many) { return n + " " + (n === 1 ? one : many); }
  function size(o) { // "5 Staffeln, 62 Folgen"
    if (o.kind !== "Serie" && o.kind !== "Anime") return "";
    return [o.seasons ? amount(o.seasons, "Staffel", "Staffeln") : "", o.total ? amount(o.total, "Folge", "Folgen") : ""].filter(Boolean).join(", ");
  }
  function tile(o) {
    return '<a class="tile" href="' + link("t/" + o.id) + '">' + cover(o) + "<strong>" + esc(o.title) + "</strong><span>" + info(o)
      + (o.rating ? '<em class="score">' + icon("star") + o.rating + "</em>" : "") + (size(o) ? "<br>" + size(o).replace(/(\d) /g, "$1\u00a0") : "") + "</span></a>";
  }
  function chip(label, on, action, value) {
    return '<button type="button" class="chip" aria-pressed="' + !!on + '" data-do="' + action + '" data-v="' + esc(value) + '">' + esc(label) + "</button>";
  }
  function recent(a, b) { return b.changed - a.changed; }
  function newest(a, b) { return b.added - a.added; }

  // ---------- Navigation ----------
  function drawNav(path) {
    function a(to, ic, name, cls) {
      var on = path === to || (to === "" && path === "") || (cls === "phone kinds" && path.indexOf("k/") === 0);
      return '<a class="' + (cls || "") + '" href="' + link(to) + '"' + (on ? ' aria-current="page"' : "") + ">" + icon(ic) + "<span>" + name + "</span></a>";
    }
    $nav.innerHTML = '<div class="brand">Media Manager</div>' + a("", "home", "Start") + a("alle", "grid", "Alle Medien")
      + KINDS.map(function (k) { return a("k/" + k, k, MANY[k], "wide"); }).join("") + "<hr>"
      + a("neu", "plus", "Hinzufügen", "phone add") + a("heute", "dice", "Was heute?") + a("jahr", "trophy", "Jahresrückblick", "wide")
      + a("mehr", "cog", "Einstellungen", "wide") + a("mehr", "cog", "Mehr", "phone");
  }

  // ---------- Seiten ----------
  function pageStart() {
    var on = Store.all().filter(function (i) { return i.state === "In-progress"; }).sort(recent);
    var html = top();
    if (demo && demo.waiting() && !Store.all().length) return html + install();
    if (!Store.all().length) return html + install() + empty("Noch keine Titel", "Füge den ersten Film, die erste Serie oder ein Buch hinzu. Hast du eine Sicherungsdatei, kannst du sie in den Einstellungen laden.");
    html += install();
    if (on.length) html += "<h2>Weiterschauen</h2><div class=\"going\">" + on.slice(0, 6).map(going).join("") + "</div>";
    return html + "<h2>Meine Medien</h2>" + shelf("start", Store.all());
  }
  function going(o) {
    var fast = DID[o.kind];
    return '<div class="go"><a href="' + link("t/" + o.id) + '" aria-label="' + esc(o.title) + '">' + cover(o, "small") + '</a><div><a href="' + link("t/" + o.id) + '"><strong>' + esc(o.title)
      + "</strong><span>" + esc(o.kind) + (UNIT[o.kind] ? ", " + place(o) : "") + "</span></a>" + bar(o)
      + (fast ? '<button type="button" class="more" data-do="step" data-id="' + o.id + '" data-v="1">' + icon("plus") + fast + "</button>"
        : o.kind === "Film" ? '<button type="button" class="more" data-do="state" data-id="' + o.id + '" data-v="Completed">' + icon("check") + "Fertig gesehen</button>"
        : '<a class="more" href="' + link("t/" + o.id) + '">Seite eintragen</a>') + "</div></div>";
  }
  function top() {
    return '<div class="top"><label class="search">' + icon("search") + '<input type="search" id="find" placeholder="In meinen Titeln suchen" aria-label="In meinen Titeln suchen" autocomplete="off" value="' + esc(view.find) + '"></label>'
      + '<a class="primary" href="' + link("neu") + '">' + icon("plus") + "Titel hinzufügen</a></div><div id=\"found\"></div>";
  }
  function install() {
    if (demo) return '<div id="sync">' + demo.warning() + "</div>";
    if (standalone || (!ios && Store.all().length)) return "";
    return '<div class="hint"><strong>Leg die App zuerst auf deinen Home-Bildschirm.</strong> ' + (ios
      ? "Tippe in Safari auf Teilen und dann auf „Zum Home-Bildschirm“. Die App auf dem Home-Bildschirm hat ihre eigene Liste, trage deine Titel deshalb dort ein."
      : "Öffne das Menü deines Browsers und wähle „App installieren“ oder „Zum Startbildschirm hinzufügen“.") + "</div>";
  }
  function empty(head, body) {
    return '<div class="empty"><h2>' + head + "</h2><p>" + body + '</p><a class="primary" href="' + link("neu") + '">' + icon("plus") + "Titel hinzufügen</a></div>";
  }
  function shelf(key, items) {
    var tab = view.tab[key] || "Watchlist", genre = view.genre[key] || "", names = {};
    items.forEach(function (i) { i.genres.forEach(function (g) { names[g] = 1; }); });
    if (genre && !names[genre]) genre = view.genre[key] = "";
    var tabs = (key === "alle" ? ["Alle"] : []).concat(STATES);
    if (key === "alle" && !view.tab[key]) tab = "Alle";
    var show = items.filter(function (i) { return (tab === "Alle" || i.state === tab) && (!genre || i.genres.indexOf(genre) >= 0); }).sort(newest);
    return '<div class="tabs" data-key="' + esc(key) + '">' + tabs.map(function (s) {
      var n = s === "Alle" ? items.length : items.filter(function (i) { return i.state === s; }).length;
      return '<button type="button" aria-pressed="' + (s === tab) + '" data-do="tab" data-v="' + s + '">' + s + " <small>" + n + "</small></button>";
    }).join("") + "</div>" + (Object.keys(names).length ? '<label class="pick">Genre <select data-change="genre" data-key="' + esc(key) + '"><option value="">Alle</option>'
      + Object.keys(names).sort().map(function (g) { return "<option" + (g === genre ? " selected" : "") + ">" + esc(g) + "</option>"; }).join("") + "</select></label>" : "")
      + (show.length ? '<div class="grid">' + show.map(tile).join("") + "</div>" : '<p class="quiet">Hier ist noch nichts.</p>');
  }
  function kindsRow() {
    return '<div class="kinds">' + KINDS.map(function (k) { return '<a href="' + link("k/" + k) + '">' + icon(k) + MANY[k] + "</a>"; }).join("") + "</div>";
  }
  function pageAll() { return top() + "<h1>Alle Medien</h1>" + kindsRow() + shelf("alle", Store.all()); }
  function pageKind(kind) {
    var items = Store.all().filter(function (i) { return i.kind === kind; }), best = Store.ranked(kind);
    if (!items.length) return "<h1>" + MANY[kind] + "</h1>" + empty("Noch nichts hier", "Unter „Titel hinzufügen“ kannst du suchen oder in beliebten Titeln stöbern.");
    return "<h1>" + MANY[kind] + "</h1>" + (best.length ? "<h2>Top Ranking</h2><ol class=\"rank\">" + best.map(function (o, n) {
      return "<li><b>" + (n + 1) + '</b><a href="' + link("t/" + o.id) + '">' + cover(o, "tiny") + "<strong>" + esc(o.title) + "</strong></a>"
        + '<button type="button" class="round" aria-label="' + esc(o.title) + ' höher" data-do="rank" data-v="-1" data-id="' + o.id + '"' + (n ? "" : " disabled") + ">" + icon("up") + "</button>"
        + '<button type="button" class="round" aria-label="' + esc(o.title) + ' tiefer" data-do="rank" data-v="1" data-id="' + o.id + '"' + (n < best.length - 1 ? "" : " disabled") + ">" + icon("down") + "</button></li>";
    }).join("") + "</ol>" : "") + shelf(kind, items);
  }
  function pageTitle(id) {
    var o = Store.get(id);
    if (!o) return empty("Diesen Titel gibt es nicht mehr", "Er wurde vielleicht gelöscht.");
    var stars = "";
    for (var n = 1; n <= 10; n++) stars += '<button type="button" class="' + (n <= o.rating ? "on" : "") + '" aria-label="' + n + ' von 10" aria-pressed="' + (n === o.rating) + '" data-do="rate" data-id="' + id + '" data-v="' + n + '">' + icon("star") + "</button>";
    return '<div class="one"><button type="button" class="back" data-do="back">' + icon("back") + 'Zurück</button><div class="head">' + cover(o, "mid") + "<div><h1>" + esc(o.title) + "</h1><p>" + info(o)
      + (size(o) ? "<br>" + size(o) : "") + (o.minutes ? "<br>" + o.minutes + " Minuten" : "") + (o.by ? "<br>" + esc(o.by) : "") + (o.genres.length ? "<br>" + esc(o.genres.join(", ")) : "") + "</p></div></div>"
      + '<h3>Status</h3><div class="seg">' + STATES.map(function (s) { return '<button type="button" aria-pressed="' + (s === o.state) + '" data-do="state" data-id="' + id + '" data-v="' + s + '">' + s + "</button>"; }).join("") + "</div>"
      + (UNIT[o.kind] ? "<h3>Fortschritt</h3><div class=\"steps\">"
        + '<button type="button" class="round" aria-label="Eins zurück" data-do="step" data-id="' + id + '" data-v="-1">' + icon("minus") + "</button><label>" + UNIT[o.kind]
        + ' <input type="number" inputmode="numeric" min="0" value="' + o.now + '" data-change="now" data-id="' + id + '">' + (o.total ? " von " + o.total : "") + "</label>"
        + '<button type="button" class="round" aria-label="Eins weiter" data-do="step" data-id="' + id + '" data-v="1">' + icon("plus") + "</button></div>" + bar(o) : "")
      + '<div id="episodes">' + episodeBox(o) + "</div>"
      + "<h3>Bewertung" + (o.rating ? ": " + o.rating + " von 10" : "") + '</h3><div class="stars">' + stars + "</div>"
      + (o.state === "Completed" ? '<h3><label for="done">Beendet am</label></h3><input type="date" id="done" value="' + o.done + '" data-change="done" data-id="' + id + '">' : "")
      + '<h3>Top Ranking</h3><button type="button" class="plain" data-do="ranked" data-id="' + id + '">' + (o.rank ? "Platz " + o.rank + " bei " + MANY[o.kind] + ", aus dem Ranking nehmen" : "Ins Ranking für " + MANY[o.kind] + " aufnehmen") + "</button>"
      + '<h3><label for="note">Notiz</label></h3><textarea id="note" rows="3" placeholder="Notiz schreiben" data-type="note" data-id="' + id + '">' + esc(o.note) + "</textarea>"
      + '<div id="info">' + infoBox(o) + "</div>"
      + (o.link ? '<p><a class="more" href="' + esc(o.link) + '" target="_blank" rel="noopener noreferrer">' + icon("link") + "Seite zum Titel öffnen</a></p>" : "")
      + '<details><summary>Angaben ändern</summary><form data-form="edit" data-id="' + id + '">' + fields(o) + '<button class="primary">Speichern</button></form></details>'
      + '<button type="button" class="danger" data-do="remove" data-id="' + id + '">' + icon("trash") + "Titel löschen</button></div>";
  }

  // ---------- Staffeln und Folgen ----------
  var shows = {}, unfold = {}; // geladene Folgen und was gerade aufgeklappt ist, je Titel
  function hasEpisodes(o) { return !demo && (o.kind === "Serie" || o.kind === "Anime"); }
  function inSeasons(all) { // [{ season, from, list }], "from" ist die Zahl der Folgen davor
    var out = [];
    all.forEach(function (e, n) {
      var s = out[out.length - 1];
      if (!s || s.season !== e.season) out.push(s = { season: e.season, from: n, list: [] });
      s.list.push(e);
    });
    return out;
  }
  function seasonName(n) { return n > 1900 ? "Jahr " + n : "Staffel " + n; } // manche Serien zählen nach Jahren
  function dateText(d) { return d.split("-").reverse().map(Number).join("."); }
  function episodeBox(o) {
    var got = shows[o.id], fold = unfold[o.id] || {};
    if (!hasEpisodes(o) || !got) return "";
    var head = "<h3>Staffeln und Folgen</h3>";
    if (got.wait) return head + '<p class="quiet">Wird geladen</p>';
    if (got.error) return head + '<p class="quiet">Die Folgen lassen sich gerade nicht laden. <button type="button" class="more" data-do="episodes" data-id="' + o.id + '">Noch einmal versuchen</button></p>';
    if (!got.list.length) return "";
    var can = o.total === got.list.length, today = Store.today(); // sonst passt der Fortschritt nicht zu dieser Zählung
    return head + '<div class="seasons">' + inSeasons(got.list).map(function (s) {
      var seen = Math.max(0, Math.min(o.now - s.from, s.list.length)), on = fold.season === s.season, end = s.from + s.list.length;
      return '<section><button type="button" class="season" aria-expanded="' + on + '" data-do="season" data-id="' + o.id + '" data-v="' + s.season + '"><strong>' + seasonName(s.season) + "</strong><span>"
        + (can && seen ? seen + " von " + s.list.length + " gesehen" : amount(s.list.length, "Folge", "Folgen")) + "</span>" + icon(on ? "up" : "down") + "</button>"
        + (on ? (can && seen < s.list.length ? '<button type="button" class="more" data-do="seen" data-id="' + o.id + '" data-v="' + end + '">' + icon("check") + "Ganze Staffel gesehen</button>" : "")
          + "<ol>" + s.list.map(function (e, n) {
            var nr = s.from + n + 1, done = nr <= o.now, more = fold.episode === nr, late = e.date > today;
            var name = "Folge " + (e.number || n + 1), when = e.date ? (late ? "ab " : "") + dateText(e.date) : "noch ohne Termin";
            return '<li><div class="episode"><button type="button" class="about" aria-expanded="' + more + '" data-do="episode" data-id="' + o.id + '" data-v="' + nr + '"><span>' + name + ", " + when + "</span><strong>" + esc(e.title || name) + "</strong></button>"
              + (can ? '<button type="button" class="round' + (done ? " on" : "") + '" aria-pressed="' + done + '" aria-label="' + name + ' gesehen" data-do="seen" data-id="' + o.id + '" data-v="' + (o.now === nr ? nr - 1 : nr) + '">' + icon("check") + "</button>" : "") + "</div>"
              + (more ? '<div class="plot">' + (e.text ? '<p lang="en">' + esc(e.text) + '</p><a class="more" target="_blank" rel="noopener noreferrer" href="https://translate.google.com/?sl=en&amp;tl=de&amp;op=translate&amp;text=' + encodeURIComponent(e.text) + '">Auf Deutsch übersetzen</a>'
                : '<p class="quiet">Zu dieser Folge gibt es noch keinen Text.</p>') + "</div>" : "") + "</li>";
          }).join("") + "</ol>" : "") + "</section>";
    }).join("") + '</div><p class="quiet source">Folgen: <a href="' + esc(got.link) + '" target="_blank" rel="noopener">TVmaze</a>, Lizenz <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.de" target="_blank" rel="noopener">CC BY-SA 4.0</a></p>';
  }
  function loadEpisodes(id, again) {
    var o = Store.get(id);
    if (!o || !hasEpisodes(o) || shows[id] && !again) return;
    function show() {
      if (path() === "t/" + id) draw(true);
    }
    shows[id] = { wait: true };
    document.getElementById("episodes").innerHTML = episodeBox(o);
    Sources.episodes(o).then(function (r) {
      var now = Store.get(id), all = r.list.length;
      shows[id] = r;
      if (!now || !all) return show();
      // Nur bei sicherer Zuordnung die gespeicherte Zahl berichtigen, sonst nur eine fehlende ergänzen.
      Store.setInfo(id, r.sure || !now.total ? { total: all, seasons: r.seasons, now: Math.min(now.now, all) } : {});
      if (!unfold[id]) { // die Staffel mit der nächsten Folge aufklappen
        var next = r.list[Math.min(now.now, all - 1)];
        unfold[id] = { season: next.season };
      }
      show();
    }, function () { shows[id] = { error: true }; show(); });
  }
  function infoBox(o) {
    var story = o.about || o.text;
    return (o.scores.length ? '<h3>Bewertungen anderer</h3><ul class="scores">' + o.scores.map(function (s) {
        return "<li><span>" + esc(s.by) + "</span><strong>" + esc(s.value) + "</strong>" + (s.at ? "<small>" + esc(s.at) + "</small>" : "") + "</li>";
      }).join("") + "</ul>" : "")
      + (story ? '<h3>Worum es geht</h3><p class="story">' + esc(story) + "</p>" : "")
      + (!o.cover && o.logo ? '<p class="quiet source">Schriftzug: <a href="https://commons.wikimedia.org/wiki/File:' + encodeURIComponent(o.logo) + '" target="_blank" rel="noopener">Wikimedia Commons</a></p>' : "")
      + (o.about ? '<p class="quiet source">Text: <a href="' + esc(o.aboutLink) + '" target="_blank" rel="noopener">Wikipedia</a>, Lizenz <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.de" target="_blank" rel="noopener">CC BY-SA 4.0</a></p>' : "");
  }
  // Beim Öffnen eines Titels nachladen, danach reicht einmal im Monat. Ohne Netz bleibt alles, wie es ist.
  var asking = {}, LOGOS = 1798403400000; // vor Version 1.3 geladene Infos kennen noch keine Schriftzüge
  function loadInfo(id) {
    var o = Store.get(id);
    if (demo || !o || !o.src || asking[id] || Date.now() - o.checked < 2592000000 && o.checked > LOGOS) return;
    asking[id] = true;
    Sources.info(o).then(function (r) {
      asking[id] = !r.complete; // nach einem Fehler erst beim nächsten Start der App noch einmal fragen
      Store.setInfo(id, r.found, r.complete);
      var box = document.getElementById("info");
      if (box && path() === "t/" + id) box.innerHTML = infoBox(Store.get(id) || o);
      if (!o.cover && r.found.logo) [].forEach.call(document.querySelectorAll('[data-cover-of="' + id + '"]'), function (c) { c.outerHTML = cover(Store.get(id) || o, c.getAttribute("data-size")); });
    });
  }
  // Titel ohne Bild nach und nach ergänzen, langsam, damit Wikidata nicht bremst.
  function fillLogos() {
    var next = Store.all().filter(function (o) { return o.src && !o.cover && !o.logo && !asking[o.id] && o.checked < LOGOS; })[0];
    if (!next || demo) return;
    loadInfo(next.id);
    setTimeout(fillLogos, 6000);
  }
  function fields(o) {
    function f(name, label, value, type) { return "<label>" + label + '<input name="' + name + '" type="' + (type || "text") + '"' + (type === "number" ? ' min="0" inputmode="numeric"' : "") + (name === "title" ? " required" : "") + ' value="' + esc(value) + '"></label>'; }
    return f("title", "Titel", o.title) + '<label>Kategorie<select name="kind">' + KINDS.map(function (k) { return "<option" + (k === o.kind ? " selected" : "") + ">" + k + "</option>"; }).join("") + "</select></label>"
      + f("year", "Jahr", o.year) + f("total", "Gesamt (Folgen, Kapitel, Seiten oder Stunden)", o.total, "number") + f("genres", "Genres, mit Komma getrennt", (o.genres || []).join(", "))
      + f("where", "Wo verfügbar", o.where) + f("cover", "Adresse eines Cover-Bildes", o.cover, "url") + f("link", "Link", o.link, "url");
  }

  // ---------- Hinzufügen und Stöbern ----------
  function pageAdd() {
    return '<h1>Titel hinzufügen</h1><label class="search">' + icon("search") + '<input type="search" id="q" placeholder="Titel suchen" aria-label="Titel suchen" autocomplete="off" autocorrect="off" value="' + esc(view.q) + '"></label>'
      + '<div class="chips">' + chip("Alle", !view.kind, "kind", "") + KINDS.map(function (k) { return chip(MANY[k], view.kind === k, "kind", k); }).join("") + '</div><div id="hits"></div>'
      + '<details class="hand"' + (view.kind === "Spiel" ? " open" : "") + '><summary>Von Hand eintragen</summary><form data-form="new">' + fields({ title: view.q, kind: view.kind || "Film" }) + '<button class="primary">Zur Watchlist hinzufügen</button></form></details>';
  }
  var turn = 0, timer;
  function search() {
    var mine = ++turn, q = view.q.trim(), kinds = (view.kind ? [view.kind] : KINDS).filter(function (k) { return Sources.search[k]; });
    if (q.length === 1) return;
    kinds.forEach(function (k) {
      var key = k + "|" + q.toLowerCase();
      if (view.hits[key] && !view.hits[key].error) return;
      view.hits[key] = { wait: true };
      Sources.search[k](q).then(function (r) { view.hits[key] = { list: r.filter(function (h) { return h.title; }) }; }, function () { view.hits[key] = { error: true }; })
        .then(function () { if (mine === turn) drawHits(); });
    });
    drawHits();
  }
  function drawHits() {
    var box = document.getElementById("hits"), q = view.q.trim();
    if (!box) return;
    var parts = (view.kind ? [view.kind] : KINDS).filter(function (k) { return Sources.search[k]; }).map(function (k) {
      var r = view.hits[k + "|" + q.toLowerCase()] || { wait: true }, head = "<h2>" + (q ? MANY[k] : "Beliebt: " + MANY[k]) + "</h2>";
      if (r.wait) return head + '<p class="quiet">Wird geladen</p>';
      if (r.error) return head + '<p class="quiet">' + MANY[k] + ' lassen sich gerade nicht laden. <button type="button" class="more" data-do="again">Noch einmal versuchen</button></p>';
      if (!r.list.length && !q) return view.kind ? '<p class="quiet">Gib oben einen Namen ein, um ' + MANY[k] + " zu suchen.</p>" : "";
      if (!r.list.length) return view.kind ? head + '<p class="quiet">Nichts gefunden. Prüfe die Schreibweise oder trag den Titel von Hand ein.</p>' : "";
      var max = view.kind ? 40 : 4;
      return head + '<div class="hits">' + r.list.slice(0, max).map(hit).join("") + "</div>"
        + (r.list.length > max ? '<button type="button" class="more all" data-do="kind" data-v="' + k + '">Mehr ' + MANY[k] + icon("right") + "</button>" : "");
    }).join("");
    box.innerHTML = parts || '<p class="quiet">Nichts gefunden. Prüfe die Schreibweise oder trag den Titel von Hand ein.</p>';
  }
  function hit(h) {
    var have = Store.bySrc(h.src);
    return '<div class="hit">' + cover(h, "tiny") + "<div><strong>" + esc(h.title) + "</strong><span>" + info(h) + (h.by ? "<br>" + esc(h.by) : "") + "</span></div>"
      + (have ? '<a class="round on" aria-label="' + esc(h.title) + ' ist gespeichert, öffnen" href="' + link("t/" + have.id) + '">' + icon("check") + "</a>"
        : '<button type="button" class="round" aria-label="' + esc(h.title) + ' hinzufügen" data-do="add" data-v="' + esc(h.src) + '">' + icon("plus") + "</button>") + "</div>";
  }
  function findHit(src) {
    var out = null;
    Object.keys(view.hits).forEach(function (k) { (view.hits[k].list || []).forEach(function (h) { if (h.src === src) out = h; }); });
    return out;
  }

  // ---------- Was heute? ----------
  function pageToday() {
    var m = view.mood, all = Store.all().filter(function (i) {
      return i.state === "Watchlist" && (!m.kind || i.kind === m.kind) && (!m.short || (i.minutes && i.minutes <= 60));
    });
    var kinds = KINDS.filter(function (k) { return Store.all().some(function (i) { return i.kind === k && i.state === "Watchlist"; }); });
    var o = all.filter(function (i) { return i.id === view.pick; })[0] || all[Math.floor(Math.random() * all.length)];
    view.pick = o ? o.id : null;
    return '<div class="one today"><h1>Was heute?</h1><div class="chips">' + chip("Alles", !m.kind, "mood", "") + kinds.map(function (k) { return chip(k, m.kind === k, "mood", k); }).join("")
      + '</div><div class="chips">' + chip("Egal wie lang", !m.short, "short", "") + chip("Bis 60 Minuten", m.short, "short", "1") + "</div>"
      + (o ? '<a class="pickd" href="' + link("t/" + o.id) + '">' + cover(o) + "<strong>" + esc(o.title) + "</strong><span>" + info(o) + (o.minutes ? ", " + o.minutes + " Minuten" : "") + "</span></a>"
        + '<button type="button" class="primary" data-do="state" data-id="' + o.id + '" data-v="In-progress">Damit anfangen</button>'
        + (all.length > 1 ? '<button type="button" class="plain" data-do="again-pick">Anderen Vorschlag zeigen</button>' : "")
        : '<p class="quiet">Auf deiner Watchlist passt gerade nichts dazu.</p><a class="primary" href="' + link("neu") + '">' + icon("plus") + "Titel hinzufügen</a>") + "</div>";
  }

  // ---------- Jahresrückblick ----------
  function pageYear() {
    var done = Store.all().filter(function (i) { return i.state === "Completed" && i.done; }), now = Store.today().slice(0, 4), years = {};
    years[now] = 1;
    done.forEach(function (i) { years[i.done.slice(0, 4)] = 1; });
    var list = Object.keys(years).sort().reverse(), y = years[view.year] ? view.year : now;
    var mine = done.filter(function (i) { return i.done.slice(0, 4) === y; }).sort(function (a, b) { return a.done < b.done ? 1 : -1; });
    var most = 1, sums = KINDS.map(function (k) { var n = mine.filter(function (i) { return i.kind === k; }).length; most = Math.max(most, n); return n; });
    var best = mine.filter(function (i) { return i.rating; }).sort(function (a, b) { return b.rating - a.rating; }).slice(0, 5);
    return "<h1>Jahresrückblick</h1>" + (list.length > 1 ? '<div class="chips">' + list.map(function (x) { return chip(x, x === y, "year", x); }).join("") + "</div>" : "")
      + (mine.length ? "<p class=\"sum\">" + (mine.length === 1 ? "Ein Titel" : mine.length + " Titel") + " beendet in " + y + "</p><div class=\"bars\">" + KINDS.map(function (k, n) {
        return "<span>" + MANY[k] + '</span><div><i style="width:' + sums[n] / most * 100 + '%"></i></div><b>' + sums[n] + "</b>";
      }).join("") + "</div>" + (best.length ? '<h2>Favoriten</h2><div class="grid">' + best.map(tile).join("") + "</div>" : "") + '<h2>Alle beendeten Titel</h2><div class="grid">' + mine.map(tile).join("") + "</div>"
        : '<p class="quiet">' + y + " hast du noch nichts beendet. Setz einen Titel auf Completed, dann erscheint er hier.</p>");
  }

  // ---------- Einstellungen ----------
  function pageMore() {
    var last = Store.lastBackup();
    return '<div class="one"><h1>Einstellungen</h1><p class="phone-only"><a class="plain" href="' + link("jahr") + '">Jahresrückblick öffnen</a></p><h2>Sicherung</h2><p>Deine ' + Store.all().length
      + " Titel " + (demo ? "sind in deinem Claude-Konto gespeichert. Du siehst sie auf jedem Gerät, auf dem du angemeldet bist. Mit einer Sicherungsdatei hast du zusätzlich eine eigene Kopie."
        : "liegen nur in dieser App. Wenn du die App löschst, sind sie weg. Mit einer Sicherungsdatei holst du sie zurück oder nimmst sie auf ein anderes Gerät mit.") + "</p><p class=\"quiet\">"
      + (last ? "Letzte Sicherung: " + last.split("-").reverse().join(".") : "Noch keine Sicherung") + '</p><button type="button" class="primary" data-do="backup">' + icon("share") + 'Sicherungsdatei speichern</button>'
      + '<label class="plain file">Sicherungsdatei laden<input type="file" id="file" accept=".json,.txt,application/json,text/plain"></label>'
      + '<details><summary>Sicherung als Text</summary><p>Falls Dateien auf deinem Gerät nicht gehen: Kopiere den Text in eine Notiz. Zum Laden fügst du ihn hier wieder ein.</p><form data-form="text"><textarea name="raw" rows="6" aria-label="Sicherung als Text">'
      + '</textarea><button type="button" class="plain" data-do="fill">Meine Titel als Text zeigen</button><button class="plain">Text laden</button></form></details>'
      + '<h2>Woher die Daten kommen</h2><p>' + (demo ? demo.sources + " Diese private Fassung bringt " + demo.hits.length + " Titel fest mit und fragt beim Suchen niemanden." : SOURCES + "</p><p>Beim Suchen geht nur dein Suchwort dorthin. Deine Liste bleibt auf dem Gerät.") + "</p>" + (demo ? "" : '<h2>Version ' + esc(VERSION.nr) + "</h2><p>Neu: " + VERSION.neu.map(esc).join(". ") + '.</p><button type="button" class="plain" data-do="look">Nach neuer Version suchen</button>') + "</div>";
  }

  // ---------- Ablauf ----------
  var trail = [];
  function path() {
    try {
      var h = decodeURIComponent(location.hash.slice(1));
      return h === "start" ? "" : h.replace(/^([kt])-/, "$1/");
    } catch (e) { return ""; }
  }
  function draw(keep) {
    var p = path(), y = window.pageYOffset, part = [p.split("/")[0], p.split("/").slice(1).join("/")];
    drawNav(p);
    $main.className = part[0];
    if (p === "neu") { $main.innerHTML = pageAdd(); search(); }
    else if (p === "alle") $main.innerHTML = pageAll();
    else if (part[0] === "k" && MANY[part[1]]) $main.innerHTML = pageKind(part[1]);
    else if (part[0] === "t") { $main.innerHTML = pageTitle(part[1]); loadInfo(part[1]); loadEpisodes(part[1]); }
    else if (p === "heute") $main.innerHTML = pageToday();
    else if (p === "jahr") $main.innerHTML = pageYear();
    else if (p === "mehr") $main.innerHTML = pageMore();
    else $main.innerHTML = pageStart();
    drawUpdate();
    if (view.find) drawFound();
    window.scrollTo(0, keep ? y : 0);
  }

  // ---------- Neue Versionen ----------
  // version.js liegt neben der App. Steht online eine andere Nummer als in der geladenen, gibt es etwas Neues.
  var fresh = null, looked = 0;
  function look() {
    looked = Date.now();
    return fetch("version.js?" + looked, { cache: "no-store" }).then(function (r) {
      if (!r.ok) throw new Error("Antwort " + r.status);
      return r.text();
    }).then(function (t) {
      var v = JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1));
      fresh = v.nr !== VERSION.nr ? v : null;
      drawUpdate();
      return fresh;
    });
  }
  function drawUpdate() {
    var old = document.getElementById("update");
    if (old) old.parentNode.removeChild(old);
    if (!fresh) return;
    $main.insertAdjacentHTML("afterbegin", '<div id="update"><div><strong>Version ' + esc(fresh.nr) + " ist da</strong><span>" + (fresh.neu || []).map(esc).join(". ")
      + '. Deine Titel bleiben erhalten.</span></div><button type="button" class="primary" data-do="update">Aktualisieren</button></div>');
  }
  function drawFound() {
    var box = document.getElementById("found"), q = view.find.trim().toLowerCase();
    if (!box) return;
    var r = q ? Store.all().filter(function (i) { return (i.title + " " + i.by).toLowerCase().indexOf(q) >= 0; }) : [];
    box.innerHTML = !q ? "" : r.length ? '<div class="grid">' + r.map(tile).join("") + "</div>" : '<p class="quiet">Kein gespeicherter Titel passt zu „' + esc(view.find) + "“.</p>";
    document.body.classList.toggle("finding", !!q);
  }
  var hide;
  function toast(text, label, act) {
    clearTimeout(hide);
    $toast.innerHTML = "<span>" + esc(text) + "</span>" + (label ? '<button type="button">' + esc(label) + "</button>" : "");
    $toast.className = "show";
    if (label) $toast.querySelector("button").onclick = function () { $toast.className = ""; act(); };
    hide = setTimeout(function () { $toast.className = ""; }, 7000);
  }
  function full() { toast("Speichern ging nicht. Der Speicher der App ist voll oder gesperrt."); }
  function open(id) { location.hash = link("t/" + id); }
  function finished(o) { toast(o.title + " ist fertig.", path() === "t/" + o.id || o.rating ? "" : "Bewerten", function () { open(o.id); }); }

  var actions = {
    tab: function (b) { view.tab[b.parentNode.getAttribute("data-key")] = b.getAttribute("data-v"); draw(true); },
    step: function (b, id, v) {
      var was = Store.get(id).state, o = Store.step(id, Number(v));
      if (!o) return full();
      draw(true);
      if (o.state === "Completed" && was !== "Completed") finished(o);
    },
    episodes: function (b, id) { loadEpisodes(id, true); },
    season: function (b, id, v) { var f = unfold[id] || {}; unfold[id] = { season: f.season === Number(v) ? 0 : Number(v) }; draw(true); },
    episode: function (b, id, v) { var f = unfold[id]; f.episode = f.episode === Number(v) ? 0 : Number(v); draw(true); },
    // Der Fortschritt ist eine Zahl: Wer Folge 5 abhakt, hat auch 1 bis 4 gesehen.
    seen: function (b, id, v) { actions.step(b, id, Number(v) - Store.get(id).now); },
    state: function (b, id, v) {
      var o = Store.update(id, { state: v });
      if (!o) return full();
      if (path() === "heute") { view.pick = null; return open(id); }
      draw(true);
      if (v === "Completed") finished(o);
    },
    rate: function (b, id, v) { if (!Store.update(id, { rating: Store.get(id).rating === Number(v) ? 0 : Number(v) })) full(); draw(true); },
    ranked: function (b, id) { Store.setRank(id, !Store.get(id).rank); draw(true); },
    rank: function (b, id, v) { Store.moveRank(id, Number(v)); draw(true); },
    remove: function (b, id) {
      var o = Store.remove(id);
      location.hash = link("k/" + o.kind);
      toast(o.title + " ist gelöscht.", "Rückgängig", function () { Store.restore(o); draw(true); });
    },
    back: function () { trail.pop(); location.hash = link(trail.pop() || ""); },
    kind: function (b, id, v) { view.kind = v; draw(); },
    again: function () { search(); },
    add: function (b, id, src) {
      var h = findHit(src);
      if (!h || b.disabled) return;
      b.disabled = true;
      Sources.details(h).then(function (full_) {
        var o = Store.bySrc(src) || Store.add(full_);
        if (!o) { b.disabled = false; return full(); }
        if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {});
        drawHits();
        toast(o.title + " steht jetzt auf deiner Watchlist.", "Öffnen", function () { open(o.id); });
      });
    },
    mood: function (b, id, v) { view.mood.kind = v; view.pick = null; draw(true); },
    short: function (b, id, v) { view.mood.short = !!v; view.pick = null; draw(true); },
    "again-pick": function () {
      var old = view.pick, n = 0;
      do { view.pick = null; pageToday(); } while (view.pick === old && ++n < 40);
      draw(true);
    },
    year: function (b, id, v) { view.year = v; draw(true); },
    look: function (b) {
      b.disabled = true;
      look().then(function (v) { if (!v) toast("Du hast schon die neueste Version."); }, function () { toast("Das ging nicht. Prüfe die Internetverbindung und versuch es noch einmal."); })
        .then(function () { b.disabled = false; });
    },
    update: function (b) {
      b.disabled = true;
      // Erst neu laden, wenn alle Dateien frisch da sind. Mit Fragezeichen fragt das am Offline-Speicher vorbei,
      // danach ohne, damit der Browser seine alten Kopien ersetzt. Die Titel liegen woanders und bleiben unberührt.
      var files = [].map.call(document.querySelectorAll("script[src],link[rel=stylesheet]"), function (e) { return e.src || e.href; }).concat(location.href.split("#")[0]);
      function load(end) {
        return Promise.all(files.map(function (u) {
          return fetch(u + end, { cache: "reload" }).then(function (r) { if (!r.ok) throw new Error("Antwort " + r.status); });
        }));
      }
      load("?" + fresh.nr).then(function () { return load(""); }).then(function () { location.reload(); }, function () {
        b.disabled = false;
        toast("Das ging nicht. Prüfe die Internetverbindung und versuch es noch einmal.");
      });
    },
    fill: function (b) { var t = b.form.elements.raw; t.value = Store.backupText(); t.focus(); t.select(); },
    backup: function () {
      if (demo) return demo.download("media-manager-" + Store.today() + ".json", Store.backupText()).then(function () { Store.markBackup(); draw(true); },
        function () { toast("Es wurde keine Datei gespeichert. Du kannst auch „Sicherung als Text“ nehmen."); });
      var name = "media-manager-" + Store.today() + ".json", raw = Store.backupText(), file = null;
      function ok() { Store.markBackup(); draw(true); }
      try { file = new File([raw], name.replace(".json", ".txt"), { type: "text/plain" }); } catch (e) { /* alter Browser */ }
      if (ios && file && navigator.canShare && navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file] }).then(ok, function (e) { if (e.name !== "AbortError") toast("Teilen ging nicht. Nimm „Sicherung als Text“."); });
        return;
      }
      if (ios && standalone) { toast("Dein Gerät kann hier keine Datei speichern. Nimm „Sicherung als Text“."); return; }
      var a = document.createElement("a"), url = URL.createObjectURL(new Blob([raw], { type: "application/json" }));
      a.href = url; a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
      ok();
    }
  };
  function load(raw) {
    try {
      var r = Store.importText(raw);
      draw();
      toast(r.added || r.updated ? r.added + " Titel übernommen" + (r.updated ? ", " + r.updated + " aktualisiert." : ".") : "Diese Titel sind alle schon da.", "Zum Start", function () { location.hash = link(""); });
    } catch (e) { toast(e.message === "Speicher voll" ? "Der Speicher der App ist voll. Es wurde nichts übernommen." : "Das ist keine Sicherung aus dem Media Manager. Es wurde nichts geändert."); }
  }

  document.addEventListener("click", function (e) {
    var b = e.target.closest ? e.target.closest("[data-do]") : null;
    if (b && !b.disabled) actions[b.getAttribute("data-do")](b, b.getAttribute("data-id"), b.getAttribute("data-v"));
  });
  document.addEventListener("input", function (e) {
    var t = e.target;
    if (t.id === "find") { view.find = t.value; drawFound(); }
    else if (t.id === "q") {
      view.q = t.value;
      var name = document.querySelector(".hand [name=title]");
      if (name) name.value = view.q;
      clearTimeout(timer);
      timer = setTimeout(search, 500);
    } else if (t.getAttribute("data-type") === "note") { if (!Store.update(t.getAttribute("data-id"), { note: t.value })) full(); }
  });
  document.addEventListener("change", function (e) {
    var t = e.target, what = t.getAttribute("data-change"), id = t.getAttribute("data-id");
    if (what === "genre") { view.genre[t.getAttribute("data-key")] = t.value; draw(true); }
    else if (what === "now") actions.step(t, id, (parseInt(t.value, 10) || 0) - Store.get(id).now);
    else if (what === "done") { Store.update(id, { done: t.value }); }
    else if (t.id === "file" && t.files[0]) {
      var r = new FileReader();
      r.onload = function () { load(String(r.result)); };
      r.onerror = function () { toast("Die Datei ließ sich nicht lesen."); };
      r.readAsText(t.files[0]);
    }
  });
  document.addEventListener("submit", function (e) {
    var f = e.target, what = f.getAttribute("data-form"), el = f.elements;
    if (!what) return;
    e.preventDefault();
    if (what === "text") return load(el.raw.value);
    var o = { title: el.title.value.trim(), kind: el.kind.value, year: el.year.value.trim(), total: el.total.value, where: el.where.value.trim(), cover: el.cover.value.trim(), link: el.link.value.trim(),
      genres: el.genres.value.split(",").map(function (g) { return g.trim(); }).filter(Boolean) };
    if (!o.title) return toast("Gib einen Titel ein.");
    var item = what === "new" ? Store.add(o) : Store.update(f.getAttribute("data-id"), o);
    if (!item) return full();
    if (what === "new") { view.q = ""; open(item.id); toast(item.title + " steht jetzt auf deiner Watchlist."); }
    else { draw(true); toast("Gespeichert."); }
  });
  // Fehlende Cover ausblenden, dann bleibt die Farbfläche mit dem Titel.
  document.addEventListener("error", function (e) { 
    var img = e.target, box = img.parentNode;
    if (img.tagName !== "IMG" || !box) return;
    box.removeChild(img);
    if (!box.classList.contains("logo")) return;
    box.classList.remove("logo");
    retryLogo(box, img.src, 1);
  }, true);
  // Wikimedia bremst, wenn viele Schriftzüge auf einmal kommen. Dann später noch einmal versuchen.
  function retryLogo(box, src, attempt) {
    setTimeout(function () {
      if (!document.body.contains(box)) return;
      var img = new Image();
      img.alt = "";
      img.onload = function () { box.classList.add("logo"); box.appendChild(img); };
      img.onerror = function () { if (attempt < 3) retryLogo(box, src, attempt + 1); };
      img.src = src;
    }, attempt * (2000 + Math.random() * 6000));
  }
  window.addEventListener("hashchange", function () { trail.push(path()); view.find = ""; document.body.classList.remove("finding"); draw(); $main.focus({ preventScroll: true }); });
  window.addEventListener("storage", function () { Store.reload(); draw(true); });
  if (!demo && "serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) navigator.serviceWorker.register("sw.js").catch(function () {});
  // Apps auf dem Home-Bildschirm bleiben oft tagelang offen, deshalb auch beim Zurückkehren nachsehen.
  if (!demo) {
    look().catch(function () {});
    document.addEventListener("visibilitychange", function () { if (!document.hidden && Date.now() - looked > 600000) look().catch(function () {}); });
  }
  // Neues von einem anderen Gerät zeigen, aber niemandem beim Tippen dazwischenfunken.
  if (demo) demo.start(function (news) {
    var box = document.getElementById("sync"), typing = /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName);
    if (box) box.innerHTML = demo.warning();
    if ((news || !Store.all().length) && !typing && path() !== "neu") draw(true);
  });
  trail.push(path());
  draw();
  setTimeout(fillLogos, 3000);
})();
