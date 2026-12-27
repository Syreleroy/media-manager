// Titelsuche. Alle Quellen sind kostenlos und brauchen keinen Schlüssel.
// Filme und Serien: Cinemeta. Anime und Manga: AniList. Podcasts und Bücher: Apple, Bücher ersatzweise Open Library.
var Sources = (function () {
  var CINEMETA = "https://v3-cinemeta.strem.io";
  var GENRES = {
    "Action": "Action", "Adventure": "Abenteuer", "Comedy": "Komödie", "Documentary": "Dokumentation", "Drama": "Drama",
    "Fantasy": "Fantasy", "Horror": "Horror", "Mystery": "Mystery", "Romance": "Romantik", "Sci-Fi": "Sci-Fi", "Thriller": "Thriller",
    "Krimis und Thriller": "Thriller", "Liebesromane": "Romantik", "Science-Fiction": "Sci-Fi", "Action und Abenteuer": "Abenteuer",
    "Wahre Kriminalfälle": "Dokumentation", "Science Fiction": "Sci-Fi", "Science fiction": "Sci-Fi", "Horrorliteratur": "Horror",
    "Comedy und Humor": "Komödie", "Fantasy fiction": "Fantasy", "Love stories": "Romantik"
  };

  function list(v) { return Array.isArray(v) ? v.filter(Boolean) : v ? [v] : []; }
  function genres(v) {
    var out = [];
    list(v).forEach(function (g) { var d = GENRES[g]; if (d && out.indexOf(d) < 0) out.push(d); });
    return out;
  }
  function plain(s) {
    var doc = new DOMParser().parseFromString(String(s || "").replace(/<br\s*\/?>/gi, " ").replace(/\(Source:[\s\S]*$/, ""), "text/html");
    return (doc.body.textContent || "").replace(/\s+/g, " ").trim().slice(0, 1500);
  }
  // Apple lehnt einzelne Anfragen grundlos ab, der nächste Versuch klappt meist.
  function getApple(url, tries) {
    return getJson(url).catch(function (e) {
      if (tries <= 1) throw e;
      return new Promise(function (go) { setTimeout(go, 700); }).then(function () { return getApple(url, tries - 1); });
    });
  }
  function getJson(url, options) {
    var timer, limit = new Promise(function (_, no) { timer = setTimeout(function () { no(new Error("Zeit abgelaufen")); }, 12000); });
    var load = fetch(url, options).then(function (r) {
      if (!r.ok) throw new Error("Antwort " + r.status);
      return r.json();
    });
    return Promise.race([load, limit]).then(function (v) { clearTimeout(timer); return v; }, function (e) { clearTimeout(timer); throw e; });
  }

  // Jede Quelle liefert ohne Suchwort die gerade beliebten Titel.
  function cinemeta(type, kind) {
    return function (q) {
      return getJson(CINEMETA + "/catalog/" + type + "/top" + (q ? "/search=" + encodeURIComponent(q) : "") + ".json").then(function (d) {
        return list(d.metas).map(function (m) {
          return { src: "imdb:" + m.id, kind: kind, title: m.name, year: String(m.releaseInfo || "").replace(/–$/, ""),
            cover: m.poster ? "https://images.metahub.space/poster/medium/" + m.id + "/img" : "", link: "https://www.imdb.com/title/" + m.id + "/" };
        });
      });
    };
  }
  function anilist(type) {
    return function (q) {
      var query = "query(" + (q ? "$s:String," : "") + "$t:MediaType){Page(perPage:25){media(" + (q ? "search:$s" : "sort:TRENDING_DESC") + ",type:$t,isAdult:false){id format title{romaji english} startDate{year} "
        + "episodes chapters duration genres coverImage{large} description siteUrl staff(perPage:1,sort:RELEVANCE){nodes{name{full}}}}}}";
      return getJson("https://graphql.anilist.co", {
        method: "POST", headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify({ query: query, variables: q ? { s: q, t: type } : { t: type } })
      }).then(function (d) {
        return list(d.data && d.data.Page && d.data.Page.media).map(function (m) {
          var staff = list(m.staff && m.staff.nodes)[0], manga = type === "MANGA", novel = m.format === "NOVEL";
          return { src: "al:" + m.id, kind: novel ? "Buch" : manga ? "Manga" : "Anime", title: m.title.english || m.title.romaji,
            year: String((m.startDate && m.startDate.year) || ""), cover: (m.coverImage && m.coverImage.large) || "", link: m.siteUrl || "",
            total: novel ? null : manga ? m.chapters : m.episodes, minutes: m.duration || null, genres: genres(m.genres),
            by: manga && staff ? staff.name.full : "", text: plain(m.description) };
        });
      });
    };
  }
  function year(date) { var y = parseInt(date, 10); return y > 1700 ? String(y) : ""; } // Apple meldet bei E-Books teils 1611
  function apple(entity, kind) {
    return function (q) {
      if (!q) return appleTop(entity, kind);
      return getApple("https://itunes.apple.com/search?country=de&limit=15&entity=" + entity + "&term=" + encodeURIComponent(q), 4).then(function (d) {
        return list(d.results).map(function (m) {
          var podcast = kind === "Podcast", all = list(m.genres);
          return { src: "it:" + (m.trackId || m.collectionId), kind: !podcast && all.indexOf("Manga") >= 0 ? "Manga" : kind,
            title: m.trackName || m.collectionName, year: podcast ? "" : year(m.releaseDate),
            cover: String(m.artworkUrl100 || "").replace("/100x100bb", "/400x400bb"), link: m.trackViewUrl || m.collectionViewUrl || "",
            total: podcast ? m.trackCount || null : null, genres: genres(all), by: m.artistName || "", text: plain(m.description) };
        });
      });
    };
  }
  function appleTop(entity, kind) {
    var label = function (v) { return (v && v.label) || ""; };
    return getApple("https://itunes.apple.com/de/rss/" + (entity === "podcast" ? "toppodcasts" : "topebooks") + "/limit=25/json", 4).then(function (d) {
      return list(d.feed && d.feed.entry).map(function (m) {
        var link = list(m.link)[0], art = list(m["im:image"]).pop(), date = label(m["im:releaseDate"]);
        return { src: "it:" + m.id.attributes["im:id"], kind: kind, title: label(m["im:name"]), year: kind === "Podcast" ? "" : year(date),
          cover: label(art).replace(/\/\d+x\d+bb\.(png|jpg)$/, "/400x400bb.jpg"), link: (link && link.attributes.href) || "", total: null,
          genres: genres(m.category && m.category.attributes.label), by: label(m["im:artist"]), text: plain(label(m.summary)) };
      });
    });
  }
  function openLibrary(q) {
    return getJson("https://openlibrary.org/search.json?limit=15&lang=de&fields=key,title,author_name,first_publish_year,number_of_pages_median,cover_i,subject&q="
      + encodeURIComponent(q)).then(function (d) {
      return list(d.docs).map(function (m) {
        return { src: "ol:" + m.key, kind: "Buch", title: m.title, year: String(m.first_publish_year || ""),
          cover: m.cover_i ? "https://covers.openlibrary.org/b/id/" + m.cover_i + "-M.jpg" : "", link: "https://openlibrary.org" + m.key,
          total: m.number_of_pages_median || null, genres: genres(m.subject), by: list(m.author_name).slice(0, 2).join(", "), text: "" };
      });
    });
  }

  var search = {
    Film: cinemeta("movie", "Film"),
    Serie: cinemeta("series", "Serie"),
    Anime: anilist("ANIME"),
    Manga: anilist("MANGA"),
    Buch: function (q) {
      return apple("ebook", "Buch")(q).then(function (r) { return r.length || !q ? r : openLibrary(q); },
        function (e) { if (!q) throw e; return openLibrary(q); });
    },
    Podcast: apple("podcast", "Podcast")
  };

  // Die Trefferliste von Cinemeta ist knapp. Folgen, Genres und Beschreibung kommen beim Hinzufügen dazu.
  function details(hit) {
    if (hit.src.indexOf("imdb:") !== 0) return Promise.resolve(hit);
    var series = hit.kind !== "Film";
    return getJson(CINEMETA + "/meta/" + (series ? "series" : "movie") + "/" + hit.src.slice(5) + ".json").then(function (d) {
      var m = d.meta;
      if (!m || !m.name) return hit;
      var out = Object.assign({}, hit), min = parseInt(m.runtime, 10) || null;
      if (/h/.test(m.runtime || "")) {
        var hm = /(\d+)\s*h(?:\D+(\d+))?/.exec(m.runtime);
        min = hm ? Number(hm[1]) * 60 + Number(hm[2] || 0) : null;
      }
      out.genres = genres(m.genres);
      out.text = plain(m.description);
      out.minutes = min;
      out.by = (list(m.director).length ? list(m.director) : list(m.writer)).slice(0, 2).join(", ");
      if (series) {
        out.total = list(m.videos).filter(function (v) { return v.season > 0; }).length || null;
        if (list(m.genres).indexOf("Animation") >= 0 && /^Japan/.test(m.country || "")) out.kind = "Anime";
      }
      return out;
    }).catch(function () { return hit; });
  }

  return { search: search, details: details };
})();
