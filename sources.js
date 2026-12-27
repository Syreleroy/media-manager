// Titelsuche. Alle Quellen sind kostenlos, brauchen keinen Schlüssel und erlauben diese Nutzung:
// TVmaze (Serien, Anime): CC BY-SA 4.0, mit Nennung und Link, https://www.tvmaze.com/api
// Wikidata (Filme, Manga, Podcasts, Spiele): CC0, https://www.wikidata.org/wiki/Wikidata:Licensing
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
  function plain(s) {
    var doc = new DOMParser().parseFromString(String(s || ""), "text/html");
    return (doc.body.textContent || "").replace(/\s+/g, " ").trim().slice(0, 1500);
  }
  function wait(ms) { return new Promise(function (go) { setTimeout(go, ms); }); }
  function getJson(url, again) {
    var timer, limit = new Promise(function (_, no) { timer = setTimeout(function () { no(new Error("Zeit abgelaufen")); }, 15000); });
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
      year: String(m.premiered || "").slice(0, 4), cover: (m.image && m.image.medium) || "", link: m.url, minutes: m.averageRuntime || m.runtime || null,
      genres: genres(m.genres), text: plain(m.summary) };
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
        return getJson(WIKI + "action=wbgetentities&props=labels|descriptions&languages=de&languagefallback=1&ids=" + mine.ids.join("|"));
      }).then(function (d) { return d.entities || {}; });
    }
    ids.forEach(function (i) { if (waiting.ids.indexOf(i) < 0) waiting.ids.push(i); });
    return waiting.wait;
  }
  function label(e) { return (e && e.labels && e.labels.de && e.labels.de.value) || ""; }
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
    var load = getJson(WIKI + "action=wbsearchentities&type=item&language=de&uselang=de&limit=50&search=" + encodeURIComponent(q)).then(function (d) { return list(d.search); });
    lastNames = { q: q, wait: load };
    load.catch(function () { if (lastNames.wait === load) lastNames = { q: null }; });
    return load;
  }
  // Sucht auch mitten im Namen, kostet aber zwei Anfragen. Nur, wenn die erste Suche nichts bringt.
  function byWords(kind, q) {
    var words = q.replace(/[^0-9A-Za-z\u00C0-\uFFFF]+/g, " ").trim();
    if (!words) return Promise.resolve([]);
    var text = words + " haswbstatement:" + CLASSES[kind].map(function (c) { return "P31=" + c; }).join("|");
    return getJson(WIKI + "action=query&list=search&srprop=&srlimit=12&srsearch=" + encodeURIComponent(text)).then(function (d) {
      var ids = list(d.query && d.query.search).map(function (x) { return x.title; });
      return names(ids).then(function (all) {
        return ids.map(function (id) {
          var e = all[id] || {};
          return wikiHit(kind, id, label(e), (e.descriptions && e.descriptions.de && e.descriptions.de.value) || "");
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
        return hits.length ? hits : byWords(kind, q);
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
      if (years.length) out.year = String(Math.min.apply(null, years));
      if (time && /Q7727$/.test(time.unit)) out.minutes = Math.round(Number(time.amount));
      if (hit.kind === "Film" && /^tt\d+$/.test(imdb || "")) out.link = "https://www.imdb.com/title/" + imdb + "/";
      return names(by.concat(kinds)).then(function (all) {
        out.by = by.map(function (i) { return label(all[i]); }).filter(Boolean).join(", ");
        out.genres = genres(kinds.map(function (i) { return label(all[i]); }));
        return out;
      });
    });
  }

  // ---------- Open Library ----------
  function openLibrary(q, limit) {
    return getJson("https://openlibrary.org/search.json?limit=" + limit + "&lang=de&fields=key,title,author_name,first_publish_year,number_of_pages_median,cover_i,subject,editions,editions.title,editions.cover_i&q="
      + encodeURIComponent(q)).then(function (d) {
      return list(d.docs).map(function (m) {
        var german = list(m.editions && m.editions.docs)[0] || {}, art = german.cover_i || m.cover_i;
        return { src: "ol:" + m.key, kind: "Buch", title: german.title || m.title, year: String(m.first_publish_year || ""),
          cover: art ? "https://covers.openlibrary.org/b/id/" + art + "-M.jpg" : "", link: "https://openlibrary.org" + m.key,
          total: m.number_of_pages_median || null, genres: genres(m.subject), by: list(m.author_name).slice(0, 2).join(", "), text: "" };
      });
    });
  }
  function mangaCover(hit) {
    return openLibrary(hit.title + " subject:manga", 5).then(function (r) {
      var fit = r.filter(function (b) { return b.cover && b.title.toLowerCase().indexOf(hit.title.toLowerCase()) === 0; })[0];
      return fit ? Object.assign({}, hit, { cover: fit.cover }) : hit;
    });
  }

  var find = {
    Film: wikidata("Film"), Serie: tvmaze("Serie"), Anime: tvmaze("Anime"), Manga: wikidata("Manga"),
    Buch: function (q) { return openLibrary(q, 15); }, Podcast: wikidata("Podcast"), Spiel: wikidata("Spiel")
  };
  // Ohne Suchwort kommt eine feste Auswahl aus beliebt.js, ganz ohne Anfrage. Für Podcasts gibt es keine.
  var search = {};
  Object.keys(find).forEach(function (kind) {
    search[kind] = function (q) { return q ? find[kind](q) : Promise.resolve((window.BELIEBT && BELIEBT[kind]) || []); };
  });

  // Folgen, Genres und Namen kommen erst beim Hinzufügen dazu. Klappt das nicht, bleibt der Treffer, wie er ist.
  function details(hit) {
    var load;
    if (hit.show) {
      load = getJson("https://api.tvmaze.com/shows/" + hit.show + "?embed=episodes").then(function (m) {
        var n = list(m._embedded && m._embedded.episodes).filter(function (e) { return e.type === "regular"; }).length;
        return Object.assign(fromShow(m), { total: n || null });
      });
    } else if (hit.src.indexOf("wd:") === 0) {
      load = wikiDetails(hit).then(function (h) {
        return h.kind === "Manga" ? mangaCover(h).catch(function () { return h; }) : h;
      });
    } else return Promise.resolve(hit);
    return load.catch(function () { return hit; });
  }

  return { search: search, details: details };
})();
