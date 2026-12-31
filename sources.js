// Titelsuche. Alle Quellen sind kostenlos, brauchen keinen Schlüssel und erlauben diese Nutzung:
// TVmaze (Serien, Anime): CC BY-SA 4.0, mit Nennung und Link, https://www.tvmaze.com/api
// MangaBaka (Manga): private Nutzung mit Nennung und Link, https://mangabaka.org/developers/concepts/license-and-attribution
// Wikidata (Filme, Podcasts, Spiele, Personen): CC0, https://www.wikidata.org/wiki/Wikidata:Licensing
// Deutsche Nationalbibliothek (deutsche Bücher): CC0, https://www.dnb.de/sru
// fyyd und gpodder.net (Podcasts): offene Verzeichnisse
// Open Library (Bücher, Cover für Bücher und Manga): https://openlibrary.org/dev/docs/api/covers
var Sources = (function () {
  var WIKI = "https://www.wikidata.org/w/api.php?format=json&origin=*&";
  // Was in Wikidata als Film, Manga, Podcast oder Spiel gilt.
  var CLASSES = {
    Film: ["Q11424", "Q24869", "Q202866", "Q506240", "Q20650540", "Q29168811"],
    Manga: ["Q21198342", "Q8274", "Q104213567", "Q747381"],
    Podcast: ["Q24634210"],
    Spiel: ["Q7889", "Q7058673", "Q865493"]
  };
  var GENRES = [["Science[ -]Fiction|Sci-Fi", "Sci-Fi"], ["Action", "Action"], ["Adventure|Abenteuer", "Abenteuer"], ["Comedy|Komödie", "Komödie"],
    ["Documentary|Dokumentar", "Dokumentation"], ["Drama", "Drama"], ["Fantasy", "Fantasy"], ["Horror", "Horror"], ["Mystery", "Mystery"],
    ["Romance|Love stories|Liebes", "Romantik"], ["Thriller|Crime|Krimi", "Thriller"]];

  function list(v) { return Array.isArray(v) ? v.filter(Boolean) : v ? [v] : []; }
  function genres(v) {
    return GENRES.filter(function (g) {
      var r = new RegExp(g[0], "i");
      return list(v).some(function (x) { return r.test(x); });
    }).map(function (g) { return g[1]; });
  }
  function whole(v) { return Math.floor(Number(v)) || 0; } // Zahlen und Tage fremder Dienste nie ungeprüft weitergeben
  function plainDay(v) { return /^\d{4}-\d\d-\d\d$/.test(v) ? v : ""; }
  function plain(s) {
    var doc = new DOMParser().parseFromString(String(s || ""), "text/html");
    return (doc.body.textContent || "").replace(/\s+/g, " ").trim().slice(0, 1500);
  }
  function wait(ms) { return new Promise(function (go) { setTimeout(go, ms); }); }
  function getJson(url, again, time) {
    var timer, limit = new Promise(function (_, no) { timer = setTimeout(function () { no(new Error("Zeit abgelaufen")); }, time || 15000); });
    var load = fetch(url).then(function (r) {
      if (r.ok) return r.json().then(function (d) {
        // Wikidata meldet Überlastung mit einer gewöhnlichen Antwort, in der nur "error" steht.
        if (!d || !d.error) return d;
        if (again) throw new Error("Fehler der Quelle");
        return wait(2000).then(function () { return getJson(url, true); });
      });
      // Zu viele Anfragen: so lange warten, wie die Quelle verlangt, dann noch einmal.
      var pause = Number(r.headers.get("Retry-After")) || 3;
      if (r.status === 429 && !again && pause <= 8) return wait(pause * 1000).then(function () { return getJson(url, true); });
      throw new Error("Antwort " + r.status);
    });
    return Promise.race([load, limit]).then(function (v) { clearTimeout(timer); return v; }, function (e) { clearTimeout(timer); throw e; });
  }

  // ---------- TVmaze ----------
  var last = { q: null };
  function shows(q) { // Serien und Anime kommen aus derselben Antwort
    if (last.q === q) return last.wait;
    var load = getJson("https://api.tvmaze.com/search/shows?q=" + encodeURIComponent(q));
    last = { q: q, wait: load };
    load.catch(function () { if (last.wait === load) last = { q: null }; });
    return load;
  }
  function fromShow(m) {
    var anime = list(m.genres).indexOf("Anime") >= 0 || (m.type === "Animation" && m.language === "Japanese");
    return { src: m.externals && m.externals.imdb ? "imdb:" + m.externals.imdb : "tvm:" + m.id, show: m.id, kind: anime ? "Anime" : "Serie", title: m.name,
      year: String(m.premiered || "").slice(0, 4), cover: (m.image && m.image.medium) || "", link: m.url, run: { Running: "läuft", Ended: "fertig" }[m.status] || "", minutes: m.averageRuntime || m.runtime || null,
      genres: genres(m.genres), text: plain(m.summary) };
  }
  function regular(episodes) { // ohne Specials, die zählen auch beim Fortschritt nicht mit
    return list(episodes).filter(function (e) { return e.type === "regular"; }).map(function (e) {
      return { season: whole(e.season), number: whole(e.number), title: String(e.name || ""), date: plainDay(e.airdate), minutes: whole(e.runtime) || null, text: plain(e.summary), image: (e.image && e.image.medium) || "" };
    });
  }
  function seasonCount(all) {
    var seen = {};
    all.forEach(function (e) { seen[e.season] = 1; });
    return Object.keys(seen).length || null;
  }
  // Alle Folgen eines gespeicherten Titels. Ohne passende Kennung entscheidet der Name.
  function episodes(item) {
    var m = /^(?:imdb:(tt\d+)|tvm:(\d+))$/.exec(item.src), show;
    function byTitle() {
      var name = item.title.toLowerCase(), year = Number(String(item.year).slice(0, 4));
      return shows(item.title).then(function (d) {
        var fit = list(d).map(function (r) { return fromShow(r.show); }).filter(function (h) {
          return h.kind === item.kind && (year ? Math.abs(Number(h.year) - year) <= 1 : h.title.toLowerCase() === name);
        })[0];
        return fit ? fit.show : null;
      });
    }
    if (m && m[2]) show = Promise.resolve(Number(m[2]));
    else if (m) show = getJson("https://api.tvmaze.com/lookup/shows?imdb=" + m[1]).then(function (d) { return d.id; }, function (e) {
      if (e.message !== "Antwort 404") throw e; // TVmaze kennt diese Kennung nicht
      m = null;
      return byTitle();
    });
    else show = byTitle();
    return show.then(function (id) {
      if (!id) return { list: [], seasons: null, sure: false };
      return getJson("https://api.tvmaze.com/shows/" + id + "?embed=episodes").then(function (d) {
        var all = regular(d._embedded && d._embedded.episodes), h = fromShow(d);
        return { list: all, seasons: seasonCount(all), sure: !!m, show: id, run: h.run, cover: h.cover, text: h.text, link: "https://www.tvmaze.com/shows/" + id };
      });
    });
  }
  function tvmaze(kind) {
    return function (q) {
      return shows(q).then(function (d) {
        return list(d).map(function (r) { return fromShow(r.show); }).filter(function (h) { return h.kind === kind; });
      });
    };
  }

  // ---------- Wikidata ----------
  // Namen mehrerer Suchen gemeinsam abfragen, das spart Anfragen.
  var waiting = null;
  function names(ids) {
    if (!ids.length) return Promise.resolve({});
    if (!waiting || waiting.ids.length + ids.length > 50) {
      var mine = waiting = { ids: [] };
      mine.wait = wait(150).then(function () {
        if (waiting === mine) waiting = null;
        return getJson(WIKI + "action=wbgetentities&props=labels|descriptions&languages=" + (LANG === "de" ? "de" : LANG + "|en") + "&languagefallback=1&ids=" + mine.ids.join("|"));
      }).then(function (d) { return d.entities || {}; });
    }
    ids.forEach(function (i) { if (waiting.ids.indexOf(i) < 0) waiting.ids.push(i); });
    return waiting.wait;
  }
  function word(all, lang) { var x = all && (all[lang] || all.en || all.de); return x ? x.value : ""; }
  function label(e) { return word(e && e.labels, LANG); }
  // Woran sich in der Kurzbeschreibung erkennen lässt, was ein Treffer ist, und was ihn ausschließt.
  var ABOUT = {
    Film: [/(^|[\s-])([a-zäöü-]*film|filmdrama|filmkomödie|melodram|thriller)([\s,(]|$)/i, /reihe|serie|series|figur|character|musik|music|album|lied|song|soundtrack|regisseur|director|schauspieler|darsteller|actor|festival|preis|award|gesellschaft|company|studio$|roman |book/i],
    Manga: [/manga/i, /(^|japanischer? )mangaka|zeichner|artist|figur|charakter|character|kapitel|chapter|volume|verlag|publisher|website|episode|film/i],
    Podcast: [/podcast/i, /episode|folge|podcaster|moderator|host/i],
    Spiel: [/(computer|video|konsolen|smartphone|mobile|online|rollen|egoshooter)[\wäöü-]*[ -]?(spiel|game)|-spiel für /i, /figur|character|entwickler|developer|konsole|console|musik|soundtrack|unternehmen|company|publisher|film/i]
  };
  var NEVER = /porn|franchise|universe|universum|encyclopedia|enzyklopädie|bundle|downloadable|expansion|erweiterung|fan-/i;
  function wikiHit(kind, id, title, about) {
    return { src: "wd:" + id, kind: kind, title: title, year: (/\b(19|20)\d\d\b/.exec(about) || [""])[0], cover: "", link: "https://www.wikidata.org/wiki/" + id, text: about };
  }
  var lastNames = { q: null };
  function byName(q) { // Eine Anfrage reicht für alle vier Arten
    if (lastNames.q === q) return lastNames.wait;
    var load = getJson(WIKI + "action=wbsearchentities&type=item&language=" + LANG + "&uselang=" + (LANG === "de" ? "de" : "en") + "&limit=50&search=" + encodeURIComponent(q)).then(function (d) { return list(d.search); });
    lastNames = { q: q, wait: load };
    load.catch(function () { if (lastNames.wait === load) lastNames = { q: null }; });
    return load;
  }
  // Sucht auch mitten im Namen, kostet aber zwei Anfragen. Nur, wenn die erste Suche nichts bringt.
  function byWords(kind, q) {
    var words = q.replace(/['`\u00B4\u2018]/g, "\u2019").replace(/[^0-9A-Za-z\u00C0-\uFFFF]+/g, " ").trim();
    if (!words) return Promise.resolve([]);
    var text = words + " haswbstatement:" + CLASSES[kind].map(function (c) { return "P31=" + c; }).join("|");
    return getJson(WIKI + "action=query&list=search&srprop=&srlimit=12&srsearch=" + encodeURIComponent(text)).then(function (d) {
      var ids = list(d.query && d.query.search).map(function (x) { return x.title; });
      return names(ids).then(function (all) {
        return ids.map(function (id) {
          var e = all[id] || {};
          return wikiHit(kind, id, label(e), word(e.descriptions, LANG));
        });
      });
    });
  }
  function wikidata(kind) {
    return function (q) {
      function exact(h) { return h.title.toLowerCase() === q.toLowerCase() ? 1 : 0; }
      return byName(q).then(function (r) {
        var hits = r.filter(function (x) { return x.label && ABOUT[kind][0].test(x.description || "") && !NEVER.test(x.description) && !ABOUT[kind][1].test(x.description); })
          .map(function (x) { return wikiHit(kind, x.id, x.label, x.description); });
        if (!hits.length) return byWords(kind, q);
        if (LANG === "de" || LANG === "en") return hits;
        // Gefiltert wird nach der englischen Beschreibung, gezeigt werden Namen in der gewählten Sprache.
        hits = hits.slice(0, 20);
        return names(hits.map(function (h) { return h.src.slice(3); })).then(function (all) {
          return hits.map(function (h) {
            var e = all[h.src.slice(3)] || {};
            return Object.assign({}, h, { title: label(e) || h.title, text: word(e.descriptions, LANG) || h.text });
          });
        }, function () { return hits; });
      }).then(function (hits) { return hits.sort(function (a, b) { return exact(b) - exact(a); }); }); // genauer Name zuerst
    };
  }
  function wikiDetails(hit) {
    var id = hit.src.slice(3);
    return getJson(WIKI + "action=wbgetentities&props=claims&ids=" + id).then(function (d) {
      var claims = d.entities[id].claims || {};
      function values(p) {
        return list(claims[p]).filter(function (c) { return c.rank !== "deprecated" && c.mainsnak.datavalue; }).map(function (c) { return c.mainsnak.datavalue.value; });
      }
      function items(props) {
        for (var i = 0; i < props.length; i++) { var v = values(props[i]); if (v.length) return v.slice(0, 2).map(function (x) { return x.id; }); }
        return [];
      }
      var out = Object.assign({}, hit), by = items({ Film: ["P57"], Manga: ["P50", "P170"], Podcast: ["P371", "P50", "P170"], Spiel: ["P178"] }[hit.kind]);
      var kinds = values("P136").slice(0, 8).map(function (x) { return x.id; });
      var years = values("P577").concat(values("P580"), values("P571")).map(function (t) { return Number(String(t.time).slice(1, 5)); }).filter(Boolean);
      var time = values("P2047")[0], imdb = values("P345")[0];
      out.logo = logo(claims);
      if (years.length) out.year = String(Math.min.apply(null, years));
      if (time && /Q7727$/.test(time.unit)) out.minutes = Math.round(Number(time.amount));
      if (hit.kind === "Film" && /^tt\d+$/.test(imdb || "")) out.link = "https://www.imdb.com/title/" + imdb + "/";
      return names(by.concat(kinds)).then(function (all) {
        out.by = by.map(function (i) { return label(all[i]); }).filter(Boolean).join(", ");
        out.genres = genres(kinds.map(function (i) { return LANG === "de" ? label(all[i]) : word(all[i] && all[i].labels, "en"); }));
        return out;
      });
    });
  }

  // ---------- Open Library ----------
  function openLibrary(q, limit, time) {
    return getJson("https://openlibrary.org/search.json?limit=" + limit + "&lang=" + LANG + "&fields=key,title,author_name,first_publish_year,number_of_pages_median,cover_i,subject,editions,editions.title,editions.cover_i&q="
      + encodeURIComponent(q), !!time, time).then(function (d) {
      return list(d.docs).map(function (m) {
        var german = list(m.editions && m.editions.docs)[0] || {}, art = german.cover_i || m.cover_i;
        return { src: "ol:" + m.key, kind: "Buch", title: german.title || m.title, year: String(m.first_publish_year || ""),
          cover: art ? "https://covers.openlibrary.org/b/id/" + art + "-M.jpg" : "", link: "https://openlibrary.org" + m.key,
          total: m.number_of_pages_median || null, genres: genres(m.subject), by: list(m.author_name).slice(0, 2).join(", ").replace(/\s*\[?(Herausgeber|Verfasser|Übersetzer)\]/g, ""), text: "" };
      });
    });
  }
  function mangaCover(hit) {
    return openLibrary(hit.title + " subject:manga", 5).then(function (r) {
      var fit = r.filter(function (b) { return b.cover && b.title.toLowerCase().indexOf(hit.title.toLowerCase()) === 0; })[0];
      return fit ? Object.assign({}, hit, { cover: fit.cover }) : hit;
    });
  }

  // Bekannte Titel aus katalog.js: sofort da und auch, wenn Wikidata überlastet ist.
  var books = {};
  function fold(t) { return String(t).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ß/g, "ss").replace(/ı/g, "i"); }
  var ROMAN = { ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9 };
  function key(t) {
    return " " + fold(t).replace(/['\u2019\u2018`´]/g, "").replace(/&/g, " und ").replace(/ and /g, " und ").replace(/[^0-9a-z\u00df-\uffff]+/g, " ").trim()
      .split(" ").map(function (w) { return ROMAN[w] || w; }).join(" ") + " ";
  }
  function short(k) { // "gta 5" findet Grand Theft Auto V
    var w = k.trim().split(" "), out = "";
    [3, 4].forEach(function (n) { if (w.length >= n) out += "| " + w.slice(0, n).map(function (x) { return x.charAt(0); }).join("") + " " + w.slice(n).join(" ") + " "; });
    return out;
  }
  function near(kind, q) {
    if (!window.KATALOG) return []; // kommt kurz nach dem Start, siehe app.js
    if (!books[kind]) books[kind] = (KATALOG[kind] || "").split("\n").filter(Boolean).map(function (l) {
      var p = l.split("|");
      return { id: p[0], de: p[1], year: p[2] || "", en: p[3] || p[1], logo: p[4] || "", key: key(p[1]) + (p[3] ? "|" + key(p[3]) : ""), nick: short(key(p[3] || p[1])) };
    });
    var want = key(q), parts = want.trim().split(" ");
    if (parts[0].length < 2 && parts.length < 2) return [];
    return books[kind].map(function (b, n) {
      if (!parts.every(function (p) { return b.key.indexOf(" " + p) >= 0; }) && b.nick.indexOf("|" + want.slice(0, -1)) < 0) return null;
      return { at: (b.key.split("|").indexOf(want) >= 0 ? 0 : b.key.indexOf(want.slice(0, -1)) === 0 ? 1 : 2) * 1e6 + n, b: b };
    }).filter(Boolean).sort(function (a, b) { return a.at - b.at; }).slice(0, 40).map(function (x) {
      return { src: "wd:Q" + x.b.id, kind: kind, title: LANG === "de" ? x.b.de : x.b.en, year: x.b.year, cover: "", logo: x.b.logo, link: "https://www.wikidata.org/wiki/Q" + x.b.id, text: "" };
    });
  }
  // Tippfehler: ähnlich geschriebene Namen und Titel aus dem, was in der App liegt.
  function distance(a, b, max) { // wie viele Buchstaben anders sind, zwei vertauschte zählen einmal
    var prev = [], row = [], older, i, j, low;
    for (j = 0; j <= b.length; j++) prev[j] = j;
    for (i = 1; i <= a.length; i++) {
      row = [i]; low = i;
      for (j = 1; j <= b.length; j++) {
        row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1));
        if (older && i > 1 && j > 1 && a.charAt(i - 1) === b.charAt(j - 2) && a.charAt(i - 2) === b.charAt(j - 1)) row[j] = Math.min(row[j], older[j - 2] + 1);
        if (row[j] < low) low = row[j];
      }
      if (low > max) return 99;
      older = prev; prev = row;
    }
    return prev[b.length];
  }
  var wordlist = null;
  function alike(q, more) { // more: weitere Namen, etwa bekannte Personen
    if (!window.KATALOG) return [];
    if (!wordlist) {
      wordlist = [];
      var add = function (t, show) { var k = key(t).trim(); if (k.length > 3) wordlist.push([k, show || t]); };
      ["Film", "Spiel", "Podcast"].forEach(function (kind) {
        ((window.KATALOG && KATALOG[kind]) || "").split("\n").forEach(function (l) { var p = l.split("|"); if (p[1]) add(p[1]); if (p[3] && p[3] !== p[1]) add(p[3]); });
      });
      Object.keys(window.BELIEBT || {}).forEach(function (kind) { BELIEBT[kind].forEach(function (h) { if (h.title) add(h.title); }); });
      more.forEach(function (n) { var w = n.split(" "); add(n); if (w.length > 1 && w[w.length - 1].length > 4) add(w[w.length - 1], n); });
    }
    var want = key(q).trim(), max = want.length < 5 ? 0 : want.length < 9 ? 1 : want.length < 14 ? 2 : 3, out = [], have = {};
    if (!max) return [];
    wordlist.forEach(function (w, n) {
      if (Math.abs(w[0].length - want.length) > max) return;
      var d = distance(want, w[0], max);
      if (d <= max) out.push({ d: d, n: n, t: w[1] });
    });
    return out.sort(function (a, b) { return a.d - b.d || a.n - b.n; }).filter(function (x) { var k = key(x.t); return !have[k] && (have[k] = true); }).slice(0, 3).map(function (x) { return x.t; });
  }
  function known(kind) { // erst der Katalog, dahinter alles Weitere aus Wikidata
    var load = wikidata(kind);
    return function (q) {
      var here = near(kind, q), have = {};
      here.forEach(function (h) { have[h.src] = h; });
      return load(q).then(function (more) {
        more.forEach(function (h) { if (have[h.src]) have[h.src].text = h.text; });
        return here.concat(more.filter(function (h) { return !have[h.src]; }));
      }, function (e) { if (!here.length) throw e; here.part = true; return here; });
    };
  }

  // Deutsche Nationalbibliothek: kennt alle Bücher, die in Deutschland erscheinen. Angaben CC0, https://www.dnb.de/sru
  // Eine Zeile je Auflage, deshalb hier zu einem Buch je Titel und Autor zusammengefasst.
  function national(q, code) { // code: eine ISBN, dann gilt genau dieses Buch
    var words = code ? [] : key(q).trim().split(" "), raw = q.replace(/[^0-9A-Za-z\u00C0-\u024F]+/g, " ").trim().split(" ");
    if (!raw[0]) return Promise.resolve([]);
    var ask = code ? "ISBN=" + code : raw.map(function (w) { return 'WOE="' + w + '"'; }).join(" and ") + " and mat=books and spr=ger", timer;
    var load = fetch("https://services.dnb.de/sru/dnb?version=1.1&operation=searchRetrieve&recordSchema=oai_dc&maximumRecords=60&query=" + encodeURIComponent(ask)).then(function (r) {
      if (!r.ok) throw new Error("Antwort " + r.status);
      return r.text();
    });
    return Promise.race([load, new Promise(function (_, no) { timer = setTimeout(function () { no(new Error("Zeit abgelaufen")); }, 12000); })]).then(function (xml) {
      clearTimeout(timer);
      var doc = new DOMParser().parseFromString(xml, "text/xml"), found = {}, order = [];
      if (!doc.getElementsByTagNameNS("*", "numberOfRecords").length) throw new Error("Fehler der Quelle");
      [].forEach.call(doc.getElementsByTagNameNS("*", "recordData"), function (rec) {
        function all(name) { return [].map.call(rec.getElementsByTagNameNS("*", name), function (e) { return e.textContent.replace(/[\u0080-\u009f]/g, "").trim(); }); }
        var full = (all("title")[0] || "").replace(/^\[[^\]]*\]\s*;\s*/, "").split(" / ")[0], at = full.indexOf(" : ");
        var title = (at < 0 ? full : full.slice(0, at)).trim(), sub = at < 0 ? "" : full.slice(at + 3).trim(), subject = all("subject").join(" ");
        var pages = Number((/(\d+) (?:Seiten|S\.)/.exec(all("format").join(" ")) || [])[1]) || 0, ids = all("identifier"), id = "", isbn = "";
        [].forEach.call(rec.getElementsByTagNameNS("*", "identifier"), function (e) { if (/IDN/.test(e.getAttribute("xsi:type") || "")) id = e.textContent.trim(); });
        ids.forEach(function (i) { var m = /^97[89][-0-9]{10,14}/.exec(i); if (m && !isbn) isbn = m[0].replace(/-/g, ""); });
        var makers = all("creator"), writers = makers.filter(function (m) { return /\[Verfasser\]|^[^[]*$/.test(m); });
        var by = (writers.length ? writers : makers.filter(function (m) { return !/\[(Übersetzer|Erzähler|Illustrator)/.test(m); })).slice(0, 2).map(function (m) {
          var p = m.replace(/\s*\[.*$/, "").split(", ");
          return p.length === 2 ? p[1] + " " + p[0] : p[0];
        }).join(", ").replace(/\s*\[?(Herausgeber|Verfasser|Mitwirkender)\]/g, "");
        var year = (/\d{4}/.exec(all("date")[0] || "") || [""])[0], k = key(title) + "|" + key(by.split(", ")[0]), old = found[k];
        // Hefte, Schulmaterial, Hörbücher und Fanartikel sind keine Bücher zum Eintragen.
        if (!id || !title || !code && (pages < 16 || /(^| )S Schulb/.test(subject) || /hörbuch|kalender 20|notizbuch|lektürehilfe|textanalyse/i.test(full))) return;
        if (!words.every(function (w) { return (key(full) + key(by)).indexOf(" " + w) >= 0; })) return;
        if (old) {
          old.count++;
          if (year && year < old.year) old.year = year;
          if (isbn) old.isbns.push(isbn);
          return;
        }
        order.push(found[k] = { src: "dnb:" + id, kind: "Buch", title: title, year: year, cover: "", link: "https://d-nb.info/" + id, total: pages, genres: genres(sub), by: by, text: sub, isbns: isbn ? [isbn] : [], count: 1, sure: writers.length > 0 });
      });
      function rank(h) { return key(h.title) === key(q) ? 3 : words.every(function (w) { return key(h.by).indexOf(" " + w) >= 0; }) ? 2 : key(h.title).indexOf(key(q).slice(0, -1)) === 0 ? 1 : 0; }
      return order.map(function (h, n) { return { h: h, n: n, r: rank(h) }; }).sort(function (a, b) { return b.r - a.r || b.h.count - a.h.count || a.n - b.n; }).slice(0, 30).map(function (x) { return x.h; });
    }, function (e) { clearTimeout(timer); throw e; });
  }
  function isbnCovers(hits) { // Bilder darf die Nationalbibliothek nicht weitergeben, viele hat Open Library
    var want = [];
    hits.forEach(function (h) { if (!h.cover) want = want.concat(h.isbns.slice(0, 2)); });
    if (!want.length) return Promise.resolve(hits);
    return getJson("https://openlibrary.org/search.json?limit=40&fields=isbn,cover_i&q=" + encodeURIComponent("isbn:(" + want.slice(0, 40).join(" OR ") + ")"), true, 6000).then(function (d) {
      var art = {};
      list(d.docs).forEach(function (m) { if (m.cover_i) list(m.isbn).forEach(function (i) { art[i] = m.cover_i; }); });
      hits.forEach(function (h) { h.isbns.forEach(function (i) { if (!h.cover && art[i]) h.cover = "https://covers.openlibrary.org/b/id/" + art[i] + "-M.jpg"; }); });
      return hits;
    }, function () { return hits; });
  }
  // Gescannte oder getippte ISBN: höchstens ein Buch, mit dem Titel der Ausgabe in der Hand.
  // Die ausführliche Antwort der Nationalbibliothek: Name der Reihe, Bandnummer, und ob es ein Comic oder Manga ist (Sachgruppe 741.5).
  var records = {};
  function record(code) {
    return records[code] || (records[code] = fetch("https://services.dnb.de/sru/dnb?version=1.1&operation=searchRetrieve&recordSchema=MARC21-xml&maximumRecords=1&query=" + encodeURIComponent("ISBN=" + code)).then(function (r) { return r.text(); }).then(function (xml) {
      var fields = [].slice.call(new DOMParser().parseFromString(xml, "text/xml").getElementsByTagNameNS("*", "datafield"));
      function sub(tag, c) {
        var f = fields.filter(function (x) { return x.getAttribute("tag") === tag; })[0], s = f && [].filter.call(f.getElementsByTagNameNS("*", "subfield"), function (x) { return x.getAttribute("code") === c; })[0];
        return s ? plain(s.textContent.replace(/[\u0080-\u009f]/g, "")) : "";
      }
      var who = sub("100", "a").split(", ");
      return { name: sub("245", "a"), number: (/\d+(?:\.\d+)?/.exec(sub("245", "n")) || [""])[0].replace(/^0+(?=\d)/, ""), by: who.length === 2 ? who[1] + " " + who[0] : who[0] || "", comic: /^741\.5/.test(sub("082", "a")) };
    }).catch(function (e) { delete records[code]; throw e; }));
  }
  function fullTitle(code, l) { // Mangabände heißen in der einfachen Antwort nur „5“
    var h = l[0];
    if (!h || !/^(?:band|bd\.?|teil|vol\.?)?\s*\d+(?:\.\d+)?\.?$/i.test(h.title)) return Promise.resolve(l);
    return record(code).then(function (m) {
      var number = m.number || /\d+/.exec(h.title)[0].replace(/^0+(?=\d)/, "");
      if (m.name && !/^\d+$/.test(m.name)) h.title = m.name + ", " + T("Band {0}", number);
      if (!h.by) h.by = m.by;
      return l;
    }).catch(function () { return l; });
  }
  // Zu einem Mangaband die ganze Reihe bei MangaBaka, dort stehen auch deutsche Namen und ein Cover.
  function series(title, by) {
    var name = title.replace(/,? (?:Band|Bd\.?|Volume|Tome|Tomo|Cilt|Vol\.?) ?\d+(?:\.\d+)?$/i, "").replace(/[ ,]+\d+$/, "").trim(), tries = [name, name.split(/ [\u2013-] |: /)[0]].filter(function (n, i, all) { return n.length > 1 && all.indexOf(n) === i; });
    var family = key(by || "").trim().split(" ").filter(function (w) { return w.length > 3; });
    function next() {
      var n = tries.shift();
      if (!n) return Promise.resolve(null);
      return getJson("https://api.mangabaka.org/v1/series/search?limit=10&q=" + encodeURIComponent(n), true, 8000).then(function (d) {
        var all = list(d.data).filter(function (m) { return /^(manga|manhwa|manhua|oel)$/.test(m.type) && !/^(pornographic|erotica)$/.test(m.content_rating); });
        function named(m) { return list(m.titles).concat({ title: m.title }).some(function (t) { return key(t.title) === key(n); }); }
        function made(m) { var who = key(list(m.authors).concat(list(m.artists)).join(" ")); return family.some(function (w) { return who.indexOf(" " + w) >= 0; }); }
        var hit = all.filter(function (m) { return named(m) && made(m); })[0] || (family.length ? null : all.filter(named)[0]) || all.filter(named).filter(function (m, i, l) { return l.length === 1; })[0];
        return hit ? fromManga(hit) : next();
      });
    }
    return next();
  }
  function withSeries(code, out) { // gehört es zu einer Mangareihe, zählt es als Manga, bekommt notfalls deren Cover, und die Reihe steht mit da
    var h = out[0];
    if (!h) return Promise.resolve(out);
    return record(code).then(function (m) { return m.comic ? series(h.title, h.by || m.by) : null; }).then(function (s) {
      if (!s) return out;
      h.cover = h.cover || s.cover;
      h.kind = "Manga"; // ein Band der Reihe, gezählt werden dort Kapitel und keine Seiten
      h.total = null;
      s.extra = T("Ganze Reihe");
      out.push(s);
      return out;
    }).catch(function () { return out; });
  }
  function byIsbn(code, early) {
    var lost = 0, start = Date.now();
    function none() { lost++; return []; }
    // Beide Verzeichnisse brechen Anfragen manchmal ab. Bei einer ISBN lohnt sich ein zweiter und dritter Versuch.
    function stubborn(f, left) { return f().catch(function (e) { if (!left || Date.now() - start > 7000) throw e; return wait(500).then(function () { return stubborn(f, left - 1); }); }); }
    return Promise.all([stubborn(function () { return openLibrary("isbn:" + code, 1, 6000); }, 2).catch(none), stubborn(function () { return national(code, code); }, 1).then(function (l) { return fullTitle(code, l); }).then(function (l) { 
      if (early && l.length) Promise.race([record(code).catch(function () { return null; }), wait(2000)]).then(function (m) { if (!m || !m.comic) early(l.slice(0, 1)); }); // ob es ein Manga ist, klärt sich gleich noch
      return isbnCovers(l);
    }).catch(none)]).then(function (r) {
      if (lost === 2) throw new Error("Bücher nicht erreichbar");
      var open = r[0][0], here = r[1][0], out = open && here ? [Object.assign({}, open, { title: here.title, by: here.by || open.by, total: here.total || open.total, cover: open.cover || here.cover, text: open.text || here.text })] : open ? [open] : here ? [here] : [];
      out.part = lost > 0;
      return withSeries(code, out);
    });
  }
  // Bücher mit eigenem Artikel in der deutschen Wikipedia. Die Kurzbeschreibung dort lautet etwa „Roman von Frank Schätzing (2004)“.
  function wikiBooks(q) {
    return getJson("https://de.wikipedia.org/w/api.php?format=json&origin=*&action=query&generator=search&gsrnamespace=0&gsrlimit=12&prop=pageprops%7Cdescription&ppprop=wikibase_item&gsrsearch=" + encodeURIComponent(q + " (Roman OR Buch OR Erzählung OR Sachbuch)"), true, 7000).then(function (d) {
      var pages = d.query && d.query.pages || {}, words = key(q).trim().split(" ");
      return Object.keys(pages).map(function (k) { return pages[k]; }).sort(function (a, b) { return a.index - b.index; }).map(function (p) {
        var about = plain(p.description), id = p.pageprops && p.pageprops.wikibase_item, by = /\b(?:von|der|des) (?!de[rs]\b)([A-ZÄÖÜ][^,(]+?)(?= \(|,| aus |$)/.exec(about), year = /\b(1[4-9]\d\d|20\d\d)\b/.exec(about), title = plain(p.title).replace(/ \([^)]*\)$/, "");
        if (!/^Q\d+$/.test(id || "") || !/roman|buch|erzählung|novelle|krimi|thriller|märchen|biogra|trilogie|gedicht/i.test(about) || /film|serie|hörspiel|schriftsteller|autor|verlag|verfilm|figur|theater|zeitschrift|musical|oper\b|spiel/i.test(about)) return null;
        by = by && / von /.test(" " + about) ? /\bvon ([A-ZÄÖÜ][^,(]+?)(?= \(|,| aus |$)/.exec(about) : null;
        if (!words.every(function (w) { return (key(title) + key(by ? by[1] : "")).indexOf(" " + w) >= 0; })) return null;
        return { src: "wd:" + id, kind: "Buch", title: title, year: year ? year[1] : "", cover: "", link: "https://de.wikipedia.org/wiki/" + encodeURIComponent(p.title.replace(/ /g, "_")), total: null, genres: genres(about), by: by ? by[1].trim() : "", text: about };
      }).filter(Boolean);
    });
  }
  function germanBooks(q, early) { // Open Library braucht manchmal über zehn Sekunden, deshalb kommt die Nationalbibliothek schon vorher
    if (window.Scanner && Scanner.isbn(q)) return byIsbn(Scanner.isbn(q), early);
    if (LANG !== "de") return openLibrary(q, 15);
    var words = key(q).trim().split(" ");
    function none() { return null; }
    return Promise.all([openLibrary(q, 15, 9000).catch(none), national(q).then(function (l) { if (early) early(l.slice()); return isbnCovers(l); }).catch(none), wikiBooks(q).catch(none)]).then(function (r) {
      if (!r[0] && !r[1] && !r[2]) throw new Error("Bücher nicht erreichbar");
      var mine = list(r[1]).filter(function (h, n, all) { return h.sure || !all.concat(list(r[0])).some(function (o) { return o !== h && o.by && (o.sure || !o.isbns) && key(o.title) === key(h.title); }); }), fits = [], loose = [], out;
      function same(a, b) { return key(a.title) === key(b.title) && key(a.by.split(", ")[0]).trim().split(" ").pop() === key(b.by.split(", ")[0]).trim().split(" ").pop(); }
      list(r[0]).forEach(function (h) { // Open Library findet auch nur Ähnliches, das kommt nach hinten
        var twin = mine.filter(function (d) { return same(d, h); })[0];
        if (twin) { h.total = h.total || twin.total; h.cover = h.cover || twin.cover; mine.splice(mine.indexOf(twin), 1); }
        (twin || words.every(function (w) { return (key(h.title) + key(h.by)).indexOf(" " + w) >= 0; }) ? fits : loose).push(h);
      });
      function rank(h) { return key(h.title) === key(q) ? 1 : 0; }
      var wiki = [];
      list(r[2]).forEach(function (h) { // aus der Wikipedia nur, was die anderen nicht haben. Dort fehlt manchmal der Autor.
        if (!fits.concat(mine).some(function (d) { return same(d, h) || !h.by && key(d.title) === key(h.title); })) wiki.push(h);
      });
      out = fits.concat(wiki, mine).map(function (h, n) { return { h: h, n: n }; }).sort(function (a, b) { return rank(b.h) - rank(a.h) || a.n - b.n; }).map(function (x) { return x.h; }).concat(loose);
      out.part = !r[0] || !r[1];
      return out;
    });
  }

  // gpodder.net, ein zweites offenes Verzeichnis für Podcasts, https://gpoddernet.readthedocs.io
  function gpodder(q) {
    return getJson("https://gpodder.net/search.json?q=" + encodeURIComponent(q), true, 8000).then(function (d) {
      return list(d).filter(function (p) { return p.title && p.url; }).map(function (p) {
        return { src: "gp:" + p.url, kind: "Podcast", title: plain(p.title), year: "", cover: /^https:/.test(p.logo_url || "") ? p.logo_url : "", link: /^https?:/.test(p.website || "") ? p.website : "https://gpodder.net", by: plain(p.author), text: brief(plain(p.description)) };
      });
    });
  }
  // fyyd.de, ein offenes Verzeichnis für Podcasts. Das Bild kommt aus dem Feed des Podcasts, so wie in jeder Podcast-App.
  function fromFyyd(p) {
    return { src: "fy:" + p.id, kind: "Podcast", title: plain(p.title), year: "", cover: /^https:/.test(p.imgURL || "") ? p.imgURL : "", link: p.url_fyyd || "https://fyyd.de", by: plain(p.author), text: brief(plain(p.description || p.subtitle)), de: /^de/i.test(p.language || "") };
  }
  function fyyd(q, field) {
    return getJson("https://api.fyyd.de/0.2/search/podcast?count=30&" + (field || "title") + "=" + encodeURIComponent(q)).then(function (d) {
      return list(d.data).filter(function (p) { return p.title; }).map(fromFyyd);
    });
  }
  function fyydAll(q) { // "title" sucht nur im Namen, "term" auch bei den Leuten, die ihn machen
    return Promise.all([fyyd(q), fyyd(q, "term").catch(function () { return []; })]).then(function (r) {
      var have = {};
      return r[0].concat(r[1]).filter(function (p) { return !have[p.src] && (have[p.src] = true); });
    });
  }
  function podcasts(q) {
    var words = key(q).trim().split(" ");
    return Promise.all([known("Podcast")(q).catch(function () { return null; }), fyydAll(q).catch(function () { return null; }), gpodder(q).catch(function () { return []; })]).then(function (r) {
      if (!r[0] && !r[1]) throw new Error("Podcasts nicht erreichbar");
      var out = list(r[0]), more = list(r[1]), used = {}, have = {};
      out = out.map(function (h) {
        var twin = more.filter(function (p) { return key(p.title) === key(h.title); })[0];
        if (!twin) return h;
        used[twin.src] = true;
        return Object.assign({}, h, { cover: twin.cover, by: twin.by, text: twin.text });
      });
      more.forEach(function (p) { // fyyd findet auch Wortteile, "lanz" in "Pflanzen"
        var where = key(p.title) + key(p.by);
        have[key(p.title)] = true;
        if (!used[p.src] && words.every(function (w) { return where.indexOf(" " + w) >= 0; })) out.push(p);
      });
      out.forEach(function (h) { have[key(h.title)] = true; });
      r[2].forEach(function (p) { // nur, was in den anderen Verzeichnissen fehlt
        var where = key(p.title) + key(p.by);
        if (have[key(p.title)] || !words.every(function (w) { return where.indexOf(" " + w) >= 0; })) return;
        have[key(p.title)] = true;
        out.push(p);
      });
      function rank(h) { return (key(h.title) === key(q) ? 2 : 0) + (LANG === "de" && h.de ? 1 : 0); } // genauer Name zuerst, dann deutsche
      out.sort(function (a, b) { return rank(b) - rank(a); });
      out.part = !r[0] || !r[1] || r[0].part;
      return out;
    });
  }
  function podcastArt(item) { // Bild für einen gespeicherten Podcast, nur bei genau gleichem Namen
    if (item.kind !== "Podcast" || item.cover) return Promise.resolve({});
    return fyyd(item.title).then(function (l) { return l.filter(function (p) { return key(p.title) === key(item.title); })[0] || {}; });
  }

  var find = {
    Film: known("Film"), Serie: tvmaze("Serie"), Anime: tvmaze("Anime"), Manga: mangas,
    Buch: germanBooks, Podcast: podcasts, Spiel: known("Spiel")
  };
  // Ohne Suchwort kommt eine feste Auswahl aus beliebt.js, ganz ohne Anfrage. Für Podcasts gibt es keine.
  var search = {};
  Object.keys(find).forEach(function (kind) {
    search[kind] = function (q, early) {
      return q ? find[kind](q, early) : Promise.resolve(((window.BELIEBT && BELIEBT[kind]) || []).map(function (h) {
        return LANG === "de" ? h : Object.assign({}, h, { title: NAMES.title(h.src) || h.title, text: NAMES.about(h.src) || h.text });
      }));
    };
  });

  // Folgen, Genres und Namen kommen erst beim Hinzufügen dazu. Klappt das nicht, bleibt der Treffer, wie er ist.
  function details(hit) {
    var load;
    if (/^(al|mb):/.test(hit.src) && hit.kind === "Manga") {
      load = manga(hit).then(function (m) { return Object.assign({}, hit, m.found); });
    } else if (!hit.show && (hit.kind === "Serie" || hit.kind === "Anime") && /^imdb:/.test(hit.src)) {
      load = getJson("https://api.tvmaze.com/lookup/shows?imdb=" + hit.src.slice(5)).then(function (d) { return details(fromShow(d)); });
    } else if (hit.show) {
      load = getJson("https://api.tvmaze.com/shows/" + hit.show + "?embed=episodes").then(function (m) {
        var all = regular(m._embedded && m._embedded.episodes);
        return Object.assign(fromShow(m), { total: all.length || null, seasons: seasonCount(all) });
      });
    } else if (hit.src.indexOf("wd:") === 0) {
      load = wikiDetails(hit).then(function (h) {
        if (h.kind === "Podcast") {
          h.by = h.by || hit.by || "";
          return podcastArt(h).then(function (p) { return p.cover ? Object.assign({}, h, { cover: p.cover, by: h.by || p.by, text: p.text }) : h; }, function () { return h; });
        }
        return h.kind === "Manga" ? mangaCover(h).catch(function () { return h; }) : h;
      });
    } else return Promise.resolve(hit);
    return load.catch(function () { return hit; });
  }

  // ---------- Listen von IMDb, Letterboxd und MyAnimeList ----------
  // Alle geben eigene Bewertungen und Listen heraus: IMDb als CSV, Letterboxd als ZIP mit mehreren davon, MyAnimeList als gepacktes XML. Gelesen wird nur hier auf dem Gerät.
  function table(text) { // auch Kommas, Anführungszeichen und Umbrüche innerhalb von Feldern
    var rows = [], row = [], cell = "", quoted = false;
    text = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
    for (var i = 0; i < text.length; i++) {
      var c = text.charAt(i);
      if (quoted) { if (c !== '"') cell += c; else if (text.charAt(i + 1) === '"') { cell += c; i++; } else quoted = false; }
      else if (c === '"') quoted = true;
      else if (c === ",") { row.push(cell); cell = ""; }
      else if (c === "\n") { rows.push(row.concat(cell)); row = []; cell = ""; }
      else cell += c;
    }
    if (cell || row.length) rows.push(row.concat(cell));
    return rows;
  }
  var IMDB = { movie: "Film", tvmovie: "Film", short: "Film", tvshort: "Film", tvspecial: "Film", video: "Film", tvseries: "Serie", tvminiseries: "Serie", videogame: "Spiel", podcastseries: "Podcast" };
  function isImdb(text) { var top = String(text).slice(0, 600).split(/[\r\n]/)[0]; return /(^|,|\uFEFF)"?Const"?(,|$)/.test(top) && /Title Type/.test(top); }
  function fromImdb(text) { // { list, skipped }
    var rows = table(String(text)), at = {}, seen = {}, out = { list: [], skipped: 0 };
    (rows.shift() || []).forEach(function (n, i) { at[n.trim()] = i; });
    rows.forEach(function (r) {
      function f(n) { return at[n] === undefined ? "" : String(r[at[n]] || "").trim(); }
      var id = f("Const"), kind = IMDB[f("Title Type").toLowerCase().replace(/[^a-z]/g, "")], rated = whole(f("Your Rating")), marks = f("Genres").split(","), on = plainDay(f("Date Rated").slice(0, 10)), since = plainDay(f("Created").slice(0, 10)) || on, name = f("Title") || f("Original Title");
      if (r.length < 2) return;
      if (!/^tt\d+$/.test(id) || !kind || !name) { out.skipped++; return; }
      if (seen[id]) return;
      seen[id] = 1;
      if (kind === "Serie" && /anime/i.test(f("Genres"))) kind = "Anime";
      out.list.push({ src: "imdb:" + id, kind: kind, title: name, other: f("Original Title"), year: (/^\d{4}/.exec(f("Year")) || [""])[0], minutes: whole(f("Runtime (mins)")) || null, genres: genres(marks),
        link: "https://www.imdb.com/title/" + id + "/", rating: rated >= 1 && rated <= 10 ? rated : 0, state: rated ? "Completed" : "", on: on, added: since ? new Date(since + "T12:00:00").getTime() : 0 });
    });
    return out;
  }
  // Letterboxd kennt nur Filme und nennt Name und Jahr. Ob gesehen oder vorgemerkt, sagt der Name der Datei.
  function isBoxd(text) { return /^\uFEFF?(Letterboxd list export|"?(Date|Position)"?,"?Name"?,"?(Year|Tags)"?,)/.test(String(text).slice(0, 400)); }
  function fromBoxd(text, name) {
    var rows = table(String(text)), at = null, out = { list: [], skipped: 0 }, file_ = String(name || "").toLowerCase();
    rows.forEach(function (r) {
      if (r.indexOf("Name") >= 0 && r.indexOf("Year") >= 0) { at = {}; r.forEach(function (n, i) { at[n.trim()] = i; }); return; }
      if (!at || r.length < 3) return;
      function f(n) { return at[n] === undefined ? "" : String(r[at[n]] || "").trim(); }
      var stars = Number(f("Rating")), logged = plainDay(f("Date")), seen_ = plainDay(f("Watched Date")), title = f("Name"), link = f("Letterboxd URI") || f("URL");
      if (!title) { out.skipped++; return; }
      stars = stars >= .5 && stars <= 5 ? Math.round(stars * 2) : 0;
      out.list.push({ src: "", kind: "Film", title: title, other: title, year: (/^\d{4}$/.exec(f("Year")) || [""])[0], minutes: null, genres: [], link: /^https:\/\/(boxd\.it|letterboxd\.com)\//.test(link) ? link : "", boxd: true,
        rating: stars, on: seen_ || (stars ? logged : ""), added: logged ? new Date(logged + "T12:00:00").getTime() : 0, state: stars || at["Watched Date"] !== undefined || /watched|diary|ratings/.test(file_) ? "Completed" : /watchlist/.test(file_) ? "Watchlist" : "" });
    });
    return out;
  }
  function unzip(buffer) { // [{ name, text }], nur die Dateien, die hier zählen
    var v = new DataView(buffer), end = buffer.byteLength - 22, jobs = [], at, n;
    while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
    if (end < 0) return Promise.reject(new Error("Keine ZIP-Datei"));
    if (!window.DecompressionStream) return Promise.reject(new Error("ZIP geht hier nicht"));
    at = v.getUint32(end + 16, true);
    for (n = v.getUint16(end + 10, true); n > 0 && v.getUint32(at, true) === 0x02014b50; n--) {
      var way = v.getUint16(at + 10, true), size = v.getUint32(at + 20, true), long_ = v.getUint16(at + 28, true), from = v.getUint32(at + 42, true), name = new TextDecoder().decode(new Uint8Array(buffer, at + 46, long_));
      if (/(^|\/)(watched|diary|ratings|watchlist)\.csv$/i.test(name) && !/(^|\/)(deleted|orphaned|likes|lists|__MACOSX)\//i.test(name)) (function (name, way, start, size) {
        var part = new Blob([new Uint8Array(buffer, start, size)]);
        jobs.push(new Response(way ? part.stream().pipeThrough(new DecompressionStream("deflate-raw")) : part).text().then(function (t) { return { name: name, text: t }; }));
      })(name, way, from + 30 + v.getUint16(from + 26, true) + v.getUint16(from + 28, true), size);
      at += 46 + long_ + v.getUint16(at + 30, true) + v.getUint16(at + 32, true);
    }
    return Promise.all(jobs);
  }
  // MyAnimeList: je eine Datei für Anime und Manga. Gefragt wird dort nichts, nur diese Datei gelesen.
  var MAL = { watching: "In-progress", reading: "In-progress", "on-hold": "In-progress", completed: "Completed", dropped: "Dropped", "plan to watch": "Watchlist", "plan to read": "Watchlist", 1: "In-progress", 2: "Completed", 3: "In-progress", 4: "Dropped", 6: "Watchlist" };
  function isMal(text) { return /<myanimelist>/i.test(String(text).slice(0, 3000)); }
  function fromMal(text) {
    var doc = new DOMParser().parseFromString(String(text), "text/xml"), out = { list: [], skipped: 0 };
    [].forEach.call(doc.querySelectorAll("myanimelist > anime, myanimelist > manga"), function (e) {
      var manga_ = e.tagName.toLowerCase() === "manga";
      function f(n) { var x = e.getElementsByTagName(n)[0]; return x ? x.textContent.trim() : ""; }
      var id = whole(f(manga_ ? "manga_mangadb_id" : "series_animedb_id")), title = plain(f(manga_ ? "manga_title" : "series_title")), type = f("series_type").toLowerCase(), film = type === "movie", state = MAL[f("my_status").toLowerCase()] || "Watchlist", rated = whole(f("my_score"));
      function when_(n) { var d = plainDay(f(n)); return /-00/.test(d) || /^0000/.test(d) ? "" : d; }
      if (!id || !title || type === "music") { out.skipped++; return; }
      var all = whole(f(manga_ ? "manga_chapters" : "series_episodes")), now = whole(f(manga_ ? "my_read_chapters" : "my_watched_episodes")), end = when_("my_finish_date"), start = end || when_("my_start_date");
      if (state === "Completed" && all) now = all;
      out.list.push({ src: "mal:" + (manga_ ? "m" : "a") + id, mal: id, kind: manga_ ? "Manga" : film ? "Film" : "Anime", tv: !manga_ && /^(tv|ona|1|5)$/.test(type), title: title, other: title, year: "", minutes: null, genres: [],
        link: "https://myanimelist.net/" + (manga_ ? "manga/" : "anime/") + id, rating: rated >= 1 && rated <= 10 ? rated : 0, state: state, on: end, added: start ? new Date(start + "T12:00:00").getTime() : 0, total: film ? null : all || null, now: film ? 0 : now });
    });
    return out;
  }
  // „Shingeki no Kyojin Season 2“ gehört zu „Shingeki no Kyojin“
  function baseName(t) {
    var was;
    do { was = t; t = t.replace(/[\s:,-]+(?:season \d+|\d+(?:st|nd|rd|th) season|(?:the )?final season|part \d+|cour \d+|II|III|IV|V|VI)\s*$/i, ""); } while (t !== was);
    return key(t);
  }
  // Dort ist jede Staffel ein eigener Titel, hier eine Serie mit allen Staffeln. Welche zusammengehören, weiß Wikidata.
  function nameMal(all, on) {
    var anime = all.filter(function (h) { return h.mal && h.kind !== "Manga"; }), mangas_ = all.filter(function (h) { return h.mal && h.kind === "Manga"; }), jobs = [], found = {};
    function parts(l, make) { for (var i = 0; i < l.length; i += 120) jobs.push([l.slice(i, i + 120), make]); }
    function ids(l) { return "VALUES ?i { " + l.map(function (h) { return '"' + h.mal + '"'; }).join(" ") + " } "; }
    parts(anime, function (l) {
      return ask("SELECT ?i ?w ?b ?bLabel (SAMPLE(?im) AS ?imdb) (SAMPLE(?e) AS ?en) (SAMPLE(?l) AS ?logo) WHERE { " + ids(l) + "?w wdt:P4086 ?i. ?w wdt:P179? ?b. ?b wdt:P345 ?im. OPTIONAL { ?b wdt:P154 ?l } OPTIONAL { ?b rdfs:label ?e. FILTER(LANG(?e) = \"en\") } " + LABEL + "} GROUP BY ?i ?w ?b ?bLabel").then(function (r) {
        r.forEach(function (x) {
          if (!/^tt\d+$/.test(x.imdb)) return;
          var own = tail(x.w) === tail(x.b), old = found[x.i];
          if (!old || own && !old.own) found[x.i] = { own: own, imdb: x.imdb, wiki: "wd:" + tail(x.b), title: /^Q\d+$/.test(x.bLabel) ? "" : x.bLabel, en: x.en || "", logo: x.logo ? file(x.logo) : "" };
        });
      });
    });
    parts(mangas_, function (l) {
      return ask("SELECT ?i ?wLabel (SAMPLE(?a) AS ?ani) WHERE { " + ids(l) + "?w wdt:P4087 ?i. OPTIONAL { ?w wdt:P8731 ?a } " + LABEL + "} GROUP BY ?i ?wLabel").then(function (r) {
        r.forEach(function (x) { mangas_.forEach(function (h) { if (String(h.mal) === x.i && on()) { if (/^\d+$/.test(x.ani || "")) h.wiki = "al:" + x.ani; if (!/^Q\d+$/.test(x.wLabel)) h.title = x.wLabel; } }); });
      });
    });
    function next() { var j = jobs.shift(); return j ? j[1](j[0]).catch(function () { /* dann bleiben die Namen aus der Datei */ }).then(next) : Promise.resolve(); }
    return Promise.all([next(), next()]).then(function () {
      if (!on()) return;
      var shows_ = {}, bases = {};
      function take(h, x) {
        h.src = "imdb:" + x.imdb; h.wiki = x.wiki; h.logo = x.logo; h.title = x.title || h.title; h.other = x.en || h.other;
        if (h.kind === "Film") h.link = "https://www.imdb.com/title/" + x.imdb + "/";
      }
      anime.forEach(function (h) { var x = found[h.mal]; if (x && h.tv && !bases[baseName(h.title)]) bases[baseName(h.title)] = x; });
      anime.forEach(function (h) {
        var x = found[h.mal] || h.tv && bases[baseName(h.title)], first;
        if (!x) return;
        if (h.kind === "Film") { if (x.own) take(h, x); return; }
        if (!h.tv) return; // Specials zählen in der App nicht als Folgen, sie bleiben einzeln
        first = shows_[x.imdb];
        if (!first) { shows_[x.imdb] = h; h.parts = [Object.assign({}, h)]; take(h, x); return; }
        first.parts.push(h);
        h.gone = true;
      });
      Object.keys(shows_).forEach(function (k) {
        var h = shows_[k], p = h.parts, rated = p.filter(function (x) { return x.rating; });
        function sum(n) { return p.reduce(function (s, x) { return s + (x[n] || 0); }, 0); }
        function any(s) { return p.some(function (x) { return x.state === s; }); }
        h.sum = true;
        h.seasons = p.length;
        h.now = sum("now"); h.total = sum("total") || null;
        h.rating = rated.length ? Math.round(rated.reduce(function (s, x) { return s + x.rating; }, 0) / rated.length) : 0;
        h.on = p.map(function (x) { return x.on; }).sort().pop() || "";
        h.added = Math.max.apply(null, p.map(function (x) { return x.added; }));
        h.state = any("In-progress") || any("Completed") && any("Watchlist") ? "In-progress" : any("Completed") ? "Completed" : any("Dropped") ? "Dropped" : "Watchlist";
      });
      for (var i = all.length - 1; i >= 0; i--) if (all[i].gone) all.splice(i, 1);
    });
  }
  function malManga(id) { return getJson("https://api.mangabaka.org/v1/source/my-anime-list/" + id).then(function (d) { var s = list(d.data && d.data.series)[0]; return s ? fromManga(s) : null; }); }
  function isList(text) { return isImdb(text) || isBoxd(text) || isMal(text); }
  function joinLists(files) { // [{ name, text }] aus einer oder mehreren Dateien, jeder Titel einmal
    var by = {}, out = { list: [], skipped: 0, known: 0 };
    files.forEach(function (d) {
      if (!isList(d.text)) return;
      var r = isImdb(d.text) ? fromImdb(d.text) : isMal(d.text) ? fromMal(d.text) : fromBoxd(d.text, d.name);
      out.known++;
      out.skipped += r.skipped;
      r.list.forEach(function (h) {
        var k = h.src || key(h.title) + "|" + h.year, old = by[k];
        if (!old) { by[k] = h; out.list.push(h); return; }
        old.rating = /diary/i.test(d.name) ? old.rating || h.rating : h.rating || old.rating; // im Tagebuch stehen auch ältere Bewertungen
        if (/diary/i.test(d.name) && h.on > (old.day || "")) old.on = old.day = h.on; // der Tag, an dem man ihn sah, zählt vor dem der Bewertung
        old.on = old.on || h.on;
        if (h.state === "Completed" || !old.state) old.state = h.state || old.state;
      });
    });
    return out;
  }
  function readLists(files) {
    return Promise.all([].map.call(files, function (f) {
      return new Response(f).arrayBuffer().then(function (b) {
        var top = new Uint8Array(b, 0, Math.min(2, b.byteLength));
        if (top[0] === 31 && top[1] === 139) { // .gz
          if (!window.DecompressionStream) throw new Error("GZ geht hier nicht");
          return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream("gzip"))).text().then(function (t) { return [{ name: f.name, text: t }]; });
        }
        return top[0] === 80 && top[1] === 75 ? unzip(b) : [{ name: f.name, text: new TextDecoder().decode(b) }];
      });
    })).then(function (r) { return joinLists([].concat.apply([], r)); });
  }
  function nameBoxd(all) { // über Name und Jahr, bei gleichem Namen zählt der bekanntere Film
    var by = {}, parts = [], names;
    function quote(n) { return '"' + n.replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"'; }
    all.forEach(function (h) { [h.title, h.title.replace(/\.$/, "")].forEach(function (n, i) { if (i && n === h.title) return; (by[n] = by[n] || []).push(h); }); });
    for (names = Object.keys(by); names.length;) parts.push(names.splice(0, 60));
    function next() {
      var some = parts.shift();
      if (!some) return Promise.resolve();
      return ask("SELECT ?n ?w ?wLabel ?links (MIN(YEAR(?d)) AS ?y) (SAMPLE(?l) AS ?logo) WHERE { VALUES ?n { " + some.map(function (n) { return quote(n) + "@en " + quote(n) + "@mul " + quote(n) + "@de"; }).join(" ")
        + " } ?w rdfs:label|skos:altLabel ?n; wdt:P345 ?im; wdt:P577 ?d; wikibase:sitelinks ?links. ?w wdt:P31/wdt:P279* wd:Q11424. OPTIONAL { ?w wdt:P154 ?l } " + LABEL + "} GROUP BY ?n ?w ?wLabel ?links").then(function (r) {
        r.forEach(function (x) {
          (by[x.n] || []).forEach(function (h) {
            if (h.year && Math.abs(x.y - h.year) > 1 || Number(x.links) <= (h.links || -1)) return;
            h.links = Number(x.links);
            h.wiki = h.src = "wd:" + tail(x.w);
            h.logo = x.logo ? file(x.logo) : "";
            if (x.wLabel && !/^Q\d+$/.test(x.wLabel)) h.title = x.wLabel;
          });
        });
      }).then(next);
    }
    return Promise.all([next(), next()]);
  }
  function nameLists(all) {
    var open = true;
    function some(on) { return all.filter(function (h) { return !h.mal && !!h.boxd === on; }); }
    return Promise.race([Promise.all([nameImdb(some(false)), nameBoxd(some(true)).catch(function () { /* dann ohne */ }), nameMal(all, function () { return open; })]), wait(30000)]).then(function () { open = false; });
  }
  // Wikidata kennt zu den Nummern von IMDb den Namen in der eigenen Sprache und den Schriftzug. Ohne Antwort bleiben die Namen aus der Datei.
  function nameImdb(all) {
    var parts = [], by = {};
    all.forEach(function (h) { by[h.src.slice(5)] = h; });
    for (var ids = Object.keys(by), i = 0; i < ids.length; i += 150) parts.push(ids.slice(i, i + 150));
    function next() {
      var some = parts.shift();
      if (!some) return Promise.resolve();
      return ask("SELECT ?i ?w ?wLabel (SAMPLE(?l) AS ?logo) WHERE { VALUES ?i { " + some.map(function (id) { return '"' + id + '"'; }).join(" ") + " } ?w wdt:P345 ?i. OPTIONAL { ?w wdt:P154 ?l } " + LABEL + "} GROUP BY ?i ?w ?wLabel").then(function (r) {
        r.forEach(function (x) {
          var h = by[x.i];
          if (!h || h.wiki) return;
          h.wiki = "wd:" + tail(x.w);
          if (x.logo) h.logo = file(x.logo);
          if (x.wLabel && !/^Q\d+$/.test(x.wLabel) && (h.kind === "Film" || h.kind === "Spiel")) { h.other = h.other || h.title; h.title = x.wLabel; } // Serien heißen in der App wie bei TVmaze
        });
      }).then(next);
    }
    return Promise.race([Promise.all([next(), next()]), wait(25000)]).catch(function () { /* dann ohne */ });
  }

  // ---------- Infos und Bewertungen zu einem gespeicherten Titel ----------
  var CRITICS = [["IMDb", "Q37312"], ["Rotten Tomatoes", "Q105584"], ["Metacritic", "Q150248"]];
  function wikiId(item) { // Wikidata kennt die Nummern der anderen Seiten
    var m = /^wd:(Q\d+)$/.exec(item.src);
    if (m) return Promise.resolve(m[1]);
    var rule = (m = /^imdb:(tt\d+)$/.exec(item.src)) ? "P345=" + m[1] : (m = /^ol:\/works\/(OL\d+W)$/.exec(item.src)) ? "P648=" + m[1]
      : (m = /^tvm:(\d+)$/.exec(item.src)) ? "P8600=" + m[1] : (m = /^al:(\d+)$/.exec(item.src)) ? (item.kind === "Anime" ? "P8729=" : "P8731=") + m[1] : "";
    if (!rule) return Promise.resolve("");
    return getJson(WIKI + "action=query&list=search&srprop=&srlimit=1&srsearch=" + encodeURIComponent("haswbstatement:" + rule)).then(function (d) {
      var hit = list(d.query && d.query.search)[0];
      return hit ? hit.title : "";
    });
  }
  function logo(claims) { // Name der Bilddatei bei Wikimedia Commons, am liebsten eine SVG
    var all = list(claims && claims.P154).filter(function (c) { return c.rank !== "deprecated" && c.mainsnak.datavalue; }).map(function (c) { return String(c.mainsnak.datavalue.value); });
    return all.filter(function (n) { return /\.svg$/i.test(n); })[0] || all[0] || "";
  }
  function nice(v) { // "8.8/10" wird "8,8 von 10"
    return v.replace(/(\d)\.(\d)/g, "$1,$2").replace(/\s*\/\s*/, " von ").replace(/\s*%/, " %");
  }
  function critics(claims) {
    var all = list(claims && claims.P444).map(function (c) {
      var q = c.qualifiers || {}, by = list(q.P447)[0], at = list(q.P585)[0];
      return { by: by && by.datavalue ? by.datavalue.value.id : "", at: at && at.datavalue ? at.datavalue.value.time.slice(1, 11) : "",
        value: c.mainsnak.datavalue && c.rank !== "deprecated" ? String(c.mainsnak.datavalue.value) : "" };
    }).sort(function (a, b) { return a.at < b.at ? 1 : -1; });
    return CRITICS.map(function (k) {
      var mine = all.filter(function (x) { return x.by === k[1] && /^\d+([.,]\d+)?\s*(%|\/\s*\d+)$/.test(x.value); });
      // Bei Rotten Tomatoes ist die Prozentzahl die bekannte Wertung.
      var best = mine.filter(function (x) { return k[1] !== "Q105584" || /%/.test(x.value); })[0];
      return best ? { by: k[0], value: nice(best.value), at: best.at ? "Stand " + best.at.slice(0, 4) : "ohne Datum" } : null;
    }).filter(Boolean);
  }
  function brief(t, max) { // bis zum letzten ganzen Satz
    max = max || 600;
    if (t.length <= max) return t;
    var cut = t.slice(0, max), end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("! "), cut.lastIndexOf("? "));
    return end > max / 3 ? cut.slice(0, end + 1) : cut.slice(0, cut.lastIndexOf(" ")) + " …";
  }
  // So heißt der Abschnitt mit der Handlung in der jeweiligen Wikipedia, das Beste zuerst.
  var PLOT = { de: ["Handlung", "Inhalt", "Inhaltsangabe", "Überblick", "Geschichte und Spielwelt", "Spielprinzip", "Konzept", "Themen"], en: ["Plot", "Premise", "Synopsis", "Plot summary", "Summary", "Story", "Overview", "Gameplay", "Format"],
    fr: ["Synopsis", "Résumé", "Intrigue", "Histoire", "Trame", "Système de jeu", "Concept"], es: ["Argumento", "Sinopsis", "Trama", "Historia", "Jugabilidad", "Formato"],
    it: ["Trama", "Sinossi", "Modalità di gioco", "Contenuto"], tr: ["Konu", "Konusu", "Özet", "Hikâye", "Hikaye", "Oynanış"] };
  var SORT = { Film: /film|movie|película/i, Serie: /serie|série|sitcom|dizi|show/i, Anime: /anime|manga/i, Manga: /manga|manhwa|manhua|comic/i, Buch: /roman|buch|novel|book|livre|libro|kitap|erzählung|novella|nouvelle|öykü|biogra|autobiogra/i,
    Podcast: /podcast/i, Spiel: /spiel|game|jeu|juego|gioco|oyun/i };
  function plot(raw, lang) { // nur der Anfang der Handlung, damit nicht das Ende verraten wird
    var parts = String(raw).split(/^(==+)\s*(.+?)\s*\1\s*$/m), best = "", rank = 99;
    for (var n = 1; n < parts.length; n += 3) {
      var at = PLOT[lang].map(function (p) { return p.toLowerCase(); }).indexOf(parts[n + 1].toLowerCase()), text = plain(parts[n + 2]);
      if (at < 0 || at >= rank) continue;
      for (var k = n + 3; text.length < 80 && k < parts.length && parts[k].length > parts[n].length; k += 3) text = plain(parts[k + 2]); // der Text beginnt erst im Unterabschnitt
      if (text.length >= 80) { best = text; rank = at; }
    }
    return best ? brief(best, 520) : brief(plain(parts[0]));
  }
  function article(page, lang, check, intro) { // intro: nur die Einleitung, für Personen
    return getJson("https://" + lang + ".wikipedia.org/w/api.php?format=json&origin=*&action=query&redirects=1&prop=extracts&explaintext=1" + (intro ? "&exintro=1" : "") + "&titles=" + encodeURIComponent(page)).then(function (w) {
      var pages = (w.query && w.query.pages) || {}, p = pages[Object.keys(pages)[0]] || {}, raw = p.extract || "";
      if (!raw || check && !check(raw.slice(0, 1500))) return {};
      return { about: intro ? brief(plain(raw)) : plot(raw, lang), aboutLink: "https://" + lang + ".wikipedia.org/wiki/" + encodeURIComponent((p.title || page).replace(/ /g, "_")) };
    });
  }
  // Ohne Verweis von Wikidata über den Namen. Damit es nicht der falsche Artikel wird, müssen Art und Jahr oder Urheber passen.
  function byTitleOf(item) {
    var year = String(item.year).slice(0, 4), who = String(item.by || "").split(",")[0].trim().split(" ").pop().toLowerCase();
    function check(t) { return SORT[item.kind].test(t) && !/kann stehen für|bezeichnet:|steht für:|may refer to/.test(t.slice(0, 300)) && (year && t.indexOf(year) >= 0 || who.length > 2 && t.toLowerCase().indexOf(who) >= 0); }
    if (!year && !who) return Promise.resolve({});
    return article(item.title, LANG, check).then(function (a) {
      return a.about ? a : article(item.title + " (" + T(item.kind) + ")", LANG, check);
    });
  }
  function fromWiki(item) {
    return wikiId(item).then(function (id) {
      return id ? getJson(WIKI + "action=wbgetentities&props=claims|sitelinks&sitefilter=" + LANG + "wiki|enwiki&ids=" + id).then(function (d) { return d.entities[id] || {}; }) : {};
    }).catch(function () { return { broken: true }; }).then(function (e) { // Wikidata überlastet: der Artikel lässt sich trotzdem über den Namen finden
      var links = e.sitelinks || {}, own = links[LANG + "wiki"], en = links.enwiki, out = { scores: critics(e.claims), logo: logo(e.claims) };
      if (e.broken) out.partly = true;
      return (own ? article(own.title, LANG) : byTitleOf(item)).then(function (a) {
        return a.about || !en || LANG === "en" ? a : article(en.title, "en");
      }).then(function (a) {
        if (a.about) { out.about = a.about; out.aboutLink = a.aboutLink; }
        return out;
      }, function () { out.partly = true; return out; });
    });
  }
  // Kennt Wikipedia den Titel nicht, hilft die Beschreibung der Seite, von der er stammt. Sie ist meist englisch.
  function blurb(item) {
    var m = /^ol:(\/works\/OL\d+W)$/.exec(item.src || "");
    if (!m || (item.text || "").length > 80) return Promise.resolve("");
    return getJson("https://openlibrary.org" + m[1] + ".json").then(function (d) { return brief(plain(d.description && d.description.value || d.description || "")); }, function () { return ""; });
  }
  function ownScore(item) {
    var m = /^(?:imdb:(tt\d+)|tvm:(\d+))$/.exec(item.src), book = /^ol:(\/works\/OL\d+W)$/.exec(item.src);
    function one(by, n, max) { return n ? [{ by: by, value: String(Math.round(n * 10) / 10).replace(".", ",") + " von " + max, at: "" }] : []; }
    if (m && (item.kind === "Serie" || item.kind === "Anime"))
      return getJson("https://api.tvmaze.com/" + (m[1] ? "lookup/shows?imdb=" + m[1] : "shows/" + m[2])).then(function (d) { return one("TVmaze", d.rating && d.rating.average, 10); });
    if (book) return getJson("https://openlibrary.org" + book[1] + "/ratings.json").then(function (d) { return one("Open Library", d.summary && d.summary.average, 5); });
    return Promise.resolve([]);
  }
  function info(item) {
    var broken = 0;
    function soft(p, empty) { return p.catch(function () { broken++; return empty; }); }
    return Promise.all([soft(fromWiki(item), {}), soft(ownScore(item), []), blurb(item), soft(podcastArt(item), {})]).then(function (r) {
      var out = {}, scores = list(r[0].scores).concat(r[1]);
      if (r[0].about) { out.about = r[0].about; out.aboutLink = r[0].aboutLink; }
      if (scores.length) out.scores = scores;
      if (r[2]) out.text = r[2];
      if (r[3].cover) out.cover = r[3].cover;
      if (r[3].text && (item.text || "").length < 80) out.text = r[3].text;
      if (r[0].logo) out.logo = r[0].logo;
      return { found: out, complete: !broken && !r[0].partly };
    });
  }

  // ---------- MangaBaka ----------
  function mangaGenres(v) {
    return genres(list(v).map(function (g) { return g === "psychological" ? "Thriller" : g.replace(/_/g, " "); }));
  }
  function calm(n) { // "MIURA Kentaro" wird "Miura Kentaro"
    return n.indexOf(" ") < 0 ? n : n.split(" ").map(function (w) { return w.length > 2 && w === w.toUpperCase() ? w.charAt(0) + w.slice(1).toLowerCase() : w; }).join(" ");
  }
  function published(m, which) { // geschätzte Tage nur als Jahr
    var p = m.published || {}, d = String(p[which + "_date"] || "").slice(0, 10);
    return /^\d{4}-\d\d-\d\d$/.test(d) ? (p[which + "_date_is_estimated"] ? d.slice(0, 4) : d) : "";
  }
  function reach(v) { // "Vol 113, Chap 1150 (As of EP 1180)" wird "113/1150". Bei mehreren Anime ist die Angabe nicht eindeutig.
    var m = /^Vol (\d+), Chap (\d+)(?![\d.-])/.exec(v || "");
    return m && v.indexOf(" / ") < 0 ? m[1] + "/" + m[2] : "";
  }
  function fromManga(m) {
    var number = function (v) { return Math.floor(Number(v)) || null; }, ani = m.source && m.source.anilist && m.source.anilist.id;
    var german = list(m.titles).filter(function (t) { return t.language === LANG && t.is_primary; })[0], title = german ? german.title : m.title;
    if (title === title.toUpperCase()) { // "BERSERK" lieber als "Berserk"
      title = list(m.titles).concat({ title: title }).filter(function (t) { return t.title.toLowerCase() === title.toLowerCase(); })
        .sort(function (a, b) { return (a.title === a.title.toUpperCase()) - (b.title === b.title.toUpperCase()); })[0].title;
    }
    return { src: ani ? "al:" + ani : "mb:" + m.id, kind: "Manga", title: title, year: String(m.year || ""), link: m.canonical_url,
      cover: m.cover && m.cover.url_template ? m.cover.url_template.replace("{width}", "360").replace("{format}", "jpg") : "",
      by: list(m.authors).concat(list(m.artists)).filter(function (n, i, all) { return all.indexOf(n) === i; }).slice(0, 2).map(calm).join(", "),
      total: number(m.total_chapters), volumes: number(m.final_volume), run: { releasing: "läuft", completed: "fertig", hiatus: "pausiert" }[m.status] || "",
      began: published(m, "start"), ended: m.status === "releasing" ? "" : published(m, "end"), adapted: m.has_anime === true ? "ja" : m.has_anime === false ? "nein" : "", reach: reach(m.anime && m.anime.end),
      genres: mangaGenres(m.genres), text: plain(m.description).replace(/[\s*(\[]*Source:.*$/i, "") };
  }
  function mangas(q) {
    return getJson("https://api.mangabaka.org/v1/series/search?limit=15&q=" + encodeURIComponent(q)).then(function (d) {
      return list(d.data).filter(function (m) { return /^(manga|manhwa|manhua|oel)$/.test(m.type) && m.content_rating !== "pornographic" && !/^unknown title/i.test(m.title); }).map(fromManga);
    });
  }
  // Aktuelle Kapitelzahl zu einem gespeicherten Manga. Ohne passende Kennung entscheidet der genaue Name.
  function manga(item) {
    var m = /^(al|mb):(\d+)$/.exec(item.src), load;
    if (m) load = getJson("https://api.mangabaka.org/v1/" + (m[1] === "al" ? "source/anilist/" : "series/") + m[2]).then(function (d) {
      var s = m[1] === "al" ? list(d.data && d.data.series)[0] : d.data;
      return s ? fromManga(s) : null;
    });
    else load = mangas(item.title).then(function (all) { return all.filter(function (h) { return h.title.toLowerCase() === item.title.toLowerCase(); })[0]; });
    return load.then(function (h) {
      return { sure: !!m, found: h ? { total: h.total, volumes: h.volumes, run: h.run, cover: h.cover, by: h.by, text: h.text, began: h.began, ended: h.ended, adapted: h.adapted, reach: h.reach } : {} };
    });
  }
  // Welche Anime es zu einem Manga gibt und wann sie liefen. Serien zuerst, Filme nur, wenn es keine Serie gibt.
  function animes(item) {
    var m = /^al:(\d+)$/.exec(item.src);
    return (m ? ask('SELECT DISTINCT ?w ?wLabel ?t ?s ?e WHERE { ?m wdt:P8731 "' + m[1] + '". { ?w wdt:P144 ?m } UNION { ?m wdt:P4969 ?w } VALUES ?t { wd:Q63952888 wd:Q113671041 wd:Q20650540 } ?w wdt:P31 ?t. { ?w wdt:P580 ?s } UNION { ?w wdt:P577 ?s } OPTIONAL { ?w wdt:P582 ?e }'
      + ' SERVICE wikibase:label { bd:serviceParam wikibase:language "' + LANG + ',en,mul" } }') : Promise.resolve([])).then(function (rows) {
      var by = {}, all;
      rows.forEach(function (b) {
        var from = b.s.slice(0, 10), to = (b.e || "").slice(0, 10), a = by[b.w];
        if (!a) by[b.w] = { name: /^Q\d+$/.test(b.wLabel) ? item.title : b.wLabel, from: from, to: to, film: /Q20650540$/.test(b.t) };
        else { if (from < a.from) a.from = from; if (to > a.to) a.to = to; }
      });
      all = Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return a.from < b.from ? -1 : 1; });
      var series = all.filter(function (a) { return !a.film; });
      if (all.length || item.adapted === "nein") return (series.length ? series : all.slice(0, 1)).slice(0, 6);
      return shows(item.title).then(function (d) { // sonst zählt bei TVmaze nur derselbe Name
        return list(d).map(function (x) { return x.show; }).filter(function (x) { return fromShow(x).kind === "Anime" && x.premiered && x.name.toLowerCase() === item.title.toLowerCase(); })
          .slice(0, 1).map(function (x) { return { name: x.name, from: x.premiered, to: x.ended || "", film: false }; });
      });
    });
  }

  // ---------- Personen, Filmstarts (Abfragedienst von Wikidata) ----------
  function ask(query) {
    return getJson("https://query.wikidata.org/sparql?format=json&query=" + encodeURIComponent(query.replace(/\s+/g, " ")), false, 30000).then(function (d) {
      return d.results.bindings.map(function (b) {
        var o = {};
        Object.keys(b).forEach(function (k) { o[k] = b[k].value; });
        return o;
      });
    });
  }
  function tail(uri) { return String(uri || "").split("/").pop(); }
  function file(uri) { try { return decodeURIComponent(tail(uri)); } catch (e) { return ""; } }
  var ORDER = 'hint:Query hint:optimizer "None". '; // in der geschriebenen Reihenfolge auswerten, sonst dauert es ewig
  var LABEL = 'SERVICE wikibase:label { bd:serviceParam wikibase:language "' + (LANG === "de" ? "de,en,mul" : LANG + ",en,mul,de") + '". } ';
  var FILMS = "VALUES ?t { " + CLASSES.Film.map(function (c) { return "wd:" + c; }).join(" ") + " } ";
  // Schauspiel, Synchronsprechen, Regie, Drehbuch, Schreiben, Manga
  var JOBS = ["Q33999", "Q10800557", "Q10798782", "Q2405480", "Q622807", "Q2526255", "Q3455803", "Q28389", "Q36180", "Q6625963", "Q482980", "Q191633", "Q715301"];
  function people(q, any) { // "any": alle Menschen, sonst nur Berufe aus Film, Buch und Manga
    var words = q.replace(/['`\u00B4\u2018]/g, "\u2019").replace(/[^0-9A-Za-z\u00C0-\uFFFF]+/g, " ").trim();
    if (!words) return Promise.resolve([]);
    return ask('SELECT ?p ?pLabel ?pDescription ?links (SAMPLE(?i) AS ?img) WHERE { ' + ORDER
      + 'SERVICE wikibase:mwapi { bd:serviceParam wikibase:endpoint "www.wikidata.org"; wikibase:api "Generator"; mwapi:generator "search"; mwapi:gsrlimit "30"; mwapi:gsrsearch "'
      + words + " haswbstatement:" + (any ? "P31=Q5" : JOBS.map(function (j) { return "P106=" + j; }).join("|")) + '". ?title wikibase:apiOutput mwapi:title. } '
      + 'BIND(IRI(CONCAT("http://www.wikidata.org/entity/", ?title)) AS ?p) ?p wikibase:sitelinks ?links. OPTIONAL { ?p wdt:P18 ?i } ' + LABEL
      + "} GROUP BY ?p ?pLabel ?pDescription ?links ORDER BY DESC(?links)").then(function (r) {
      function fits(x) { return words.toLowerCase().split(" ").every(function (w) { return x.name.toLowerCase().indexOf(w) >= 0; }) ? 1 : 0; }
      return r.map(function (x, n) { return { id: tail(x.p), name: x.pLabel, role: x.pDescription || "", photo: file(x.img), n: n }; })
        .sort(function (a, b) { return fits(b) - fits(a) || a.n - b.n; });
    });
  }
  // Schneller Weg für die Suche: zwei kurze Anfragen statt einer langen. Klappt das nicht, hilft der lange.
  function anyone(q) {
    var words = q.replace(/['`\u00B4\u2018]/g, "\u2019").replace(/[^0-9A-Za-z\u00C0-\uFFFF]+/g, " ").trim();
    return getJson(WIKI + "action=query&list=search&srprop=&srlimit=8&srsearch=" + encodeURIComponent(words + " haswbstatement:P31=Q5"), true, 6000).then(function (d) {
      var ids = list(d.query && d.query.search).map(function (x) { return x.title; });
      return !ids.length ? [] : getJson(WIKI + "action=wbgetentities&props=labels|descriptions|claims&languages=" + LANG + "|en|de&ids=" + ids.join("|"), true, 6000).then(function (e) {
        return ids.map(function (id) {
          var x = e.entities[id] || {}, img = list(x.claims && x.claims.P18).filter(function (c) { return c.mainsnak.datavalue; })[0];
          return { id: id, name: label(x), role: word(x.descriptions, LANG), photo: img ? img.mainsnak.datavalue.value : "" };
        }).filter(function (p) { return p.name; });
      });
    }).catch(function () { return people(q, true); });
  }
  // Alles von und mit einer Person. Lässt die lange Abfrage auf sich warten, kommt vorab eine kurze Liste ohne Aufgaben.
  var credits = {};
  function worksOf(id, early) {
    if (credits[id]) return credits[id];
    var done = false, quick = null, load = works(id);
    function other() { return quick || (quick = quickWorks(id)); }
    var timer = setTimeout(function () { if (early) other().then(function (l) { if (!done && l.length) early(l); }, function () {}); }, 900);
    credits[id] = load.then(function (l) { done = true; clearTimeout(timer); return l; }, function () { clearTimeout(timer); return other(); });
    credits[id].catch(function () { delete credits[id]; });
    return credits[id];
  }
  function quickWorks(id) {
    var by = ["P161", "P725", "P57", "P58", "P50", "P170", "P162", "P86", "P371", "P110", "P287"].map(function (p) { return p + "=" + id; }).join("|");
    return Promise.all(Object.keys(KIND).map(function (kind) {
      return getJson(WIKI + "action=query&list=search&srprop=&srlimit=20&srsearch=" + encodeURIComponent("haswbstatement:" + by + " haswbstatement:" + KIND[kind].map(function (k) { return "P31=" + k; }).join("|"))).then(function (d) {
        return list(d.query && d.query.search).map(function (x) { return { id: x.title, kind: kind }; });
      });
    })).then(function (r) {
      var all = [].concat.apply([], r), packs = [];
      for (var n = 0; n < all.length; n += 50) packs.push(all.slice(n, n + 50));
      return Promise.all(packs.map(function (p) { return names(p.map(function (x) { return x.id; })); })).then(function (found) {
        return all.map(function (x, n) {
          var e = found[Math.floor(n / 50)][x.id] || {};
          return Object.assign(wikiHit(x.kind, x.id, label(e), word(e.descriptions, LANG)), { genres: [], roles: [] });
        }).filter(function (h) { return h.title; });
      });
    });
  }
  // Findet einen gespeicherten Titel in Wikidata über seine Kennung.
  function byId(item) {
    var m = /^(wd|imdb|tvm|al|ol):(?:\/works\/)?(\w+)$/.exec(item.src);
    if (!m) return "";
    if (m[1] === "wd") return "BIND(wd:" + m[2] + " AS ?w) ";
    return "?w wdt:" + { imdb: "P345", tvm: "P8600", ol: "P648", al: item.kind === "Anime" ? "P8729" : "P8731" }[m[1]] + ' "' + m[2] + '". ';
  }
  var MAKERS = ["Regie", "Idee", "Geschrieben von", "Drehbuch"];
  function cast(item) {
    var where = byId(item);
    if (!where) return Promise.resolve([]);
    return ask("SELECT ?p ?pLabel ?role ?links (SAMPLE(?i) AS ?img) (SAMPLE(?c) AS ?as) WHERE { " + ORDER + where
      + '{ VALUES (?x ?role) { (wdt:P57 "Regie") (wdt:P170 "Idee") (wdt:P50 "Geschrieben von") (wdt:P58 "Drehbuch") } ?w ?x ?p. } '
      + 'UNION { VALUES (?s ?v ?role) { (p:P161 ps:P161 "Besetzung") (p:P725 ps:P725 "Stimme") } ?w ?s ?n. ?n ?v ?p. OPTIONAL { ?n pq:P453/rdfs:label ?c. FILTER(LANG(?c) = "' + LANG + '") } } '
      + "?p wikibase:sitelinks ?links. OPTIONAL { ?p wdt:P18 ?i } " + LABEL + "} GROUP BY ?p ?pLabel ?role ?links ORDER BY DESC(?links) LIMIT 60").then(function (r) {
      var seen = {}, makers = [], others = [];
      r.forEach(function (x) { // Wer mehrere Aufgaben hatte, steht nur einmal da
        var id = tail(x.p), job = MAKERS.indexOf(x.role) >= 0, old = seen[id];
        if (!/^Q\d+$/.test(id) || /^Q\d+$/.test(x.pLabel)) return;
        if (old) { if (job && old.role.indexOf(x.role) < 0) old.role += ", " + x.role; return; }
        seen[id] = old = { id: id, name: x.pLabel, role: job ? x.role : x.as || (x.role === "Stimme" ? "Stimme" : ""), photo: file(x.img) };
        (job ? makers : others).push(old);
      });
      return makers.slice(0, 4).concat(others.slice(0, 12));
    });
  }
  var KIND = { Film: CLASSES.Film, Serie: ["Q5398426", "Q1259759"], Anime: ["Q63952888", "Q100269041"], Manga: CLASSES.Manga,
    Buch: ["Q7725634", "Q47461344", "Q8261", "Q277759", "Q571"], Spiel: ["Q7889"], Podcast: ["Q24634210"] };
  function works(id) {
    return ask("SELECT ?w ?wLabel ?kind ?links (MIN(YEAR(?d)) AS ?year) (SAMPLE(?l) AS ?logo) (SAMPLE(?im) AS ?imdb) (SAMPLE(?a) AS ?ani) (SAMPLE(?o) AS ?ol) (GROUP_CONCAT(DISTINCT ?role) AS ?roles) WHERE { "
      + 'VALUES (?x ?role) { (wdt:P161 "Schauspiel") (wdt:P725 "Stimme") (wdt:P57 "Regie") (wdt:P58 "Drehbuch") (wdt:P50 "Geschrieben") (wdt:P170 "Idee") (wdt:P162 "Produktion") (wdt:P86 "Musik") (wdt:P371 "Moderation") (wdt:P110 "Illustration") (wdt:P287 "Gestaltung") } VALUES (?t ?kind) { '
      + Object.keys(KIND).map(function (k) { return KIND[k].map(function (c) { return "(wd:" + c + ' "' + k + '")'; }).join(" "); }).join(" ")
      + " } ?w ?x wd:" + id + "; wdt:P31 ?t; wikibase:sitelinks ?links. OPTIONAL { ?w wdt:P577|wdt:P580 ?d } OPTIONAL { ?w wdt:P154 ?l } OPTIONAL { ?w wdt:P345 ?im } OPTIONAL { ?w wdt:P8731 ?a } OPTIONAL { ?w wdt:P648 ?o } "
      + LABEL + "} GROUP BY ?w ?wLabel ?kind ?links ORDER BY DESC(?links) LIMIT 60").then(function (r) {
      var seen = {};
      return r.filter(function (x) {
        if (seen[x.w] || /^Q\d+$/.test(x.wLabel) || /porn|orgasm|blowjob|xxx/i.test(x.wLabel)) return false;
        return (seen[x.w] = true);
      }).map(function (x) {
        var q = tail(x.w), show = x.kind === "Serie" || x.kind === "Anime";
        return { src: show && x.imdb ? "imdb:" + x.imdb : x.kind === "Manga" && x.ani ? "al:" + x.ani : x.kind === "Buch" && /W$/.test(x.ol || "") ? "ol:/works/" + x.ol : "wd:" + q,
          imdb: x.imdb || "", kind: x.kind, title: x.wLabel, year: x.year || "", cover: "", logo: file(x.logo), link: "https://www.wikidata.org/wiki/" + q, text: "",
          genres: [], roles: x.roles.split(" ") };
      });
    });
  }
  function day(s) { return plainDay(String(s || "").slice(0, 10)); }
  function covers(name, born) { // Cover der Serien kommen von TVmaze, wenn Name und Geburtstag passen
    return getJson("https://api.tvmaze.com/search/people?q=" + encodeURIComponent(name)).then(function (d) {
      var fit = list(d).filter(function (r) { return r.person.name.toLowerCase() === name.toLowerCase() && born && r.person.birthday === born; })[0];
      return fit ? getJson("https://api.tvmaze.com/people/" + fit.person.id + "/castcredits?embed=show") : [];
    }).then(function (d) {
      var out = {};
      list(d).forEach(function (c) { var h = fromShow(c._embedded.show); out[h.src] = h; });
      return out;
    }, function () { return {}; });
  }
  function person(id, early) { // "early" bekommt Angaben und Titel, sobald sie da sind. Text und Cover folgen.
    var facts = ask("SELECT ?pLabel ?pDescription (SAMPLE(?i) AS ?img) (MIN(?b) AS ?born) (MIN(?d) AS ?died) (SAMPLE(?n) AS ?page) WHERE { VALUES ?p { wd:" + id + " } OPTIONAL { ?p wdt:P18 ?i } "
      + "OPTIONAL { ?p p:P569/psv:P569 [ wikibase:timeValue ?b; wikibase:timePrecision 11 ] } OPTIONAL { ?p wdt:P570 ?d } "
      + "OPTIONAL { ?a schema:about ?p; schema:isPartOf <https://" + LANG + ".wikipedia.org/>; schema:name ?n } " + LABEL + "} GROUP BY ?p ?pLabel ?pDescription").then(function (r) {
      var x = r[0] || {}, out = { id: id, name: x.pLabel || "", role: x.pDescription || "", photo: file(x.img), born: day(x.born), died: day(x.died), about: "", aboutLink: "" };
      var text = !x.page ? Promise.resolve({}) : article(x.page, LANG, null, true).catch(function () { return {}; });
      return { out: out, text: text, covers: covers(out.name, out.born) };
    });
    return Promise.all([facts, worksOf(id)]).then(function (r) {
      var out = r[0].out;
      out.works = r[1];
      if (early && out.name) early(out);
      return Promise.all([r[0].text, r[0].covers]).then(function (both) {
        return Object.assign({}, out, { about: both[0].about || "", aboutLink: both[0].aboutLink || "",
          works: out.works.map(function (h) { var c = both[1][h.src]; return c ? Object.assign({}, h, { cover: c.cover, show: c.show, kind: c.kind }) : h; }) });
      });
    });
  }

  // ---------- Neuigkeiten ----------
  function nextEpisodes(item) { // letzte und nächste Folge einer Serie
    var m = /^(?:imdb:(tt\d+)|tvm:(\d+))$/.exec(item.src), id = item.show || (m && m[2]);
    var known = id ? Promise.resolve(id) : m ? getJson("https://api.tvmaze.com/lookup/shows?imdb=" + m[1]).then(function (d) { return d.id; }) : Promise.reject(new Error("ohne Kennung"));
    return known.then(function (n) { return getJson("https://api.tvmaze.com/shows/" + n + "?embed[]=nextepisode&embed[]=previousepisode"); }).then(function (d) {
      var e = d._embedded || {};
      return { show: d.id, run: fromShow(d).run, list: [e.previousepisode, e.nextepisode].filter(Boolean).map(function (x) {
        return { season: whole(x.season), number: whole(x.number), title: String(x.name || ""), date: plainDay(x.airdate) };
      }) };
    });
  }
  // Tagesgenaue Starttermine. Der deutsche zählt, sonst der früheste.
  var WHEN = "?w p:P577 ?s. ?s psv:P577 ?v. ?v wikibase:timePrecision 11; wikibase:timeValue ?d. ";
  function releases(items) {
    var ids = items.map(byId).filter(Boolean);
    if (!ids.length) return Promise.resolve({});
    return ask("SELECT ?key ?d ?land WHERE { " + ORDER + items.filter(byId).map(function (i) { return "{ " + byId(i) + 'BIND("' + i.id + '" AS ?key) }'; }).join(" UNION ")
      + " " + WHEN + "OPTIONAL { ?s pq:P291 ?land } }").then(function (r) {
      var out = {};
      r.forEach(function (x) {
        var german = tail(x.land) === "Q183", old = out[x.key];
        if (!old || german && !old.german || german === old.german && day(x.d) < old.date) out[x.key] = { date: day(x.d), german: german };
      });
      return out;
    });
  }
  function cinema(from, to) { // Filme mit deutschem Kinostart im Zeitraum, bekannte zuerst
    return ask("SELECT ?w ?wLabel ?wDescription ?links (MIN(?d) AS ?date) (SAMPLE(?l) AS ?logo) (SAMPLE(?im) AS ?imdb) WHERE { ?s pq:P291 wd:Q183; ps:P577 ?x. hint:Prior hint:rangeSafe true. "
      + 'FILTER(?x >= "' + from + 'T00:00:00Z"^^xsd:dateTime && ?x <= "' + to + 'T00:00:00Z"^^xsd:dateTime) ' + WHEN + "?w wdt:P31 ?t. " + FILMS
      + "?w wikibase:sitelinks ?links. OPTIONAL { ?w wdt:P154 ?l } OPTIONAL { ?w wdt:P345 ?im } " + LABEL + "} GROUP BY ?w ?wLabel ?wDescription ?links ORDER BY DESC(?links) LIMIT 40").then(function (r) {
      return r.filter(function (x) { return !/^Q\d+$/.test(x.wLabel); }).map(function (x) {
        var q = tail(x.w);
        return { src: "wd:" + q, imdb: x.imdb || "", kind: "Film", title: x.wLabel, year: x.date.slice(0, 4), cover: "", logo: file(x.logo), link: "https://www.wikidata.org/wiki/" + q,
          text: x.wDescription || "", genres: [], date: day(x.date) };
      });
    });
  }
  // Was an einem Tag läuft: japanisches Fernsehen für Anime, dazu USA, Deutschland und Streaming.
  function airing(date) {
    var broken = 0, urls = ["schedule?country=JP&date=", "schedule?country=US&date=", "schedule?country=DE&date=", "schedule/web?date="];
    return Promise.all(urls.map(function (u) { return getJson("https://api.tvmaze.com/" + u + date).catch(function () { broken++; return []; }); })).then(function (r) {
      if (broken === urls.length) throw new Error("Keine Antwort");
      var seen = {}, all = [];
      r.forEach(function (d) {
        d.forEach(function (e) {
          var s = e.show || (e._embedded && e._embedded.show);
          if (!s || seen[s.id] || !/^(Scripted|Animation)$/.test(s.type) || !/^(English|German|Japanese|Korean)$/.test(s.language)) return;
          seen[s.id] = 1;
          all.push({ hit: fromShow(s), weight: s.weight || 0, season: whole(e.season), number: whole(e.number), title: String(e.name || "") });
        });
      });
      all.sort(function (a, b) { return b.weight - a.weight; });
      function some(kind) { return all.filter(function (x) { return x.hit.kind === kind; }).slice(0, 12); }
      return { Anime: some("Anime"), Serie: some("Serie") };
    });
  }

  // ---------- Neuerscheinungen ----------
  function games(from, to) { // Spiele, die im Zeitraum zum ersten Mal erscheinen, bekannte zuerst
    var a = '"' + from + 'T00:00:00Z"^^xsd:dateTime', b = '"' + to + 'T00:00:00Z"^^xsd:dateTime';
    return ask("SELECT ?w ?wLabel ?wDescription ?links (MIN(?x) AS ?date) (SAMPLE(?l) AS ?logo) WHERE { { SELECT DISTINCT ?w ?x ?links WHERE { ?w wdt:P577 ?x. hint:Prior hint:rangeSafe true. FILTER(?x >= " + a + " && ?x <= " + b + ") "
      + "?w wdt:P31 wd:Q7889; wikibase:sitelinks ?links; p:P577/psv:P577 [ wikibase:timeValue ?x; wikibase:timePrecision 11 ]. } } FILTER NOT EXISTS { ?w wdt:P577 ?e. FILTER(?e < " + a + ") } "
      + "OPTIONAL { ?w wdt:P154 ?l } " + LABEL + "} GROUP BY ?w ?wLabel ?wDescription ?links ORDER BY DESC(?links) LIMIT 40").then(function (r) {
      return r.filter(function (x) { return !/^Q\d+$/.test(x.wLabel); }).map(function (x) {
        var q = tail(x.w);
        return { src: "wd:" + q, kind: "Spiel", title: x.wLabel, year: x.date.slice(0, 4), cover: "", logo: file(x.logo), link: "https://www.wikidata.org/wiki/" + q, text: x.wDescription || "", genres: [], date: day(x.date) };
      });
    });
  }
  function newMangas(from) { // Reihen, die seit diesem Tag laufen, beliebte zuerst
    return getJson("https://api.mangabaka.org/v1/series/search?limit=40&sort_by=popularity_asc&published_start_date_lower=" + from).then(function (d) {
      return list(d.data).filter(function (m) { return /^(manga|manhwa|manhua|oel)$/.test(m.type) && !/^(pornographic|erotica)$/.test(m.content_rating); }).map(function (m) { return Object.assign(fromManga(m), { date: published(m, "start") }); });
    });
  }
  function newBooks(from, to) { // Bücher mit eigenem Artikel in irgendeiner Wikipedia, sonst käme zu viel Unbekanntes
    return ask('SELECT ?w ?wLabel ?wDescription ?links ?date (SAMPLE(?n) AS ?by) WHERE { { SELECT ?w ?links (MIN(?x) AS ?date) WHERE { ?w wdt:P577 ?x. hint:Prior hint:rangeSafe true. FILTER(?x >= "' + from + 'T00:00:00Z"^^xsd:dateTime && ?x <= "' + to + 'T00:00:00Z"^^xsd:dateTime) '
      + "?w wdt:P31 ?t; wikibase:sitelinks ?links. FILTER(?links > 0 && ?t IN (wd:Q7725634, wd:Q8261, wd:Q47461344, wd:Q571, wd:Q49084)) } GROUP BY ?w ?links ORDER BY DESC(?links) LIMIT 60 } "
      + 'OPTIONAL { ?w wdt:P50 ?a. ?a rdfs:label ?n. FILTER(LANG(?n) = "en" || LANG(?n) = "mul") } ' + LABEL + "} GROUP BY ?w ?wLabel ?wDescription ?links ?date ORDER BY DESC(?links)").then(function (r) {
      return r.filter(function (x) { return !/^Q\d+$/.test(x.wLabel); }).map(function (x) {
        var q = tail(x.w);
        return { src: "wd:" + q, kind: "Buch", title: x.wLabel, by: x.by || "", year: x.date.slice(0, 4), cover: "", link: "https://www.wikidata.org/wiki/" + q, text: x.wDescription || "", genres: [], date: day(x.date) };
      });
    });
  }
  function newPodcasts() { // gerade beliebt bei fyyd, mit dem Tag der letzten Folge
    return getJson("https://api.fyyd.de/0.2/feature/podcast/hot?count=40&language=" + LANG).then(function (d) {
      return list(d.data).filter(function (p) { return p.title; }).map(function (p) { return Object.assign(fromFyyd(p), { date: day(p.lastpub) }); });
    });
  }

  return { malManga: malManga, isList: isList, joinLists: joinLists, readLists: readLists, nameLists: nameLists, series: series, games: games, newMangas: newMangas, newBooks: newBooks, newPodcasts: newPodcasts, search: search, near: near, alike: alike, details: details, info: info, cast: cast, episodes: episodes, manga: manga, animes: animes, people: people, anyone: anyone, works: worksOf, person: person, nextEpisodes: nextEpisodes, releases: releases, cinema: cinema, airing: airing };
})();
