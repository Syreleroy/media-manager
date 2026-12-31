// Filmcover von TMDB, nur wenn jemand einen eigenen kostenlosen Schlüssel einträgt. Ohne Schlüssel fragt die App dort nie an.
// Regeln von TMDB: Logo und Hinweis zeigen, nichts länger als sechs Monate behalten, Inhalte nicht an KI geben.
// Deshalb holt die App von dort nur Bilder und nie Texte. Der Schlüssel steht in keiner Sicherungsdatei.
var Tmdb = (function () {
  var KEY = "media-manager-tmdb", BOX = "media-manager-filmcover", DAY = 86400000;
  var API = "https://api.themoviedb.org/3/", IMAGES = "https://image.tmdb.org/t/p/w342";
  var secret = "", known = {}, asked = {}, line = [], busy = 0, pause = 0, state = "", tell = null;
  try { secret = localStorage.getItem(KEY) || ""; known = JSON.parse(localStorage.getItem(BOX)) || {}; } catch (e) { known = {}; }

  function code(o) { return o.src || o.id || ""; }
  function wants(o) { return !!secret && !o.cover && !!code(o) && (o.kind === "Film" || o.kind === "Serie" || o.kind === "Anime"); }
  // Nach fünf Monaten neu fragen, ohne Treffer schon nach einem.
  function fresh(k) { return !!k && k.lang === LANG && Date.now() - k.at < (k.path ? 150 : 30) * DAY && k.at <= Date.now(); }
  function get(o) {
    if (!wants(o)) return "";
    var k = known[code(o)];
    if (!fresh(k)) want(o);
    return k && k.path && Date.now() - k.at < 180 * DAY ? IMAGES + k.path : "";
  }
  function forget(path) {
    if (path && window.caches) caches.open("bilder-1").then(function (c) { return c.delete(IMAGES + path, { ignoreVary: true }); }).catch(function () {});
  }
  function save() { // nur Titel aus der eigenen Liste merken, Suchtreffer nicht
    var keep = {};
    Store.all().forEach(function (o) { var c = code(o); if (known[c] && !o.cover) keep[c] = known[c]; });
    try { localStorage.setItem(BOX, JSON.stringify(keep)); } catch (e) { /* dann beim nächsten Mal wieder fragen */ }
  }
  function call(path, key) {
    var long = key.length > 60; // der lange "API Read Access Token" gehört in den Kopf der Anfrage, der kurze Schlüssel in die Adresse
    var timer, limit = new Promise(function (_, no) { timer = setTimeout(function () { no(new Error("Zeit abgelaufen")); }, 15000); });
    var load = fetch(API + path + (long ? "" : (path.indexOf("?") > 0 ? "&" : "?") + "api_key=" + encodeURIComponent(key)), { credentials: "omit", referrerPolicy: "no-referrer", headers: long ? { Authorization: "Bearer " + key } : {} }).then(function (r) {
      if (r.ok) return r.json();
      var e = new Error("Antwort " + r.status);
      e.status = r.status;
      throw e;
    });
    return Promise.race([load, limit]).then(function (v) { clearTimeout(timer); return v; }, function (e) { clearTimeout(timer); throw e; });
  }
  function plain(s) { return String(s || "").toLowerCase().replace(/[\s.,:;!?'"’„“”\-–—()&]/g, ""); }
  function find(o) {
    var m = /^imdb:(tt\d+)$/.exec(o.src || ""), w = /^wd:(Q\d+)$/.exec(o.src || ""), film = o.kind === "Film", id = m ? m[1] : w ? w[1] : /^tt\d+$/.test(o.imdb || "") ? o.imdb : "";
    if (id) return call("find/" + id + "?external_source=" + (id.charAt(0) === "Q" ? "wikidata_id" : "imdb_id") + "&language=" + LANG, secret).then(function (d) {
      var hit = ((film ? d.movie_results : d.tv_results) || [])[0];
      return hit ? hit.poster_path || "" : byName(o, film);
    });
    return byName(o, film);
  }
  // Ohne Kennung nur nehmen, was genau so heißt und höchstens ein Jahr abweicht. Lieber kein Cover als ein falsches.
  function byName(o, film) {
    return call("search/" + (film ? "movie" : "tv") + "?query=" + encodeURIComponent(o.title) + "&include_adult=false&language=" + LANG, secret).then(function (d) {
      var name = plain(o.title), year = parseInt(o.year, 10), all = (d.results || []).filter(function (r) {
        var y = parseInt(r.release_date || r.first_air_date, 10);
        return (plain(r.title || r.name) === name || plain(r.original_title || r.original_name) === name) && (!year || Math.abs(y - year) <= 1);
      }).sort(function (a, b) { // das genaue Jahr zuerst
        return year ? Math.abs(parseInt(a.release_date || a.first_air_date, 10) - year) - Math.abs(parseInt(b.release_date || b.first_air_date, 10) - year) : 0;
      });
      return all[0] && all[0].poster_path || "";
    });
  }
  function want(o) {
    var c = code(o);
    if (state === "bad" || asked[c]) return;
    asked[c] = true;
    line.push(o);
    setTimeout(next, 0);
  }
  function next() {
    if (busy >= 4 || !line.length || Date.now() < pause || navigator.onLine === false) return;
    var o = line.pop(), c = code(o), mine = secret; // zuletzt gezeigte zuerst, die stehen gerade auf dem Bildschirm
    if (!mine) return;
    busy++;
    find(o).then(function (path) {
      if (mine !== secret) return;
      var old = known[c];
      path = /^\/[\w-]+\.(jpg|png|webp)$/.test(path) ? path : "";
      if (old && old.path) forget(old.path); // auch dasselbe Bild nach fünf Monaten frisch holen
      known[c] = { path: path, at: Date.now(), lang: LANG };
      delete asked[c];
      state = "";
      if (path && tell) tell(o, c);
      saveSoon();
    }, function (e) {
      if (mine !== secret) return;
      if (e.status === 401 || e.status === 403) { state = "bad"; line = []; asked = {}; return; } // Schlüssel gelöscht oder gesperrt
      if (e.status === 404) { known[c] = { path: "", at: Date.now(), lang: LANG }; delete asked[c]; return saveSoon(); }
      line.unshift(o);
      pause = Date.now() + (e.status === 429 ? 10000 : 30000);
      setTimeout(next, pause - Date.now() + 50);
    }).then(function () { busy--; next(); });
    next();
  }
  var timer = 0;
  function saveSoon() { clearTimeout(timer); timer = setTimeout(function () { timer = 0; save(); }, 800); }
  window.addEventListener("online", function () { pause = 0; next(); });
  window.addEventListener("pagehide", function () { if (timer) save(); });

  return {
    on: function () { return !!secret; },
    bad: function () { return state === "bad"; },
    get: get, code: code, save: save,
    onCover: function (f) { tell = f; },
    // Alle Cover, die zu eigenen Titeln gehören, damit app.js sie für unterwegs holt.
    mine: function () { return Store.all().map(get).filter(Boolean); },
    start: function (text) {
      var key = String(text || "").replace(/\s+/g, "").replace(/^Bearer/i, "");
      if (!/^[\w.-]{20,1000}$/.test(key)) return Promise.reject(Object.assign(new Error("Form"), { status: 401 }));
      return call("configuration", key).then(function () {
        localStorage.setItem(KEY, key);
        secret = key; state = ""; asked = {}; line = []; pause = 0;
      });
    },
    // Ausschalten löscht Schlüssel, Zuordnungen und gespeicherte Bilder von TMDB.
    stop: function () {
      secret = ""; known = {}; asked = {}; line = []; state = "";
      clearTimeout(timer); timer = 0;
      try { localStorage.removeItem(KEY); localStorage.removeItem(BOX); } catch (e) { /* Speicher gesperrt */ }
      if (!window.caches) return Promise.resolve();
      return caches.open("bilder-1").then(function (c) {
        return c.keys().then(function (keys) { return Promise.all(keys.filter(function (k) { return k.url.indexOf(IMAGES) === 0; }).map(function (k) { return c.delete(k, { ignoreVary: true }); })); });
      }).catch(function () {});
    }
  };
})();
