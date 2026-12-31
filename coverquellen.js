// Zusätzliche Cover von TMDB (Filme, Serien) MyAnimeList (Anime, Manga) und Apple Books (Bücher ohne Cover). Alles ist aus, bis man es in den Einstellungen einschaltet.
// TMDB: kostenlos für nicht-kommerzielle Nutzung, mit Hinweis, https://developer.themoviedb.org/docs/faq. Den Schlüssel trägt jeder selbst ein,
// er bleibt auf dem Gerät und steht in keiner Sicherung. MyAnimeList: über Jikan, eine inoffizielle Schnittstelle, https://jikan.moe
// Apple: https://performance-partners.apple.com/search-api, Bilder nur zusammen mit einem Link zum Laden.
// Die Cover ersetzen nichts in der Liste: Wer eine Quelle ausschaltet, sieht wieder die alten.
var Coverquellen = (function () {
  var KEY = "media-manager-cover", ART = "media-manager-coverliste", DAY = 864e5;
  var on = { tmdb: "", mal: false, apple: false }, art = {}, queue = [], busy = false, broken = { tmdb: 0, mal: 0, apple: 0 }, bad = false;
  try { on = Object.assign(on, JSON.parse(localStorage.getItem(KEY))); } catch (e) { /* aus */ }
  try { art = JSON.parse(localStorage.getItem(ART)) || {}; } catch (e) { /* neu suchen */ }
  function keep(key, v) { try { localStorage.setItem(key, JSON.stringify(v)); return true; } catch (e) { return false; } }
  function source(o) { return (o.kind === "Film" || o.kind === "Serie") && on.tmdb ? "tmdb" : (o.kind === "Anime" || o.kind === "Manga") && on.mal ? "mal" : o.kind === "Buch" && o.id && !o.cover && on.apple ? "apple" : ""; } // Bücher nur, wenn sie gespeichert sind und kein Cover haben
  function id(o, s) { return s + ":" + (o.src || o.id || o.kind + o.title); }
  function fold(t) { return String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ß/g, "ss").replace(/[^0-9a-z\u00df-\u1fff\u2c00-\uffff]+/g, " ").trim(); }
  function close(a, b) { return !a || !b || Math.abs(parseInt(a, 10) - parseInt(b, 10)) <= 1; }
  function get(url, options) {
    return fetch(url, options).then(function (r) { if (!r.ok) { var e = new Error(String(r.status)); e.status = r.status; throw e; } return r.json(); });
  }
  function tmdb(path, key) { // es gibt kurze Schlüssel und lange Lesetoken, beide gehen
    key = key || on.tmdb;
    var long = key.length > 40, url = "https://api.themoviedb.org/3/" + path + (path.indexOf("?") > 0 ? "&" : "?") + "language=" + LANG;
    return get(long ? url : url + "&api_key=" + encodeURIComponent(key), long ? { headers: { Authorization: "Bearer " + key } } : undefined);
  }
  var FIND = {
    tmdb: function (o) {
      var type = o.kind === "Film" ? "movie" : "tv", tt = /\btt\d{6,}\b/.exec(o.imdb || o.link || ""), year = String(o.year || "").slice(0, 4), want = fold(o.title);
      function poster(m) { return m && m.poster_path ? "https://image.tmdb.org/t/p/w342" + m.poster_path : ""; }
      function byName() {
        return tmdb("search/" + type + "?query=" + encodeURIComponent(o.title) + (year ? "&" + (type === "movie" ? "year" : "first_air_date_year") + "=" + year : "")).then(function (d) {
          return poster((d.results || []).filter(function (m) {
            return [m.title, m.original_title, m.name, m.original_name].some(function (t) { return fold(t) === want; }) && close(String(m.release_date || m.first_air_date || "").slice(0, 4), year);
          })[0]);
        });
      }
      return tt ? tmdb("find/" + tt[0] + "?external_source=imdb_id").then(function (d) { return poster((d[type + "_results"] || [])[0]) || byName(); }) : byName();
    },
    mal: function (o) {
      var want = fold(o.title);
      return get("https://api.jikan.moe/v4/" + (o.kind === "Anime" ? "anime" : "manga") + "?limit=8&q=" + encodeURIComponent(o.title)).then(function (d) {
        var hits = (d.data || []).filter(function (m) { return (m.titles || []).some(function (t) { return fold(t.title) === want; }); });
        var m = hits.filter(function (x) { return close(x.year || String(x.published && x.published.from || "").slice(0, 4), o.year); })[0] || hits[0];
        return m && m.images && m.images.jpg ? m.images.jpg.large_image_url || m.images.jpg.image_url || "" : "";
      });
    },
    apple: function (o) { // Apple Books kennt fast nur E-Books, deshalb nach Titel und Nachname statt nach ISBN
      var want = fold(o.title.split(" : ")[0]), names = fold(String(o.by || "").split(",")[0]).split(" "), last = names[names.length - 1];
      return get("https://itunes.apple.com/search?media=ebook&limit=10&country=" + (LANG === "en" ? "US" : LANG.toUpperCase()) + "&term=" + encodeURIComponent((want + " " + last).trim())).then(function (d) {
        var m = (d.results || []).filter(function (b) { var t = fold(b.trackName); return (t === want || t.indexOf(want + " ") === 0) && last && fold(b.artistName).split(" ").indexOf(last) >= 0; })[0];
        return m && m.artworkUrl100 ? [m.artworkUrl100.replace(/\/\d+x\d+bb\./, "/400x600bb."), m.trackViewUrl || ""] : "";
      });
    }
  };
  // Eine Anfrage nach der anderen: Jikan erlaubt 60 je Minute, Apple etwa 20.
  function next() {
    if (busy) return;
    var job = queue.shift(), s = job && job.source;
    if (!job) return;
    if (broken[s] > 2 || source(job.item) !== s) return next();
    busy = true;
    FIND[s](job.item).then(function (got) { // Adresse des Bildes, bei Apple dazu die Seite im Laden
      var url = Array.isArray(got) ? got[0] : got;
      broken[s] = 0;
      art[job.key] = [url || "", Date.now()].concat(Array.isArray(got) ? got[1] : []);
      keep(ART, art);
      if (url) job.found();
    }, function (e) {
      broken[s]++;
      if (e.status === 401) { bad = true; broken[s] = 9; }
    }).then(function () { setTimeout(function () { busy = false; next(); }, s === "mal" ? 1050 : s === "apple" ? 3200 : 60); });
  }
  // Cover aus der Quelle, falls schon bekannt. Sonst wird gesucht und "found" gerufen, sobald eins da ist.
  function cover(o, found) {
    var s = source(o), key, v;
    if (!s || !o.title) return "";
    key = id(o, s);
    v = art[key];
    if (!(v && Date.now() - v[1] < (v[0] ? 90 : 30) * DAY) && // Gefundenes gilt 90 Tage, dann wird neu gefragt
       !queue.some(function (j) { return j.key === key; })) { queue.push({ key: key, source: s, item: o, found: found }); setTimeout(next, 0); }
    return v ? v[0] : "";
  }
  return {
    cover: cover,
    state: function () { return { tmdb: !!on.tmdb, mal: !!on.mal, apple: !!on.apple, bad: bad }; },
    known: function (o) { var s = source(o), v = s && art[id(o, s)]; return v ? v[0] : ""; }, // ohne neue Anfrage
    shop: function (o) { var v = source(o) === "apple" && art[id(o, "apple")]; return v && v[0] && v[2] || ""; }, // Apple verlangt neben dem Bild den Link zum Laden
    test: function (key) { return tmdb("configuration", key); },
    set: function (name, v) { on[name] = v; bad = false; broken[name] = 0; if (!v) queue = []; return keep(KEY, on); }
  };
})();
