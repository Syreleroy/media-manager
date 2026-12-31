// Plakate von TMDB für Filme und Serien. Aus, bis jemand in den Einstellungen einen eigenen Schlüssel einträgt.
// Kostenlos für nicht-kommerzielle Nutzung, mit Hinweis, https://developer.themoviedb.org/docs/faq. Der Schlüssel bleibt auf dem Gerät
// und steht weder im Projekt noch in einer Sicherung. Die Liste selbst ändert sich nicht: Ohne Schlüssel erscheinen wieder die alten Cover.
var Tmdb = (function () {
  var KEY = "media-manager-tmdb-schluessel", ART = "media-manager-plakate", DAY = 864e5;
  var key = "", art = {}, queue = [], busy = 0, broken = 0, bad = false;
  try { key = localStorage.getItem(KEY) || ""; } catch (e) { /* aus */ }
  try { art = JSON.parse(localStorage.getItem(ART)) || {}; } catch (e) { /* neu suchen */ }
  function id(o) { return o.src || o.id || o.kind + o.title; }
  function on(o) { return !!key && (o.kind === "Film" || o.kind === "Serie") && !!o.title; }
  function fold(t) { return String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ß/g, "ss").replace(/[^0-9a-z\u00df-\u1fff\u2c00-\uffff]+/g, " ").trim(); }
  function close(a, b) { return !a || !b || Math.abs(parseInt(a, 10) - parseInt(b, 10)) <= 1; }
  function get(path, k) { // es gibt kurze Schlüssel und lange Lesetoken, beide gehen
    k = k || key;
    var long = k.length > 40, url = "https://api.themoviedb.org/3/" + path + (path.indexOf("?") > 0 ? "&" : "?") + "language=" + LANG;
    return fetch(long ? url : url + "&api_key=" + encodeURIComponent(k), long ? { headers: { Authorization: "Bearer " + k } } : undefined).then(function (r) {
      if (!r.ok) { var e = new Error(String(r.status)); e.status = r.status; throw e; }
      return r.json();
    });
  }
  function find(o) {
    var type = o.kind === "Film" ? "movie" : "tv", tt = /\btt\d{6,}\b/.exec([o.imdb, o.src, o.link].join(" ")), year = String(o.year || "").slice(0, 4), want = fold(o.title);
    function poster(m) { return m && /^\/[\w-]+\.(jpg|png)$/.test(m.poster_path || "") ? "https://image.tmdb.org/t/p/w342" + m.poster_path : ""; }
    function byName() {
      return get("search/" + type + "?query=" + encodeURIComponent(o.title) + (year ? "&" + (type === "movie" ? "year" : "first_air_date_year") + "=" + year : "")).then(function (d) {
        return poster((d.results || []).filter(function (m) {
          return [m.title, m.original_title, m.name, m.original_name].some(function (t) { return fold(t) === want; }) && close(String(m.release_date || m.first_air_date || "").slice(0, 4), year);
        })[0]);
      });
    }
    return tt ? get("find/" + tt[0] + "?external_source=imdb_id").then(function (d) { return poster((d[type + "_results"] || [])[0]) || byName(); }) : byName();
  }
  function next() { // höchstens vier Anfragen gleichzeitig
    var job = busy < 4 && broken < 3 && queue.shift();
    if (!job) return;
    if (!on(job.item)) return next();
    busy++;
    find(job.item).then(function (url) {
      broken = 0;
      art[job.key] = [url, Date.now()];
      try { localStorage.setItem(ART, JSON.stringify(art)); } catch (e) { /* nicht schlimm */ }
      if (url) job.found();
    }, function (e) {
      broken++;
      if (e.status === 401) { bad = true; broken = 9; }
    }).then(function () { busy--; next(); });
    next();
  }
  return {
    // Plakat, falls schon bekannt. Sonst wird gesucht und "found" gerufen, sobald eins da ist.
    cover: function (o, found) {
      var k = id(o), v = art[k];
      if (!on(o)) return "";
      if (!(v && Date.now() - v[1] < (v[0] ? 90 : 14) * DAY) && !queue.some(function (j) { return j.key === k; })) { queue.push({ key: k, item: o, found: found }); setTimeout(next, 0); }
      return v ? v[0] : "";
    },
    known: function (o) { var v = on(o) && art[id(o)]; return v ? v[0] : ""; }, // ohne neue Anfrage
    active: function () { return !!key; },
    bad: function () { return bad; },
    test: function (k) { return get("configuration", k); },
    set: function (k) {
      key = k; bad = false; broken = 0; queue = [];
      if (!k) art = {};
      try { if (k) localStorage.setItem(KEY, k); else { localStorage.removeItem(KEY); localStorage.removeItem(ART); } return true; } catch (e) { return false; }
    }
  };
})();
