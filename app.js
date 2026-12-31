(function () {
  if (window.Zugang && !Zugang.open()) { // Privatmodus, siehe zugang.js
    if ("serviceWorker" in navigator && navigator.serviceWorker.controller) navigator.serviceWorker.getRegistration().then(function (r) { if (r) r.update(); }).catch(function () {});
    return Zugang.ask();
  }
  var MANY = { Film: "Filme", Serie: "Serien", Anime: "Anime", Manga: "Manga", Buch: "Bücher", Podcast: "Podcasts", Spiel: "Spiele" };
  var UNIT = { Serie: "Folge", Anime: "Folge", Podcast: "Folge", Manga: "Kapitel", Buch: "Seite", Spiel: "Stunde" };
  var DID = { Serie: "Folge gesehen", Anime: "Folge gesehen", Podcast: "Folge gehört", Manga: "Kapitel gelesen", Spiel: "Stunde gespielt" };
  var COLORS = ["#38434f", "#27584f", "#6e2328", "#5a4b26", "#35593a", "#85401f", "#4d4a63", "#2d5a78"];
  var $nav = document.getElementById("nav"), $main = document.getElementById("main"), $toast = document.getElementById("toast");
  var view = { ranks: {}, sorting: "", tab: {}, genre: {}, find: "", q: "", kind: "", hits: {}, mood: { kind: "", short: false }, pick: null, year: null, manual: false };
  var BYSA = '<a href="https://creativecommons.org/licenses/by-sa/4.0/deed.' + LANG + '" target="_blank" rel="noopener">CC BY-SA 4.0</a>';
  function out(url, name) { return '<a href="' + esc(url) + '" target="_blank" rel="noopener">' + name + "</a>"; }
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
  var Own = window.Pictures && !demo ? Pictures : null; // eigene Bilder gehen vor
  function logoUrl(name) { return "https://commons.wikimedia.org/wiki/Special:FilePath/" + encodeURIComponent(name) + "?width=330"; }
  // Ohne Bild gibt es ein eigenes Ersatzcover: Farbe und Muster je Kategorie (app.css, .k-Film und Co.), dazu Titel und Jahr.
  function cover(o, cls) {
    var own = Own ? Own.get(o.id) : "", more = !own && !demo && window.Tmdb ? Tmdb.cover(o, function () { renew(o); }) : "";
    if (more) o = Object.assign({}, o, { cover: more });
    var logo = !o.cover && o.logo && !demo; // ohne Cover hilft der Schriftzug des Titels
    var head = '<div data-cover-of="' + esc(o.id || "") + '" data-size="' + (cls || "") + '" data-src="' + esc(o.src || "") + '" class="cover k-' + o.kind + " " + (cls || "");
    if (own) return head + '"><img src="' + own + '" alt=""></div>';
    if (logo) return head + " logo" + logoLook(o.logo) + '" data-logo="' + esc(o.logo) + '">' + plain(o) + '<img loading="lazy" src="' + logoUrl(o.logo) + '" alt=""></div>';
    return head + (o.kind === "Podcast" && o.cover ? " square" : "") + '">' + plain(o)
      + (o.cover ? "<img " + (demo ? 'data-cover="' : (/big/.test(cls) ? "" : 'loading="lazy" ') + 'referrerpolicy="' + (o.cover.indexOf("mangabaka") > 0 ? "strict-origin-when-cross-origin" : "no-referrer") + '" src="') + esc(o.cover) + '" alt="">' : "") + "</div>";
  }
  function renew(o) { // alle Stellen, an denen dieser Titel gerade steht
    each(".cover", function (e) {
      if (o.src ? e.getAttribute("data-src") !== o.src : e.getAttribute("data-cover-of") !== o.id) return;
      e.outerHTML = cover(Store.get(e.getAttribute("data-cover-of")) || Object.assign({}, o, { id: "" }), e.getAttribute("data-size"));
    });
  }
  function plain(o) { return '<b aria-hidden="true" lang="' + LANG + '">' + esc(o.title) + '</b><small aria-hidden="true">' + esc(String(o.year || "").slice(0, 4)) + "</small>" + icon(o.kind); }
  // Schriftzüge gibt es in allen Farben. Einfarbige zeigt die App weiß, bunte bleiben, wie sie sind, bei Bedarf auf heller Fläche.
  // Welcher Fall es ist, misst sie einmal je Schriftzug aus und merkt es sich.
  var LOOKS = "media-manager-logos-2", logoLooks = {}, logoWait = false;
  try { logoLooks = JSON.parse(localStorage.getItem(LOOKS)) || {}; } catch (e) { /* dann neu messen */ }
  function logoLook(name) { var l = logoLooks[name] || (/\.jpe?g$/i.test(name) ? "plate" : ""); return l && l !== "white" ? " " + l : ""; }
  function measure(img) {
    var c = document.createElement("canvas"), w = c.width = 80, h = c.height = Math.max(8, Math.min(160, Math.round(80 * img.naturalHeight / img.naturalWidth))), g = c.getContext("2d"), n = 0, sum = 0, square = 0;
    g.drawImage(img, 0, 0, w, h);
    for (var d = g.getImageData(0, 0, w, h).data, i = 0; i < d.length; i += 4) if (d[i + 3] > 128) {
      var v = d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11;
      n++; sum += v; square += v * v;
    }
    if (!n) return "white";
    var mean = sum / n, spread = Math.sqrt(Math.max(0, square / n - mean * mean));
    return n > w * h * .9 ? mean > 190 ? "plate" : "full" : spread < 40 ? "white" : mean > 150 && n > w * h * .45 ? "bare" : mean > 150 ? "white" : "plate"; // plate: heller Grund, bare: ohne Umfärben, full: Bild mit eigenem Hintergrund
  }
  function checkLogos() {
    if (demo || logoWait || !window.fetch) return;
    var names = [];
    each("[data-logo]", function (e) { var n = e.getAttribute("data-logo"); if (!logoLooks[n] && names.indexOf(n) < 0) names.push(n); });
    if (!names.length) return;
    names = names.slice(0, 20);
    logoWait = true;
    fetch("https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&prop=imageinfo&iiprop=url&iiurlwidth=250&titles=" + encodeURIComponent(names.map(function (n) { return "File:" + n; }).join("|"))).then(function (r) { return r.json(); }).then(function (d) {
      var q = d.query || {}, same = {}, jobs;
      (q.normalized || []).forEach(function (x) { same[x.to] = x.from; });
      jobs = Object.keys(q.pages || {}).map(function (k) {
        var p = q.pages[k], name = (same[p.title] || p.title).slice(5), info = p.imageinfo && p.imageinfo[0];
        return info && info.thumburl ? new Promise(function (done) {
          var img = new Image();
          img.crossOrigin = "anonymous";
          img.onload = function () { try { logoLooks[name] = measure(img); } catch (e) { logoLooks[name] = "white"; } done(); };
          img.onerror = done;
          img.src = info.thumburl;
        }) : (logoLooks[name] = "white");
      });
      return Promise.all(jobs);
    }).then(function () {
      try { localStorage.setItem(LOOKS, JSON.stringify(logoLooks)); } catch (e) { /* nicht schlimm */ }
      each("[data-logo]", function (e) { var l = logoLooks[e.getAttribute("data-logo")]; if (l && e.classList.contains("logo")) { e.classList.toggle("plate", l === "plate"); e.classList.toggle("bare", l === "bare"); e.classList.toggle("full", l === "full"); } });
    }, function () { /* ohne Netz bleibt es weiß */ }).then(function () { logoWait = false; });
  }
  // Auf der Titelseite gibt es das Cover auch schärfer. Es kommt erst, wenn alles andere steht, und nur bis 450 KB. Manche Originale sind mehrere MB groß.
  var sharp = {}, sharpTimer;
  function sharpen() {
    clearTimeout(sharpTimer);
    if (demo || path().indexOf("t/") || navigator.connection && navigator.connection.saveData) return;
    var small = $main.querySelector(".hero .cover.big > img"), from = path(), src;
    if (!small) return;
    src = small.src.replace("/medium_portrait/", "/original_untouched/").replace(/(covers\.openlibrary\.org\/b\/id\/\d+)-M\./, "$1-L.");
    if (src === small.src || !/^https:/.test(src) || sharp[src] === "no") return;
    function show(calm) {
      var img = new Image(), box = $main.querySelector(".hero .cover.big"), now = box && box.querySelector("img");
      if (path() !== from || !now) return;
      img.alt = "";
      img.referrerPolicy = "no-referrer";
      img.onload = function () {
        if (!now.parentNode || path() !== from || img.naturalWidth <= now.naturalWidth) return;
        sharp[src] = "yes";
        now.parentNode.appendChild(img);
        if (!calm && !calmly()) img.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: "ease-out" });
      };
      img.src = src;
    }
    if (sharp[src]) return show(true);
    sharpTimer = setTimeout(function () {
      if (src.indexOf("tvmaze") < 0) return show();
      fetch(src, { method: "HEAD", credentials: "omit" }).then(function (r) {
        var size = Number(r.headers.get("Content-Length"));
        if (r.ok && size && size < 460800) show(); else sharp[src] = "no";
      }, function () { /* dann bleibt das kleine */ });
    }, 1500);
  }
  function badge(o) { return o.rating ? '<em class="badge"><i class="hidden">' + T("Bewertung {0} von 10", o.rating) + '</i>' + icon("star") + '<span aria-hidden="true">' + o.rating + "</span></em>" : ""; }
  function bar(o) {
    return o.total ? '<div class="bar" data-bar="' + o.id + '"><i style="transform:scaleX(' + Math.min(1, o.now / o.total).toFixed(3) + ')"></i></div>' : '<div class="bar none"></div>';
  }
  function place(o) {
    if (!UNIT[o.kind]) return "";
    return T(o.total ? "{0} {1} von {2}" : "{0} {1}", T(UNIT[o.kind]), o.now, o.total);
  }
  function info(o) { return esc(T(o.kind) + (o.year ? ", " + o.year : "")); }
  function amount(n, one, many) { return T("{0} " + (n === 1 ? one : many), n); }
  function size(o) { // "5 Staffeln, 62 Folgen" oder "43 Bände, 401 Kapitel"
    if (o.kind === "Manga") return [o.volumes ? amount(o.volumes, "Band", "Bände") : "", o.total ? amount(o.total, "Kapitel", "Kapitel") : ""].filter(Boolean).join(", ");
    if (o.kind !== "Serie" && o.kind !== "Anime") return "";
    return [o.seasons ? amount(o.seasons, "Staffel", "Staffeln") : "", o.total ? amount(o.total, "Folge", "Folgen") : ""].filter(Boolean).join(", ");
  }
  var EN = LANG === "de" ? ' lang="en"' : ""; // Watchlist und Co. bleiben im Deutschen englisch
  function T1(x) { return T(x); } // für map, das sonst die Nummer mitgibt
  var RUN = { "läuft": "Läuft noch", fertig: "Abgeschlossen", pausiert: "Pausiert" };
  function tile(o) { // Staffeln und Folgen stehen nur auf der Titelseite
    return '<a class="tile" href="' + link("t/" + o.id) + '"><div class="art">' + cover(o) + badge(o) + "</div><strong>" + favMark(o) + esc(o.title) + "</strong><span>" + info(o) + "</span></a>";
  }
  function favMark(o) { return o.fav ? '<em class="fav">' + icon("heart") + '<i class="hidden">' + T("Favorit") + ': </i></em>' : ""; }
  function chip(label, on, action, value) {
    return '<button type="button" class="chip" aria-pressed="' + !!on + '" data-do="' + action + '" data-v="' + esc(value) + '">' + esc(label) + "</button>";
  }
  function recent(a, b) { return b.changed - a.changed; }
  function newest(a, b) { return b.added - a.added; }

  // ---------- Navigation ----------
  // Breit: feste Leiste links in Gruppen. Handy: fünf Knöpfe unten, alles Übrige liegt im Profil.
  function wide() { return window.innerWidth >= 720; }
  function drawNav(path) {
    var part = path.split("/")[0], all = Store.all(), n = fresh_().length;
    var home = wide() ? { l: "listen", e: "profil", bild: "profil", mehr: "profil", quellen: "profil", personen: "profil", p: "profil", jahr: "profil" }[part] || path
      : part === "k" ? "alle" : part === "neues" ? "kalender" : /^(l|listen|ranglisten|statistik|favoriten|e|bild|mehr|quellen|personen|jahr)$/.test(part) ? "profil" : path;
    function a(to, ic, name, cls, count) {
      return '<a class="' + (cls || "") + '" href="' + link(to) + '"' + (home === to ? ' aria-current="page"' : "") + ">" + (ic ? icon(ic) : Profil.avatar()) + "<span>" + name + "</span>"
        + (count ? '<small aria-hidden="true">' + count + "</small>" : "") + "</a>";
    }
    function dot(html) { return n ? html.replace("</span>", '</span><em class="dot"><i aria-hidden="true">' + n + '</i><i class="hidden">' + T("{0} neu", n) + "</i></em>") : html; }
    var at = ($nav.querySelector(".places") || {}).scrollTop || 0;
    $nav.innerHTML = '<div class="brand"><img src="icon-192.png" alt="" width="30" height="30">Media Manager</div><div class="places">' + a("", "home", T("Start")) + '<h6 class="pc">' + T("Übersicht") + "</h6>"
      + (demo ? "" : a("neues", "bell", T("Neuerscheinungen"), "pc")) + a("alle", "grid", T("Medien"), "mob") + a("neu", "plus", T("Hinzufügen"), "mob add") + (demo ? "" : dot(a("kalender", "calendar", T("Kalender"))))
      + a("listen", "rows", T("Listen"), "pc") + a("ranglisten", "trophy", T("Ranglisten"), "pc") + a("statistik", "chart", T("Statistik"), "pc") + a("favoriten", "heart", T("Favoriten"), "pc") + '<h6 class="pc">' + T("Medien") + "</h6>" + a("alle", "grid", T("Alle"), "pc", all.length)
      + KINDS.map(function (k) { return a("k/" + k, k, T(MANY[k]), "pc", all.filter(function (i) { return i.kind === k; }).length); }).join("") + "</div>"
      + a("profil", "", '<b class="pc">' + esc(Profil.get().name || T("Mein Profil")) + '</b><b class="mob">' + T("Profil") + '</b><small class="pc">' + T("Einstellungen") + "</small>", "meb").replace(/<\/a>$/, icon("cog") + "</a>");
    if (at) $nav.querySelector(".places").scrollTop = at;
  }
  // Kopf jeder Seite: Name links, rechts immer dieselben Werkzeuge.
  function head(title, sub, tools, find) {
    return '<div class="hd"><div><h1>' + title + "</h1>" + (sub ? "<p>" + sub + "</p>" : "") + '</div><div class="to">'
      + (find ? '<label class="search">' + icon("search") + '<input type="search" id="find" placeholder="' + T("In meinen Titeln") + '" aria-label="' + T("In meinen Titeln suchen") + '" autocomplete="off" enterkeyhint="search" value="' + esc(view.find) + '"></label>' : "")
      + (tools || "") + '<a class="primary add pc" href="' + link("neu") + '">' + icon("plus") + T("Hinzufügen") + '</a></div></div><div id="found"></div>';
  }

  // ---------- Seiten ----------
  function pageStart() {
    var on = goingOn(), hero = on[0] || Store.all().slice().sort(recent)[0], rest = on.slice(1, 13);
    var html = head(T("Start"), "", "", Store.all().length);
    if (demo && demo.waiting() && !Store.all().length) return html + install();
    if (!Store.all().length) return html + install() + empty(T("Noch keine Titel"), T("Füge den ersten Film, die erste Serie oder ein Buch hinzu. Hast du eine Sicherungsdatei, kannst du sie in den Einstellungen laden.")) + '<div id="lost">' + lostBox() + "</div>" + '<div id="cinema">' + cinemaRow() + "</div>";
    html += '<div id="fresh">' + freshBox() + '</div><div class="two start">' + stage(hero) + '<div id="soon">' + soonBox() + "</div></div>" + install() + reminder();
    if (rest.length) html += "<h2>" + T("Weiterschauen") + '</h2><div class="swipe going" data-swipe="going">' + rest.map(going).join("") + "</div>";
    html += '<div class="done-now">' + Store.all().filter(function (o) { return o.id === view.ended || ended(o); }).sort(recent).slice(0, 3).map(endBox).join("") + "</div>";
    return html + '<div id="cinema">' + cinemaRow() + "</div>" + todayBox() + '<div class="mob"><h2>' + T("Kategorien") + "</h2>" + kindTiles() + "</div>";
  }
  function through(o) { return !!UNIT[o.kind] && !!o.total && o.now >= o.total; } // alles gesehen, was es gibt
  function ended(o) { return o.state === "In-progress" && through(o) && o.run !== "läuft"; }
  // Was gerade läuft, zuletzt Genutztes vorn. Solange die Seite offen ist, bleibt die Reihenfolge, sonst springt beim Abhaken alles.
  function goingOn() {
    var on = Store.all().filter(function (o) { return o.state === "In-progress" && !through(o); }).sort(recent), was = view.order;
    if (was) on.sort(function (a, b) { return (was.indexOf(a.id) + 1 || 999) - (was.indexOf(b.id) + 1 || 999); });
    view.order = on.map(function (o) { return o.id; });
    return on;
  }
  function doneButton(o, cls) { // der eine Knopf, der den Titel weiterbringt
    function b(what, v, ic, text) { return '<button type="button" class="' + cls + '" data-do="' + what + '" data-id="' + o.id + '" data-v="' + v + '">' + icon(ic) + text + "</button>"; }
    if (o.state === "Watchlist") return b("state", "In-progress", "play", T("Damit anfangen"));
    if (o.state !== "In-progress" || through(o)) return "";
    return DID[o.kind] ? b("step", 1, "check", T(DID[o.kind])) : o.kind === "Film" ? b("state", "Completed", "check", T("Fertig gesehen")) : '<a class="' + cls + '" href="' + link("t/" + o.id) + '">' + T("Seite eintragen") + "</a>";
  }
  function stage(o) {
    var next = nextUp(o);
    return '<section class="hero stage" aria-label="' + esc(o.title) + '"><div class="glow" aria-hidden="true">' + cover(o, "behind") + '</div><a href="' + link("t/" + o.id) + '" aria-label="' + esc(T("{0} öffnen", o.title)) + '">' + cover(o, "big") + '</a><div class="about"><h2>' + esc(o.title) + "</h2>"
      + (next ? '<p class="ep"><strong>' + episodeName(next) + "</strong>" + (next.title ? '<span lang="en">' + esc(next.title) + "</span>" : "") + "</p>" : "<p>" + (UNIT[o.kind] && o.state === "In-progress" ? place(o) : info(o)) + "</p>") + (o.total && o.state === "In-progress" ? bar(o) : "") + doneButton(o, "primary") + "</div></section>";
  }
  // Die nächsten Folgen mit Namen, damit sie auch auf dem Start und ohne Internet dastehen. Gemerkt werden je Titel nur die kommenden 30.
  var FOLGEN = "media-manager-folgen", eps = {}, epsBusy = false, epsTried = {};
  try { eps = JSON.parse(localStorage.getItem(FOLGEN)) || {}; } catch (e) { /* neu laden */ }
  Object.keys(eps).forEach(function (k) { if (!eps[k] || !Array.isArray(eps[k].list)) delete eps[k]; else eps[k].list = eps[k].list.map(function (e) { return { season: Number(e.season) || 0, number: Number(e.number) || 1, title: String(e.title || ""), date: /^\d{4}-\d\d-\d\d$/.test(e.date) ? e.date : "" }; }); });
  function nextUp(o) {
    var e = eps[o.id], got = shows[o.id];
    if (!hasEpisodes(o) || o.state !== "In-progress") return null;
    if (got && got.list && got.list.length === o.total) { e = got.list[o.now]; return e ? { season: e.season, number: e.number || 1, title: /^(Episode|Folge) \d+$/.test(e.title) ? "" : e.title, date: e.date } : null; }
    return e && e.all === o.total && e.list[o.now - e.from] || null;
  }
  function episodeName(e) { return seasonName(e.season) + ", " + T("Folge {0}", e.number) + (e.date > Store.today() ? ", " + T("ab {0}", when(e.date)) : ""); }
  function keepEpisodes(id, r) {
    var o = Store.get(id), from;
    if (!o || !r.list.length) return;
    from = Math.max(0, o.now - 1);
    eps[id] = { at: Date.now(), all: r.list.length, from: from, list: r.list.slice(from, from + 30).map(function (e, n) {
      return { season: e.season, number: e.number || n + 1, title: /^(Episode|Folge) \d+$/.test(e.title) ? "" : e.title, date: e.date };
    }) };
    Object.keys(eps).forEach(function (k) { if (!Store.get(k)) delete eps[k]; });
    try { localStorage.setItem(FOLGEN, JSON.stringify(eps)); } catch (e) { /* nicht schlimm */ }
  }
  function loadNextUp() { // für das, was auf dem Start steht, nacheinander und höchstens einmal je Woche
    var o = epsBusy || demo ? null : goingOn().slice(0, 8).filter(function (o) {
      var e = eps[o.id];
      return hasEpisodes(o) && !shows[o.id] && !epsTried[o.id] && !(e && Date.now() - e.at < 6048e5 && (nextUp(o) || e.all !== o.total));
    })[0];
    if (!o) return;
    epsBusy = epsTried[o.id] = true;
    shows[o.id] = { wait: true };
    Sources.episodes(o).then(function (r) { shows[o.id] = r; learn(o.id, r); }, function () { delete shows[o.id]; }).then(function () {
      if ((path() === "" || path() === "t/" + o.id) && !typing() && !dealing) draw(true);
      setTimeout(function () { epsBusy = false; loadNextUp(); }, 700);
    });
  }
  function going(o) {
    var fast = DID[o.kind] ? ["step", 1, T(DID[o.kind])] : o.kind === "Film" ? ["state", "Completed", T("Fertig gesehen")] : null;
    return '<div class="go"><a href="' + link("t/" + o.id) + '"><div class="art">' + cover(o) + "</div>" + (o.total ? bar(o) : '<div class="bar none"></div>') + "<strong>" + esc(o.title) + "</strong><span>" + (UNIT[o.kind] ? place(o) : info(o)) + "</span></a>"
      + (fast ? '<button type="button" class="round" data-do="' + fast[0] + '" data-id="' + o.id + '" data-v="' + fast[1] + '" aria-label="' + esc(o.title + ": " + fast[2]) + '">' + icon("check") + "</button>" : "") + "</div>";
  }
  // Alles gesehen: „Completed“ und eine Bewertung anbieten.
  function endBox(o) {
    var over = o.state === "Completed";
    return '<section class="ended"><a href="' + link("t/" + o.id) + '" aria-label="' + esc(T("{0} öffnen", o.title)) + '">' + cover(o, "tiny") + "</a><div><h2>" + esc(o.title) + "</h2><p>" + (over ? T("Wie hat es dir gefallen?") : T("Alles geschafft.") + " " + T("Wie hat es dir gefallen?")) + "</p></div>" + starRow(o)
      + (over ? '<button type="button" class="plain" data-do="ended" data-id="' + o.id + '">' + T(o.rating ? "Fertig" : "Später") + "</button>" : '<button type="button" class="primary"' + EN + ' data-do="state" data-id="' + o.id + '" data-v="Completed">' + icon("check") + T("Completed") + "</button>") + "</section>";
  }
  function starRow(o) {
    var stars = "";
    for (var n = 1; n <= 10; n++) stars += '<button type="button" class="' + (n <= o.rating ? "on" : "") + '" aria-label="' + T(n === o.rating ? "Bewertung löschen, jetzt {0} von 10" : "{0} von 10", n) + '" aria-pressed="' + (n === o.rating) + '" data-do="rate" data-id="' + o.id + '" data-v="' + n + '">' + icon("star") + "</button>";
    return '<div class="stars" role="group" aria-label="' + T("Bewertung") + '">' + stars + "</div>";
  }
  function install() {
    if (demo) return '<div id="sync">' + demo.warning() + "</div>";
    if (standalone || (!ios && Store.all().length)) return "";
    return '<div class="hint"><strong>' + T("Leg die App zuerst auf deinen Home-Bildschirm.") + '</strong> ' + (ios
      ? T("Tippe in Safari auf Teilen und dann auf „Zum Home-Bildschirm“. Die App auf dem Home-Bildschirm hat ihre eigene Liste, trage deine Titel deshalb dort ein.")
      : T("Öffne das Menü deines Browsers und wähle „App installieren“ oder „Zum Startbildschirm hinzufügen“.")) + "</div>";
  }
  // Die Titel liegen nur auf dem Gerät. Ist die letzte Sicherungsdatei über eine Woche alt und hat sich etwas geändert, daran erinnern.
  function reminder() {
    var last = Store.lastBackup(), late = 0, all = Store.all(), now = Date.now();
    try { late = Number(localStorage.getItem("media-manager-later")) || 0; } catch (e) { /* Speicher gesperrt */ }
    if (demo || late > now || !all.length) return "";
    if (last ? now - new Date(last).getTime() < 6912e5 || !all.some(function (i) { return i.changed > new Date(last).getTime() + 864e5; }) : now - Math.min.apply(null, all.map(function (i) { return i.added; })) < 2592e5) return "";
    return '<div class="hint"><strong>' + T("Sichere deine Titel") + '</strong>' + (last ? T("Die letzte Sicherung ist vom {0}.", dateText(last)) : T("Es gibt noch keine Sicherung.")) + " " + T("Deine Titel liegen nur auf diesem Gerät.") + "<br>"
      + '<button type="button" class="primary" data-do="backup">' + icon("save") + T("Jetzt sichern") + '</button> <button type="button" class="more" data-do="later">' + T("Später") + '</button></div>';
  }
  function empty(head, body) {
    return '<div class="empty"><h2>' + head + "</h2><p>" + body + '</p><a class="primary" href="' + link("neu") + '">' + icon("plus") + T("Titel hinzufügen") + "</a></div>";
  }
  // Status, Genre und Sortierung stecken im Filter. Was gerade gilt, steht als Chip darüber und lässt sich dort abwählen.
  function flip() {
    return '<div class="flip" role="group" aria-label="' + T("Ansicht") + '">' + [["", "grid", "Raster"], ["1", "rows", "Liste"]].map(function (x) { return '<button type="button" data-do="rows" data-v="' + x[0] + '" aria-pressed="' + (!!pref.rows === !!x[0]) + '" aria-label="' + T(x[2]) + '">' + icon(x[1]) + "</button>"; }).join("") + "</div>";
  }
  function listTools(key) {
    return flip() + '<button type="button" class="plain" data-do="filter" data-v="' + esc(key) + '" aria-haspopup="dialog">' + icon("filter") + '<span class="pc">' + T("Filter") + '</span><span class="mob hidden">' + T("Filter") + "</span></button>";
  }
  function genresOf(items) { var names = {}; items.forEach(function (i) { i.genres.forEach(function (g) { names[g] = 1; }); }); return Object.keys(names).sort(function (a, b) { return T(a) < T(b) ? -1 : 1; }); }
  function sortKey() { return SORTS[pref.sort] ? pref.sort : "new"; }
  var PART = 120, shown = {};
  if (window.IntersectionObserver && window.MutationObserver) (function () { // beim Scrollen geht es von selbst weiter
    var eye = new IntersectionObserver(function (l) { l.forEach(function (e) { if (e.isIntersecting && $main.contains(e.target)) { eye.unobserve(e.target); actions["more-titles"](e.target, e.target.getAttribute("data-id")); } }); }, { rootMargin: "900px" });
    new MutationObserver(function () { eye.disconnect(); each("[data-do=more-titles]", function (b) { eye.observe(b); }); }).observe($main, { childList: true, subtree: true });
  })();
  function shelf(key, items) {
    var tab = view.tab[key] || "", genre = view.genre[key] || "", sort = sortKey(), most = shown[key] || PART; // große Sammlungen kommen in Teilen, sonst dauert jeder Tipp
    if (genre && genresOf(items).indexOf(genre) < 0) genre = view.genre[key] = "";
    var show = items.filter(function (i) { return (!tab || i.state === tab) && (!genre || i.genres.indexOf(genre) >= 0); }).sort(SORTS[sort][1]);
    function off(what, text, lang) { return '<button type="button" class="chip off"' + (lang || "") + ' data-do="unfilter" data-id="' + esc(key) + '" data-v="' + what + '" aria-label="' + esc(T("{0} abwählen", text)) + '">' + esc(text) + icon("close") + "</button>"; }
    var states = STATES.map(function (s) { return [s, items.filter(function (i) { return i.state === s; }).length]; }).filter(function (x) { return x[1] || x[0] === tab; });
    function by(v, text, n) { return '<button type="button" class="chip"' + (v ? EN : "") + ' aria-pressed="' + (tab === v) + '" data-do="status" data-id="' + esc(key) + '" data-v="' + v + '">' + text + " <small>" + n + "</small></button>"; }
    return '<div class="shelf' + (tab || genre ? " less" : "") + '"><div class="listbar"><h2>' + T("Alle Titel") + '</h2><div class="to">' + listTools(key) + '</div></div><div class="chips swipe states" data-swipe="states" role="group" aria-label="' + T("Status") + '">' + by("", T("Alle"), items.length) + states.map(function (x) { return by(x[0], T(x[0]), x[1]); }).join("") + "</div>"
      + (genre || sort !== "new" ? '<div class="chips active">' + (genre ? off("genre", T(genre)) : "") + (sort !== "new" ? off("sort", T(SORTS[sort][0])) : "") + "</div>" : "")
      + (show.length ? (pref.rows ? '<div class="rows">' + show.slice(0, most).map(line).join("") + "</div>" : '<div class="grid">' + show.slice(0, most).map(cell).join("") + "</div>") + (show.length > most ? '<button type="button" class="more all" data-do="more-titles" data-id="' + esc(key) + '">' + T("Weitere Titel zeigen") + icon("down") + "</button>" : "") : '<p class="quiet">' + T("Hier ist noch nichts.") + '</p>') + "</div>";
  }
  function cell(o) { // Kachel mit Haken für alles, was gerade läuft
    var fast = o.state === "In-progress" && !through(o) && DID[o.kind];
    return '<div class="cell"><a class="tile" href="' + link("t/" + o.id) + '"><div class="art">' + cover(o) + badge(o) + "</div><strong>" + favMark(o) + esc(o.title) + '</strong><span><i class="pc">' + (o.year ? esc(o.year) + ", " : "") + "</i><i" + EN + ">" + T(o.state) + "</i></span></a>"
      + (fast ? '<button type="button" class="round" data-do="step" data-id="' + o.id + '" data-v="1" aria-label="' + esc(o.title + ": " + T(fast)) + '">' + icon("check") + "</button>" : "") + "</div>";
  }
  function filterSheet(key) {
    var items = key.indexOf("l/") === 0 ? Store.inList(Store.list(key.slice(2)) || { items: [] }) : key === "alle" ? Store.all() : Store.all().filter(function (i) { return i.kind === key; }), all = genresOf(items);
    function group(name, what, now, list) {
      return "<h3>" + name + '</h3><div class="chips" role="group" aria-label="' + name + '">' + list.map(function (x) {
        return '<button type="button" class="chip"' + (what === "tab" && x[0] ? EN : "") + ' aria-pressed="' + (now === x[0]) + '" data-do="pick-filter" data-id="' + what + '" data-v="' + esc(x[0]) + '">' + esc(x[1]) + (x[2] === undefined ? "" : ' <small>' + x[2] + "</small>") + "</button>";
      }).join("") + "</div>";
    }
    return group(T("Status"), "tab", view.tab[key] || "", [["", T("Alle"), items.length]].concat(STATES.map(function (s) { return [s, T(s), items.filter(function (i) { return i.state === s; }).length]; })))
      + group(T("Sortieren"), "sort", sortKey(), Object.keys(SORTS).map(function (k) { return [k, T(SORTS[k][0])]; }))
      + (all.length ? group(T("Genre"), "genre", view.genre[key] || "", [["", T("Alle")]].concat(all.map(function (g) { return [g, T(g)]; }))) : "");
  }
  // Ansicht und Sortierung merkt sich das Gerät, sie gelten für alle Listen.
  var pref = { rows: false, sort: "new" };
  try { pref = Object.assign(pref, JSON.parse(localStorage.getItem("media-manager-liste"))); } catch (e) { /* dann wie immer */ }
  function keepPref() { try { localStorage.setItem("media-manager-liste", JSON.stringify(pref)); } catch (e) { /* gilt bis zum Schließen */ } }
  function byTitle(a, b) { return a.title.localeCompare(b.title, LANG); }
  var SORTS = { "new": ["Neu", newest], rating: ["Bewertung", function (a, b) { return b.rating - a.rating || byTitle(a, b); }],
    year: ["Jahr", function (a, b) { return (parseInt(b.year, 10) || 0) - (parseInt(a.year, 10) || 0) || byTitle(a, b); }], az: ["A–Z", byTitle] };
  function line(o) {
    return '<a class="hit" href="' + link("t/" + o.id) + '">' + cover(o, "tiny") + "<div><strong>" + favMark(o) + esc(o.title) + "</strong><span>" + info(o) + "</span></div>" + badge(o) + "</a>";
  }
  function kindTiles() {
    function a(to, name, ic, n, cls) { return '<a class="' + cls + '" href="' + link(to) + '"><u>' + icon(ic) + "</u><strong>" + name + "</strong>" + (n ? '<small aria-hidden="true">' + n + '</small><i class="hidden">, ' + amount(n, "Titel", "Titel") + "</i>" : "") + "</a>"; }
    var all = Store.all();
    return '<div class="kindtiles">' + KINDS.map(function (k) { return a("k/" + k, T(MANY[k]), k, all.filter(function (i) { return i.kind === k; }).length, "k-" + k); }).join("")
      + a("favoriten", T("Favoriten"), "heart", all.filter(function (i) { return i.fav; }).length, "k-fav") + "</div>";
  }
  function backButton() { return '<button type="button" class="back" data-do="back">' + icon("back") + T("Zurück") + "</button>"; }
  function kindsRow(now) { // nur auf dem Handy, sonst steht das in der Leiste
    function a(to, name, on) { return '<a href="' + link(to) + '"' + (on ? ' aria-current="page"' : "") + ">" + name + "</a>"; }
    return '<div class="kinds swipe mob" data-swipe="kinds">' + a("alle", T("Alle"), !now) + KINDS.map(function (k) { return a("k/" + k, T(MANY[k]), k === now); }).join("") + "</div>";
  }
  function pageAll() {
    var all = Store.all();
    return head(T("Alle Medien"), amount(all.length, "Titel", "Titel"), "", true) + kindsRow() + (all.length ? '<div class="mob">' + row("ranglisten", "trophy", T("Ranglisten"), "") + "</div>" : "") + (all.length ? shelf("alle", all) : empty(T("Noch keine Titel"), T("Unter „Titel hinzufügen“ kannst du suchen oder in beliebten Titeln stöbern.")));
  }
  function pageKind(kind) {
    var items = Store.all().filter(function (i) { return i.kind === kind; }), best = Store.ranked(kind);
    if (!items.length) return head(T(MANY[kind])) + kindsRow(kind) + empty(T("Noch nichts hier"), T("Unter „Titel hinzufügen“ kannst du suchen oder in beliebten Titeln stöbern."));
    var sorting = view.sorting === kind;
    return head(T(MANY[kind]), amount(items.length, "Titel", "Titel"), "", true) + kindsRow(kind) + '<div class="split"><h2>' + T("Rangliste") + "</h2>" + (best.length ? '<button type="button" class="more" data-do="sorting" data-v="' + kind + '" aria-label="' + T(sorting ? "Fertig" : "Bearbeiten") + ", " + T("Rangliste") + '">' + T(sorting ? "Fertig" : "Bearbeiten") + "</button>" : "") + "</div>"
      + (best.length ? ranking(kind, best, sorting) : '<p class="quiet">' + T("Noch leer. Nimm hier deinen ersten Titel auf.") + "</p>") + (sorting || !best.length ? rankPick(items) : "") + shelf(kind, items);
  }
  function pageRanks() { // alle Ranglisten auf einer Seite
    var all = Store.all(), only = view.rankKind || "", have = KINDS.filter(function (k) { return all.some(function (o) { return o.kind === k; }); });
    if (only && have.indexOf(only) < 0) only = view.rankKind = "";
    if (!have.length) return backButton() + head(T("Ranglisten")) + empty(T("Noch keine Titel"), T("Unter „Titel hinzufügen“ kannst du suchen oder in beliebten Titeln stöbern."));
    return backButton() + head(T("Ranglisten"), T("Bis zu {0} Plätze je Kategorie", Store.PLACES)) + '<div class="chips swipe" data-swipe="rankkinds">' + chip(T("Alle"), !only, "rank-kind", "") + have.map(function (k) { return chip(T(MANY[k]), only === k, "rank-kind", k); }).join("") + "</div>"
      + (only ? [only] : have).map(function (k) {
        var best = Store.ranked(k), sorting = view.sorting === k;
        return '<section class="ranks-of"><div class="split"><h2>' + T(MANY[k]) + (best.length ? " <small>" + best.length + "</small>" : "") + "</h2>" + (best.length ? '<button type="button" class="more" data-do="sorting" data-v="' + k + '" aria-label="' + T(sorting ? "Fertig" : "Bearbeiten") + ", " + T(MANY[k]) + '">' + T(sorting ? "Fertig" : "Bearbeiten") + "</button>" : "") + "</div>"
          + (best.length ? ranking(k, best, sorting) : '<p class="quiet">' + T("Noch leer. Nimm hier deinen ersten Titel auf.") + "</p>") + (sorting || only || !best.length ? rankPick(all.filter(function (o) { return o.kind === k; })) : "") + "</section>";
      }).join("");
  }
  function placeOf(o) { return '<input type="number" inputmode="numeric" min="1" max="' + Store.PLACES + '" class="place" aria-label="' + esc(T("Platz von {0}", o.title)) + '" data-change="place" data-id="' + o.id + '" value="' + o.rank + '">'; }
  function rankPick(items) { // Titel gleich hier auf einen Platz setzen, ohne ihn erst zu öffnen
    var free = items.filter(function (i) { return !i.rank; }).sort(function (a, b) { return a.title.toLowerCase() < b.title.toLowerCase() ? -1 : 1; });
    return free.length ? '<form class="rankpick" data-form="rank"><label>' + T("Titel aufnehmen") + '<select name="title">'
      + free.map(function (i) { return '<option value="' + i.id + '">' + esc(i.title) + "</option>"; }).join("") + '</select></label><label class="at">' + T("Auf Platz") + '<input type="number" inputmode="numeric" min="1" max="' + Store.PLACES + '" name="place" value="' + (Store.freeRank(items[0].kind) || Store.PLACES)
      + '"></label><button class="plain">' + icon("plus") + T("Aufnehmen") + "</button></form>" : "";
  }
  function rankButton(o) { // auf der Titelseite, getrennt vom Herz
    return o.rank ? '<a class="plain" href="' + link("k/" + o.kind) + '" aria-label="' + T("Platz {0} in der Rangliste", o.rank) + '">' + icon("trophy") + T("Rangliste") + "</a>"
      : '<button type="button" class="plain" data-do="ranked" data-id="' + o.id + '" aria-label="' + T("In die Rangliste") + '">' + icon("trophy") + T("Rangliste") + "</button>";
  }
  function rankLine(o) {
    return o.rank ? '<div class="rankline"><label>' + T("Platz") + " " + placeOf(o) + '</label><button type="button" class="more quietly" data-do="ranked" data-id="' + o.id + '" aria-label="' + T("Entfernen") + ", " + T("Rangliste") + '">' + T("Entfernen") + "</button></div>" : "";
  }
  function pageFavorites() {
    var all = Store.all().filter(function (i) { return i.fav; }).sort(newest), who = demo ? [] : Store.people();
    return backButton() + head(T("Favoriten")) + (all.length ? KINDS.map(function (k) {
      var mine = all.filter(function (i) { return i.kind === k; });
      return mine.length ? "<h2>" + T(MANY[k]) + '</h2><div class="grid">' + mine.map(tile).join("") + "</div>" : "";
    }).join("") : '<p class="quiet">' + T("Tippe bei einem Titel oben rechts auf das Herz, dann steht er hier.") + "</p>") + (who.length ? "<h2>" + T("Personen") + "</h2>" + faces(who) : "");
  }
  // Erst 5 Titel, aufgeklappt alle. Jeder Titel hat einen festen Platz von 1 bis 500, dazwischen darf etwas frei bleiben.
  // Zum Ansehen stehen nur Zahlen da. Felder und Pfeile kommen erst mit „Bearbeiten“.
  function ranking(kind, best, sorting) {
    var all = view.ranks[kind] || sorting, show = all ? best : best.slice(0, 5), last = 0;
    return '<ol class="rank' + (sorting ? " sorting" : "") + '">' + show.map(function (o) {
      var podium = !sorting && o.rank <= 3, html = "";
      for (var free = last + 1; !sorting && free <= 3 && free < o.rank; free++) html += '<li class="podium p' + free + ' open">' + T("Platz {0} ist frei", free) + "</li>";
      last = o.rank;
      return html + '<li data-flip="' + o.id + '"' + (podium ? ' class="podium p' + o.rank + '"' : "") + ">" + (sorting ? '<span class="grip" data-grip="' + o.id + '" aria-hidden="true">' + icon("grip") + "</span>" + placeOf(o) : "") + '<a href="' + link("t/" + o.id) + '">' + (podium || sorting ? "" : '<b class="nr">' + o.rank + "</b> ") + cover(o, "tiny")
        + "<strong>" + (podium ? "<b>" + o.rank + "</b> " : "") + esc(o.title) + "</strong></a>"
        + (sorting ? '<div class="moves"><button type="button" class="round" aria-label="' + esc(T("{0} höher", o.title)) + '" data-do="rank" data-v="-1" data-id="' + o.id + '"' + (o.rank > 1 ? "" : " disabled") + ">" + icon("up") + "</button>"
        + '<button type="button" class="round" aria-label="' + esc(T("{0} tiefer", o.title)) + '" data-do="rank" data-v="1" data-id="' + o.id + '"' + (o.rank < Store.PLACES ? "" : " disabled") + ">" + icon("down") + "</button></div>" : "") + "</li>";
    }).join("") + "</ol>" + (best.length > 5 && !sorting ? '<button type="button" class="more all ranks" aria-expanded="' + !!all + '" data-do="ranks" data-v="' + kind + '">' + (all ? T("Nur die ersten 5 zeigen") : T("Alle {0} Titel zeigen", best.length)) + icon(all ? "up" : "down") + "</button>" : "");
  }
  function pageTitle(id) {
    var o = Store.get(id);
    if (!o) return empty(T("Diesen Titel gibt es nicht mehr"), T("Er wurde vielleicht gelöscht."));
    var next = nextUp(o), facts = [info(o), size(o), o.minutes ? T("{0} Minuten", o.minutes) : "", RUN[o.run] ? T(RUN[o.run]) : ""].filter(Boolean).join(", ");
    return '<div class="one"><div class="mini"><button type="button" class="round" data-do="back" aria-label="' + T("Zurück") + '">' + icon("back") + "</button>" + cover(o, "tiny") + '<strong aria-hidden="true">' + esc(o.title) + "</strong></div>"
      + '<div class="hero"><div class="glow" aria-hidden="true">' + cover(o, "behind") + "</div>" + backButton() + heart(o.fav, "fav", id) + '<div class="head">' + cover(o, "big") + '<div class="about"><h1>' + esc(o.title) + "</h1><p>" + facts + (o.by ? "<br>" + esc(o.by) : "") + (o.genres.length ? "<br>" + esc(o.genres.map(T1).join(", ")) : "") + "</p></div></div></div>"
      + '<div class="duo">' + rankButton(o) + trailer(o) + listButton(o) + "</div>" + rankLine(o) + '<h2 class="hidden">' + T("Status") + "</h2>" + statusRow(o)
      + (UNIT[o.kind] ? "<h2 class=\"sub\">" + T("Fortschritt") + "</h2><div class=\"steps\">"
        + '<button type="button" class="round" aria-label="' + T("Eins zurück") + '" data-do="step" data-id="' + id + '" data-v="-1">' + icon("minus") + "</button><label>" + T(UNIT[o.kind])
        + ' <input type="number" inputmode="numeric" min="0" value="' + o.now + '" data-change="now" data-id="' + id + '">' + (o.total ? " " + T("von {0}", o.total) : "") + "</label>"
        + '<button type="button" class="round" aria-label="' + T("Eins weiter") + '" data-do="step" data-id="' + id + '" data-v="1">' + icon("plus") + "</button></div>" + bar(o) + (next ? '<p class="next"><span>' + T("Als Nächstes: {0}", episodeName(next)) + "</span>" + (next.title ? '<strong lang="en">' + esc(next.title) + "</strong>" : "") + "</p>" : "") : "")
      + shots(o) + '<div id="episodes">' + episodeBox(o) + "</div>"
      + "<h2 class=\"sub\" id=\"rated\">" + (o.rating ? T("Bewertung: {0} von 10", o.rating) : T("Bewertung")) + '</h2>' + starRow(o)
      + (o.state === "Completed" ? '<h2 class="sub"><label for="done">' + T("Beendet am") + '</label></h2><input type="date" id="done" value="' + o.done + '" data-change="done" data-id="' + id + '">' : "")
      + '<h2 class="sub"><label for="note">' + T("Notiz") + '</label></h2><textarea id="note" rows="3" placeholder="' + T("Notiz schreiben") + '" data-type="note" data-id="' + id + '">' + esc(o.note) + "</textarea>"
      + '<div id="dates">' + datesBox(o) + "</div>"
      + '<div id="cast">' + castBox(o) + "</div>"
      + '<div id="info">' + infoBox(o) + "</div>"
      + (o.link ? '<p><a class="more" href="' + esc(o.link) + '" target="_blank" rel="noopener noreferrer">' + icon("link") + T("Seite zum Titel öffnen") + "</a></p>" : "")
      + '<details><summary>' + T("Angaben ändern") + '</summary><form data-form="edit" data-id="' + id + '">' + fields(o) + '<button class="primary">' + T("Speichern") + '</button></form></details>'
      + '<button type="button" class="danger" data-do="remove" data-id="' + id + '">' + icon("trash") + T("Titel löschen") + "</button></div>";
  }

  function statusRow(o) { // die Markierung gleitet beim Wechsel, siehe before()
    return '<div class="seg slide" role="group" aria-label="' + T("Status") + '"><i data-slide="' + o.id + '" style="transform:translateX(' + STATES.indexOf(o.state) * 100 + '%)"></i>' + STATES.map(function (s) {
      return '<button type="button"' + EN + ' aria-pressed="' + (s === o.state) + '" data-do="state" data-id="' + o.id + '" data-v="' + s + '">' + T(s) + "</button>";
    }).join("") + "</div>";
  }

  // ---------- Trailer und Bilder ----------
  // Der Trailer wird bei YouTube gesucht, so passt die Sprache und es wird vor dem Tipp nichts von dort geladen.
  function trailer(o) {
    if (["Film", "Serie", "Anime", "Spiel"].indexOf(o.kind) < 0) return "";
    var words = [o.title, String(o.year).slice(0, 4), o.kind === "Film" ? "" : T(o.kind), T("Trailer Deutsch")].filter(Boolean).join(" ");
    return '<a class="plain" target="_blank" rel="noopener noreferrer" href="https://www.youtube.com/results?search_query=' + encodeURIComponent(words) + '">' + icon("play") + T("Trailer") + '<i class="hidden"> ' + T("Trailer auf YouTube") + "</i></a>";
  }
  // Szenenbilder gibt es bei TVmaze je Folge. Damit nichts verraten wird, nur aus gesehenen Folgen, sonst aus den ersten drei.
  function shots(o) {
    var got = shows[o.id], all = got && got.list || [], known = hasEpisodes(o) && o.total === all.length ? o.now : 0, pick = [];
    var from = all.slice(0, known || 3).filter(function (e) { return e.image; });
    if (!from.length) return "";
    for (var n = 0, most = Math.min(from.length, 12); n < most; n++) pick.push(from[Math.floor(n * from.length / most)]);
    return '<h2 class="sub">' + T("Bilder") + '</h2><div class="shots" role="group" tabindex="0" aria-label="' + T("Bilder") + '">' + pick.map(function (e) {
      return '<figure><div class="shot"><img loading="lazy" referrerpolicy="no-referrer" src="' + esc(e.image) + '" alt=""></div><figcaption>' + seasonName(e.season) + ", " + T("Folge {0}", e.number) + "</figcaption></figure>";
    }).join("") + '</div><p class="quiet source">' + T(known ? "Nur aus Folgen, die du schon gesehen hast. Bilder: {0}" : "Aus den ersten Folgen. Bilder: {0}", out(got.link, "TVmaze")) + "</p>";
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
  function seasonName(n) { n = Number(n) || 0; return T(n > 1900 ? "Jahr {0}" : "Staffel {0}", n); } // manche Serien zählen nach Jahren
  function dateText(d, how) {
    var p = d.split("-").map(Number);
    if (LANG === "de" && !how) return p.slice().reverse().join(".");
    try { return new Date(p[0], p[1] - 1, p[2]).toLocaleDateString(LANG === "en" && /^en/.test(navigator.language) ? navigator.language : LANG, how || { day: "numeric", month: "short", year: "numeric" }); } catch (e) { return d; }
  }
  function episodeBox(o) {
    var got = shows[o.id], fold = unfold[o.id] || {};
    if (!hasEpisodes(o) || !got) return "";
    var head = "<h2 class=\"sub\">" + T("Staffeln und Folgen") + "</h2>";
    if (got.wait) return head + '<p class="quiet">' + T("Wird geladen…") + '</p>';
    if (got.error) return head + '<p class="quiet">' + T("Die Folgen lassen sich gerade nicht laden.") + ' <button type="button" class="more" data-do="episodes" data-id="' + o.id + '">' + T("Noch einmal versuchen") + '</button></p>';
    if (!got.list.length) return "";
    if (!unfold[o.id]) fold = unfold[o.id] = { season: got.list[Math.min(o.now, got.list.length - 1)].season }; // die Staffel mit der nächsten Folge
    var can = o.total === got.list.length, today = Store.today(); // sonst passt der Fortschritt nicht zu dieser Zählung
    return head + '<div class="seasons">' + inSeasons(got.list).map(function (s) {
      var seen = Math.max(0, Math.min(o.now - s.from, s.list.length)), on = fold.season === s.season, end = s.from + s.list.length;
      return '<section><button type="button" class="season" aria-expanded="' + on + '" data-do="season" data-id="' + o.id + '" data-v="' + s.season + '"><strong>' + seasonName(s.season) + "</strong><span>"
        + (can && seen ? T("{0} von {1} gesehen", seen, s.list.length) : amount(s.list.length, "Folge", "Folgen")) + "</span>" + icon(on ? "up" : "down") + "</button>"
        + (on ? (can && seen < s.list.length ? '<button type="button" class="more" data-do="seen" data-id="' + o.id + '" data-v="' + end + '">' + icon("check") + T("Ganze Staffel gesehen") + "</button>" : "")
          + "<ol>" + s.list.map(function (e, n) {
            var nr = s.from + n + 1, done = nr <= o.now, more = fold.episode === nr, late = e.date > today;
            var name = T("Folge {0}", e.number || n + 1), when = e.date ? (late ? T("ab {0}", dateText(e.date)) : dateText(e.date)) : T("noch ohne Termin");
            return '<li><div class="episode"><button type="button" class="about" aria-expanded="' + more + '" data-do="episode" data-id="' + o.id + '" data-v="' + nr + '"><span>' + name + ", " + when + "</span><strong>" + esc(e.title || name) + "</strong></button>"
              + (can ? '<button type="button" class="round' + (done ? " on" : "") + '" aria-pressed="' + done + '" aria-label="' + T("{0} gesehen", name) + '" data-do="seen" data-id="' + o.id + '" data-v="' + (o.now === nr ? nr - 1 : nr) + '">' + icon("check") + "</button>" : "") + "</div>"
              + (more ? '<div class="plot">' + (e.image ? '<div class="shot"><img referrerpolicy="no-referrer" src="' + esc(e.image) + '" alt=""></div>' : "") + (e.text ? '<p lang="en">' + esc(e.text) + '</p>' + (LANG === "en" ? "" : translate(e.text, o.title))
                : '<p class="quiet">' + T("Zu dieser Folge gibt es noch keinen Text.") + '</p>') + "</div>" : "") + "</li>";
          }).join("") + "</ol>" : "") + "</section>";
    }).join("") + '</div><p class="quiet source">' + T("Folgen: {0}, Lizenz {1}", out(got.link, "TVmaze"), BYSA) + "</p>";
  }
  function learn(id, r) { // was die Folgenliste über den Titel verrät
    var now = Store.get(id), all = r.list.length;
    if (!now || !all) return;
    // Nur bei sicherer Zuordnung die gespeicherte Zahl berichtigen, sonst nur eine fehlende ergänzen.
    Store.setInfo(id, Object.assign(r.sure ? { show: r.show, run: r.run } : {}, r.sure || !now.total ? { total: all, seasons: r.seasons, now: Math.min(now.now, all) } : {}, now.cover ? {} : { cover: r.cover || "" }, r.text && now.text.length < 80 ? { text: r.text } : {}));
    keepEpisodes(id, r);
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
      shows[id] = r;
      learn(id, r);
      show();
    }, function () { shows[id] = { error: true }; show(); });
  }
  // Beim Manga: wann er erschien, wann er endete und welche Anime daraus wurden.
  function datesBox(o) {
    if (o.kind !== "Manga" || demo || !o.began && !o.ended && !o.adapted && !o.animes.length) return "";
    function day(d) { return d.length === 4 ? d : dateText(d); }
    function row(name, value) { return "<li><span>" + name + "</span><strong>" + value + "</strong></li>"; }
    var to = o.reach.split("/"), now = Store.today();
    return '<h2 class="sub">' + T("Erscheinung und Anime") + '</h2><ul class="scores dates">' + (o.began ? row(T("Start der Reihe"), day(o.began)) : "")
      + (o.run === "fertig" ? row(T("Abgeschlossen"), o.ended ? day(o.ended) : T("Ja")) : o.run === "pausiert" ? row(T("Pausiert"), o.ended ? T("seit {0}", day(o.ended)) : T("Ja")) : o.run ? row(T("Abgeschlossen"), T("Nein, läuft noch")) : "")
      + o.animes.map(function (a) { return row((a.film ? T("Anime-Film") : T("Anime")) + ": " + esc(a.name), a.film ? day(a.from) : a.to && a.to <= now ? T("{0} bis {1}", day(a.from), day(a.to)) : T(a.from > now ? "ab {0}" : "seit {0}", day(a.from))); }).join("")
      + (o.animes.length ? "" : o.adapted === "nein" ? row(T("Anime"), T("Bisher keiner")) : o.adapted === "ja" ? row(T("Anime"), T("Ja, Datum unbekannt")) : "")
      + (to[1] ? row(T("Anime reicht bis"), T("Band {0}, Kapitel {1}", to[0], to[1])) : "") + "</ul>"
      + '<p class="quiet source">' + T("Angaben: {0}", out("https://mangabaka.org", "MangaBaka") + (o.animes.length ? ", " + out("https://www.wikidata.org", "Wikidata") + ", " + out("https://www.tvmaze.com", "TVmaze") : "")) + "</p>";
  }
  function loadAnimes(id) { // einmal im Monat, denn neue Umsetzungen sind selten
    var o = Store.get(id);
    if (!o || Date.now() - o.animesAt < 2592000000) return;
    Sources.animes(o).then(function (r) {
      var now = Store.setInfo(id, { animes: r, animesAt: Date.now() }), box = document.getElementById("dates");
      if (now && box && path() === "t/" + id) box.innerHTML = datesBox(now);
    }, function () { /* beim nächsten Öffnen wieder */ });
  }
  function loadManga(id) { // Kapitelzahl beim Öffnen auffrischen, einmal je Start der App
    var o = Store.get(id);
    if (demo || !o || o.kind !== "Manga" || mangaDone[id]) return;
    mangaDone[id] = true;
    Sources.manga(o).then(function (r) {
      if (mangaFound(id, r) && path() === "t/" + id && !typing()) draw(true);
      loadAnimes(id);
    }, function () { mangaDone[id] = false; });
  }
  // Die Quelle nennt nur die Kapitelzahl, kein Datum. Neu ist, was seit dem letzten Nachsehen dazukam.
  function mangaFound(id, r) {
    var now = Store.get(id), f = r.found, change = {}, was = now && now.total;
    if (!now || !f.total && !f.volumes && !f.run) return false;
    ["total", "volumes"].forEach(function (k) { if (f[k] && (r.sure || !now[k])) change[k] = f[k]; });
    if (f.run) change.run = f.run;
    if (!now.cover && f.cover) change.cover = f.cover;
    if (!now.by && f.by) change.by = f.by;
    if (f.text && now.text.length < 80) change.text = f.text;
    if (f.began || f.adapted) ["began", "ended", "adapted", "reach"].forEach(function (k) { change[k] = f[k]; });
    Store.setInfo(id, change);
    var list = ((news.own[id] || {}).list || []).filter(function (e) { return e.date >= shift(-30); });
    if (was && change.total > was) list = [{ date: shift(0), from: list.length ? list[0].from : was + 1, to: change.total }];
    news.own[id] = { at: Date.now(), list: list };
    keepNews();
    return true;
  }
  function keepNews() { try { localStorage.setItem(NEWS, JSON.stringify(news.own)); } catch (e) { /* nicht schlimm */ } }
  var mangaDone = {};
  function typing() { return /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName); }
  var castDone = {};
  function loadCast(id) {
    var o = Store.get(id);
    if (demo || !o || !o.src || o.cast.length || castDone[id]) return;
    castDone[id] = true;
    Sources.cast(o).then(function (r) {
      var now = r.length && Store.setInfo(id, { cast: r }), box = document.getElementById("cast");
      if (now && box && path() === "t/" + id) box.innerHTML = castBox(now);
    }, function () { castDone[id] = false; });
  }
  function castBox(o) {
    if (!o.cast.length || demo) return "";
    return "<h2 class=\"sub\">" + (o.kind === "Manga" || o.kind === "Buch" ? T("Geschrieben und gezeichnet") : T("Besetzung und Macher")) + '</h2><div class="cast">' + o.cast.map(function (p) { return face(p); }).join("") + "</div>";
  }
  function scoreText(v) { // gespeichert wird "8,8 von 10"
    return LANG === "de" ? v : (LANG === "en" ? v.replace(",", ".") : v).replace(" von ", "/");
  }
  function translateLink(text) { return '<a class="more" target="_blank" rel="noopener noreferrer" href="https://translate.google.com/?sl=en&amp;tl=' + LANG + '&amp;op=translate&amp;text=' + encodeURIComponent(text) + '">' + T("Auf Deutsch übersetzen") + "</a>"; }
  // Steht immer direkt hinter dem Absatz mit dem englischen Text.
  function translate(text, name) {
    if (!window.Translate || !Translate.able) return translateLink(text);
    return '<div class="trans" data-name="' + esc(name) + '"><button type="button" class="more" data-do="translate">' + T("Auf Deutsch übersetzen") + "</button>"
      + (Translate.installed() ? "" : '<p class="quiet">' + T("Beim ersten Mal lädt die App dafür einmal {0} MB. Danach geht es auch ohne Internet, und der Text bleibt auf deinem Gerät.", Translate.size) + "</p>") + "</div>";
  }
  function translated(box, text) { // zeigt die Übersetzung an Stelle des Originals
    var p = box.previousElementSibling;
    box.english = box.english || p.textContent;
    p.textContent = text;
    p.setAttribute("lang", LANG);
    box.innerHTML = '<p class="quiet">' + T("Auf deinem Gerät übersetzt, kann Fehler enthalten.") + '</p><button type="button" class="more" data-do="original">' + T("Original zeigen") + "</button>";
  }
  function runTranslation(box, byHand) {
    var p = box.previousElementSibling, text = box.english || p.textContent;
    if (Translate.known(text)) return translated(box, Translate.known(text));
    if (byHand) {
      box.innerHTML = '<p class="quiet" role="status">' + (Translate.installed() ? T("Wird übersetzt…") : T("Übersetzer wird geladen… {0} %", 0)) + '</p>';
      Translate.onPart(function (n) {
        var note = box.querySelector("[role=status]");
        if (note) note.textContent = n < 1 ? T("Übersetzer wird geladen… {0} %", Math.floor(n * 100)) : T("Wird übersetzt…");
      });
    }
    Translate.run(text, box.getAttribute("data-name")).then(function (t) {
      if (!document.body.contains(box)) return;
      translated(box, t);
      if (byHand) { say(T("Übersetzt")); box.querySelector("button").focus({ preventScroll: true }); }
    }, function () {
      if (byHand && document.body.contains(box)) box.innerHTML = '<p class="quiet">' + T("Der Übersetzer lässt sich gerade nicht starten.") + "</p>" + translateLink(text);
    });
  }
  // Ist der Übersetzer schon auf dem Gerät, übersetzt die App englische Texte von selbst.
  if (window.Translate && Translate.able && window.MutationObserver) new MutationObserver(function () {
    if (!Translate.installed()) return;
    [].forEach.call($main.querySelectorAll('.trans [data-do="translate"]'), function (b) {
      var box = b.parentNode;
      if (box.busy || box.keep) return;
      box.busy = true;
      runTranslation(box);
    });
  }).observe($main, { childList: true, subtree: true });
  function infoBox(o) {
    var story = o.about || o.text, english = LANG !== "en" && (/^https:\/\/en\./.test(o.about && o.aboutLink) || !o.about && (story.match(/\b(the|and|of|his|her|with|is)\b/gi) || []).length > 3);
    return (o.scores.length ? '<h2 class="sub">' + T("Bewertungen anderer") + '</h2><ul class="scores">' + o.scores.map(function (s) {
        return "<li><span>" + esc(s.by) + "</span><strong>" + esc(scoreText(s.value)) + "</strong>" + (s.at ? "<small>" + esc(s.at.indexOf("Stand ") ? T(s.at) : T("Stand {0}", s.at.slice(6))) + "</small>" : "") + "</li>";
      }).join("") + "</ul>" : "")
      + (story ? '<h2 class="sub">' + T("Worum es geht") + '</h2><p class="story"' + (english ? ' lang="en"' : "") + ">" + esc(story) + "</p>" + (english ? translate(story, o.title) : "") : "")
      + (!o.cover && o.logo ? '<p class="quiet source">' + T("Schriftzug: {0}", out("https://commons.wikimedia.org/wiki/File:" + encodeURIComponent(o.logo), "Wikimedia Commons")) + "</p>" : "")
      + (o.about ? '<p class="quiet source">' + T("Text: {0}, Lizenz {1}", out(o.aboutLink, "Wikipedia"), BYSA) + "</p>" : "");
  }
  // Beim Öffnen eines Titels nachladen, danach reicht einmal im Monat. Ohne Netz bleibt alles, wie es ist.
  var asking = {}, LOGOS = 1798403400000, PLOTS = 1798504459554; // was vor 1.3 und vor 1.19 geladen wurde, kennt noch keine Schriftzüge, keine Handlung und keine Bilder von Podcasts
  // Gespeicherte Mangabände ohne Bild bekommen das Cover ihrer Reihe, beim Öffnen und nach und nach beim Start.
  var VOLUME = /(?:, (?:Band|Volume|Tome|Tomo|Cilt)| Bd\.?) ?\d+$/, artTried = {};
  function loadSeriesArt(id) {
    var o = Store.get(id);
    if (demo || !o || o.cover || o.kind !== "Buch" && o.kind !== "Manga" || !VOLUME.test(o.title) || artTried[id]) return Promise.resolve();
    artTried[id] = true;
    return Sources.series(o.title, o.by).then(function (s) {
      var now = Store.get(id);
      if (!s || !s.cover || !now || now.cover) return;
      Store.setInfo(id, { cover: s.cover });
      volumeToManga(Store.get(id));
      if (path() === "t/" + id && !typing()) draw(true); else renew(Store.get(id));
    }, function () { artTried[id] = false; });
  }
  // Bis 1.35 kamen Mangabände per ISBN zu den Büchern. Wer schon mittendrin ist oder einen Platz in der Rangliste hat, bleibt, wie er ist.
  function volumeToManga(o) {
    if (o.kind !== "Buch" || !VOLUME.test(o.title) || !/mangabaka/.test(o.cover) || o.rank || o.now && o.state !== "Completed") return;
    Store.setInfo(o.id, { kind: "Manga", total: null, now: 0 });
  }
  function moveVolumes() { // einmal, danach gilt, was jemand selbst einstellt
    try {
      if (localStorage.getItem("media-manager-baende")) return;
      localStorage.setItem("media-manager-baende", "1");
    } catch (e) { return; }
    Store.all().slice().forEach(volumeToManga);
  }
  function fillSeriesArt() {
    var next = Store.all().filter(function (o) { return !o.cover && VOLUME.test(o.title) && artTried[o.id] === undefined; })[0];
    if (next) loadSeriesArt(next.id).then(function () { setTimeout(fillSeriesArt, 1500); });
  }
  function loadInfo(id) {
    var o = Store.get(id);
    if (demo || !o || asking[id] || (o.lang || "de") === LANG && Date.now() - o.checked < 2592000000 && o.checked > PLOTS) return;
    asking[id] = true;
    var bare = !o.cover;
    Sources.info(o).then(function (r) {
      asking[id] = !r.complete; // nach einem Fehler erst beim nächsten Start der App noch einmal fragen
      // Nach einem Wechsel der Sprache keinen Text in der alten stehen lassen.
      if ((o.lang || "de") !== LANG && r.complete && !r.found.about) r.found.about = r.found.aboutLink = "";
      if (r.complete) r.found.lang = LANG;
      Store.setInfo(id, r.found, r.complete);
      var box = document.getElementById("info");
      if (box && path() === "t/" + id) box.innerHTML = infoBox(Store.get(id) || o);
      if (bare && (r.found.logo || r.found.cover)) [].forEach.call(document.querySelectorAll('[data-cover-of="' + id + '"]'), function (c) { c.outerHTML = cover(Store.get(id) || o, c.getAttribute("data-size")); });
    });
  }
  // Titel ohne Bild nach und nach ergänzen, langsam, damit Wikidata nicht bremst.
  function fillLogos() {
    var next = Store.all().filter(function (o) { return o.src && !o.cover && !asking[o.id] && (o.kind === "Podcast" ? o.checked < PLOTS : !o.logo && o.checked < LOGOS); })[0];
    if (!next || demo) return;
    loadInfo(next.id);
    setTimeout(fillLogos, 6000);
  }
  function fields(o) {
    function f(name, label, value, type) { return "<label>" + T(label) + '<input name="' + name + '" type="' + (type || "text") + '"' + (type === "number" ? ' min="0" inputmode="numeric"' : "") + (name === "title" ? " required" : "") + ' value="' + esc(value) + '"></label>'; }
    return f("title", "Titel", o.title) + '<label>' + T("Kategorie") + '<select name="kind">' + KINDS.map(function (k) { return '<option value="' + k + '"' + (k === o.kind ? " selected" : "") + ">" + T(k) + "</option>"; }).join("") + "</select></label>"
      + f("year", T("Jahr"), o.year) + f("total", T("Gesamt (Folgen, Kapitel, Seiten oder Stunden)"), o.total, "number") + f("genres", T("Genres, mit Komma getrennt"), (o.genres || []).map(T1).join(", "))
      + f("where", T("Wo verfügbar"), o.where) + pictureField(o) + f("cover", Own ? T("Oder die Adresse eines Bildes im Internet") : T("Adresse eines Cover-Bildes"), o.cover, "url") + f("link", T("Link"), o.link, "url");
  }

  // Eigenes Bild vom Gerät. Bis zum Speichern liegt es nur in view.picture, "" heißt entfernen.
  function pictureField(o) {
    if (!Own) return "";
    var id = o.id || "new", mine = view.picture && view.picture.id === id ? view.picture.data : Own.get(o.id);
    return '<div class="picture" role="group" aria-label="' + T("Bild") + '">' + (mine ? '<div class="cover small"><img src="' + mine + '" alt="' + T("Dein Bild") + '"></div>' : "")
      + '<div><strong>' + T("Eigenes Bild") + '</strong><label class="plain file">' + (mine ? T("Anderes Bild wählen") : T("Bild vom Gerät wählen")) + '<input type="file" accept="image/*" data-change="picture" data-id="' + esc(id) + '"></label>'
      + (mine ? '<button type="button" class="more" data-do="no-picture" data-id="' + esc(id) + '">' + T("Bild entfernen") + '</button>' : '<span class="quiet">' + T("Es wird verkleinert und bleibt nur auf deinem Gerät.") + '</span>') + "</div></div>";
  }
  function drawPicture(id) {
    var box = document.querySelector(".picture");
    if (!box) return;
    box.outerHTML = pictureField(id === "new" ? {} : Store.get(id) || {});
    var pick = document.querySelector(".picture input");
    if (pick) pick.focus({ preventScroll: true });
  }
  // ---------- Hinzufügen und Stöbern ----------
  function pageAdd() { // drei Wege: suchen, scannen, selbst eintragen
    var hand = view.way === "hand";
    function way(on, act, v, ic, text) { return '<button type="button" ' + (act === "way" ? 'aria-pressed="' + on + '" ' : "") + 'data-do="' + act + '" data-v="' + v + '">' + icon(ic) + "<span>" + text + "</span></button>"; }
    return '<h1>' + T("Titel hinzufügen") + '</h1><div class="ways">' + way(!hand, "way", "", "search", T("Suchen")) + (demo || !window.Scanner ? "" : way(false, "scan", "", "barcode", T("ISBN scannen"))) + way(hand, "way", "hand", "pen", T("Von Hand eintragen")) + "</div>"
      + (hand ? (demo ? "" : '<a class="row" href="' + link("e/sicherung") + '">' + icon("rows") + T("Viele Titel auf einmal? Listen von IMDb, Letterboxd oder MyAnimeList übernehmen") + icon("right") + "</a>") + '<form class="hand" data-form="new">' + fields({ title: view.q, kind: view.kind || "Film" }) + '<button class="primary">' + T("Zur Watchlist hinzufügen") + "</button></form>"
        : '<label class="search">' + icon("search") + '<input type="search" id="q" placeholder="' + T("Titel oder Person suchen") + '" aria-label="' + T("Titel oder Person suchen") + '" autocomplete="off" autocorrect="off" enterkeyhint="search" value="' + esc(view.q) + '"></label>'
          + '<div class="chips swipe" data-swipe="find">' + chip(T("Alle"), !view.kind, "kind", "") + KINDS.map(function (k) { return chip(T(MANY[k]), view.kind === k, "kind", k); }).join("") + '</div><div id="hits"></div>');
  }
  function ghosts(n) {
    var one = '<div class="ghost"><i></i><div><u></u><u></u></div></div>', all = "";
    while (n--) all += one;
    return '<span class="hidden">' + T("Wird geladen…") + '</span><div class="hits ghosts" aria-hidden="true">' + all + "</div>";
  }
  // Versteht "Filme mit Brad Pitt", "Dark Serie" oder "Dune 2021". Gibt es einen Titel, der genau so heißt, gilt der.
  var KINDWORDS = { Film: ["film", "filme", "filmen", "kinofilm"], Serie: ["serie", "serien"], Anime: ["anime", "animes"], Manga: ["manga", "mangas"], Buch: ["buch", "bucher", "buchern", "roman", "romane"], Podcast: ["podcast", "podcasts"], Spiel: ["spiel", "spiele", "spielen", "videospiel", "videospiele"] };
  var LINKS = /^(mit|von|vom|uber|namens|heisst|by|with|about|de|avec|con|di|ile)$/;
  function kindOf(w) { return KINDS.filter(function (k) { return LANG === "de" && KINDWORDS[k].indexOf(w) >= 0 || w === fold(T(k)) || w === fold(T(MANY[k])); })[0] || ""; }
  function titled(q) { // heißt ein bekannter Titel genau so?
    var want = nameWords(q).join(" ");
    return ["Film", "Spiel", "Podcast"].some(function (k) { return window.KATALOG && Sources.near(k, q).some(function (h) { return nameWords(h.title).join(" ") === want; }); })
      || KINDS.some(function (k) { return (BELIEBT[k] || []).some(function (h) { return nameWords(h.title).join(" ") === want; }); });
  }
  var meant = {};
  function understand(raw) {
    raw = raw.trim();
    if (meant[raw]) return meant[raw];
    var number = window.Scanner && Scanner.isbn(raw);
    if (number) return (meant[raw] = { q: number, kind: "Buch", year: "" });
    var out = { q: raw, kind: "", year: "" }, w = raw.split(/\s+/), kind, y;
    if (w.length > 1 && w.length < 12 && view.exact !== raw && !titled(raw)) {
      if ((kind = kindOf(fold(w[0]))) || /^(alles|titel|everything)$/i.test(w[0]) && LINKS.test(fold(w[1]))) {
        w = w.slice(LINKS.test(fold(w[1])) && w.length > 2 ? 2 : 1);
      } else if ((kind = kindOf(fold(w[w.length - 1])))) {
        w = w.slice(0, -1);
        if (w.length > 1 && /^(der|die|das|als)$/i.test(w[w.length - 1])) w = w.slice(0, -1);
      }
      y = /^\(?((19|20)\d\d)\)?$/.exec(w[w.length - 1]);
      if (w.length > 1 && y && Number(y[1]) <= new Date().getFullYear() + 2 && !titled(w.join(" "))) { out.year = y[1]; w = w.slice(0, -1); }
      if (w.join(" ").length > 1) { out.q = w.join(" "); out.kind = kind || ""; } else out.year = "";
    }
    return (meant[raw] = out);
  }
  function fit(h, q) { // wie gut passt der Titel: 3 genau, 2 fängt so an, 1 alle Wörter kommen vor
    var t = nameWords(h.title).join(" "), want = nameWords(q).join(" ");
    return t === want ? 3 : t.indexOf(want + " ") === 0 ? 2 : want.split(" ").every(function (w) { return (" " + t).indexOf(" " + w) >= 0; }) ? 1 : 0;
  }
  function markKind() { each('[data-swipe="find"] .chip', function (c) { c.setAttribute("aria-pressed", c.getAttribute("data-v") === view.kind); }); }
  var turn = 0, timer, typo = {};
  function search() {
    if (window.Scanner && Scanner.isbn(view.q) && view.kind && view.kind !== "Buch") { view.kind = ""; markKind(); } // eine ISBN ist immer ein Buch, egal was gewählt war
    var u = understand(view.q), mine = ++turn, q = u.q, only = view.kind || u.kind, kinds = (only ? [only] : KINDS).filter(function (k) { return Sources.search[k]; });
    if (q.length === 1) return;
    kinds.forEach(function (k) {
      var key = k + "|" + q.toLowerCase();
      if (view.hits[key] && !view.hits[key].error && !view.hits[key].part) return;
      view.hits[key] = { wait: true, list: q && window.KATALOG && KATALOG[k] ? Sources.near(k, q) : [] };
      Sources.search[k](q, function (l) { view.hits[key] = { wait: true, early: true, list: l }; if (mine === turn) drawHits(); }).then(function (r) { view.hits[key] = { part: r.part, list: r.filter(function (h) { return h.title; }) }; }, function () { view.hits[key] = { error: true }; })
        .then(function () { if (mine === turn) drawHits(); });
    });
    lookUp(q);
    drawHits();
    if (q.length > 4 && !typo[q]) setTimeout(function () { // erst zeigen, dann rechnen
      if (mine !== turn) return;
      typo[q] = Sources.alike(q, famous().map(function (p) { return p.name; })).filter(function (t) { return nameWords(t).join(" ") !== nameWords(q).join(" "); });
      if (typo[q].length) drawHits();
    }, 60);
  }
  // Wer einen Namen sucht, sieht auch die Person und ihre Filme, Serien und Bücher.
  // Bekannte Personen liegen in der App. Nach anderen fragt die App nur, wenn es nach Vor- und Nachname aussieht.
  var asked = {};
  function nameWords(t) { return fold(t).replace(/[^0-9a-z\u00df-\uffff]+/g, " ").trim().split(" "); }
  function named(p, q) { // ein einzelnes Wort muss ganz im Namen stehen, sonst kommt bei "dark" auch "Darko"
    var has = nameWords(p.name), want = nameWords(q);
    if (want.length === 1) return has[has.length - 1] === want[0]; // nur der Nachname, "Zelda" allein meint selten Zelda Williams
    return want.every(function (w, n) { return has.some(function (h) { return h === w || want.length > 1 && n === want.length - 1 && w.length > 1 && h.indexOf(w) === 0; }); });
  }
  function whole(p, q) { // "Nolan" reicht auch, solange kein Titel so heißt
    var has = nameWords(p.name), want = nameWords(q);
    return want.length > 1 || has.length === 1 || want[0].length > 3 && has[has.length - 1] === want[0] && !titled(q);
  }
  function lookUp(q) {
    var key = fold(q), near;
    if (q.length < 3 || /^\d{13}$/.test(q) || asked[key] && !asked[key].error) return;
    near = nearPeople(q).filter(function (p) { return named(p, q); }).slice(0, 3);
    asked[key] = { near: near.length > 0, list: near };
    if (near.length) { if (whole(near[0], q)) collect(asked[key], 0); return; }
    if (nameWords(q).length < 2 || nameWords(q).length > 4) return;
    asked[key].wait = true;
    Sources.anyone(q).then(function (r) {
      asked[key] = { near: window.pageYOffset < 40, list: r.filter(function (p) { return named(p, q); }).slice(0, 3) };
      asked[key].list.forEach(function (p) { if (!findPerson(p.id)) view.people = (view.people || []).concat(p); });
      if (asked[key].list.length) collect(asked[key], 0);
    }, function () { asked[key] = { error: true, list: [] }; }).then(function () { if (path() === "neu") drawHits(); });
  }
  // Bei mehreren mit gleichem Namen zählt, wer hier Titel hat.
  function collect(who, n) {
    var p = who.list[n];
    who.busy = true;
    function take(l) {
      var was = who.works || [], left;
      l.forEach(function (w) { w.extra = w.roles.map(T1).join(", "); });
      left = was.map(function (o) { return l.filter(function (w) { return same(o, w); })[0]; }).filter(Boolean); // was schon dasteht, behält seinen Platz
      who.busy = false;
      who.star = p;
      who.works = l = left.concat(l.filter(function (w) { return left.indexOf(w) < 0; }));
      view.hits["person|" + p.id] = { list: l };
    }
    Sources.works(p.id, function (l) { take(l); if (path() === "neu") drawHits(); }).then(function (l) {
      if (!l.length && who.list[n + 1]) return collect(who, n + 1);
      take(l);
      if (n) who.list = [p].concat(who.list.filter(function (x) { return x !== p; }));
      if (l.length) loadPerson(p.id); // holt noch die Cover der Serien
    }, function () { who.busy = false; who.error = who.failed = true; }).then(function () { if (path() === "neu") drawHits(); });
  }
  function worksBy(who, kind, q) {
    var full = who && who.star && persons[who.star.id], all = who && who.works || [];
    return all.filter(function (w) { return w.kind === kind; }).map(function (w) { // die Suche nach Titeln kennt oft auch das Cover
      if (full && full.works) w = full.works.filter(function (f) { return f.src === w.src && f.cover; }).map(function (f) { return Object.assign({}, f, { extra: w.extra }); })[0] || w;
      var twin = w.cover ? null : list(kind, q).filter(function (h) { return h.cover && same(h, w); })[0];
      return twin ? Object.assign({}, twin, { extra: w.extra }) : w;
    });
  }
  function personHits(who) {
    if (!who || !who.list.length) return "";
    return "<h2>" + T("Personen") + "</h2>" + who.list.map(function (x) {
      return '<a class="who" href="' + link("p/" + x.id) + '">' + photo(x) + "<span><strong>" + esc(x.name) + "</strong>" + (x.role ? "<br>" + esc(roles(x)) : "") + "</span>" + icon("right") + "</a>";
    }).join("") + (who.busy ? '<p class="quiet busy">' + T("Titel von {0} werden gesucht…", esc(who.list[0].name)) + "</p>" + ghosts(2)
      : who.failed ? '<p class="quiet">' + T("Die Titel von {0} lassen sich gerade nicht laden.", esc(who.list[0].name)) + ' <button type="button" class="more" data-do="again">' + T("Noch einmal versuchen") + "</button></p>" : "");
  }
  function list(kind, q) { var r = view.hits[kind + "|" + (q || "").toLowerCase()]; return r && r.list || []; }
  function same(a, b) { return a.src === b.src || a.kind === b.kind && nameWords(a.title).join(" ") === nameWords(b.title).join(" "); }
  function drawHits() {
    var box = document.getElementById("hits"), u = understand(view.q), q = u.q, only = view.kind || u.kind, low = q.toLowerCase();
    if (!box) return;
    var who = q.length > 2 ? asked[fold(q)] : null, busy = who && (who.busy || who.works && who.works.length);
    var kinds = (only ? [only] : KINDS).filter(function (k) { return Sources.search[k]; }), max = only ? 40 : 4, best = [], fits = !!(who && who.list.length);
    var digits = view.q.replace(/[^0-9Xx]/g, ""), typo_ = window.Scanner && !Scanner.isbn(view.q) && /^\s*(isbn[-: ]*)?[\dXx\s-]+$/i.test(view.q) && digits.length > 8 && digits.length < 15;
    var none = '<p class="quiet">' + T(typo_ ? "Diese ISBN stimmt nicht. Prüfe die Ziffern, sie steht auf der Rückseite über dem Strichcode." : /^\d{13}$/.test(q) ? "Dieses Buch steht in keinem der Verzeichnisse. Such nach dem Titel oder trag es von Hand ein." : "Nichts gefunden. Prüfe die Schreibweise oder trag den Titel von Hand ein.") + "</p>";
    if (typo_) { box.innerHTML = none; return; }
    function sameAs(all) { return function (h) { return !all.some(function (w) { return same(h, w); }); }; }
    var rows = kinds.map(function (k, n) {
      var r = view.hits[k + "|" + low] || { wait: true }, theirs = worksBy(who, k, q), all = r.list || [];
      if (r.wait && !all.length && q.length > 1) all = list(k).filter(function (h) { return (" " + fold(h.title)).indexOf(" " + fold(q)) >= 0; }); // Bekannte Titel liegen in der App, die übrigen kommen gleich dazu
      all = theirs.concat(all.filter(sameAs(theirs))); // zuerst, was von der gesuchten Person ist
      if (u.year) all = all.filter(function (h) { return String(h.year) === u.year; }).concat(all.filter(function (h) { return String(h.year) !== u.year; }));
      var top = q ? all.reduce(function (m, h) { return Math.max(m, fit(h, q)); }, 0) : 0;
      if (top) fits = true;
      if (q && !only && !theirs.length) best = best.concat(all.filter(function (h) { return fit(h, q) === 3; }).slice(0, k === "Buch" ? 1 : 2));
      return { kind: k, n: n, r: r, all: all, theirs: theirs, top: theirs.length ? 4 : top && (k === "Film" || k === "Spiel") && Sources.near(k, q).length > 2 ? top + 0.5 : k === "Buch" && top ? top - 0.6 : top }; // viele bekannte Titel sprechen für diese Art
    });
    best = who && who.works && who.works.length ? [] : best.slice(0, 5);
    // Bücher heißen oft genauso wie etwas Bekannteres. Ist nur ein Buch genau getroffen, steht es unten bei den Büchern.
    if (best.every(function (h) { return h.kind === "Buch"; }) && rows.some(function (x) { return x.kind !== "Buch" && x.top >= 2; })) best = [];
    if (best.length) rows.forEach(function (x) { x.all = x.all.filter(sameAs(best)); });
    // Das Passendste nach oben, aber erst, wenn fast alles da ist. Sonst springt die Liste.
    var ready = !rows.some(function (x) { return x.r.wait && x.kind !== "Buch"; });
    if (q && ready || busy) rows.sort(function (a, b) { return b.top - a.top || a.n - b.n; });
    var parts = rows.map(function (x) {
      var k = x.kind, r = x.r, all = x.all, head = "<h2>" + (q ? T(MANY[k === "Buch" && all.length && all.every(function (h) { return h.kind === "Manga"; }) ? "Manga" : k]) : T("Beliebt: {0}", T(MANY[k]))) + "</h2>";
      if (r.wait && !(all.length && (r.early || x.theirs.length))) {
        if (busy && !all.length && !only) return ""; // bei Namen keine sieben leeren Abschnitte zeigen
        return head + (all.length ? '<div class="hits">' + all.slice(0, max).map(hit).join("") + "</div>" : "") + ghosts(only ? 6 : all.length ? 1 : 2);
      }
      if (r.error && !all.length) return (busy || !fits && typo[q] && typo[q].length) && !only ? "" : head + '<p class="quiet">' + T("{0} lassen sich gerade nicht laden.", T(MANY[k])) + ' <button type="button" class="more" data-do="again">' + T("Noch einmal versuchen") + "</button></p>";
      if (!all.length && !q) return only ? '<p class="quiet">' + T("Gib oben einen Namen ein, um {0} zu suchen.", T(MANY[k])) + "</p>" : "";
      if (!all.length && r.part && only) return head + '<p class="quiet">' + T("Ein Buchverzeichnis antwortet gerade nicht, deshalb fehlt vielleicht etwas.") + ' <button type="button" class="more" data-do="again">' + T("Noch einmal versuchen") + "</button></p>";
      if (!all.length) return only && !(who && who.busy) ? head + none : "";
      return head + '<div class="hits">' + all.slice(0, max).map(hit).join("") + "</div>"
        + (all.length > max ? '<button type="button" class="more all" data-do="kind" data-v="' + k + '">' + T("Mehr {0}", T(MANY[k])) + icon("right") + "</button>" : "");
    }).join("");
    if (best.length) parts = "<h2>" + T("Beste Treffer") + '</h2><div class="hits">' + best.map(hit).join("") + "</div>" + parts;
    var people = personHits(who), note = "";
    parts = who && who.near ? people + (people && parts ? '<div class="gap">' + parts + "</div>" : parts) : parts + people; // wer schon weiter unten liest, dem verrutscht nichts
    if ((u.kind || u.year) && !/^\d{13}$/.test(q)) note = '<p class="quiet meant">' + (u.kind && !view.kind ? T("Suche nach „{1}“ in der Kategorie {0}.", T(MANY[u.kind]), esc(q)) : T("Suche nach „{0}“ aus {1}.", esc(q), u.year)) + ' <button type="button" class="more" data-do="literal">' + T("Genau so suchen") + "</button></p>";
    if (ready && !fits && typo[q] && typo[q].length) note += '<div class="meant"><p class="quiet">' + T("Meintest du:") + '</p><div class="chips">' + typo[q].map(function (t) { return chip(esc(t), false, "meant", esc(t)); }).join("") + "</div></div>";
    if (q && !rows.some(function (x) { return x.r.wait; })) say(amount(rows.reduce(function (n, x) { return n + x.all.length; }, best.length), "Treffer", "Treffer"));
    if (view.scanned && view.scanned === q && rows[0] && !rows[0].r.wait) shelve(rows[0].all.concat(best)[0]);
    box.innerHTML = note + (parts || (who && who.wait ? ghosts(2) : /data-do="meant"/.test(note) ? "" : none)); // nach einer Person wird noch gesucht
  }
  // Gescanntes Buch: Beim ersten Treffer kommt es gleich auf die Watchlist, „Rückgängig“ nimmt es wieder heraus.
  function shelve(h) {
    var code = view.scanned;
    view.scanned = "";
    if (!h) return;
    if (saved(h)) return toast(T("{0} steht schon in deinem Regal.", h.title), T("Öffnen"), function () { open(saved(h).id); });
    setTimeout(function () {
      var b = path() === "neu" && view.q === code && $main.querySelector('[data-do="add"][data-v="' + h.src + '"]');
      if (b) actions.add(b, null, h.src, true);
    }, 0);
  }
  // Das Cover fliegt in einem Bogen in die Leiste zu „Alle Medien“, gescannte Bücher aus der Bildmitte.
  function fly(from, middle) {
    var to = $nav.querySelector('a[href="' + link("alle") + '"] .i'), a, b, e, w = 120;
    if (calmly() || !from || !to) return;
    a = from.getBoundingClientRect(); b = to.getBoundingClientRect();
    if (middle) a = { left: window.innerWidth / 2 - w / 2, top: window.innerHeight * .28, width: w };
    e = document.createElement("div");
    e.className = "flying";
    e.setAttribute("aria-hidden", "true");
    e.style.cssText = "left:" + a.left + "px;top:" + a.top + "px;width:" + a.width + "px";
    e.appendChild(from.cloneNode(true)).className = from.className.replace("tiny", "");
    document.body.appendChild(e);
    var x = b.left + b.width / 2 - a.left - a.width / 2, y = b.top + b.height / 2 - a.top - a.width * .75;
    e.animate([{ transform: middle ? "scale(.8)" : "none", opacity: middle ? 0 : 1 }, { transform: "translate(" + x * .2 + "px," + (middle ? 0 : -30) + "px) scale(1.06)", opacity: 1, offset: .35 }, { transform: "translate(" + x + "px," + y + "px) scale(.12)", opacity: .3 }], { duration: middle ? 600 : 460, easing: "cubic-bezier(.5,0,.3,1)" }).onfinish = function () {
      document.body.removeChild(e);
      to = $nav.querySelector('a[href="' + link("alle") + '"] .i');
      if (to) to.animate([{ transform: "none" }, { transform: "scale(1.3)", offset: .4 }, { transform: "none" }], { duration: 240, easing: "ease-out" });
    };
  }
  // Der Haken nimmt einen Titel wieder von der Watchlist. Angefangenes und Beendetes lässt sich so nicht aus Versehen löschen.
  function offButton(o) { return '<button type="button" class="round on" aria-label="' + esc(T("{0} von der Watchlist nehmen", o.title)) + '" data-do="unlist" data-id="' + o.id + '">' + icon("check") + "</button>"; }
  function hit(h) {
    var have = saved(h);
    return '<div class="hit">' + (have ? '<a class="look" href="' + link("t/" + have.id) + '">' : '<button type="button" class="look" data-do="peek" data-v="' + esc(h.src) + '" aria-haspopup="dialog">') + cover(h, "tiny") + "<div><strong>" + esc(h.title) + "</strong><span>" + info(h) + (size(h) ? "<br>" + size(h) : "") + (h.by ? "<br>" + esc(h.by) : "") + (h.extra ? "<br>" + esc(h.extra) : "") + "</span></div>" + (have ? "</a>" : "</button>")
      + (have && have.state === "Watchlist" ? offButton(have) : have ? '<a class="round on" aria-label="' + esc(T("{0} ist gespeichert, öffnen", h.title)) + '" href="' + link("t/" + have.id) + '">' + icon("check") + "</a>"
        : '<button type="button" class="round" aria-label="' + esc(T("{0} hinzufügen", h.title)) + '" data-do="add" data-v="' + esc(h.src) + '">' + icon("plus") + "</button>") + "</div>";
  }
  // Vor dem Hinzufügen ansehen, ob es der richtige Titel ist. Gespeichert wird dabei nichts.
  function peekSheet() {
    var o = view.peek.o, facts = [info(o), size(o), o.minutes ? T("{0} Minuten", o.minutes) : "", RUN[o.run] ? T(RUN[o.run]) : ""].filter(Boolean).join(", ");
    return '<div class="peek">' + cover(o, "mid") + "<div><p><strong>" + facts + "</strong>" + (o.by ? "<br>" + esc(o.by) : "") + (o.genres.length ? "<br>" + esc(o.genres.map(T1).join(", ")) : "") + (o.extra ? "<br>" + esc(o.extra) : "") + "</p>"
      + (o.link ? '<a class="more" href="' + esc(o.link) + '" target="_blank" rel="noopener noreferrer">' + icon("link") + T("Seite zum Titel öffnen") + "</a>" : "") + "</div></div>"
      + (infoBox(o) || (view.peek.wait ? '<p class="quiet" role="status">' + T("Wird geladen…") + "</p>" : ""));
  }
  function peek(src) {
    var h = findHit(src), mine;
    if (!h) return;
    function whole_(x) { return Object.assign({ id: "", year: "", by: "", text: "", about: "", aboutLink: "", lang: LANG, logo: "", cover: "", link: "", now: 0 }, h, x, { genres: x.genres || h.genres || [], scores: x.scores || [], cast: [], animes: [] }); }
    mine = view.peek = { o: whole_({}), wait: true };
    openSheet(h.title, peekSheet, "peeking", '<button type="button" class="primary" data-do="add" data-v="' + esc(src) + '">' + icon("plus") + T("Zur Watchlist hinzufügen") + "</button>");
    function show() { if (sheet && sheet.html === peekSheet && view.peek === mine) drawSheet(); }
    Sources.details(h).then(function (full_) { mine.o = whole_(full_); show(); return Sources.info(mine.o); }).then(function (r) {
      mine.o = whole_(Object.assign({}, mine.o, r.found, { cover: mine.o.cover || r.found.cover || "" }));
    }).catch(function () { /* dann bleibt, was die Suche weiß */ }).then(function () { mine.wait = false; show(); });
  }
  function saved(h) { return Store.bySrc(h.src) || (h.imdb ? Store.bySrc("imdb:" + h.imdb) : null); }
  function findHit(src) {
    var out = null;
    Object.keys(view.hits).forEach(function (k) { (view.hits[k].list || []).forEach(function (h) { if (h.src === src) out = h; }); });
    return out;
  }

  // ---------- Personen ----------
  function heart(on, action, id) {
    return '<button type="button" class="heart" aria-label="' + T("Favorit") + '" aria-pressed="' + !!on + '" data-do="' + action + '" data-id="' + esc(id) + '">' + icon("heart") + "</button>";
  }
  function photo(p, cls) {
    var n = Number(p.id.slice(1)) % COLORS.length, words = p.name.split(" "), short = words[0].charAt(0) + (words.length > 1 ? words[words.length - 1].charAt(0) : "");
    return '<div class="photo ' + (cls || "") + '" style="background-color:' + COLORS[n] + '"><b aria-hidden="true">' + esc(short) + "</b>"
      + (p.photo ? '<img loading="lazy" src="https://commons.wikimedia.org/wiki/Special:FilePath/' + encodeURIComponent(p.photo) + '?width=' + (cls === "big" ? 500 : 250) + '" alt="">' : "") + "</div>";
  }
  // Aufgaben wie "Regie, Idee" übersetzen. Rollennamen und Beschreibungen bleiben, wie sie sind.
  function roles(p) { return NAMES.about(p.id) || String(p.role || "").split(", ").map(T1).join(", "); }
  function face(p) {
    return '<a class="face" href="' + link("p/" + p.id) + '">' + photo(p) + "<strong>" + esc(p.name) + "</strong>" + (p.role ? "<span>" + esc(roles(p)) + "</span>" : "") + "</a>";
  }
  var persons = {}; // geladene Personenseiten
  function findPerson(id) {
    var known = persons[id] && persons[id].name ? persons[id] : null;
    if (known) return known;
    return Store.person(id) || (view.people || []).concat(BELIEBT.Person || [], famous()).filter(function (p) { return p.id === id; })[0];
  }
  // Bekannte Personen liegen in der App und erscheinen beim Tippen sofort. Alle anderen kommen aus dem Internet dazu.
  var JOB = { a: "Schauspiel", v: "Stimme", r: "Regie", g: "Geschrieben", m: "Manga" }, stars = null;
  function fold(t) { return String(t).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ß/g, "ss").replace(/ı/g, "i"); }
  function famous() {
    if (!window.PERSONEN) return [];
    if (!stars) stars = PERSONEN.split("\n").filter(Boolean).map(function (l) {
      var p = l.split("|");
      return { id: p[0], name: p[1], photo: p[2], role: p[3].split("").map(function (c) { return JOB[c]; }).join(", "), key: " " + fold(p[1]).replace(/[^0-9a-z\u00df-\uffff]+/g, " ") };
    });
    return stars;
  }
  function nearPeople(q) {
    var words = fold(q).replace(/[^0-9a-z\u00df-\uffff]+/g, " ").trim().split(" "), seen = {}, all = Store.people().concat(BELIEBT.Person || []);
    Store.all().forEach(function (o) { all = all.concat(o.cast); });
    return all.concat(famous()).filter(function (p) {
      if (seen[p.id]) return false;
      var key = p.key || " " + fold(p.name).replace(/[^0-9a-z\u00df-\uffff]+/g, " ");
      return words[0] && words.every(function (w) { return key.indexOf(" " + w) >= 0; }) && (seen[p.id] = true);
    }).slice(0, 24);
  }
  function pagePeople() {
    return backButton() + '<h1>' + T("Personen") + '</h1><label class="search">' + icon("search") + '<input type="search" id="who" placeholder="' + T("Person suchen") + '" aria-label="' + T("Person suchen") + '" autocomplete="off" autocorrect="off" enterkeyhint="search" value="' + esc(view.who || "") + '"></label><div id="people"></div>';
  }
  function faces(all) { return '<div class="faces">' + all.map(face).join("") + "</div>"; }
  function drawPeople() {
    var box = document.getElementById("people"), q = (view.who || "").trim(), mine = Store.people();
    if (!box) return;
    if (q.length > 1) {
      var note = view.whoState === "wait" ? T("Wird gesucht…") : view.whoState === "error" ? T("Die Suche geht gerade nicht. Prüfe die Internetverbindung und tippe den Namen noch einmal ein.")
        : view.people.length ? "" : T("Niemanden gefunden. Prüfe die Schreibweise.");
      box.innerHTML = (view.people.length ? faces(view.people) : "") + (note ? '<p class="quiet">' + note + "</p>" : "");
      return;
    }
    box.innerHTML = "<h2>" + T("Meine Personen") + "</h2>" + (mine.length ? faces(mine) : '<p class="quiet">' + T("Tippe auf einer Personenseite auf das Herz, dann steht sie hier.") + '</p>')
      + "<h2>" + T("Bekannte Personen") + "</h2>" + faces(BELIEBT.Person);
  }
  var whoTurn = 0, whoDone = {}, whoTimer;
  function findPeople() {
    var mine = ++whoTurn, q = view.who.trim(), key = fold(q), near = q.length < 2 ? [] : nearPeople(q);
    clearTimeout(whoTimer);
    function done(more) { // was schon dasteht, bleibt an seinem Platz
      var seen = {};
      near.forEach(function (p) { seen[p.id] = 1; });
      view.people = near.concat(more.filter(function (p) { return !seen[p.id]; }));
      view.whoState = "";
      say(amount(view.people.length, "Treffer", "Treffer"));
    }
    view.people = near;
    if (q.length < 2) return drawPeople();
    if (whoDone[key]) { done(whoDone[key]); return drawPeople(); }
    view.whoState = "wait";
    drawPeople();
    whoTimer = setTimeout(function () {
      Sources.people(q).then(function (r) { whoDone[key] = r; if (mine === whoTurn) done(r); }, function () { if (mine === whoTurn) view.whoState = "error"; })
        .then(function () { if (mine === whoTurn) drawPeople(); });
    }, 350);
  }
  function pagePerson(id) {
    var p = findPerson(id), got = persons[id], html = '<div class="one wide"><button type="button" class="back" data-do="back">' + icon("back") + T("Zurück") + "</button>";
    if (got && got.error && !p) return html + '<p class="quiet">' + T("Diese Person lässt sich gerade nicht laden.") + '</p><button type="button" class="plain" data-do="person-again" data-id="' + esc(id) + '">' + T("Noch einmal versuchen") + '</button></div>';
    if (!p) return html + '<p class="quiet">' + T("Wird geladen…") + '</p></div>';
    var full = got && got.name ? got : null;
    html += heart(Store.person(id), "keep", id) + '<div class="head">' + photo(p, "big") + "<div><h1>" + esc(p.name) + "</h1><p>" + esc(full ? full.role : roles(p))
      + (full && full.born ? "<br>" + T("Geboren am {0}", dateText(full.born)) : "") + (full && full.died ? "<br>" + T("Gestorben am {0}", dateText(full.died)) : "") + "</p></div></div>";
    if (!full) return html + (got && got.error ? '<p class="quiet">' + T("Mehr lässt sich gerade nicht laden.") + '</p><button type="button" class="plain" data-do="person-again" data-id="' + esc(id) + '">' + T("Noch einmal versuchen") + '</button>' : '<p class="quiet gap">' + T("Wird geladen…") + '</p>') + "</div>";
    if (full.about) html += '<h3>' + T("Über die Person") + '</h3><p class="story">' + esc(full.about) + "</p>";
    html += full.works.length ? "<h2>" + T("Bekannt aus") + "</h2><div class=\"hits\">" + full.works.map(hit).join("") + "</div>" : '<p class="quiet gap">' + T("Zu dieser Person sind noch keine Titel eingetragen.") + '</p>';
    return html + '<p class="quiet source">' + T("Angaben: {0}. Cover von Serien: TVmaze.", out("https://www.wikidata.org/wiki/" + id, "Wikidata"))
      + (full.about ? " " + T("Text: {0}, Lizenz {1}", out(full.aboutLink, "Wikipedia"), BYSA) + "." : "")
      + (full.photo ? " " + T("Foto: {0}, dort stehen Urheber und Lizenz.", out("https://commons.wikimedia.org/wiki/File:" + encodeURIComponent(full.photo), "Wikimedia Commons")) : "") + "</p></div>";
  }
  function loadPerson(id) {
    if (persons[id] || !/^Q\d+$/.test(id)) return;
    persons[id] = { wait: true };
    function show(p) {
      if (!p.name) throw new Error("Unbekannt");
      p.works.forEach(function (w) { w.extra = w.roles.map(T1).join(", "); });
      persons[id] = p;
      view.hits["person|" + id] = { list: p.works };
      if (path() === "p/" + id) draw(true);
      if (path() === "neu") drawHits();
    }
    Sources.person(id, show).then(show).catch(function () {
      if (persons[id].name) return; // das Wichtigste steht schon da
      persons[id] = { error: true };
      if (path() === "p/" + id) draw(true);
      if (path() === "neu") drawHits();
    });
  }

  // ---------- Neues ----------
  // Zu eigenen Serien merkt sich die App letzte und nächste Folge, zu eigenen Filmen den Start.
  var NEWS = "media-manager-neues", news = { own: {} };
  try { news.own = JSON.parse(localStorage.getItem(NEWS)) || {}; } catch (e) { /* dann eben neu laden */ }
  function shift(days) { // Tag von heute aus, als 2026-12-27
    var d = new Date();
    d.setDate(d.getDate() + days);
    return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2);
  }
  function when(day) {
    if (day === shift(0)) return T("Heute");
    if (day === shift(1)) return T("Morgen");
    if (day === shift(-1)) return T("Gestern");
    if (LANG !== "de") return dateText(day, { weekday: "short", day: "numeric", month: "short" });
    var p = day.split("-").map(Number), name = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"][new Date(p[0], p[1] - 1, p[2]).getDay()];
    return name + ", " + p[2] + "." + p[1] + "." + (day.slice(0, 4) === shift(0).slice(0, 4) ? "" : p[0]);
  }
  function part(e) { return (e.season ? T("Staffel {0}", e.season) + ", " : "") + (e.number ? T("Folge {0}", e.number) : T("Special")) + (e.title && !/^(Episode|Folge) \d+$/.test(e.title) ? ": " + e.title : ""); }
  function follows(o) { return o.state !== "Dropped" && (o.kind === "Serie" || o.kind === "Anime" || o.kind === "Film" && o.state !== "Completed" || o.kind === "Manga" && o.run !== "fertig"); }
  function ownNews() { // [{ o, date, text }], nach Datum
    var out = [];
    Store.all().filter(follows).forEach(function (o) {
      ((news.own[o.id] || {}).list || []).forEach(function (e) { if (e.date) out.push({ o: o, date: e.date, part: e.number ? "s" + e.season + "e" + e.number : "", text: o.kind === "Film" ? T(e.german ? "Filmstart in Deutschland" : "Premiere") : o.kind === "Manga" ? chapters(e) : part(e) }); });
    });
    return out.sort(function (a, b) { return a.date < b.date ? -1 : 1; });
  }
  function chapters(e) { return e.from < e.to ? T("Neu: Kapitel {0} bis {1}", e.from, e.to) : T("Neu: Kapitel {0}", e.to); }
  function mangaNews() { // erst frisch entdeckte Kapitel, dann laufende Manga mit ungelesenen
    var own = ownNews().filter(function (n) { return n.o.kind === "Manga" && n.date >= shift(-14); }).reverse(), seen = {};
    own.forEach(function (n) { seen[n.o.id] = 1; });
    return own.concat(Store.all().filter(function (o) { return o.kind === "Manga" && follows(o) && o.state !== "Watchlist" && o.total > o.now && !seen[o.id]; })
      .sort(function (a, b) { return (a.total - a.now) - (b.total - b.now); }).map(function (o) {
        return { o: o, text: T("Kapitel {0} ist da", o.total) + ", " + T("{0} ungelesen", o.total - o.now) };
      })).slice(0, 20);
  }
  function newsRow(n) {
    return '<a class="hit" href="' + link("t/" + n.o.id) + '">' + cover(n.o, "tiny") + "<div><strong>" + esc(n.o.title) + "</strong><span>" + esc(n.text) + "</span></div>" + (n.date ? "<b class=\"when\">" + when(n.date) + "</b>" : "") + "</a>";
  }
  function soonBox() { // das Nächste aus dem Kalender, für den Start
    var now = fresh_().map(newsKey), soon = ownNews().filter(function (n) { return n.date >= shift(0) && n.o.kind !== "Manga" && now.indexOf(newsKey(n)) < 0; }).slice(0, 3);
    return soon.length ? '<section class="area"><h2>' + T("Demnächst") + '</h2><div class="hits">' + soon.map(newsRow).join("") + '</div><a class="more" href="' + link("kalender") + '">' + T("Zum Kalender") + icon("right") + "</a></section>" : "";
  }
  // Was seit dem letzten Mal erschienen ist: neue Folgen, Kapitel und Filmstarts zu den eigenen Titeln.
  var SEEN = "media-manager-gesehen", seen = null;
  try { seen = JSON.parse(localStorage.getItem(SEEN)); } catch (e) { /* dann von vorn */ }
  function newsKey(n) { return n.o.id + "|" + n.date + "|" + n.text; }
  function outNow() { return demo ? [] : ownNews().filter(function (n) { return n.date <= shift(0) && n.date >= shift(-14); }).reverse(); }
  function fresh_() { return seen ? outNow().filter(function (n) { return !seen.done[newsKey(n)]; }) : []; }
  function mark(what) {
    var next = {}, all = outNow();
    if (!seen) seen = { done: {}, told: {} };
    all.forEach(function (n) { var k = newsKey(n); if (what === "done" || seen[what][k]) next[k] = 1; });
    if (what === "told") all.forEach(function (n) { next[newsKey(n)] = 1; });
    seen[what] = next;
    try { localStorage.setItem(SEEN, JSON.stringify(seen)); } catch (e) { /* nicht schlimm */ }
    appBadge();
  }
  function freshBox() {
    var all = fresh_();
    return all.length ? '<section class="area new"><div class="split"><h2>' + T("Neu für dich") + '</h2><button type="button" class="more" data-do="noted">' + T("Verstanden") + '</button></div><div class="hits">' + all.slice(0, 3).map(newsRow).join("") + "</div>"
      + (all.length > 3 ? '<a class="more" href="' + link("kalender") + '">' + T("Alle {0} ansehen", all.length) + icon("right") + "</a>" : "") + "</section>" : "";
  }
  // Mitteilungen kommen, wenn die App nachsieht. Dafür muss sie offen sein, auf dem Computer reicht im Hintergrund. Ganz geschlossen ginge es nur mit einem Server.
  var TELL = "media-manager-meldungen";
  function telling() { try { return localStorage.getItem(TELL) === "1" && window.Notification && Notification.permission === "granted"; } catch (e) { return false; } }
  function appBadge() {
    if (!navigator.setAppBadge) return;
    var n = telling() ? fresh_().length : 0;
    (n ? navigator.setAppBadge(n) : navigator.clearAppBadge()).catch(function () {});
  }
  function tell() {
    if (demo) return;
    if (!seen) { if (Store.all().some(follows) && !Object.keys(news.own).length) return; mark("done"); mark("told"); return; } // beim ersten Mal nicht alles auf einmal melden
    var all = fresh_().filter(function (n) { return !seen.told[newsKey(n)]; });
    appBadge();
    if (!all.length || !telling() || !navigator.serviceWorker) return;
    mark("told");
    navigator.serviceWorker.ready.then(function (sw) {
      all.slice(0, 3).forEach(function (n) { sw.showNotification(n.o.title, { body: n.text, icon: "icon-192.png", tag: newsKey(n), data: "#" + (all.length > 1 ? "kalender" : "t-" + n.o.id) }); });
      if (all.length > 3) sw.showNotification("Media Manager", { body: T("Und {0} weitere Neuigkeiten", all.length - 3), icon: "icon-192.png", tag: "mehr", data: "#kalender" });
    }).catch(function () {});
  }

  function weekOf(day) { var p = day.split("-").map(Number), d = new Date(p[0], p[1] - 1, p[2]); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return iso(d); }
  function iso(d) { return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
  function calendarTabs(now) { // auf dem Handy teilen sich beide Seiten einen Knopf in der Leiste
    return demo ? "" : '<div class="seg pair mob">' + [["kalender", "Meine Termine"], ["neues", "Neuerscheinungen"]].map(function (x) { return '<a href="' + link(x[0]) + '"' + (x[0] === now ? ' aria-current="page"' : "") + ">" + T(x[1]) + "</a>"; }).join("") + "</div>";
  }
  // Kalender: kommende Folgen und Filmstarts der eigenen Titel, dazu was an einem Tag beendet wurde.
  function dates() {
    var at = {};
    function put(day, n) { (at[day] = at[day] || []).push(n); }
    ownNews().forEach(function (n) { put(n.date, n); });
    Store.all().forEach(function (o) { if (o.state === "Completed" && o.done) put(o.done, { o: o, date: o.done, text: T("Beendet"), done: true }); });
    return at;
  }
  function pageCalendar() {
    var today = shift(0), month = view.month || today.slice(0, 7), p = month.split("-").map(Number), at = dates(), days = new Date(p[1] === 12 ? p[0] + 1 : p[0], p[1] % 12, 0).getDate(), skip = (new Date(p[0], p[1] - 1, 1).getDay() + 6) % 7, cells = "", names = "", pick = view.dayAt, soon, coming, manga = mangaNews();
    function key(n) { return month + "-" + ("0" + n).slice(-2); }
    if (!pick || pick.slice(0, 7) !== month) {
      var mine = Object.keys(at).filter(function (d) { return d.slice(0, 7) === month; }).sort();
      pick = month === today.slice(0, 7) ? at[today] ? today : mine.filter(function (d) { return d > today; })[0] || mine[mine.length - 1] || "" : mine[0] || "";
    }
    for (var w = 0; w < 7; w++) names += "<b>" + dateText("2024-01-0" + (w + 1), { weekday: "short" }).replace(".", "") + "</b>";
    for (var s = 0; s < skip; s++) cells += "<i></i>";
    for (var n = 1; n <= days; n++) {
      var d = key(n), all = at[d], cls = "day" + (d === today ? " now" : "");
      cells += all ? '<button type="button" class="' + cls + ' has" aria-pressed="' + (d === pick) + '" data-do="date" data-v="' + d + '" aria-label="' + esc(dateText(d, { weekday: "long", day: "numeric", month: "long" }) + ", " + amount(all.length, "Titel", "Titel")) + '">' + cover(all[0].o, "tiny") + "<span>" + n + "</span>"
        + (all.length > 1 ? "<em>" + all.length + "</em>" : all[0].done ? "<em>" + icon("check") + "</em>" : "") + "</button>" : '<div class="' + cls + '"><span>' + n + "</span></div>";
    }
    coming = ownNews().filter(function (n) { return n.date >= today && n.o.kind !== "Manga"; });
    soon = '<div class="month"><button type="button" class="round" data-do="month" data-v="-1" aria-label="' + T("Vorheriger Monat") + '">' + icon("back") + '</button><h2 aria-live="polite">' + dateText(month + "-01", { month: "long", year: "numeric" }) + '</h2><button type="button" class="round" data-do="month" data-v="1" aria-label="' + T("Nächster Monat") + '">' + icon("right") + "</button></div>";
    return head(T("Kalender"), "", month === today.slice(0, 7) ? "" : '<button type="button" class="plain" data-do="month" data-v="0">' + T("Heute") + "</button>") + calendarTabs("kalender") + '<div class="two cal"><div>' + soon + '<div class="days">' + names.replace(/<b>/g, '<b aria-hidden="true">') + cells + "</div></div>"
      + '<div class="area">' + (pick ? "<h2>" + dateText(pick, { weekday: "long", day: "numeric", month: "long" }) + '</h2><div class="hits">' + at[pick].map(function (n) { return newsRow({ o: n.o, text: n.text }); }).join("") + "</div>" : '<p class="quiet">' + T("In diesem Monat ist noch nichts eingetragen.") + "</p>") + "</div></div>"
      + (coming.length ? "<h2>" + T("Kommt bald") + '</h2><div class="hits">' + coming.slice(0, 20).map(newsRow).join("") + '</div><button type="button" class="plain ics" data-do="ics">' + icon("calendar") + T("In den Kalender meines Geräts") + '</button><p class="quiet">' + T("Dein Gerät erinnert dich dann am Tag selbst, auch wenn die App zu ist.") + "</p>" : "")
      + (manga.length ? "<h2>" + T("Neue Manga-Kapitel") + '</h2><div class="hits">' + manga.map(newsRow).join("") + "</div>" : "")
      + (coming.length || manga.length || pick ? "" : '<p class="quiet">' + (news.busy ? T("Wird geladen…") : T("Zu deinen Serien, Anime, Manga und Filmen gibt es gerade nichts Neues.")) + "</p>")
      + '<p class="quiet source">' + T("Folgen: {0}, Lizenz {1}. Filmstarts: Wikidata. Manga-Kapitel: {2}, sie haben vorher kein Datum.", out("https://www.tvmaze.com", "TVmaze"), BYSA, out("https://mangabaka.org", "MangaBaka")) + "</p>";
  }
  function icsText(list) { // Kalenderdatei mit Erinnerung um 9 Uhr am Tag selbst
    function t(s) { return String(s).replace(/([\\;,])/g, "\\$1").replace(/\r?\n/g, " "); }
    function fold(l) { for (var out = "", n = 0; n < l.length; n += 24) out += (n ? "\r\n " : "") + l.slice(n, n + 24); return out; } // höchstens 75 Bytes je Zeile
    var stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, "");
    return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Media Manager//DE", "CALSCALE:GREGORIAN"].concat(list.reduce(function (all, n) {
      return all.concat("BEGIN:VEVENT", "UID:" + n.o.id + "-" + (n.part || "start") + "@media-manager", "DTSTAMP:" + stamp, "DTSTART;VALUE=DATE:" + n.date.replace(/-/g, ""), "SUMMARY:" + t(n.o.title + ": " + n.text), "TRANSP:TRANSPARENT",
        "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:" + t(n.o.title), "TRIGGER:PT9H", "END:VALARM", "END:VEVENT");
    }, []), "END:VCALENDAR", "").map(fold).join("\r\n");
  }

  // ---------- Neuerscheinungen ----------
  // Je Art eine Reihe. Die Listen gelten zwölf Stunden, dann wird neu gefragt.
  var NEUHEITEN = "media-manager-neuheiten", releases = {}, relBusy = {}, relFail = {};
  try { releases = JSON.parse(localStorage.getItem(NEUHEITEN)) || {}; } catch (e) { /* neu laden */ }
  ["Buch", "Podcast"].forEach(function (k) { if (releases[k] && releases[k].list.some(function (h) { return /^apple:/.test(h.src); })) delete releases[k]; }); // aus 1.30
  Object.keys(releases).forEach(function (k) { view.hits["neu|" + k] = { list: releases[k].list }; });
  var RELEASE = { Film: "Neu im Kino", Serie: "Serien diese Woche", Anime: "Anime diese Woche", Manga: "Neue Manga", Buch: "Neue Bücher", Podcast: "Neue Podcast-Folgen", Spiel: "Neue Spiele" };
  function byDate(a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; }
  function loadRelease(kind) {
    var key = kind === "Anime" ? "Serie" : kind, r = releases[key];
    if (demo || relBusy[key] === "wait" || Date.now() - (relFail[key] || 0) < 20000 || r && Date.now() - r.at < 432e5) return;
    relBusy[key] = "wait";
    function keep(list, done) {
      releases[key] = { at: done ? Date.now() : 0, list: list.slice(0, 60).map(function (h) { return Object.assign({}, h, { text: String(h.text || "").slice(0, 600) }); }) };
      view.hits["neu|" + key] = { list: releases[key].list };
      if (done) { relBusy[key] = ""; try { localStorage.setItem(NEUHEITEN, JSON.stringify(releases)); } catch (e) { /* nicht schlimm */ } }
      releasesChanged();
    }
    (key === "Film" ? Sources.cinema(shift(-35), shift(75)).then(function (l) { return l.sort(byDate); })
      : key === "Serie" ? airWeek(keep)
      : key === "Manga" ? Sources.newMangas(shift(-120))
      : key === "Spiel" ? Sources.games(shift(-30), shift(60)).then(function (l) { return l.slice(0, 30).sort(byDate); })
      : key === "Buch" ? Sources.newBooks(shift(-120), shift(60)).then(function (l) { return l.sort(byDate).reverse(); })
      : Sources.newPodcasts().then(function (l) { return l.filter(function (h) { return h.date >= shift(-14); }); })
    ).then(function (l) { keep(l, true); }, function () { relBusy[key] = "error"; relFail[key] = Date.now(); releasesChanged(); });
  }
  function airWeek(early) { // sieben Tage nacheinander, TVmaze erlaubt 20 Anfragen in 10 Sekunden
    var seenShows = {}, all = [], n = 0, broken = 0;
    function next() {
      var day = shift(n);
      return Sources.airing(day).then(function (r) {
        r.Anime.concat(r.Serie).forEach(function (x) {
          if (seenShows[x.hit.src]) return;
          seenShows[x.hit.src] = 1;
          all.push(Object.assign({}, x.hit, { date: day, weight: x.weight, extra: part({ season: x.season, number: x.number }) }));
        });
        all.sort(function (a, b) { return b.weight - a.weight; });
      }, function () { broken++; }).then(function () {
        if (++n === 7) { if (broken === 7) throw new Error("Keine Antwort"); return best(); }
        if (all.length) early(best());
        return new Promise(function (go) { setTimeout(go, 2100); }).then(next);
      });
    }
    function best() { return ["Anime", "Serie"].reduce(function (l, k) { return l.concat(all.filter(function (h) { return h.kind === k; }).slice(0, 30)); }, []); }
    return next();
  }
  function releaseList(kind) { return ((releases[kind === "Anime" ? "Serie" : kind] || {}).list || []).filter(function (h) { return h.kind === kind; }); }
  function releaseText(h) {
    return h.kind === "Film" || h.kind === "Spiel" ? (h.date > shift(1) ? T("ab {0}", when(h.date)) : h.date >= shift(-1) ? when(h.date) : T("seit {0}", when(h.date))) : h.kind === "Manga" ? T("seit {0}", dateText(h.date, { day: "numeric", month: "short" }))
      : h.kind === "Buch" ? h.by : h.kind === "Podcast" ? T("Folge vom {0}", dateText(h.date, { day: "numeric", month: "short" })) : when(h.date) + ", " + h.extra;
  }
  function releaseCell(h) {
    var have = saved(h), open_ = have ? '<a class="tile" href="' + link("t/" + have.id) + '">' : '<button type="button" class="tile look" data-do="peek" data-v="' + esc(h.src) + '" aria-haspopup="dialog">';
    return '<div class="cell">' + open_ + '<div class="art">' + cover(h) + "</div><strong>" + esc(h.title) + "</strong><span>" + esc(releaseText(h)) + "</span>" + (have ? "</a>" : "</button>")
      + (have && have.state === "Watchlist" ? offButton(have) : have ? '<span class="round on" aria-label="' + T("Gespeichert") + '" role="img">' + icon("check") + "</span>" : '<button type="button" class="round" aria-label="' + esc(T("{0} hinzufügen", h.title)) + '" data-do="add" data-v="' + esc(h.src) + '">' + icon("plus") + "</button>") + "</div>";
  }
  function weeks(all) { // Filmstarts nach Wochen, die laufende ist hervorgehoben
    var out_ = [], now = weekOf(shift(0)), soon = weekOf(shift(7)), last = weekOf(shift(-7));
    all.forEach(function (f) { var w = weekOf(f.date), at = out_[out_.length - 1]; if (!at || at.from !== w) out_.push(at = { from: w, list: [] }); at.list.push(f); });
    return '<ol class="weeks">' + out_.map(function (w) {
      return "<li" + (w.from === now ? ' class="now"' : "") + "><h3>" + (w.from === now ? T("Diese Woche") : w.from === soon ? T("Nächste Woche") : w.from === last ? T("Letzte Woche") : T("Woche ab {0}", dateText(w.from, { day: "numeric", month: "long" }))) + '</h3><div class="swipe covers" data-swipe="w' + w.from + '">' + w.list.map(releaseCell).join("") + "</div></li>";
    }).join("") + "</ol>";
  }
  function cinemaRow() { // auf dem Start: was gerade läuft und als Nächstes kommt
    var all = releaseList("Film"), today = shift(0), list = all.filter(function (f) { return f.date <= today; }).slice(-6).reverse().concat(all.filter(function (f) { return f.date > today; }).slice(0, 8));
    return list.length ? '<div class="split full"><h2>' + T("Neu im Kino") + '</h2><a class="more" href="' + link("neues") + '">' + T("Alle Neuerscheinungen") + icon("right") + '</a></div><div class="swipe covers" data-swipe="cinema">' + list.map(releaseCell).join("") + "</div>" : "";
  }
  function pageNews() {
    var only = view.fresh || "", kinds = only ? [only] : KINDS;
    return head(T("Neuerscheinungen")) + calendarTabs("neues") + '<div class="chips swipe" data-swipe="fresh">' + chip(T("Alle"), !only, "fresh", "") + KINDS.map(function (k) { return chip(T(MANY[k]), only === k, "fresh", k); }).join("") + "</div>"
      + kinds.map(function (k) {
        var l = releaseList(k), state = relBusy[k === "Anime" ? "Serie" : k], today = shift(0);
        if (k === "Film") l = l.filter(function (f) { return f.date <= today; }).slice(only ? -14 : -8).concat(l.filter(function (f) { return f.date > today; }).slice(0, 20));
        return '<div class="split full"><h2>' + T(RELEASE[k]) + "</h2>" + (!only && l.length > 5 ? '<button type="button" class="more" data-do="fresh" data-v="' + k + '" aria-label="' + T("Alle") + ", " + T(RELEASE[k]) + '">' + T("Alle") + "</button>" : "") + "</div>"
          + (l.length ? only === "Film" ? weeks(l) : '<div class="' + (only ? "grid" : "swipe covers") + '" data-swipe="new' + k + '">' + (only ? l : l.slice(0, 16)).map(releaseCell).join("") + "</div>"
            : state === "error" ? '<p class="quiet">' + T("{0} lassen sich gerade nicht laden.", T(MANY[k])) + ' <button type="button" class="more" data-do="news-again">' + T("Noch einmal versuchen") + "</button></p>"
            : state === "wait" || !releases[k === "Anime" ? "Serie" : k] ? '<p class="quiet">' + T("Wird geladen…") + "</p>" : '<p class="quiet">' + T("Hier ist noch nichts.") + "</p>");
      }).join("")
      + '<p class="quiet source">' + T("Kino, Bücher und Spiele: Wikidata, einzelne Termine können fehlen oder sich verschieben. Serien und Anime: {0}, Lizenz {1}. Manga: {2}. Podcasts: {3}.", out("https://www.tvmaze.com", "TVmaze"), BYSA, out("https://mangabaka.org", "MangaBaka"), out("https://fyyd.de", "fyyd")) + "</p>";
  }
  var releasesChanged = soon_(function () {
    var box = path() === "" && document.getElementById("cinema");
    if (box) box.innerHTML = cinemaRow();
    else if (path() === "neues" && !typing()) draw(true);
  });
  function loadNews() { loadOwnNews(); (view.fresh ? [view.fresh] : KINDS).forEach(loadRelease); }
  function soon_(f) { // viele Antworten kurz hintereinander, aber nur einmal neu zeichnen
    var wait = 0;
    return function () { if (!wait) wait = setTimeout(function () { wait = 0; f(); }, 600); };
  }
  var newsChanged = soon_(function () {
    var box;
    if (path() === "kalender") return draw(true);
    if (path() !== "") return;
    if ((box = document.getElementById("soon"))) box.innerHTML = soonBox();
    if ((box = document.getElementById("fresh"))) box.innerHTML = freshBox();
  });
  // Eigene Titel nacheinander fragen, jeden höchstens alle sechs Stunden, beendete Serien gar nicht.
  function loadOwnNews() {
    if (demo || news.busy) return;
    var all = Store.all().filter(follows).filter(function (o) { return o.src && !(news.own[o.id] && Date.now() - news.own[o.id].at < 21600000); });
    var shows = all.filter(function (o) { return o.kind !== "Film" && o.kind !== "Manga" && o.run !== "fertig"; }), mangas = all.filter(function (o) { return o.kind === "Manga"; }), films = all.filter(function (o) { return o.kind === "Film"; }).slice(0, 60);
    if (!shows.length && !films.length && !mangas.length) return tell();
    news.busy = true;
    function keep(id, list) { news.own[id] = { at: Date.now(), list: list }; }
    function next() {
      var o = shows.shift();
      if (!o) return;
      return Sources.nextEpisodes(o).then(function (r) {
        keep(o.id, r.list);
        if (Store.get(o.id)) Store.setInfo(o.id, { show: r.show, run: r.run });
      }, function (e) { if (/ohne Kennung|404/.test(e.message)) keep(o.id, []); }).then(function () {
        newsChanged();
        return new Promise(function (go) { setTimeout(go, 600); }); // TVmaze erlaubt 20 Anfragen in 10 Sekunden
      }).then(next);
    }
    function nextManga() {
      var o = mangas.shift();
      if (!o) return;
      return Sources.manga(o).then(function (r) { if (!mangaFound(o.id, r)) keep(o.id, []); }, function () {}).then(function () {
        newsChanged();
        return new Promise(function (go) { setTimeout(go, 700); });
      }).then(nextManga);
    }
    var starts = films.length ? Sources.releases(films).then(function (r) { films.forEach(function (o) { keep(o.id, r[o.id] ? [r[o.id]] : []); }); newsChanged(); }, function () {}) : null;
    Promise.all([next(), nextManga(), starts]).then(function () {
      news.busy = false;
      Object.keys(news.own).forEach(function (id) { if (!Store.get(id)) delete news.own[id]; });
      keepNews();
      tell();
      newsChanged();
      drawNav(path());
    });
  }

  // ---------- Was heute? ----------
  function todayPool() {
    var m = view.mood;
    return Store.all().filter(function (i) { return i.state === "Watchlist" && (!m.kind || i.kind === m.kind) && (!m.short || (i.minutes && i.minutes <= 60)); });
  }
  function pageToday() { return '<div class="one">' + backButton() + '<h1>' + T("Was heute?") + "</h1>" + todayBox(true) + "</div>"; }
  // Kartenstapel: Der Zufall zieht einen Titel von der Watchlist. Steht auf dem Start und auf der Seite „Was heute?“.
  function todayBox(alone) {
    var m = view.mood, all = todayPool(), o = all.filter(function (i) { return i.id === view.pick; })[0];
    var kinds = KINDS.filter(function (k) { return Store.all().some(function (i) { return i.kind === k && i.state === "Watchlist"; }); });
    if (!alone && !kinds.length) return "";
    return '<section class="deck">' + (alone ? "" : "<h2>" + T("Was heute?") + "</h2>") + '<div class="swipe chips" data-swipe="mood">' + chip(T("Alles"), !m.kind, "mood", "") + kinds.map(function (k) { return chip(T(MANY[k]), m.kind === k, "mood", k); }).join("")
      + '<button type="button" class="chip" aria-pressed="' + !!m.short + '" data-do="short" data-v="' + (m.short ? "" : "1") + '">' + T("Bis 60 Minuten") + "</button></div>"
      + (o ? '<div class="drawn"><a href="' + link("t/" + o.id) + '">' + cover(o, "big") + "<strong>" + esc(o.title) + "</strong><span>" + info(o) + (o.minutes ? ", " + T("{0} Minuten", o.minutes) : "") + '</span></a></div><button type="button" class="primary" data-do="state" data-id="' + o.id + '" data-v="In-progress">' + T("Damit anfangen") + "</button>"
          + (all.length > 1 ? '<button type="button" class="plain" data-do="again-pick">' + icon("dice") + T("Noch einmal ziehen") + "</button>" : "")
        : all.length ? '<div class="pile" aria-hidden="true" data-do="again-pick">' + all.slice().sort(newest).slice(0, 5).map(function (x) { return cover(x); }).join("") + '</div><button type="button" class="primary" data-do="again-pick">' + icon("dice") + T("Titel ziehen") + "</button>"
        : '<p class="quiet">' + T("Auf deiner Watchlist passt gerade nichts dazu.") + "</p>" + (alone ? '<a class="primary" href="' + link("neu") + '">' + icon("plus") + T("Titel hinzufügen") + "</a>" : "")) + "</section>";
  }
  // Mischt höchstens 1,4 Sekunden, wird langsamer und deckt auf. Ein Tipp irgendwohin zeigt sofort das Ergebnis.
  var dealing = null;
  function deal() {
    if (dealing) return dealing();
    var all = todayPool(), others = all.filter(function (i) { return i.id !== view.pick; }), o = (others.length ? others : all)[Math.floor(Math.random() * (others.length || all.length))], box = $main.querySelector(".deck"), table, cards, timer_, from = path();
    if (!o || !box) return;
    function end() {
      if (!dealing) return;
      clearTimeout(timer_);
      dealing = null;
      document.removeEventListener("click", skip, true);
      if (path() !== from) return;
      view.pick = o.id;
      draw(true);
      say(o.title + ", " + T(o.kind));
      var b = $main.querySelector(".deck .primary");
      if (b) b.focus({ preventScroll: true });
    }
    function skip(e) { if ($main.contains(e.target)) { e.preventDefault(); e.stopPropagation(); end(); } }
    dealing = end;
    if (calmly()) return end();
    table = box.querySelector(".pile") || box.querySelector(".drawn");
    cards = [];
    for (var n = 0; n < 6; n++) cards.push(all[(n + all.indexOf(o) + 1) % all.length]);
    table.className = "pile dealing";
    table.innerHTML = '<div class="last">' + cover(o, "big") + '</div><div class="last rear"></div>' + cards.map(function (x) { return cover(x); }).join("");
    [].forEach.call(table.querySelectorAll("img[loading]"), function (i) { i.removeAttribute("loading"); });
    [].forEach.call(table.children, function (e, i) { // die oberste Karte fliegt zuerst weg, jede weitere etwas später
      if (i < 2) return;
      var nr = 7 - i, side = nr % 2 ? 1 : -1;
      e.animate([{ transform: "rotate(" + side * 2 + "deg)", opacity: 1 }, { transform: "translateX(" + side * 95 + "%) rotate(" + side * 16 + "deg)", opacity: 1, offset: .7 }, { transform: "translateX(" + side * 120 + "%) rotate(" + side * 20 + "deg)", opacity: 0 }], { duration: 190 + nr * 34, delay: 60 * nr + 17 * nr * nr, easing: "cubic-bezier(.4,0,.6,1)", fill: "both" });
    });
    table.children[1].animate([{ transform: "none" }, { transform: "scaleX(0)" }], { duration: 130, delay: 1090, easing: "ease-in", fill: "both" });
    table.children[0].animate([{ transform: "scaleX(0)" }, { transform: "none" }], { duration: 170, delay: 1220, easing: EASE, fill: "both" });
    document.addEventListener("click", skip, true);
    timer_ = setTimeout(end, 1400);
  }

  // ---------- Jahresrückblick ----------
  function pageYear() {
    var done = Store.all().filter(function (i) { return i.state === "Completed" && i.done; }), now = Store.today().slice(0, 4), years = {};
    years[now] = 1;
    done.forEach(function (i) { years[i.done.slice(0, 4)] = 1; });
    var list = Object.keys(years).sort().reverse(), y = years[view.year] ? view.year : now;
    if (!view.year && list[1] && !done.some(function (i) { return i.done.slice(0, 4) === now; })) y = list[1]; // im Januar zuerst das alte Jahr
    var open_ = Store.all().filter(function (i) { return i.state === "Completed" && !i.done; }).sort(newest);
    var mine = done.filter(function (i) { return i.done.slice(0, 4) === y; }).sort(function (a, b) { return a.done < b.done ? 1 : -1; });
    var most = 1, sums = KINDS.map(function (k) { var n = mine.filter(function (i) { return i.kind === k; }).length; most = Math.max(most, n); return n; });
    var best = mine.filter(function (i) { return i.rating; }).sort(function (a, b) { return b.rating - a.rating; }).slice(0, 5);
    return backButton() + "<h1>" + T("Jahresrückblick") + "</h1>" + (list.length > 1 ? '<div class="chips">' + list.map(function (x) { return chip(x, x === y, "year", x); }).join("") + "</div>" : "")
      + (mine.length && window.Rueckblick && !demo ? '<button type="button" class="teaser" data-do="story" data-v="' + y + '"><span><strong>' + T("Dein {0}", y) + "</strong>" + T("Rückblick ansehen") + '</span><i aria-hidden="true">' + (best.length > 2 ? best : mine).slice(0, 3).map(function (o) { return cover(o, "tiny"); }).join("") + "</i></button>" : "")
      + (mine.length ? "<p class=\"sum\">" + T(mine.length === 1 ? "Ein Titel beendet in {1}" : "{0} Titel beendet in {1}", mine.length, y) + "</p><div class=\"bars\">" + KINDS.map(function (k, n) {
        return "<span>" + T(MANY[k]) + '</span><div><i style="width:' + sums[n] / most * 100 + '%"></i></div><b>' + sums[n] + "</b>";
      }).join("") + "</div>" + (best.length ? '<h2>' + T("Am besten bewertet") + '</h2><div class="grid">' + best.map(tile).join("") + "</div>" : "") + '<h2>' + T("Alle beendeten Titel") + '</h2><div class="grid">' + mine.map(tile).join("") + "</div>"
        : '<p class="quiet">' + T("{0} hast du noch nichts beendet. Setz einen Titel auf {1}, dann erscheint er hier.", y, T("Completed")) + "</p>")
      + (open_.length ? '<details><summary>' + T("Fertig, aber ohne Datum: {0}", open_.length) + "</summary><p>" + T("Diese Titel fehlen im Rückblick. Öffne einen und trage bei „Beendet am“ das Datum ein.") + '</p><div class="grid">' + open_.map(tile).join("") + "</div></details>" : "");
  }

  // ---------- Profil ----------
  // ---------- Eigene Listen ----------
  function pageLists() {
    var all = Store.lists();
    return backButton() + head(T("Listen"), all.length ? amount(all.length, "Liste", "Listen") : "") + newListForm("") + (all.length ? '<div class="stacks">' + all.map(function (l) {
      var items = Store.inList(l);
      return '<a class="stack" href="' + link("l/" + l.id) + '"><div class="spread" aria-hidden="true">' + (items.length ? items.slice(0, 5).map(function (o) { return cover(o, "tiny"); }).join("") : '<div class="cover tiny none"></div>') + "</div><strong>" + esc(l.name) + "</strong><span>" + amount(items.length, "Titel", "Titel") + "</span></a>";
    }).join("") + "</div>" : '<p class="quiet">' + T("Sammle Titel aus allen Kategorien unter einem eigenen Namen, zum Beispiel „Wohlfühlabend“ oder „Mit Freunden schauen“.") + "</p>");
  }
  function newListForm(id) {
    return '<form class="inline" data-form="list" data-id="' + esc(id) + '"><label><span class="hidden">' + T("Name der Liste") + '</span><input name="name" type="text" maxlength="60" required autocomplete="off" enterkeyhint="done" placeholder="' + T("Name der Liste") + '"></label><button class="plain">' + icon("plus") + T("Neue Liste") + "</button></form>";
  }
  function pageList(id) {
    var l = Store.list(id), key = "l/" + id;
    if (!l) return backButton() + empty(T("Diese Liste gibt es nicht mehr"), T("Sie wurde vielleicht gelöscht."));
    var items = Store.inList(l);
    return backButton() + head(esc(l.name), amount(items.length, "Titel", "Titel"), '<button type="button" class="plain" data-do="fill-list" data-id="' + l.id + '" aria-haspopup="dialog">' + icon("plus") + T("Titel aufnehmen") + "</button>")
      + (items.length ? shelf(key, items) : '<p class="quiet">' + T("Hier ist noch nichts.") + " " + T("Du kannst Titel auch auf ihrer Seite über „Liste“ aufnehmen.") + "</p>")
      + "<details><summary>" + T("Liste bearbeiten") + '</summary><form data-form="rename" data-id="' + l.id + '"><label>' + T("Name der Liste") + '<input name="name" type="text" maxlength="60" required value="' + esc(l.name) + '"></label><button class="primary">' + T("Speichern") + '</button></form><button type="button" class="danger" data-do="remove-list" data-id="' + l.id + '">' + icon("trash") + T("Liste löschen") + "</button></details>";
  }
  function listButton(o) {
    var n = Store.lists().filter(function (l) { return l.items.indexOf(o.id) >= 0; }).length;
    return '<button type="button" class="plain" data-do="lists" data-id="' + o.id + '" aria-haspopup="dialog" aria-label="' + T("In eine Liste legen") + (n ? ", " + T("in {0}", amount(n, "Liste", "Listen")) : "") + '">' + icon(n ? "check" : "rows") + T("Liste") + "</button>";
  }
  function listsSheet(id) {
    var all = Store.lists();
    return newListForm(id) + '<div class="hits one-row">' + all.map(function (l) {
      var items = Store.inList(l), on = l.items.indexOf(id) >= 0;
      return '<div class="hit">' + (items[0] ? cover(items[0], "tiny") : '<div class="cover tiny none"></div>') + "<div><strong>" + esc(l.name) + "</strong><span>" + amount(items.length, "Titel", "Titel") + '</span></div><button type="button" class="round' + (on ? " on" : "") + '" aria-pressed="' + on + '" aria-label="' + esc(l.name) + '" data-do="toggle-list" data-id="' + l.id + '" data-v="' + id + '">' + icon(on ? "check" : "plus") + "</button></div>";
    }).join("") + "</div>";
  }
  function fillSheet(id) {
    var l = Store.list(id), q = fold(view.fill || "").trim(), all = Store.all().filter(function (o) { return !q || fold(o.title).indexOf(q) >= 0; }).sort(newest).slice(0, 40);
    return '<label class="search">' + icon("search") + '<input type="search" id="fill" autocomplete="off" enterkeyhint="search" placeholder="' + T("In meinen Titeln suchen") + '" aria-label="' + T("In meinen Titeln suchen") + '" value="' + esc(view.fill || "") + '"></label><div class="hits one-row">' + (all.length ? all.map(function (o) {
      var on = l.items.indexOf(o.id) >= 0;
      return '<div class="hit">' + cover(o, "tiny") + "<div><strong>" + esc(o.title) + "</strong><span>" + info(o) + '</span></div><button type="button" class="round' + (on ? " on" : "") + '" aria-pressed="' + on + '" aria-label="' + esc(o.title) + '" data-do="toggle-list" data-id="' + id + '" data-v="' + o.id + '">' + icon(on ? "check" : "plus") + "</button></div>";
    }).join("") : '<p class="quiet">' + T("Kein gespeicherter Titel passt zu „{0}“.", esc(view.fill)) + "</p>") + "</div>";
  }

  // ---------- Blatt von unten: Filter und Listen ----------
  var sheet = null; // { box, html, back }
  function openSheet(title, html, cls, foot) { // foot: eigener Knopf unten statt „Fertig“
    closeSheet();
    var box = document.createElement("div"), was = document.activeElement;
    box.className = "sheet " + (cls || "");
    box.innerHTML = '<div class="shade" data-do="close-sheet"></div><div class="panel" role="dialog" aria-modal="true" aria-label="' + esc(title) + '"><div class="over"><h2 tabindex="-1">' + esc(title) + '</h2><button type="button" class="round" data-do="close-sheet" aria-label="' + T("Schließen") + '">' + icon("close") + '</button></div><div class="inside"></div>' + (foot || '<button type="button" class="primary" data-do="close-sheet">' + T("Fertig") + "</button>") + "</div>";
    document.body.appendChild(box);
    document.documentElement.classList.add("sheeted");
    sheet = { box: box, html: html, back: was && was.getAttribute && was.getAttribute("data-do"), from: was };
    drawSheet();
    box.querySelector("h2").focus({ preventScroll: true });
    if (!calmly()) {
      box.querySelector(".shade").animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: "ease-out" });
      box.querySelector(".panel").animate([{ transform: "translateY(" + (wide() ? 16 : 60) + "px)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 240, easing: EASE });
    }
  }
  function drawSheet() {
    if (!sheet) return;
    var inside = sheet.box.querySelector(".inside"), a = document.activeElement, want = inside.contains(a) ? ["data-do", "data-id", "data-v"].map(function (n) { return a.getAttribute(n); }).join("|") : "", id = a && a.id, at = a && a.selectionStart, y = inside.scrollTop;
    inside.innerHTML = sheet.html();
    inside.scrollTop = y;
    if (want) [].some.call(inside.querySelectorAll("button, input"), function (b) {
      if (id ? b.id !== id : ["data-do", "data-id", "data-v"].map(function (n) { return b.getAttribute(n); }).join("|") !== want) return false;
      b.focus({ preventScroll: true });
      if (id) try { b.setSelectionRange(at, at); } catch (e) { /* älterer Browser */ }
      return true;
    });
  }
  function closeSheet() {
    if (!sheet) return;
    var back = sheet.back, from = sheet.from, b;
    sheet.box.parentNode.removeChild(sheet.box);
    sheet = null;
    document.documentElement.classList.remove("sheeted");
    b = back && ($main.contains(from) ? from : $main.querySelector('[data-do="' + back + '"]'));
    if (b) b.focus({ preventScroll: true });
  }
  document.addEventListener("keydown", function (e) {
    if (!sheet) return;
    var all = sheet.box.querySelectorAll(".panel button, .panel input, .panel a, .panel select"), now = document.activeElement;
    if (e.key === "Escape") { e.preventDefault(); return closeSheet(); }
    if (e.key !== "Tab") return;
    if (e.shiftKey && (now === all[0] || !all[0].parentNode.parentNode.contains(now) || now.tagName === "H2")) { e.preventDefault(); all[all.length - 1].focus(); }
    else if (!e.shiftKey && now === all[all.length - 1]) { e.preventDefault(); all[0].focus(); }
  });

  // ---------- Statistik ----------
  // Beendete Titel zählen über ihr Datum. Folgen, Stunden und Tage zählt der Store erst seit Version 1.30 mit.
  var MONTHS = 12;
  function statistics(range) {
    var today = shift(0), from = range === "30" ? shift(-29) : range === "all" ? "" : range + "-01-01", to = range === "30" || range === "all" ? today : range + "-12-31", log = Store.log(), days = {}, by = {}, minutes = 0;
    function inside(d) { return d && d >= from && d <= to; }
    var done = Store.all().filter(function (o) { return o.state === "Completed" && inside(o.done); });
    KINDS.forEach(function (k) { by[k] = { done: 0, steps: 0 }; });
    done.forEach(function (o) { by[o.kind].done++; days[o.done] = 1; if (o.kind === "Film") minutes += o.minutes || 0; });
    Object.keys(log).filter(inside).forEach(function (d) { days[d] = 1; minutes += log[d].min || 0; KINDS.forEach(function (k) { by[k].steps += log[d][k] || 0; }); });
    var bars = [], n, y;
    function count(f) { return done.filter(function (o) { return f(o.done); }).length; }
    if (range === "30") for (n = 4; n >= 0; n--) (function (a, b) { bars.push([dateText(a, { day: "numeric", month: "numeric" }), count(function (d) { return d >= a && d <= b; }), dateText(a) + " – " + dateText(b)]); })(shift(-n * 6 - 5), shift(-n * 6));
    else if (range === "all") { y = done.map(function (o) { return o.done.slice(0, 4); }).sort()[0] || today.slice(0, 4); for (y = Math.max(Number(y), Number(today.slice(0, 4)) - 11); y <= Number(today.slice(0, 4)); y++) (function (y) { bars.push([String(y), count(function (d) { return d.slice(0, 4) === y; }), y]); })(String(y)); }
    else for (n = 1; n <= MONTHS; n++) (function (m) { bars.push([dateText(m + "-01", { month: "short" }).replace(".", ""), count(function (d) { return d.slice(0, 7) === m; }), dateText(m + "-01", { month: "long" })]); })(range + "-" + ("0" + n).slice(-2));
    return { from: from || (done.length ? done.map(function (o) { return o.done; }).sort()[0] : today), to: to < today ? to : today, done: done, by: by, days: Object.keys(days).length, hours: Math.round(minutes / 60), episodes: by.Serie.steps + by.Anime.steps + by.Podcast.steps, bars: bars, since: Object.keys(log).sort()[0] || "" };
  }
  function statRange() { return view.range || Store.today().slice(0, 4); }
  function statCards(s, range) { // [Überschrift, Zahl, Einheit, Zusatz]
    var last = /^\d{4}$/.test(range) ? String(Number(range) - 1) : "", was = last ? Store.all().filter(function (o) { return o.state === "Completed" && o.done.slice(0, 4) === last; }).length : 0, more = s.done.length - was;
    function num(n) { return n.toLocaleString(LANG); }
    return [[T("Beendet"), num(s.done.length), T("Titel"), was ? more > 0 ? T("{0} mehr als {1}", more, last) : more < 0 ? T("{0} weniger als {1}", -more, last) : T("genau wie {0}", last) : ""],
      [T("Gesehen und gehört"), num(s.episodes), T("Folgen"), T("Serien, Anime, Podcasts")], [T("Zeit"), num(s.hours), T("Stunden"), T("ungefähr")], [T("Aktiv"), num(s.days), T("Tage"), T("mit Einträgen")]];
  }
  function pageStats() {
    var range = statRange(), s = statistics(range), now = Store.today().slice(0, 4), years = {}, most = Math.max.apply(null, s.bars.map(function (b) { return b[1]; }).concat(1)), top_ = s.bars.filter(function (b) { return b[1] === most; })[0];
    years[now] = 1;
    Store.all().forEach(function (o) { if (o.state === "Completed" && o.done) years[o.done.slice(0, 4)] = 1; });
    var ranges = [["30", T("30 Tage")]].concat(Object.keys(years).sort().reverse().slice(0, 4).map(function (y) { return [y, y]; }), [["all", T("Alles")]]);
    var kinds = KINDS.filter(function (k) { return s.by[k].done || s.by[k].steps; }).sort(function (a, b) { return s.by[b].done - s.by[a].done; }), best = KINDS.map(function (k) { return Store.ranked(k)[0]; }).filter(Boolean);
    var UNITS = { Serie: ["Folge", "Folgen"], Anime: ["Folge", "Folgen"], Podcast: ["Folge", "Folgen"], Manga: ["Kapitel", "Kapitel"], Buch: ["Seite", "Seiten"], Spiel: ["Stunde", "Stunden"] };
    return backButton() + head(T("Statistik"), dateText(s.from) + " – " + dateText(s.to), demo || !s.done.length && !s.days ? "" : '<button type="button" class="plain" data-do="share-stats">' + icon("share") + T("Als Bild teilen") + "</button>")
      + '<div class="chips swipe" data-swipe="range">' + ranges.map(function (x) { return chip(x[1], x[0] === range, "range", x[0]); }).join("") + "</div>"
      + '<dl class="area cards">' + statCards(s, range).map(function (c) { return "<div><dt>" + c[0] + "</dt><dd><b>" + c[1] + "</b> " + c[2] + (c[3] ? "<small>" + c[3] + "</small>" : "") + "</dd></div>"; }).join("") + "</dl>"
      + '<p class="quiet source">' + (s.since ? T("Folgen, Stunden und Tage zählt die App seit dem {0}.", dateText(s.since)) : T("Folgen, Stunden und Tage zählt die App ab jetzt mit, sobald du etwas abhakst.")) + "</p>"
      + '<div class="two"><section class="area"><h2>' + T(range === "all" ? "Beendete Titel pro Jahr" : range === "30" ? "Beendete Titel, je sechs Tage" : "Beendete Titel pro Monat") + '</h2><ul class="columns">' + s.bars.map(function (b) {
        return '<li title="' + esc(b[2] + ": " + b[1]) + '"><span class="hidden">' + esc(b[2]) + ": " + b[1] + '</span><div aria-hidden="true">' + (b === top_ && b[1] ? "<b>" + b[1] + "</b>" : "") + '<i style="height:' + (b[1] / most * 84).toFixed(1) + '%"></i></div><small aria-hidden="true">' + esc(b[0]) + "</small></li>";
      }).join("") + "</ul></section>"
      + '<section class="area"><h2>' + T("Nach Kategorie") + "</h2>" + (kinds.length ? "<table><tr><th>" + T("Kategorie") + "</th><th>" + T("Beendet") + "</th><th>" + T("Fortschritt") + "</th></tr>" + kinds.map(function (k) {
        return "<tr><td>" + T(MANY[k]) + "</td><td>" + s.by[k].done + "</td><td>" + (s.by[k].steps && UNITS[k] ? amount(s.by[k].steps, UNITS[k][0], UNITS[k][1]) : "–") + "</td></tr>";
      }).join("") + "</table>" : '<p class="quiet">' + T("In dieser Zeit hast du noch nichts beendet.") + "</p>") + "</section></div>"
      + (best.length ? "<h2>" + T("Meine Nummer 1") + '</h2><div class="swipe covers" data-swipe="firsts">' + best.map(function (o) { return '<div class="cell"><a class="tile" href="' + link("t/" + o.id) + '"><div class="art">' + cover(o) + badge(o) + "</div><strong>" + esc(o.title) + "</strong><span>" + T(o.kind) + "</span></a></div>"; }).join("") + "</div>" : "")
      + lately(Store.all()) + '<div class="menu">' + row("jahr", "trophy", T("Jahresrückblick"), "") + "</div>";
  }
  function shareStats(b) {
    var range = statRange(), s = statistics(range), c = document.createElement("canvas"), g = c.getContext("2d"), most = Math.max.apply(null, s.bars.map(function (x) { return x[1]; }).concat(1)), wide_ = 920 / s.bars.length;
    c.width = 1080; c.height = 1350;
    function text(t, x, y, size, weight, color, align) { g.font = weight + " " + size + "px Inter, sans-serif"; g.fillStyle = color; g.textAlign = align || "left"; g.fillText(t, x, y, 960); }
    function fill() {
      g.fillStyle = "#741a29"; g.fillRect(0, 0, 1080, 1350);
      text(T("Statistik"), 80, 150, 76, 800, "#fff");
      text(range === "30" ? T("30 Tage") : range === "all" ? T("Alles") : range, 80, 212, 40, 500, "#f3bfc5");
      statCards(s, range).forEach(function (k, n) { var x = 80 + n % 2 * 480, y = 350 + Math.floor(n / 2) * 200; text(k[0], x, y - 60, 32, 500, "#f3bfc5"); text(k[1], x, y + 28, 92, 800, "#fff"); text(k[2], x, y + 74, 34, 600, "#fff"); });
      text(T("Beendete Titel"), 80, 800, 38, 700, "#fff");
      s.bars.forEach(function (x, n) {
        var h = x[1] / most * 300, left = 80 + n * wide_ + wide_ * .18;
        g.fillStyle = "#f0909b"; g.fillRect(left, 1180 - h, wide_ * .64, h);
        if (x[1] === most && x[1]) text(String(x[1]), left + wide_ * .32, 1164 - h, 32, 700, "#fff", "center");
        text(x[0], left + wide_ * .32, 1222, 25, 500, "#f3bfc5", "center");
      });
      g.fillStyle = "#f3bfc5"; g.fillRect(80, 1180, 920, 3);
      text("Media Manager", 80, 1296, 32, 700, "#fff");
    }
    b.disabled = true;
    fill();
    c.toBlob(function (blob) { b.disabled = false; send(blob, "Media Manager " + (range === "all" ? T("Statistik") : range) + ".png", "image/png"); }, "image/png");
  }
  // Datei weitergeben: auf dem Handy über „Teilen“, sonst als Download.
  function send(blob, name_, type) {
    var file = null, url, l;
    try { file = new File([blob], name_, { type: type }); } catch (e) { /* älteres Gerät */ }
    if (file && navigator.canShare && navigator.canShare({ files: [file] }) && (ios || /Android/.test(navigator.userAgent))) return navigator.share({ files: [file] }).catch(function (e) { if (e.name !== "AbortError") toast(T("Teilen ging nicht.")); });
    url = URL.createObjectURL(blob); l = document.createElement("a");
    l.href = url; l.download = name_;
    document.body.appendChild(l); l.click(); l.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
  }

  // ---------- Profil mit Einstellungen ----------
  // Breit: links die Bereiche, rechts der Inhalt. Handy: erst die Liste, dann der Bereich als eigene Seite.
  function row(to, ic, name, more, on) { return '<a class="row" href="' + link(to) + '"' + (on ? ' aria-current="page"' : "") + ">" + icon(ic) + "<span>" + name + "</span>" + (more ? "<small>" + more + "</small>" : "") + '<i class="mob">' + icon("right") + "</i></a>"; }
  var SECTIONS = { darstellung: ["sun", "Darstellung"], sprache: ["globe", "Sprache"], meldungen: ["bell", "Benachrichtigungen"], plakate: ["image", "Filmplakate"], sicherung: ["save", "Sicherung"], app: ["info", "Über die App"] };
  function sectionList() { return Object.keys(SECTIONS).filter(function (k) { return !demo || k === "darstellung" || k === "sicherung"; }); }
  function pageProfile(which) { // which: Bereich der Einstellungen, "bild" oder nichts
    var me = Profil.get(), at = which || (wide() ? "darstellung" : ""), all = Store.all();
    var side = '<div class="side"><div class="who-am-i"><a href="' + link("bild") + '" aria-label="' + T("Profilbild ändern") + '">' + Profil.avatar("huge") + "</a><div>" + (which ? "<strong>" : "<h1>") + (me.name ? esc(me.name) : T("Mein Profil")) + (which ? "</strong>" : "</h1>") + '<a class="more" href="' + link("bild") + '">' + T("Profil bearbeiten") + "</a></div></div>"
      + '<button type="button" class="plain backup" data-do="backup">' + icon("save") + "<span>" + T("Jetzt sichern") + "<small>" + (Store.lastBackup() ? T("Letzte Sicherung: {0}", dateText(Store.lastBackup())) : T("Noch keine Sicherung")) + "</small></span></button>"
      + '<div class="menu"><h6>' + T("Meine Sachen") + "</h6>" + '<div class="mob">' + row("listen", "rows", T("Listen"), Store.lists().length || "") + row("ranglisten", "trophy", T("Ranglisten"), "") + row("statistik", "chart", T("Statistik"), "") + row("favoriten", "heart", T("Favoriten"), all.filter(function (i) { return i.fav; }).length || "") + "</div>"
      + (demo ? "" : row("personen", "Person", T("Personen"), Store.people().length || "")) + row("jahr", "star", T("Jahresrückblick"), "") + "<h6>" + T("Einstellungen") + "</h6>"
      + sectionList().map(function (k) { return row("e/" + k, SECTIONS[k][0], T(SECTIONS[k][1]), "", k === at); }).join("") + "</div></div>";
    return '<div class="pf' + (which ? " inner" : "") + '">' + side + '<div class="pane">' + (at === "bild" ? pagePicture() : at ? (which ? backButton() : "") + "<h1" + (which ? "" : ' class="second"') + ">" + T(SECTIONS[at][1]) + "</h1>" + section(at) : "") + "</div></div>";
  }
  function lately(all) { // die fünf zuletzt geänderten Titel, nach Tagen
    var day = "", rows = all.slice().sort(recent).slice(0, 5).filter(function (o) { return o.changed; });
    return rows.length ? "<h2>" + T("Zuletzt") + '</h2><div class="rows lately">' + rows.map(function (o) {
      var d = iso(new Date(o.changed)), title = d === day ? "" : "<h3>" + when(d) + "</h3>";
      day = d;
      return title + '<a class="hit" href="' + link("t/" + o.id) + '">' + cover(o, "tiny") + "<div><strong>" + esc(o.title) + "</strong><span" + (UNIT[o.kind] && o.state === "In-progress" ? ">" + place(o) : EN + ">" + T(o.state)) + "</span></div>" + badge(o) + "</a>";
    }).join("") + "</div>" : "";
  }
  function pagePicture() { // Name, Figur, Farbe oder ein eigenes Foto
    var me = Profil.get(), photo = Own ? Own.get("profil") : "";
    function b(on, act, v, name, inner, cls) { return '<button type="button" class="' + cls + '" aria-pressed="' + on + '" aria-label="' + esc(name) + '" data-do="' + act + '" data-v="' + v + '">' + inner + "</button>"; }
    return backButton() + "<h1>" + T("Profil bearbeiten") + '</h1><div class="who-am-i alone">' + Profil.avatar("huge") + '</div><label class="field">' + T("Dein Name") + '<input type="text" maxlength="30" autocomplete="nickname" enterkeyhint="done" data-type="my-name" value="' + esc(me.name) + '"></label>'
      + "<h2>" + T("Figur") + '</h2><div class="figures" role="group" aria-label="' + T("Figur") + '">' + Profil.figures.map(function (f) { return b(me.pic === f[0], "figure", f[0], T(f[1]), '<span class="avatar tone-' + me.tone + '">' + Profil.figure(f[0]) + "</span>", ""); }).join("") + "</div>"
      + "<h2>" + T("Farbe") + '</h2><div class="tones" role="group" aria-label="' + T("Farbe") + '">' + Profil.tones.map(function (t) { return b(me.tone === t, "tone", t, T(TONE[t]), me.tone === t ? icon("check") : "", "tone-" + t); }).join("") + "</div>"
      + (Own ? "<h2>" + T("Eigenes Foto") + '</h2><div class="photo-pick">' + (photo && me.pic !== "foto" ? '<button type="button" class="plain" data-do="figure" data-v="foto">' + T("Mein Foto nehmen") + "</button>" : "") + '<label class="plain file">' + icon("camera") + T(photo ? "Anderes Foto wählen" : "Foto wählen") + '<input type="file" accept="image/*" data-change="my-photo"></label>'
        + (photo ? '<button type="button" class="more" data-do="no-photo">' + T("Foto entfernen") + "</button>" : "") + '</div><p class="quiet">' + T("Es wird verkleinert und bleibt nur auf deinem Gerät.") + "</p>" : "") + '<button type="button" class="primary done" data-do="back">' + T("Fertig") + "</button>";
  }
  var TONE = { red: "Rot", orange: "Orange", gold: "Gold", green: "Grün", teal: "Türkis", blue: "Blau", violet: "Violett", pink: "Rosa" };

  // ---------- Einstellungen ----------
  function languages() {
    return '<div class="chips looks" role="group" aria-label="' + T("Sprache") + '">' + [["", T("Wie das Gerät")]].concat(LANGS).map(function (l) {
      return '<button type="button" class="chip"' + (l[0] ? ' lang="' + l[0] + '"' : "") + ' aria-pressed="' + (LANG_WISH === l[0]) + '" data-do="language" data-v="' + l[0] + '">' + l[1] + "</button>";
    }).join("") + '</div><p class="quiet">' + T("Beschreibungen aus Wikipedia kommen in dieser Sprache, sobald du einen Titel öffnest. Gespeicherte Titelnamen bleiben, wie sie sind.") + "</p>";
  }
  function looks(what, label, list) {
    var now = setLook()[what];
    return "<h3>" + T(label) + '</h3><div class="chips looks" role="group" aria-label="' + T(label) + '">' + list.map(function (l) {
      return '<button type="button" class="chip" aria-pressed="' + (now === l[0]) + '" data-do="look-as" data-id="' + what + '" data-v="' + l[0] + '">' + T(l[1]) + "</button>";
    }).join("") + "</div>";
  }
  function card(html) { return '<section class="area">' + html + "</section>"; }
  function section(which) {
    var last = Store.lastBackup();
    if (which === "darstellung") return !window.setLook ? "" : card(looks("look", "Aussehen", [["", "Wie das Gerät"], ["light", "Hell"], ["dark", "Dunkel"]]) + '<p class="quiet">' + T("Gilt nur auf diesem Gerät.") + "</p>")
      + card(looks("text", "Schriftgröße", [["", ios ? "Wie das Gerät" : "Normal"], ["1.25", "Groß"], ["1.5", "Sehr groß"]])) + card(looks("contrast", "Kontrast", [["", "Wie das Gerät"], ["more", "Stark"]]))
      + '<p class="quiet">' + T("„Bewegung reduzieren“ und VoiceOver übernimmt die App von selbst aus den Einstellungen deines Geräts.") + "</p>";
    if (which === "sprache") return card(languages()) + (window.Translate && Translate.able && Translate.installed() ? card("<h2>" + T("Übersetzer") + "</h2><p>" + T("Englische Beschreibungen übersetzt die App auf deinem Gerät, mit {0}. Das belegt {1} MB.", out("https://github.com/mozilla/translations", "Firefox Translations"), Translate.size) + '</p><button type="button" class="plain" data-do="no-translate">' + T("Übersetzer entfernen") + "</button>") : "");
    if (which === "meldungen") return tellSettings();
    if (which === "plakate") return posterSettings();
    if (which === "app") return card("<h2>" + T("Version {0}", esc(VERSION.nr)) + "</h2><p>" + T("Neu: {0}.", newsOf(VERSION)) + '</p><button type="button" class="plain" data-do="look">' + T("Nach neuer Version suchen") + "</button>") + card('<a class="row" href="' + link("quellen") + '">' + icon("link") + T("Quellen und Lizenzen") + '</a><p class="quiet">' + T("Alle Dienste, von denen Texte, Bilder und Zahlen kommen.") + " " + T("Beim Suchen geht nur dein Suchwort dorthin. Deine Liste bleibt auf dem Gerät.") + "</p>");
    return card("<p>" + (demo ? "Deine Titel sind in deinem Claude-Konto gespeichert. Du siehst sie auf jedem Gerät, auf dem du angemeldet bist. Mit einer Sicherungsdatei hast du zusätzlich eine eigene Kopie."
        : T("Deine {0} Titel liegen nur in dieser App. Wenn du die App löschst, sind sie weg. Mit einer Sicherungsdatei holst du sie zurück oder nimmst sie auf ein anderes Gerät mit.", Store.all().length)) + '</p><p class="quiet">'
      + (last ? T("Letzte Sicherung: {0}", dateText(last)) : T("Noch keine Sicherung")) + '</p><button type="button" class="primary" data-do="backup">' + icon("share") + T("Sicherungsdatei speichern") + "</button>"
      + '<label class="plain file">' + T("Datei laden") + '<input type="file" id="file" multiple></label><p class="quiet">' + T("Geht mit Sicherungen, mit Listen von IMDb, Letterboxd und MyAnimeList und mit einer Textdatei, ein Titel pro Zeile.") + "</p>") + (demo ? "" : card("<h2>" + T("Listen von IMDb, Letterboxd und MyAnimeList") + "</h2><p>" + T("Übernimm deine Bewertungen und Listen, statt alles von Hand einzutragen.") + "</p><h3>IMDb</h3>" + '<ol class="how"><li>' + T("Auf imdb.com anmelden, im Browser und nicht in der IMDb-App.") + "</li><li>" + T("Bei deinen Bewertungen, deiner Watchlist oder einer eigenen Liste oben rechts auf „Export“ tippen.") + "</li><li>" + T("Die fertige Datei auf {0} herunterladen und hier auswählen.", out("https://www.imdb.com/exports/", "imdb.com/exports")) + '</li></ol><h3>Letterboxd</h3><ol class="how"><li>' + T("Im Browser {0} öffnen und anmelden.", out("https://letterboxd.com/settings/data/", "letterboxd.com/settings/data")) + "</li><li>" + T("Auf „Export your data“ tippen und die ZIP-Datei hier auswählen. Entpacken musst du sie nicht.") + "</li></ol><h3>MyAnimeList</h3>" + '<ol class="how"><li>' + T("Im Browser {0} öffnen und anmelden.", out("https://myanimelist.net/panel.php?go=export", "myanimelist.net/panel.php?go=export")) + "</li><li>" + T("„Anime List“ oder „Manga List“ wählen, auf „Export My List“ tippen und die Datei hier auswählen. Beide Dateien gehen auch zusammen.") + '</li></ol><label class="plain file">' + T("Datei auswählen") + '<input type="file" id="lists" multiple></label><p class="quiet">' + T("Die Datei wird nur auf deinem Gerät gelesen. Für Namen und Bilder gehen Titel und Nummern an Wikidata, TVmaze und MangaBaka.") + "</p>")) + '<div id="copies">' + copiesBox() + "</div>"
      + '<details><summary>' + T("Sicherung als Text") + '</summary><p>' + T("Falls Dateien auf deinem Gerät nicht gehen: Kopiere den Text in eine Notiz. Zum Laden fügst du ihn hier wieder ein.") + '</p><p>' + T("Eigene Bilder sind nur in der Sicherungsdatei dabei.") + '</p><form data-form="text"><textarea name="raw" rows="6" aria-label="' + T("Sicherung als Text") + '">'
      + '</textarea><button type="button" class="plain" data-do="fill">' + T("Meine Titel als Text zeigen") + '</button><button class="plain">' + T("Text laden") + '</button></form></details>';
  }
  // Tägliche Kopien in der App, siehe kopien.js.
  var copies = null;
  function loadCopies() {
    if (demo || !window.Kopien) return;
    Kopien.days().then(function (d) {
      copies = d;
      var box = document.getElementById("copies"), lost = document.getElementById("lost");
      if (box) box.innerHTML = copiesBox();
      if (lost) lost.innerHTML = lostBox();
    }, function () { copies = []; });
  }
  function copyButton(d) { return '<button type="button" class="plain" data-do="copy-back" data-v="' + d + '" aria-label="' + T("Kopie vom {0} zurückholen", dateText(d)) + '">' + T("Zurückholen") + "</button>"; }
  function copiesBox() {
    if (demo || !window.Kopien) return "";
    return card("<h2>" + T("Automatische Kopien") + "</h2><p>" + T("Die App merkt sich jeden Tag, an dem du sie öffnest, deine Titel, Listen und Notizen. Die letzten sieben Kopien bleiben. Zurückholen bringt gelöschte Titel wieder, deine neueren Änderungen bleiben.") + '</p><p class="quiet">' + T("Löschst du die App, sind auch diese Kopien weg. Speichere deshalb zusätzlich eine Sicherungsdatei.") + "</p>"
      + (copies && copies.length ? '<ul class="copies">' + copies.map(function (d) { return "<li><span>" + (d === shift(0) ? T("Heute") : dateText(d)) + "</span>" + copyButton(d) + "</li>"; }).join("") + "</ul>" : '<p class="quiet">' + T("Noch keine Kopie") + "</p>"));
  }
  function lostBox() { // die Liste ist leer, aber es gibt noch eine Kopie
    return copies && copies.length && !Store.all().length ? '<div class="hint"><strong>' + T("Es gibt noch eine Kopie deiner Titel.") + "</strong>" + T("Sie ist vom {0}.", dateText(copies[0])) + "<br>" + copyButton(copies[0]) + "</div>" : "";
  }
  function dailyCopy() {
    if (demo || !window.Kopien || !Store.all().length) return loadCopies();
    Kopien.daily(shift(0), Store.backupText()).then(loadCopies, loadCopies);
  }
  function tellSettings() {
    var can = window.Notification && navigator.serviceWorker, no = can && Notification.permission === "denied", on = telling();
    return card("<h2>" + T("In der App") + "</h2><p>" + T("Neue Folgen, Manga-Kapitel und Filmstarts zu deinen Titeln stehen oben auf dem Start und als Zahl am Kalender.") + "</p>")
      + card("<h2>" + T("Mitteilungen auf dem Gerät") + "</h2><p>" + T("Die App sieht nach, wenn du sie öffnest, und solange sie im Hintergrund offen ist. Ganz geschlossen kann sie nichts melden, dafür bräuchte sie einen eigenen Server.") + "</p>"
        + (no ? '<p class="quiet">' + T("Du hast Mitteilungen für diese App abgelehnt. Erlaube sie in den Einstellungen deines Geräts.") + "</p>" : !can ? '<p class="quiet">' + T(ios && !standalone ? "Auf iPhone und iPad geht das nur in der App auf dem Home-Bildschirm." : "Dein Browser kann keine Mitteilungen zeigen.") + "</p>"
          : '<div class="seg looks" role="group" aria-label="' + T("Mitteilungen auf dem Gerät") + '">' + [["", "Aus"], ["1", "An"]].map(function (x) { return '<button type="button" data-do="tell" data-v="' + x[0] + '" aria-pressed="' + (on === !!x[0]) + '">' + T(x[1]) + "</button>"; }).join("") + "</div>"))
      + card("<h2>" + T("Auch bei geschlossener App") + "</h2><p>" + T("Übernimm bekannte Termine in den Kalender deines Geräts. Er erinnert dich um 9 Uhr am Tag selbst. Manga-Kapitel haben vorher kein Datum und fehlen deshalb.") + '</p><button type="button" class="plain" data-do="ics">' + icon("calendar") + T("In den Kalender meines Geräts") + "</button>");
  }

  function tmdbNote() { return '<img class="mark" loading="lazy" referrerpolicy="no-referrer" src="https://www.themoviedb.org/assets/v4/logos/v2/blue_short-8e7b30f73a4020692ccca9c88bafe5dcb6f8a62a4c6bc55cd9ba82bb2cd95f6c.svg" alt="TMDB"><span lang="en">This product uses the TMDB API but is not endorsed or certified by TMDB.</span>'; }
  function posterSettings() {
    return card("<h2>TMDB</h2><p>" + T("Plakate für Filme und Serien. Du brauchst einen eigenen kostenlosen Schlüssel. Er bleibt auf diesem Gerät und steht in keiner Sicherung.") + "</p>"
        + (Tmdb.active() ? '<p class="quiet">' + T(Tmdb.bad() ? "TMDB nimmt den Schlüssel nicht mehr an." : "Eingeschaltet") + '</p><button type="button" class="plain" data-do="no-tmdb">' + T("Schlüssel entfernen") + "</button>"
          : '<form data-form="tmdb"><label>' + T("Schlüssel von TMDB") + '<input name="key" type="password" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" required></label><button class="primary">' + T("Prüfen und einschalten") + "</button></form>"))
      + (Tmdb.active() ? "" : card("<h2>" + T("So bekommst du einen Schlüssel") + '</h2><ol class="guide"><li>' + T("Lege bei {0} ein kostenloses Konto an.", out("https://www.themoviedb.org/signup", "TMDB")) + "</li><li>" + T("Öffne dort {0} und beantrage einen Schlüssel für private Nutzung.", out("https://www.themoviedb.org/settings/api", T("Einstellungen, API"))) + "</li><li>" + T("Kopiere den Schlüssel und füge ihn oben ein.") + "</li></ol>"))
      + '<p class="quiet">' + T("Gib den Schlüssel nicht weiter, jeder braucht einen eigenen. TMDB erfährt dann, welche Filme und Serien du hier ansiehst.") + '</p><p class="quiet">' + tmdbNote() + "</p>";
  }
  function pageSources() {
    var cc = "https://creativecommons.org/licenses/", zero = ["CC0", "https://creativecommons.org/publicdomain/zero/1.0/"];
    var list = [
      ["TVmaze", "https://www.tvmaze.com", "Serien, Anime, Folgen, Sendetermine und Bilder", ["CC BY-SA 4.0", cc + "by-sa/4.0/"]],
      ["MangaBaka", "https://mangabaka.org", "Manga mit Kapitelzahl und Cover", ["CC BY-NC-SA 4.0", cc + "by-nc-sa/4.0/"], T("Enthält Angaben von {0}.", "AniList, Anime-Planet, Kitsu, MangaUpdates, MyAnimeList, Shikimori")],
      ["Wikidata", "https://www.wikidata.org", "Filme, Spiele, Podcasts, Personen, Starttermine und Bewertungen", zero],
      ["Wikipedia", "https://" + LANG + ".wikipedia.org", "Beschreibungen, gekürzt, und Bücher", ["CC BY-SA 4.0", cc + "by-sa/4.0/"]],
      ["Wikimedia Commons", "https://commons.wikimedia.org", "Fotos von Personen und Schriftzüge", null, T("Urheber und Lizenz stehen beim jeweiligen Bild. Den Link findest du auf der Seite der Person oder des Titels.")],
      ["Open Library", "https://openlibrary.org", "Bücher und Buchcover", null],
      ["Deutsche Nationalbibliothek", "https://www.dnb.de", "Deutsche Bücher", zero],
      ["fyyd", "https://fyyd.de", "Podcasts mit Bild", null],
      ["gpodder.net", "https://gpodder.net", "Podcasts", null],
      ["TMDB", "https://www.themoviedb.org", "Plakate, nur mit eigenem Schlüssel", null, tmdbNote()]
    ], parts = [
      ["Firefox Translations", "https://github.com/mozilla/translations", "Übersetzer auf dem Gerät", ["MPL 2.0", "https://www.mozilla.org/MPL/2.0/"]],
      ["Bergamot", "https://github.com/browsermt/bergamot-translator", "Übersetzer auf dem Gerät", ["MPL 2.0", "https://www.mozilla.org/MPL/2.0/"]],
      ["ZXing", "https://github.com/zxing-js/library", "Strichcodes lesen", ["Apache 2.0", "https://www.apache.org/licenses/LICENSE-2.0"]],
      ["Lucide", "https://lucide.dev", "Symbole", ["ISC", "https://lucide.dev/license"]],
      ["Inter", "https://rsms.me/inter/", "Schrift", ["OFL 1.1", "https://openfontlicense.org"]]
    ];
    function rows(all) {
      return '<ul class="origins">' + all.map(function (r) {
        return "<li><strong>" + out(r[1], r[0]) + "</strong>" + (r[3] ? '<span class="license">' + out(r[3][1], r[3][0]) + "</span>" : "") + "<p>" + T(r[2]) + "</p>" + (r[4] ? '<p class="quiet">' + r[4] + "</p>" : "") + "</li>";
      }).join("") + "</ul>";
    }
    return '<div class="one"><button type="button" class="back" data-do="back">' + icon("back") + T("Zurück") + "</button><h1>" + T("Quellen und Lizenzen") + "</h1><p>" + T("Danke an alle, die diese Daten sammeln und frei teilen.") + "</p>" + card("<h2>" + T("Über dieses Projekt") + "</h2><p>" + T(window.PRIVAT ? "Media Manager ist ein privates, nicht-kommerzielles Hobbyprojekt für den eigenen Gebrauch und gerade in einer Testphase. Es gibt keine Werbung, kein Konto und keine Käufe. Niemand verdient damit Geld." : "Media Manager ist ein nicht-kommerzielles Hobbyprojekt. Die App ist frei zugänglich und kostenlos, ohne Werbung, ohne Konto und ohne Käufe. Niemand verdient damit Geld.") + "</p><p>" + T("Die App gehört zu keinem der genannten Dienste und wird von keinem unterstützt oder geprüft. Sie bietet keine Filme, Serien, Bücher oder Spiele zum Ansehen oder Herunterladen an.") + "</p><p>" + T("Cover, Schriftzüge, Namen und Marken gehören den jeweiligen Rechteinhabern. Bilder lädt dein Gerät direkt bei den jeweiligen Anbietern, sie liegen nicht im Projekt.") + "</p><p>" + T("Du hast Rechte an einem Inhalt und möchtest ihn hier nicht sehen? Melde es {0}, dann wird er entfernt.", out("https://github.com/Syreleroy/media-manager/issues", T("auf der Projektseite"))) + "</p>")
      + "<h2>" + T("Daten und Bilder") + "</h2>" + rows(list) + "<h2>" + T("Bausteine der App") + "</h2>" + rows(parts)
      + '<p class="quiet">' + T("Bewertungen von IMDb, Rotten Tomatoes und Metacritic stehen so in Wikidata und können älter sein.") + "</p>"
      + "<h2>" + T("Was wohin geht") + "</h2><p>" + T("Deine Liste, Sterne und Notizen bleiben auf dem Gerät. Die Dienste bekommen dein Suchwort, die Kennung eines Titels und wie bei jeder Internetseite deine IP-Adresse.") + "</p></div>";
  }

  // ---------- Ablauf ----------
  var trail = [], places = {}; // besuchte Seiten und wie weit dort gescrollt war
  function name(p) {
    var part = p.split("/"), o = part[0] === "t" ? Store.get(part[1]) : part[0] === "p" ? findPerson(part[1]) : null;
    if (part[0] === "l") return (Store.list(part[1]) || { name: T("Listen") }).name;
    if (part[0] === "e") return T((SECTIONS[part[1]] || SECTIONS.app)[1]);
    return o ? o.title || o.name : T(part[0] === "k" ? MANY[part[1]] : { alle: T("Alle Medien"), favoriten: T("Favoriten"), neu: T("Titel hinzufügen"), personen: T("Personen"), neues: T("Neuerscheinungen"), kalender: T("Kalender"), listen: T("Listen"), statistik: T("Statistik"), ranglisten: T("Ranglisten"), heute: T("Was heute?"), profil: T("Profil"), bild: T("Profil bearbeiten"), jahr: T("Jahresrückblick"), mehr: T("Einstellungen"), quellen: T("Quellen und Lizenzen") }[p] || "");
  }
  // Nach dem Neuzeichnen steht der Fokus wieder auf demselben Knopf, wichtig für VoiceOver und Tastatur.
  function focused() {
    var a = document.activeElement;
    if (!a || !$main.contains(a) || !a.getAttribute("data-do")) return function () {};
    var want = ["data-do", "data-id", "data-v", "aria-label"].map(function (n) { return a.getAttribute(n); });
    return function () {
      var all = [].slice.call($main.querySelectorAll("[data-do]")), best = null, most = 0;
      all.forEach(function (b) {
        var same = ["data-do", "data-id", "data-v", "aria-label"].map(function (n) { return b.getAttribute(n); });
        if (same[0] !== want[0] || same[1] !== want[1]) return;
        var points = 1 + (same[2] === want[2] ? 2 : 0) + (same[3] === want[3] ? 1 : 0);
        if (points > most) { most = points; best = b; }
      });
      if (best && most > 1) best.focus({ preventScroll: true });
    };
  }
  function path() {
    try {
      var h = decodeURIComponent(location.hash.slice(1));
      return h === "start" ? "" : h.replace(/^([ktpel])-/, "$1/");
    } catch (e) { return ""; }
  }
  // Wird die Seite beim Ausfüllen neu gezeichnet, bleiben die Eingaben stehen.
  function halfDone() {
    var f = $main.querySelector("details[open] > [data-form=edit]"), was = {};
    if (!f) return function () {};
    [].forEach.call(f.elements, function (e) { if (e.name) was[e.name] = e.value; });
    return function () {
      var n = $main.querySelector("[data-form=edit]");
      if (!n || n.getAttribute("data-id") !== f.getAttribute("data-id")) return;
      n.parentNode.open = true;
      [].forEach.call(n.elements, function (e) { if (e.name && e.name in was) e.value = was[e.name]; });
    };
  }
  // ---------- Bewegung ----------
  // Bewegt sich nur, was sich durch einen Tipp geändert hat. Ältere Geräte und „Bewegung reduzieren“ zeigen sofort das Ergebnis.
  var EASE = "cubic-bezier(.2,.8,.2,1)", slide = 0;
  function calmly() { return !$main.animate || (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches); }
  function each(css, f) { [].forEach.call($main.querySelectorAll(css), f); }
  function before() { // merkt sich Plätze und Balken und bewegt sie nach dem Neuzeichnen vom alten zum neuen Stand
    if (calmly()) return function () {};
    var at = {}, bars = {}, any = false, page = path();
    each("[data-flip]", function (e) { at[e.getAttribute("data-flip")] = e.getBoundingClientRect(); any = true; });
    each("[data-slide]", function (e) { bars["slide" + e.getAttribute("data-slide")] = getComputedStyle(e).transform; });
    each("[data-bar]", function (e) { bars[e.getAttribute("data-bar")] = getComputedStyle(e.firstChild).transform; });
    return function () {
      if (path() !== page) return;
      each("[data-flip]", function (e) {
        var old = at[e.getAttribute("data-flip")], now = e.getBoundingClientRect();
        if (!old) { if (any) e.animate([{ opacity: 0, transform: "translateY(-10px)" }, { opacity: 1, transform: "none" }], { duration: 240, easing: EASE }); return; }
        var x = old.left - now.left, y = old.top - now.top;
        if (Math.abs(x) + Math.abs(y) < 2) return;
        e.animate([{ transform: "translate(" + x + "px," + y + "px)" }, { transform: "none" }], { duration: 260, easing: EASE });
      });
      each("[data-slide]", function (e) {
        var was = bars["slide" + e.getAttribute("data-slide")], now = getComputedStyle(e).transform;
        if (was && was !== now) e.animate([{ transform: was }, { transform: now }], { duration: 240, easing: EASE });
      });
      each("[data-bar]", function (e) {
        var was = bars[e.getAttribute("data-bar")], now = getComputedStyle(e.firstChild).transform;
        if (was && was !== now) e.firstChild.animate([{ transform: was }, { transform: now }], { duration: 300, easing: EASE });
      });
    };
  }
  function pop(css, gap) {
    if (calmly()) return;
    var n = 0;
    each(css, function (e) { e.animate([{ transform: "scale(.6)" }, { transform: "scale(1.25)", offset: .55 }, { transform: "scale(1)" }], { duration: 320, delay: (gap || 0) * n++, easing: "ease-out", fill: "backwards" }); });
  }
  function enter() { // neue Seite: vorwärts von rechts, zurück von links
    if (!slide || calmly()) return;
    var root = document.documentElement;
    root.classList.add("moving");
    $main.animate([{ opacity: 0, transform: "translateX(" + slide * 22 + "px)" }, { opacity: 1, transform: "none" }], { duration: 240, easing: EASE }).onfinish = function () { root.classList.remove("moving"); };
    slide = 0;
  }
  // Das angetippte Cover wächst in die Titelseite und beim Zurückgehen wieder an seinen Platz. Ohne View Transitions bleibt enter().
  var touched = null, growing = 0;
  function inView(e) { var b = e && e.getBoundingClientRect(); return b && b.width && b.bottom > 0 && b.top < window.innerHeight ? e : null; }
  function coverOf(id) { return [].filter.call($main.querySelectorAll('[data-cover-of="' + id + '"]'), function (e) { return !e.closest(".glow, .mini") && inView(e); })[0]; }
  function grow(id, back, go) {
    var from = back ? inView($main.querySelector(".hero .cover.big")) : touched && $main.contains(touched) ? inView(touched) : null, to, mine, view_;
    touched = null;
    if (!id || !from || !document.startViewTransition || calmly()) return go();
    slide = 0;
    mine = ++growing;
    from.style.viewTransitionName = "cover";
    view_ = document.startViewTransition(function () {
      from.style.viewTransitionName = "";
      go();
      to = mine === growing ? back ? coverOf(id) : $main.querySelector(".hero .cover.big") : null;
      if (to) to.style.viewTransitionName = "cover";
    });
    function end() { if (to && mine === growing) to.style.viewTransitionName = ""; }
    view_.ready.catch(function () { /* übersprungen */ });
    view_.finished.then(end, end);
  }
  var opened = {};
  function stagger(p) { // Cover kommen nacheinander, aber nur beim ersten Öffnen einer Seite
    if (opened[p] || p.indexOf("t/") === 0 || !$main.querySelector(".tile, .go, .stack")) return;
    opened[p] = true;
    if (calmly()) return;
    [".go", ".grid .cell, .grid > .tile, .rows .hit, .stack"].forEach(function (css) {
      [].slice.call($main.querySelectorAll(css), 0, 12).forEach(function (e, n) {
        e.animate([{ opacity: 0, transform: "translateY(10px)" }, { opacity: 1, transform: "none" }], { duration: 260, delay: n * 28, easing: EASE, fill: "backwards" });
      });
    });
  }
  function swipes() { // Wischreihen bleiben beim Neuzeichnen, wo sie waren
    var at = {};
    each("[data-swipe]", function (e) { at[e.getAttribute("data-swipe")] = e.scrollLeft; });
    return function () { each("[data-swipe]", function (e) { var x = at[e.getAttribute("data-swipe")]; if (x) e.scrollLeft = x; }); };
  }
  // Schon geladene Bilder ziehen beim Neuzeichnen um. Neu gebaute würden kurz leer erscheinen, das flackert.
  function holdImages() {
    var old = {}, were = [];
    each("img", function (i) { were.push(i); if (i.complete && i.naturalWidth) (old[i.src] = old[i.src] || []).push(i); });
    return function () {
      each("img", function (i) {
        var o;
        if (were.indexOf(i) >= 0) return; // steht noch, wo es war
        do o = old[i.src] && old[i.src].shift(); while (o && $main.contains(o));
        if (!o) return;
        o.className = i.className;
        o.alt = i.alt;
        o.removeAttribute("style");
        i.parentNode.replaceChild(o, i);
      });
      // Was gleich zu sehen ist, sofort laden. Safari wartet mit „lazy“ sonst zu lange.
      [].slice.call($main.querySelectorAll('img[loading="lazy"]'), 0, 40).forEach(function (i) {
        var b = i.getBoundingClientRect();
        if (b.top < window.innerHeight * 1.5 && b.left < window.innerWidth * 1.5) i.loading = "eager";
      });
    };
  }
  // Die Titelseite ist lang. Nach einem Tipp werden nur die Teile neu gebaut, die sich geändert haben,
  // sonst flackern Leiste und Bilder. Verglichen wird, was beim letzten Mal gebaut wurde.
  function drawTitle(id, keep) {
    var box = document.createElement("template"), html = pageTitle(id), old = $main.querySelector(".one"), next, parts, a = 0, b = 0, n;
    box.innerHTML = html;
    next = box.content.firstElementChild;
    parts = [].map.call(next.children, function (e) { return e.outerHTML; });
    function still(i, j) { // die nachgeladenen Kästen schreibt die App auch direkt, deshalb zählt dort auch, was gerade dasteht
      return old.parts[i] === parts[j] && (!/^(episodes|dates|cast|info)$/.test(old.children[i].id) || old.children[i].textContent === next.children[j].textContent);
    }
    if (!keep || !old || !old.parts || old.of !== id || old.parts.length !== old.children.length || !next.classList.contains("one")) $main.innerHTML = html;
    else {
      n = Math.min(old.parts.length, parts.length);
      while (a < n && still(a, a)) a++;
      while (b < n - a && still(old.parts.length - 1 - b, parts.length - 1 - b)) b++;
      for (n = old.children.length - a - b; n > 0; n--) old.removeChild(old.children[a]);
      var stop = old.children[a] || null;
      for (n = parts.length - a - b; n > 0; n--) old.insertBefore(next.children[a], stop);
      each("[data-change=now], [data-change=done], [data-change=place]", function (e) { e.value = e.defaultValue; });
    }
    old = $main.querySelector(".one");
    if (old) { old.of = id; old.parts = parts; }
  }
  function draw(keep, to) {
    var hold = holdImages(), moved = keep ? before() : null, rolled = keep ? swipes() : null, p = path(), y = window.pageYOffset, refocus = to === undefined ? focused() : null, refill = keep ? halfDone() : null, part = [p.split("/")[0], p.split("/").slice(1).join("/")];
    if (!keep) { view.order = view.ended = null; }
    drawNav(p);
    $main.className = part[0] || "start";
    if (p === "neu") { $main.innerHTML = pageAdd(); if (view.way !== "hand") search(); }
    else if (p === "alle") $main.innerHTML = pageAll();
    else if (part[0] === "k" && MANY[part[1]]) $main.innerHTML = pageKind(part[1]);
    else if (part[0] === "t") { drawTitle(part[1], keep); loadInfo(part[1]); loadSeriesArt(part[1]); loadEpisodes(part[1]); loadManga(part[1]); loadCast(part[1]); }
    else if (part[0] === "p") { $main.innerHTML = pagePerson(part[1]); loadPerson(part[1]); }
    else if (p === "favoriten") $main.innerHTML = pageFavorites();
    else if (p === "personen") { $main.innerHTML = pagePeople(); drawPeople(); }
    else if (p === "neues") { $main.innerHTML = pageNews(); loadNews(); }
    else if (p === "kalender") { $main.innerHTML = pageCalendar(); loadOwnNews(); if (fresh_().length) { mark("done"); drawNav(p); } }
    else if (p === "listen") $main.innerHTML = pageLists();
    else if (part[0] === "l") $main.innerHTML = pageList(part[1]);
    else if (p === "ranglisten") $main.innerHTML = pageRanks();
    else if (p === "statistik") $main.innerHTML = pageStats();
    else if (part[0] === "e") $main.innerHTML = pageProfile(SECTIONS[part[1]] ? part[1] : "app");
    else if (p === "heute") $main.innerHTML = pageToday();
    else if (p === "jahr") $main.innerHTML = pageYear();
    else if (p === "profil" || p === "mehr") $main.innerHTML = pageProfile();
    else if (p === "bild") $main.innerHTML = pageProfile("bild");
    else if (p === "quellen") $main.innerHTML = pageSources();
    else { $main.innerHTML = pageStart(); loadNextUp(); loadRelease("Film"); }
    hold();
    drawUpdate();
    if (view.find) drawFound();
    if (refill) refill();
    var title = name(p);
    document.title = title ? title + " – Media Manager" : "Media Manager";
    if (refocus) refocus();
    else { // neue Seite: VoiceOver liest die Überschrift vor
      var h = $main.querySelector("h1") || $main;
      h.setAttribute("tabindex", "-1");
      h.focus({ preventScroll: true });
    }
    window.scrollTo(0, keep ? y : to || 0);
    checkLogos();
    sharpen();
    shrink();
    if (keep) { rolled(); moved(); } else { enter(); stagger(p); }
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
  function newsOf(v) { return (LANG !== "de" && v["in"] && v["in"][LANG] || v.neu || []).map(esc).join(". "); }
  function drawUpdate() {
    var old = document.getElementById("update");
    if (old) old.parentNode.removeChild(old);
    if (!fresh) return;
    var first = $main.querySelector(".two"); // auf dem Start unter die Bühne
    (first || $main).insertAdjacentHTML(first ? "afterend" : "afterbegin", '<div id="update"><div><strong>' + T("Version {0} ist da", esc(fresh.nr)) + "</strong><span>" + newsOf(fresh) + ". " + T("Deine Titel bleiben erhalten.") + '</span></div><button type="button" class="primary" data-do="update">' + T("Aktualisieren") + '</button></div>');
  }
  function drawFound() {
    var box = document.getElementById("found"), q = view.find.trim().toLowerCase();
    if (!box) return;
    var r = q ? Store.all().filter(function (i) { return (i.title + " " + i.by).toLowerCase().indexOf(q) >= 0; }) : [];
    box.innerHTML = !q ? "" : r.length ? '<div class="grid">' + r.map(tile).join("") + "</div>" : '<p class="quiet">' + T("Kein gespeicherter Titel passt zu „{0}“.", esc(view.find)) + "</p>";
    // Das Feld sucht in den eigenen Titeln. Von hier geht es mit einem Tipp in die große Suche, eine ISBN gleich zum Buch.
    if (q && !demo) box.insertAdjacentHTML(r.length ? "beforeend" : "afterbegin", '<button type="button" class="' + (r.length ? "plain" : "primary") + ' everywhere" data-do="everywhere">' + icon("search") + "<span>" + (window.Scanner && Scanner.isbn(view.find) ? T("Buch mit dieser ISBN suchen") : T("Neuen Titel suchen: „{0}“", esc(view.find.trim()))) + "</span></button>");
    if (q) say(amount(r.length, "Titel gefunden", "Titel gefunden"));
    document.body.classList.toggle("finding", !!q);
  }
  var hide, speak;
  // Für VoiceOver ansagen, was sich auf der Seite geändert hat.
  function say(text) {
    clearTimeout(speak);
    speak = setTimeout(function () { document.getElementById("say").textContent = text; }, 700);
  }
  function toast(text, label, act) {
    clearTimeout(hide);
    $toast.innerHTML = "<span>" + esc(text) + "</span>" + (label ? '<button type="button">' + esc(label) + "</button>" : "");
    $toast.className = "show";
    if (label) $toast.querySelector("button").onclick = function () { $toast.className = ""; act(); };
    // Mit Knopf bleibt mehr Zeit, und solange der Fokus darauf liegt, verschwindet nichts.
    hide = setTimeout(function away() {
      if ($toast.contains(document.activeElement)) hide = setTimeout(away, 5000); else $toast.className = "";
    }, label ? 20000 : 7000);
  }
  function putAt(id, place) { // direkt auf einen Platz
    var o = Store.get(id), was = document.activeElement;
    place = Math.max(1, Math.min(Store.PLACES, Math.round(place) || o.rank || Store.freeRank(o.kind)));
    if (!Store.placeRank(id, place)) return toast(T("Die Rangliste ist voll, sie hat {0} Plätze.", Store.PLACES));
    if (Store.ranked(o.kind).indexOf(o) > 4) view.ranks[o.kind] = true; // sonst wäre er gleich wieder versteckt
    toast(T("{0}: Platz {1}", o.title, o.rank));
    // Kurz warten: Der Tipp, der das Feld verlässt, soll seinen Knopf noch treffen.
    setTimeout(function () {
      var now = document.activeElement, row, box;
      draw(true);
      if (now !== was && now !== document.body && now !== null) return;
      row = $main.querySelector('.rank [data-flip="' + id + '"] a') || $main.querySelector(".rankline a");
      if (!row) return;
      row.focus({ preventScroll: true }); // nicht ins Feld, sonst ginge die Tastatur wieder auf
      box = row.getBoundingClientRect();
      if (box.top < 0 || box.bottom > window.innerHeight - 80) window.scrollBy(0, box.top - window.innerHeight / 2);
    }, 250);
  }
  function full() { toast(T("Speichern ging nicht. Der Speicher der App ist voll oder gesperrt.")); }
  function open(id) { location.hash = link("t/" + id); }
  function finished(o) { toast(T("{0} ist fertig.", o.title), path() === "t/" + o.id || path() === "" || o.rating ? "" : T("Bewerten"), function () { open(o.id); }); }

  var actions = {
    filter: function (b, id, v) { openSheet(T("Filter"), function () { return filterSheet(v); }, "filters"); sheet.key = v; },
    "take-rest": function (b, id, v) { taking.rest = v; drawSheet(); },
    "lines-state": function (b, id, v) { lines.state = v; drawSheet(); linesReady(); },
    "take-lines": function () { saveLines(); },
    "take-list": function () { takeAll(); },
    "more-titles": function (b, key) { shown[key] = (shown[key] || PART) + PART * 2; draw(true); },
    status: function (b, key, v) { view.tab[key] = v; draw(true); },
    "pick-filter": function (b, what, v) {
      if (what === "sort") { pref.sort = v; keepPref(); } else view[what][sheet.key] = v;
      draw(true);
      drawSheet();
    },
    unfilter: function (b, key, what) { if (what === "sort") { pref.sort = "new"; keepPref(); } else view[what][key] = ""; draw(true); },
    "close-sheet": function () { closeSheet(); },
    lists: function (b, id) { openSheet(T("In welche Liste?"), function () { return listsSheet(id); }); },
    "fill-list": function (b, id) { view.fill = ""; openSheet(T("Titel aufnehmen"), function () { return fillSheet(id); }, "tall"); },
    "toggle-list": function (b, list, item) { if (!Store.toggleInList(list, item)) return full(); draw(true); drawSheet(); },
    "remove-list": function (b, id) {
      var l = Store.removeList(id);
      location.hash = link("listen");
      toast(T("{0} ist gelöscht.", l.name), T("Rückgängig"), function () { Store.restoreList(l); draw(true); });
    },
    fresh: function (b, id, v) { view.fresh = v; draw(true); if (b.className.indexOf("more") >= 0) window.scrollTo(0, 0); },
    month: function (b, id, v) {
      var now = view.month || shift(0).slice(0, 7), p = now.split("-").map(Number), d = new Date(p[0], p[1] - 1 + Number(v), 1);
      view.month = v === "0" ? "" : iso(d).slice(0, 7);
      view.dayAt = "";
      draw(true);
    },
    date: function (b, id, v) { view.dayAt = v; draw(true); },
    range: function (b, id, v) { view.range = v; draw(true); },
    "share-stats": function (b) { shareStats(b); },
    noted: function () { mark("done"); draw(true); },
    ics: function () {
      var all = ownNews().filter(function (n) { return n.date >= shift(0) && n.o.kind !== "Manga"; });
      if (!all.length) return toast(T("Zu deinen Titeln ist gerade kein Termin bekannt."));
      send(new Blob([icsText(all)], { type: "text/calendar" }), "media-manager.ics", "text/calendar");
    },
    tell: function (b, id, v) {
      function set(on) { try { localStorage.setItem(TELL, on ? "1" : ""); } catch (e) { full(); } appBadge(); draw(true); }
      if (!v) return set(false);
      Promise.resolve(Notification.requestPermission()).then(function (p) { set(p === "granted"); if (p === "granted") toast(T("Mitteilungen sind eingeschaltet.")); });
    },
    step: function (b, id, v) {
      var was = Store.get(id).state, o = Store.step(id, Number(v));
      if (!o) return full();
      if (o.state === "Completed" && was !== "Completed" && path() === "") view.ended = id;
      draw(true);
      if (o.state === "Completed" && was !== "Completed") finished(o);
      else if (path() === "") say(o.title + ", " + place(o));
    },
    episodes: function (b, id) { loadEpisodes(id, true); },
    season: function (b, id, v) { var f = unfold[id] || {}; unfold[id] = { season: f.season === Number(v) ? 0 : Number(v) }; draw(true); },
    episode: function (b, id, v) { var f = unfold[id]; f.episode = f.episode === Number(v) ? 0 : Number(v); draw(true); },
    // Der Fortschritt ist eine Zahl: Wer Folge 5 abhakt, hat auch 1 bis 4 gesehen.
    seen: function (b, id, v) { actions.step(b, id, Number(v) - Store.get(id).now); },
    state: function (b, id, v) {
      var o = Store.update(id, { state: v });
      if (!o) return full();
      if (id === view.pick) { view.pick = null; return open(id); }
      if (v === "Completed" && path() === "") view.ended = id;
      draw(true);
      if (v === "Completed") finished(o);
    },
    rows: function (b, id, v) { pref.rows = !!v; keepPref(); draw(true); },
    rate: function (b, id, v) { if (swiped) return; if (!Store.update(id, { rating: Store.get(id).rating === Number(v) ? 0 : Number(v) })) full(); draw(true); pop(".stars .on .i", 14); },
    fav: function (b, id) {
      var o = Store.update(id, { fav: !Store.get(id).fav });
      if (!o) return full();
      draw(true);
      pop(".heart .i");
      if (o.fav) toast(T("{0} ist bei deinen Favoriten.", o.title), T("Zu den Favoriten"), function () { location.hash = link("favoriten"); });
    },
    ranked: function (b, id) {
      var o = Store.get(id), was = o.rank;
      function go() { location.hash = link("k/" + o.kind); }
      if (!was && Store.ranked(o.kind).length >= Store.PLACES) return toast(T("Die Rangliste ist voll, sie hat {0} Plätze.", Store.PLACES), T("Zur Rangliste"), go);
      Store.setRank(id, !was);
      draw(true);
      if (was) toast(T("{0} steht nicht mehr in der Rangliste.", o.title), T("Rückgängig"), function () { Store.placeRank(id, was); draw(true); });
      else toast(T("Platz {0} in der Rangliste", Store.get(id).rank), path() === "k/" + o.kind ? "" : T("Zur Rangliste"), go);
    },
    rank: function (b, id, v) { Store.moveRank(id, Number(v)); draw(true); },
    "no-tmdb": function () { Tmdb.set(""); draw(true); toast(T("Der Schlüssel ist gelöscht.")); },
    everywhere: function () { view.q = view.find.trim(); view.kind = ""; view.way = ""; location.hash = link("neu"); },
    "rank-kind": function (b, id, v) { view.rankKind = v; view.sorting = ""; draw(true); },
    sorting: function (b, id, v) { view.sorting = view.sorting === v ? "" : v; draw(true); },
    ranks: function (b, id, v) { view.ranks[v] = !view.ranks[v]; draw(true); },
    remove: function (b, id) {
      var o = Store.remove(id);
      location.hash = link("k/" + o.kind);
      toast(T("{0} ist gelöscht.", o.title), T("Rückgängig"), function () { Store.restore(o); draw(true); });
    },
    translate: function (b) { b.parentNode.keep = false; runTranslation(b.parentNode, true); },
    original: function (b) {
      var box = b.parentNode, p = box.previousElementSibling;
      box.keep = true;
      p.textContent = box.english;
      p.setAttribute("lang", "en");
      box.innerHTML = '<button type="button" class="more" data-do="translate">' + T("Auf Deutsch übersetzen") + "</button>";
      box.querySelector("button").focus({ preventScroll: true });
    },
    "no-translate": function () { Translate.remove().then(function () { draw(true); toast(T("Der Übersetzer ist entfernt.")); }); },
    back: function () { location.hash = link(trail[trail.length - 2] || ""); },
    later: function () {
      try { localStorage.setItem("media-manager-later", Date.now() + 6048e5); } catch (e) { /* nicht schlimm */ }
      draw(true);
    },
    skip: function () {
      var h = $main.querySelector("h1") || $main;
      h.setAttribute("tabindex", "-1");
      h.focus();
    },
    language: function (b, id, v) {
      try { localStorage.setItem("media-manager-lang", v || "auto"); } catch (e) { return full(); }
      location.reload();
    },
    "look-as": function (b, what, v) {
      try { if (v) localStorage.setItem("media-manager-" + what, v); else localStorage.removeItem("media-manager-" + what); } catch (e) { return full(); }
      setLook();
      draw(true);
    },
    kind: function (b, id, v) { view.kind = v; draw(true); if (b.className.indexOf("more") >= 0) window.scrollTo(0, 0); },
    way: function (b, id, v) { view.way = v; draw(true); if (!v) document.getElementById("q").focus(); },
    scan: function () {
      function search_() { view.way = ""; if (path() !== "neu") location.hash = link("neu"); }
      Scanner.open(icon, function (code) { search_(); view.kind = ""; view.q = view.scanned = code; draw(true); say(T("ISBN {0} erkannt, das Buch wird gesucht.", code)); }, function () { search_(); draw(true); document.getElementById("q").focus(); });
    },
    literal: function () { view.exact = view.q.trim(); meant = {}; search(); },
    meant: function (b, id, v) {
      var e = document.getElementById("q");
      view.q = e.value = v;
      search();
      e.focus();
    },
    again: function () { search(); },
    keep: function (b, id) {
      var p = findPerson(id), on = !Store.person(id);
      if (!p) return;
      if (!Store.keepPerson(p, on)) return full();
      b.setAttribute("aria-pressed", on);
      pop(".heart .i");
      toast(T(on ? "{0} ist bei deinen Personen gespeichert." : "{0} ist nicht mehr gespeichert.", p.name));
      if (path() === "personen") drawPeople();
    },
    "person-again": function (b, id) { delete persons[id]; draw(true); },
    "news-again": function () { KINDS.forEach(function (k) { if (relBusy[k] === "error") { relBusy[k] = ""; relFail[k] = 0; } }); draw(true); },
    peek: function (b, id, src) { peek(src); },
    unlist: function (b, id) {
      var o = Store.get(id), box = b.closest(".hit, .cell"), n = [].indexOf.call($main.querySelectorAll(".hit, .cell"), box), next;
      function show() { if (path() === "neu") drawHits(); else draw(true); }
      if (!o || o.state !== "Watchlist") return show();
      Store.remove(id);
      show();
      next = $main.querySelectorAll(".hit, .cell")[n];
      if (next && next.querySelector("button.round")) next.querySelector("button.round").focus({ preventScroll: true });
      toast(T("{0} steht nicht mehr auf deiner Watchlist.", o.title), T("Rückgängig"), function () { if (!Store.get(id)) Store.restore(o); show(); });
    },
    add: function (b, id, src, scanned) {
      var h = findHit(src), box = b.closest(".hit, .cell, .panel");
      if (!h || b.disabled) return;
      b.disabled = true;
      Sources.details(h).then(function (full_) {
        var o = Store.bySrc(src) || Store.bySrc(full_.src) || Store.add(full_);
        if (!o) { b.disabled = false; return full(); }
        if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {});
        fly(box && box.querySelector(".cover"), scanned);
        if (b.closest(".sheet")) closeSheet();
        if (path() === "neu") drawHits(); else draw(true);
        if (scanned) toast(T("{0} steht jetzt auf deiner Watchlist.", o.title), T("Rückgängig"), function () { Store.remove(o.id); draw(true); });
        else toast(T("{0} steht jetzt auf deiner Watchlist.", o.title), T("Öffnen"), function () { open(o.id); });
      });
    },
    figure: function (b, id, v) { if (!Profil.set({ pic: v })) full(); draw(true); pop(".who-am-i .avatar"); },
    tone: function (b, id, v) { if (!Profil.set({ tone: v })) full(); draw(true); },
    "no-photo": function () { Own.set("profil", "").then(function () { if (Profil.get().pic === "foto") Profil.set({ pic: "fuchs" }); draw(true); }, full); },
    mood: function (b, id, v) { view.mood.kind = v; view.pick = null; draw(true); },
    short: function (b, id, v) { view.mood.short = !!v; view.pick = null; draw(true); },
    "again-pick": function () { deal(); },
    ended: function () { view.ended = null; draw(true); },
    story: function (b, id, v) {
      if (reviewDue() === v) try { localStorage.setItem("media-manager-rueckblick", v); } catch (e) { /* dann eben noch einmal */ }
      Rueckblick.open({ esc: esc, icon: icon, cover: cover, many: MANY, date: dateText, calmly: calmly, amount: function (text, one, many, n) { return T("{0} " + (n === 1 ? one : many), text); } }, Store.all(), v);
    },
    year: function (b, id, v) { view.year = v; draw(true); },
    look: function (b) {
      b.disabled = true;
      look().then(function (v) { if (!v) toast(T("Du hast schon die neueste Version.")); }, function () { toast(T("Das ging nicht. Prüfe die Internetverbindung und versuch es noch einmal.")); })
        .then(function () { b.disabled = false; });
    },
    update: function (b) {
      b.disabled = true;
      // Erst neu laden, wenn alle Dateien frisch da sind. Mit Fragezeichen fragt das am Offline-Speicher vorbei,
      // danach ohne, damit der Browser seine alten Kopien ersetzt. Die Titel liegen woanders und bleiben unberührt.
      var files = [].map.call(document.querySelectorAll("script[src],link[rel=stylesheet]"), function (e) { return e.src || e.href; }).concat(location.href.split("#")[0]);
      function load(end) {
        return Promise.all(files.map(function (u) {
          return fetch(u + end, { cache: "reload" }).then(function (r) { if (!r.ok && r.status !== 404) throw new Error("Antwort " + r.status); }); // 404: die neue Version braucht diese Datei nicht mehr
        }));
      }
      function store() { // auch die Kopien im Offline-Speicher austauschen, daraus startet die App
        if (!window.caches) return;
        return caches.keys().then(function (names) {
          return Promise.all(names.filter(function (n) { return n.indexOf("media-manager-") === 0; }).map(function (n) {
            return caches.open(n).then(function (c) {
              return Promise.all(files.map(function (u) { return fetch(u + "?" + fresh.nr).then(function (r) { if (r.ok) return c.put(u, r); }); }));
            });
          }));
        }).catch(function () { /* dann holt sie der neue Offline-Speicher */ });
      }
      load("?" + fresh.nr).then(function () { return load(""); }).then(store).then(function () { location.reload(); }, function () {
        b.disabled = false;
        toast(T("Das ging nicht. Prüfe die Internetverbindung und versuch es noch einmal."));
      });
    },
    "copy-back": function (b, id, v) {
      b.disabled = true;
      Kopien.get(v).then(function (raw) { load(raw); }, function () { b.disabled = false; toast(T("Diese Kopie ließ sich nicht lesen.")); });
    },
    "no-picture": function (b, id) { view.picture = { id: id, data: "" }; drawPicture(id); },
    fill: function (b) { var t = b.form.elements.raw; t.value = Store.backupText(); t.focus(); t.select(); },
    backup: function () {
      if (demo) return demo.download("media-manager-" + Store.today() + ".json", Store.backupText()).then(function () { Store.markBackup(); draw(true); },
        function () { toast("Es wurde keine Datei gespeichert. Du kannst auch „Sicherung als Text“ nehmen."); });
      var name = "media-manager-" + Store.today() + ".json", raw = Store.backupText(Own && Object.keys(Own.all()).length ? Own.all() : null), file = null;
      function ok() { Store.markBackup(); draw(true); }
      try { file = new File([raw], name.replace(".json", ".txt"), { type: "text/plain" }); } catch (e) { /* alter Browser */ }
      if (ios && file && navigator.canShare && navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file] }).then(ok, function (e) { if (e.name !== "AbortError") toast(T("Teilen ging nicht. Nimm „Sicherung als Text“.")); });
        return;
      }
      if (ios && standalone) { toast(T("Dein Gerät kann hier keine Datei speichern. Nimm „Sicherung als Text“.")); return; }
      var a = document.createElement("a"), url = URL.createObjectURL(new Blob([raw], { type: "application/json" }));
      a.href = url; a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
      ok();
    }
  };
  // Eigene Bilder aus der Sicherung, auch wenn der Titel hier eine andere Kennung hat.
  function loadPictures(d) {
    if (!Own || !d.pictures || typeof d.pictures !== "object") return;
    var jobs = d.items.filter(function (i) { return i && Own.valid(d.pictures[i.id]); }).map(function (i) {
      var o = Store.get(i.id) || Store.bySrc(i.src);
      return o && !Own.get(o.id) ? Own.set(o.id, d.pictures[i.id]) : null;
    });
    if (Own.valid(d.pictures.profil) && !Own.get("profil")) jobs.push(Own.set("profil", d.pictures.profil));
    Promise.all(jobs).then(function () { draw(true); }, function () { draw(true); toast(T("Nicht alle eigenen Bilder ließen sich speichern. Der Speicher ist voll oder gesperrt.")); });
  }
  // ---------- Listen von anderswo übernehmen ----------
  var taking = null; // was in der Datei steht, bis zum Tipp auf „Übernehmen“
  function takeList(r) {
    var mine;
    if (!r.list.length) return toast(T("In dieser Datei stehen keine Titel, die die App übernehmen kann."));
    mine = taking = { list: r.list, skipped: r.skipped, wait: true, rest: "Watchlist", fresh: [] };
    openSheet(T("Listen übernehmen"), takingSheet, "taking", '<button type="button" class="primary" data-do="take-list" disabled>' + icon("plus") + T("Übernehmen") + "</button>");
    var before_ = r.list.length;
    Sources.nameLists(r.list).then(function () {
      var once = {};
      mine.fresh = r.list.filter(function (h) { var k = h.wiki || h.src; if (k && once[k] || known_(h)) return false; once[k] = 1; return true; });
      mine.wait = false;
      mine.merged = r.list.length < before_;
      if (!sheet || taking !== mine || sheet.html !== takingSheet) return;
      drawSheet();
      sheet.box.querySelector("[data-do=take-list]").disabled = !mine.fresh.length;
      say(amount(mine.fresh.length, "neuer Titel", "neue Titel"));
    });
  }
  var byName = null;
  function known_(h) { // steht schon in der App, vielleicht mit einer anderen Kennung
    if (Store.bySrc(h.src) || Store.bySrc(h.wiki)) return true;
    function sort_(k) { return k === "Anime" ? "Serie" : k; }
    if (!byName) { // nur einmal je Durchgang aufbauen, sonst dauert es bei vielen Titeln lange
      byName = {};
      Store.all().forEach(function (o) { var k = sort_(o.kind) + "|" + nameWords(o.title).join(" "); (byName[k] = byName[k] || []).push(o); });
      setTimeout(function () { byName = null; }, 0);
    }
    return [h.title, h.other].some(function (n) {
      n = n ? nameWords(n).join(" ") : "";
      return n && (byName[sort_(h.kind) + "|" + n] || []).some(function (o) { return !o.year || !h.year || Math.abs(parseInt(o.year, 10) - h.year) < 2; });
    });
  }
  function takingSheet() {
    var t = taking, done = t.fresh.filter(function (h) { return h.state === "Completed"; }).length, want = t.fresh.filter(function (h) { return h.state === "Watchlist"; }).length, going_ = t.fresh.filter(function (h) { return h.state === "In-progress"; }).length, dropped = t.fresh.filter(function (h) { return h.state === "Dropped"; }).length, open_ = t.fresh.length - done - want - going_ - dropped, have = t.list.length - t.fresh.length;
    if (t.wait) return '<p role="status">' + T("{0} Titel gefunden. Die App sucht gerade ihre Namen…", t.list.length) + "</p>" + ghosts(3);
    return "<p><strong>" + amount(t.fresh.length, "neuer Titel", "neue Titel") + "</strong></p>" + (t.fresh.length ? '<ul class="scores">' + KINDS.map(function (k) { var n = t.fresh.filter(function (h) { return h.kind === k; }).length; return n ? "<li><span>" + T(MANY[k]) + "</span><strong>" + n + "</strong></li>" : ""; }).join("") + "</ul>" : "")
      + (done ? "<p>" + T("Zu Completed kommen {0}, mit Bewertung und Datum, soweit vorhanden.", done) + "</p>" : "") + (going_ ? "<p>" + T("Zu In-progress kommen {0}, mit deinem Fortschritt.", going_) + "</p>" : "") + (want ? "<p>" + T("Auf die Watchlist kommen {0}.", want) + "</p>" : "") + (dropped ? "<p>" + T("Zu Dropped kommen {0}.", dropped) + "</p>" : "")
      + (t.merged ? '<p class="quiet">' + T("Staffeln derselben Serie sind zu einem Titel zusammengefasst. Die Bewertung ist der Durchschnitt.") + "</p>" : "")
      + (open_ ? "<h3>" + T("Ohne Bewertung: {0}", open_) + '</h3><div class="chips" role="group">' + ["Watchlist", "Completed"].map(function (s) { return '<button type="button" class="chip"' + EN + ' aria-pressed="' + (t.rest === s) + '" data-do="take-rest" data-v="' + s + '">' + T(s) + "</button>"; }).join("") + "</div>" : "")
      + (have ? '<p class="quiet">' + T("Schon in deiner App: {0}. Daran ändert sich nichts.", have) + "</p>" : "") + (t.skipped ? '<p class="quiet">' + T("Nicht dabei: {0}, zum Beispiel einzelne Folgen und Musikvideos.", t.skipped) + "</p>" : "");
  }
  function takeAll() {
    var t = taking, now = Date.now(), ids = Store.addAll(t.fresh.map(function (h) {
      var state = h.state || t.rest;
      // Das alte Datum bleibt, sonst stünde alles auf einmal als neu oben. Schriftzüge sind schon geprüft, Texte kommen beim Öffnen.
      return { src: h.src, kind: h.kind, title: h.title, year: h.year, minutes: h.minutes, genres: h.genres, link: h.link, logo: h.logo || "", rating: h.rating, state: state, done: state === "Completed" ? h.on : "", now: h.now || 0, total: h.total || null, added: h.added || now, changed: h.added || now, checked: h.wiki ? LOGOS + 1 : 0 };
    }));
    var later = {};
    (ids || []).forEach(function (id, n) { var h = t.fresh[n]; later[id] = h.mal && h.kind === "Manga" ? h.mal : h.sum ? "sum" : ""; });
    closeSheet();
    if (!ids) return full();
    taking = null;
    queue = queue.concat(ids.filter(function (id) { var o = Store.get(id); return /^(Serie|Anime)$/.test(o.kind) && /^imdb:/.test(o.src) || later[id]; }).map(function (id) { return [id, 0, later[id]]; }));
    keepQueue();
    draw(true);
    toast(T("{0} Titel übernommen.", ids.length), T("Rückgängig"), function () { Store.dropAll(ids); draw(true); });
    fillQueue();
  }
  // Serien aus der Liste bekommen Cover und Folgenzahl nacheinander von TVmaze, auch über mehrere Starts der App.
  var QUEUE = "media-manager-nachholen", queue = [], filling = false;
  try { queue = (JSON.parse(localStorage.getItem(QUEUE)) || []).filter(function (q) { return Array.isArray(q); }); } catch (e) { /* dann beim Öffnen */ }
  function keepQueue() { try { if (queue.length) localStorage.setItem(QUEUE, JSON.stringify(queue)); else localStorage.removeItem(QUEUE); } catch (e) { /* nicht schlimm */ } }
  // Zusammengefasste Staffeln: Erst mit der ganzen Folgenzahl zeigt sich, ob wirklich alles gesehen ist. Kleine Unterschiede beim Zählen sind egal.
  function summed(now, r) {
    if (now.state !== "Completed" || !r.total) return {};
    return now.now >= r.total * .9 ? { now: r.total } : { state: "In-progress", done: "" };
  }
  function fillQueue() {
    var one = queue[0], o = one && Store.get(one[0]);
    if (demo || filling || !one || navigator.onLine === false) return;
    filling = true;
    var manga_ = o && o.kind === "Manga" && one[2] > 0;
    (manga_ ? Sources.malManga(one[2]).catch(function () { return {}; }) : o && !o.show ? Sources.details(o) : Promise.resolve({})).then(function (r) {
      var now = Store.get(one[0]);
      queue.shift();
      if (manga_) {
        if (now && r && r.src) {
          Store.setInfo(now.id, Object.assign(Store.bySrc(r.src) ? {} : { src: r.src }, { title: r.title, year: now.year || r.year, by: r.by, total: r.total || now.total, volumes: r.volumes, run: r.run, link: r.link, began: r.began, ended: r.ended, adapted: r.adapted, reach: r.reach, genres: r.genres, now: now.state === "Completed" && r.run === "fertig" ? r.total || now.now : now.now }, now.cover ? {} : { cover: r.cover }, now.text ? {} : { text: r.text }));
          renew(Store.get(now.id));
        } else if (now && r && one[1] < 2) queue.push([one[0], one[1] + 1, one[2]]);
        return keepQueue();
      }
      if (now && r.show && !now.show) {
        Store.setInfo(now.id, Object.assign({ show: r.show, run: r.run, total: r.total, seasons: r.seasons, minutes: r.minutes || now.minutes, now: now.state === "Completed" && one[2] !== "sum" ? r.total || 0 : Math.min(now.now, r.total || now.now) }, one[2] === "sum" ? summed(now, r) : {},
          r.kind !== now.kind && !now.rank ? { kind: r.kind } : {}, now.cover ? {} : { cover: r.cover }, now.genres.length ? {} : { genres: r.genres }, now.text ? {} : { text: r.text }));
        renew(Store.get(now.id));
      } else if (now && !now.show && one[1] < 2) queue.push([one[0], one[1] + 1, one[2]]); // später noch einmal
      keepQueue();
    }).then(function () { filling = false; if (queue.length) setTimeout(fillQueue, 1500); });
  }

  // ---------- Einfache Titelliste, ein Titel je Zeile ----------
  // „1. Inception (2010) 9/10“ geht genauso wie „- Inception“. Eine Zeile wie „Filme:“ gilt für alles darunter.
  function readLines(text) {
    var kind = "", seen_ = {}, out_ = [];
    if (/[\u0000-\u0008]/.test(text.slice(0, 2000)) || /^\s*[<{\[]\s*["<{a-z!?]/i.test(text.slice(0, 200))) return [];
    text.split(/\r\n?|\n/).forEach(function (l) {
      var h = { rating: 0, year: "" }, m, head_;
      l = l.replace(/^[\s\uFEFF]*(?:[-–•*·☐☑✓✔]|\[[ x]?\]|\d{1,3}[.)](?=\s))*\s*/i, "").trim();
      head_ = kindOf(fold(l.replace(/\s*:$/, "")));
      if (head_) { kind = head_; return; }
      if ((m = /[\s,–-]*\b(10|[1-9])\s*\/\s*10$/.exec(l))) { h.rating = Number(m[1]); l = l.slice(0, m.index).trim(); }
      if ((m = /\s*\(?\b((?:19|20)\d\d)\)$/.exec(l))) { h.year = m[1]; l = l.slice(0, m.index).trim(); }
      if (l.length < 2 || l.length > 120 || /:$/.test(l) || seen_[kind + fold(l)]) return;
      seen_[kind + fold(l)] = 1;
      h.name = l; h.kind = kind; h.hits = []; h.pick = -1;
      out_.push(h);
    });
    return out_;
  }
  var lines = null, MOST = 300;
  function takeLines(all) {
    var mine = lines = { list: all.slice(0, MOST), cut: all.length > MOST, state: "Watchlist", busy: false, done: 0 }, at = 0;
    openSheet(T("Titelliste"), linesSheet, "taking tall", '<button type="button" class="primary" data-do="take-lines" disabled>' + icon("plus") + T("Übernehmen") + "</button>");
    function next() {
      var l = mine.list[at++];
      if (!l || lines !== mine || !sheet) return Promise.resolve();
      function ask_(k, again) {
        return Sources.search[k](l.name).then(function (r) { return r.slice(0, 12); }, function () {
          if (!again) return new Promise(function (go) { setTimeout(go, 2500); }).then(function () { return ask_(k, true); }); // Wikidata bremst bei vielen Fragen
          l.failed = true;
          return [];
        });
      }
      return Promise.all((l.kind ? [l.kind] : ["Film", "Serie", "Anime", "Manga"]).map(function (k) { return ask_(k); })).then(function (r) {
        if (l.kind || r.some(function (x) { return x.some(function (h) { return fit(h, l.name) === 3; }); })) return r;
        return ask_("Buch").then(function (b) { return r.concat([b]); }); // sonst ist es vielleicht ein Buch
      }).then(function (r) {
        var games = l.kind ? [] : Sources.near("Spiel", l.name).slice(0, 3).concat(Sources.near("Film", l.name).slice(0, 6)), have = {}, famous_ = Sources.near("Film", l.name).map(function (h) { return h.src; });
        function points(h) { // genauer Name zuerst, dann das Jahr, dann das Bekanntere
          return fit(h, l.name) * 10 + (l.year && h.year ? Math.abs(h.year - l.year) < 2 ? 15 : -15 : 0) + (famous_.indexOf(h.src) >= 0 ? 6 : { Anime: 5, Serie: 4, Film: 3, Manga: 2 }[h.kind] || 1);
        }
        l.hits = [].concat.apply([], r).concat(games).filter(function (h) { if (have[h.src] || !fit(h, l.name)) return false; return have[h.src] = true; }).map(function (h, n) { return { h: h, n: n, p: points(h) }; }).sort(function (a, b) { return b.p - a.p || a.n - b.n; }).slice(0, 8).map(function (x) { return x.h; });
        l.pick = l.hits.length ? 0 : -1;
        l.ready = true;
        mine.done++;
        show();
      }).then(next);
    }
    function show() { if (sheet && sheet.html === linesSheet && lines === mine && !/^SELECT$/.test((document.activeElement || {}).tagName)) { drawSheet(); linesReady(); } }
    mine.show = show;
    Promise.all([next(), next(), next()]).then(function () { if (sheet && lines === mine) { mine.ready = true; show(); say(amount(chosen().length, "neuer Titel", "neue Titel")); } });
  }
  function chosen() { return lines.list.filter(function (l) { return l.pick >= 0 && !known_(l.hits[l.pick]); }); }
  function linesReady() { sheet.box.querySelector("[data-do=take-lines]").disabled = !lines.ready || lines.busy || !chosen().length; }
  function linesSheet() {
    var t = lines, n = chosen().length;
    return "<p role=\"status\"><strong>" + (t.busy ? T("Wird übernommen… {0} von {1}", t.saved || 0, n) : t.ready ? amount(n, "neuer Titel", "neue Titel") : T("Titel werden gesucht… {0} von {1}", t.done, t.list.length)) + "</strong></p>"
      + '<div class="chips" role="group" aria-label="' + T("Status") + '">' + ["Watchlist", "Completed"].map(function (s) { return '<button type="button" class="chip"' + EN + ' aria-pressed="' + (t.state === s) + '" data-do="lines-state" data-v="' + s + '">' + T(s) + "</button>"; }).join("") + "</div>"
      + (t.cut ? '<p class="quiet">' + T("Es gehen {0} Titel auf einmal. Den Rest lädst du danach.", MOST) + "</p>" : "")
      + '<p class="quiet">' + T("Stimmt ein Treffer nicht, tippe auf das Feld darunter.") + '</p><ul class="lines">' + t.list.map(function (l, i) {
        var h = l.hits[l.pick], have = h && known_(h);
        return "<li>" + (h ? cover(h, "tiny") : '<div class="cover tiny none"></div>') + "<div><strong>" + esc(h ? h.title : l.name) + "</strong>" + (l.rating ? " <small>" + icon("star") + l.rating + "</small>" : "")
          + (!l.ready ? '<span class="quiet">' + T("Wird geladen…") + "</span>" : !l.hits.length ? '<span class="quiet">' + (l.failed ? T("Gerade nicht erreichbar") : T("Nicht gefunden")) + "</span>"
            : '<select data-change="line" data-id="' + i + '" aria-label="' + esc(T("Treffer für {0}", l.name)) + '">' + l.hits.map(function (x, k) { return '<option value="' + k + '"' + (k === l.pick ? " selected" : "") + ">" + esc(T(x.kind) + (x.year ? ", " + x.year : "") + (h && x.title !== h.title ? ": " + x.title : "")) + "</option>"; }).join("") + '<option value="-1"' + (l.pick < 0 ? " selected" : "") + ">" + T("Weglassen") + "</option></select>" + (have ? '<span class="quiet">' + T("Schon gespeichert") + "</span>" : "")) + "</div></li>";
      }).join("") + "</ul>";
  }
  function saveLines() { // Folgenzahl, Genres und Cover holt die App wie beim einzelnen Hinzufügen
    var t = lines, all = chosen(), at = 0, got = [];
    if (t.busy) return;
    t.busy = true; t.saved = 0; t.show();
    function next() {
      var n = at++, l = all[n];
      if (!l) return Promise.resolve();
      return Sources.details(l.hits[l.pick]).then(function (o) {
        got[n] = Object.assign({}, o, { state: l.rating ? "Completed" : t.state, rating: l.rating, now: (l.rating || t.state === "Completed") && o.total || 0, added: Date.now() - n, changed: Date.now() - n });
        t.saved++;
        t.show();
      }).then(next);
    }
    Promise.all([next(), next(), next()]).then(function () {
      var once = {}, ids = Store.addAll(got.filter(function (o) { return !Store.bySrc(o.src) && !once[o.src] && (once[o.src] = 1); }));
      t.busy = false;
      if (!ids) return full();
      if (sheet && sheet.html === linesSheet) closeSheet();
      draw(true);
      toast(T("{0} Titel übernommen.", ids.length), T("Rückgängig"), function () { Store.dropAll(ids); draw(true); });
    });
  }
  // Beide Knöpfe nehmen alles: Sicherungen genauso wie Listen von anderswo. Was es ist, zeigt der Inhalt.
  // Kein „accept“ an den Feldern, sonst sind auf dem iPhone Dateien grau, deren Endung es nicht kennt.
  function takeFiles(t) {
    Sources.readTexts(t.files).then(function (files) {
      var lists_ = files.filter(function (f) { return Sources.isList(f.text); }), mine = files.filter(function (f) { return /^\s*\{/.test(f.text); })[0];
      if (lists_.length && !demo) takeList(Sources.joinLists(lists_));
      else if (mine) load(mine.text);
      else load(files.map(function (f) { return f.text; }).join("\n"));
    }).catch(function () { toast(T("Die Datei ließ sich nicht lesen. Entpacke sie zuerst und nimm dann die Dateien daraus.")); }).then(function () { t.value = ""; }); // dieselbe Datei darf man noch einmal wählen
  }
  function load(raw) {
    var plain_ = demo ? [] : readLines(raw);
    if (!demo && !Sources.isList(raw) && plain_.length) return takeLines(plain_);
    if (!demo && Sources.isList(raw)) return takeList(Sources.joinLists([{ name: "", text: raw }]));
    try {
      var r = Store.importText(raw);
      loadPictures(JSON.parse(raw));
      draw();
      toast(r.added || r.updated ? T(r.updated ? "{0} Titel übernommen, {1} aktualisiert." : "{0} Titel übernommen.", r.added, r.updated) : T("Diese Titel sind alle schon da."), T("Zum Start"), function () { location.hash = link(""); });
    } catch (e) { toast(e.message === "Speicher voll" ? T("Der Speicher der App ist voll. Es wurde nichts übernommen.") : T("Diese Datei kennt die App nicht. Es gehen Sicherungen, Listen von IMDb, Letterboxd und MyAnimeList und einfache Titellisten.")); }
  }

  document.addEventListener("click", function (e) {
    var b = e.target.closest ? e.target.closest("[data-do]") : null;
    var here = e.target.closest ? e.target.closest("nav a[aria-current]") : null;
    if (here && here.getAttribute("href") === location.hash) window.scrollTo(0, 0); // noch einmal auf denselben Bereich tippen: nach oben
    var way = e.target.closest ? e.target.closest('a[href^="#t-"]') : null;
    touched = way ? way.querySelector(".cover") : null;
    if (b && !b.disabled) actions[b.getAttribute("data-do")](b, b.getAttribute("data-id"), b.getAttribute("data-v"));
  });
  document.addEventListener("input", function (e) {
    var t = e.target;
    if (t.id === "find") { view.find = t.value; drawFound(); }
    else if (t.id === "fill") { view.fill = t.value; drawSheet(); }
    else if (t.id === "who") { view.who = t.value; findPeople(); }
    else if (t.id === "q") {
      view.q = t.value;
      view.scanned = "";
      clearTimeout(timer);
      timer = setTimeout(search, 300);
    } else if (t.getAttribute("data-type") === "my-name") { if (!Profil.set({ name: t.value })) full(); }
    else if (t.getAttribute("data-type") === "note") { if (!Store.update(t.getAttribute("data-id"), { note: t.value })) full(); }
  });
  // „Suchen“ auf der Tastatur blendet sie aus, damit man die Treffer sieht.
  document.addEventListener("keydown", function (e) { if ((e.key === "Enter" || e.keyCode === 13) && e.target.type === "search") { e.target.blur(); if (e.target.id === "find" && window.Scanner && Scanner.isbn(view.find)) actions.everywhere(); } });
  document.addEventListener("change", function (e) {
    var t = e.target, what = t.getAttribute("data-change"), id = t.getAttribute("data-id");
    if (what === "now") actions.step(t, id, (parseInt(t.value, 10) || 0) - Store.get(id).now);
    else if (what === "picture" && t.files[0]) {
      Own.read(t.files[0]).then(function (data) { view.picture = { id: id, data: data }; drawPicture(id); say(T("Bild ausgewählt")); },
        function () { t.value = ""; toast(T("Dieses Bild ließ sich nicht lesen. Nimm ein anderes, zum Beispiel ein Foto oder Bildschirmfoto.")); });
    }
    else if (what === "my-photo" && t.files[0]) {
      Own.read(t.files[0]).then(function (data) { return Own.set("profil", data); }).then(function () { Profil.set({ pic: "foto" }); draw(true); pop(".who-am-i .avatar"); say(T("Bild ausgewählt")); },
        function () { t.value = ""; toast(T("Dieses Bild ließ sich nicht lesen. Nimm ein anderes, zum Beispiel ein Foto oder Bildschirmfoto.")); });
    }
    else if (what === "line") { lines.list[id].pick = Number(t.value); t.blur(); lines.show(); }
    else if (what === "place") putAt(id, Number(t.value));
    else if (what === "done") { Store.update(id, { done: t.value }); }
    else if ((t.id === "lists" || t.id === "file") && t.files[0]) takeFiles(t);
  });
  document.addEventListener("focusin", function (e) { // die alte Platzzahl ist gleich markiert, man tippt einfach drüber
    var t = e.target;
    if (t.tagName === "INPUT" && (t.className === "place" || t.name === "place")) setTimeout(function () { t.select(); }, 0);
  });
  document.addEventListener("submit", function (e) {
    var f = e.target, what = f.getAttribute("data-form"), el = f.elements;
    if (what === "rank") { e.preventDefault(); return putAt(el.title.value, Number(el.place.value)); }
    if (!what) return;
    e.preventDefault();
    if (what === "text") return load(el.raw.value);
    if (what === "tmdb") { // erst prüfen, dann merken
      var key = el.key.value.trim(), push = f.querySelector("button");
      if (!key || push.disabled) return;
      push.disabled = true;
      return void Tmdb.test(key).then(function () {
        if (!Tmdb.set(key)) full();
        draw(true);
        toast(T("Plakate von TMDB sind eingeschaltet."));
      }, function (x) { push.disabled = false; toast(T(x.status === 401 ? "TMDB nimmt diesen Schlüssel nicht an." : "TMDB ist gerade nicht erreichbar.")); });
    }
    if (what === "rename") { if (!Store.changeList(f.getAttribute("data-id"), { name: el.name.value })) return full(); draw(); return toast(T("Gespeichert.")); }
    if (what === "list") {
      var first = f.getAttribute("data-id"), list_ = Store.addList(el.name.value, first);
      if (!list_) return full();
      draw(true);
      if (sheet) drawSheet(); else location.hash = link("l/" + list_.id);
      return;
    }
    var o = { title: el.title.value.trim(), kind: el.kind.value, year: el.year.value.trim(), total: el.total.value, where: el.where.value.trim(), cover: el.cover.value.trim(), link: el.link.value.trim(),
      genres: el.genres.value.split(",").map(function (g) { return UNT(g.trim()); }).filter(Boolean) };
    if (!o.title) return toast(T("Gib einen Titel ein."));
    var item = what === "new" ? Store.add(o) : Store.update(f.getAttribute("data-id"), o);
    if (!item) return full();
    var pic = Own && view.picture && view.picture.id === (what === "new" ? "new" : item.id) ? view.picture : null;
    view.picture = null;
    (pic ? Own.set(item.id, pic.data) : Promise.resolve()).then(function () { return ""; }, function () { return " " + T("Das Bild ließ sich nicht speichern, der Speicher ist voll oder gesperrt."); }).then(function (but) {
      if (what === "new") { view.q = ""; open(item.id); toast(T("{0} steht jetzt auf deiner Watchlist.", item.title) + but); }
      else { if (f.parentNode) f.parentNode.open = false; draw(true); toast(T("Gespeichert.") + but); }
    });
  });
  // Rangliste durch Ziehen am Griff sortieren. Pfeile und Platzzahl bleiben für Tastatur und VoiceOver.
  document.addEventListener("pointerdown", function (e) {
    var grip = e.target.closest && e.target.closest("[data-grip]"), row, all, boxes, from, to, y, lead, at, frame, touch = e.pointerId;
    if (!grip || e.button > 0) return;
    e.preventDefault();
    row = grip.parentNode;
    all = [].slice.call(row.parentNode.querySelectorAll("[data-flip]"));
    from = to = all.indexOf(row);
    at = e.clientY;
    y = at + window.pageYOffset;
    boxes = all.map(function (r) { var b = r.getBoundingClientRect(); return { top: b.top + window.pageYOffset, height: b.height }; });
    row.classList.add("held");
    function place() {
      var by = at + window.pageYOffset - y, middle = boxes[from].top + boxes[from].height / 2 + by;
      to = from;
      boxes.forEach(function (b, n) { if (n < from && middle < b.top + b.height / 2) to = Math.min(to, n); if (n > from && middle > b.top + b.height / 2) to = n; });
      row.style.transform = "translateY(" + by + "px) scale(1.02)";
      all.forEach(function (r, n) { if (n !== from) r.style.transform = n > from && n <= to ? "translateY(" + -boxes[from].height + "px)" : n < from && n >= to ? "translateY(" + boxes[from].height + "px)" : ""; });
    }
    function roll() { // nah am Rand läuft die Seite mit
      var edge = at < 90 ? at - 90 : at > window.innerHeight - 140 ? at - window.innerHeight + 140 : 0;
      if (edge) { window.scrollBy(0, edge / 7); place(); }
      frame = requestAnimationFrame(roll);
    }
    function move(m) { if (m.pointerId === touch) { at = m.clientY; place(); } }
    function stop(m) {
      if (m.pointerId !== touch) return;
      cancelAnimationFrame(frame);
      ["pointermove", "pointerup", "pointercancel"].forEach(function (n, i) { document.removeEventListener(n, i ? stop : move); });
      if (m.type === "pointerup" && to !== from) drop(row.getAttribute("data-flip"), all.slice(from, to + 1).map(rankOf), rankOf(all[to]), to > from);
      if (document.body.contains(row)) draw(true); // bewegt alles von der jetzigen Stelle an seinen Platz
    }
    document.addEventListener("pointermove", move);
    document.addEventListener("pointerup", stop);
    document.addEventListener("pointercancel", stop);
    frame = requestAnimationFrame(roll);
  });
  function rankOf(row) { return Store.get(row.getAttribute("data-flip")).rank; }
  function drop(id, between, place, down) { // ohne Lücke dazwischen rücken die anderen auf, sonst nicht
    var closed = between.every(function (n, i) { return !i || n === between[i - 1] + 1; }), o = Store.get(id);
    Store.placeRank(id, Math.min(Store.PLACES, down && !closed ? place + 1 : place));
    say(T("{0}: Platz {1}", o.title, o.rank));
  }
  // Sterne durch Wischen: Der Finger zieht die Bewertung mit, gespeichert wird beim Loslassen.
  var swiped = false;
  document.addEventListener("pointerdown", function (e) {
    var row = e.target.closest && e.target.closest(".stars"), x = e.clientX, y = e.clientY, n = 0;
    swiped = false;
    if (!row || e.button > 0) return;
    var all = [].slice.call(row.querySelectorAll("button")), id = all[0].getAttribute("data-id"), head = document.getElementById("rated");
    function move(m) {
      if (!swiped && (Math.abs(m.clientX - x) < 8 || Math.abs(m.clientX - x) < Math.abs(m.clientY - y))) return;
      swiped = true;
      var next = 0;
      all.forEach(function (b, i) { // bei großer Schrift stehen die Sterne in zwei Zeilen
        var r = b.getBoundingClientRect(), line = m.clientY >= r.top || r.top === all[0].getBoundingClientRect().top;
        if (line && (m.clientX >= r.left || m.clientY > r.bottom && r.bottom < all[9].getBoundingClientRect().top)) next = i + 1;
      });
      if (Math.max(1, next) === n) return;
      n = Math.max(1, next);
      all.forEach(function (b, i) { b.className = i < n ? "on" : ""; });
      if (head) head.textContent = T("Bewertung: {0} von 10", n);
    }
    function stop(m) {
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerup", stop);
      document.removeEventListener("pointercancel", stop);
      if (!swiped) return;
      setTimeout(function () { swiped = false; }, 60); // der Klick danach zählt nicht als Tipp
      if (n && m.type === "pointerup") { if (!Store.update(id, { rating: n })) full(); say(T("Bewertung: {0} von 10", n)); }
      draw(true);
    }
    document.addEventListener("pointermove", move);
    document.addEventListener("pointerup", stop);
    document.addEventListener("pointercancel", stop);
  });
  // Kopf der Titelseite: wird beim Scrollen kleiner, danach steht oben eine schmale Leiste.
  var scrolling = false;
  window.addEventListener("scroll", function () {
    if (scrolling) return;
    scrolling = true;
    requestAnimationFrame(shrink);
  }, { passive: true });
  function shrink() {
    scrolling = false;
    var mini = $main.querySelector(".mini"), hero = $main.querySelector(".hero"), y = window.pageYOffset, big, t;
    if (!mini) return;
    mini.classList.toggle("show", y > hero.offsetHeight - 110);
    if (calmly()) return;
    big = hero.querySelector(".cover.big");
    t = Math.max(0, Math.min(1, y / (hero.offsetHeight * .7)));
    big.style.transform = t ? "translateY(" + (t * 70).toFixed(1) + "px) scale(" + (1 - t * .45).toFixed(3) + ")" : "";
  }

  // Fehlende Cover ausblenden, dann bleibt die Farbfläche mit dem Titel. Danach noch ein paar Mal versuchen,
  // weil Wikimedia manchmal bremst oder die Verbindung kurz weg war.
  var missing = [];
  document.addEventListener("error", function (e) {
    var img = e.target, box = img.parentNode;
    if (img.tagName !== "IMG" || !box) return;
    box.removeChild(img);
    if (!box.classList.contains("cover") && !box.classList.contains("photo") || !/^https:/.test(img.src)) return;
    var one = { box: box, src: img.src, policy: img.referrerPolicy || "", logo: box.classList.contains("logo"), square: box.classList.contains("square"), tries: 0, busy: false };
    box.classList.remove("logo");
    box.classList.remove("square"); // sonst bleibt das Symbol versteckt
    forget(one.src);
    missing.push(one);
    retry(one);
  }, true);
  function retry(one) {
    one.tries++;
    setTimeout(function () { fetchAgain(one); }, one.tries * (2000 + Math.random() * 6000));
  }
  function fetchAgain(one) {
    if (one.busy || missing.indexOf(one) < 0) return;
    if (!document.body.contains(one.box)) { missing.splice(missing.indexOf(one), 1); return; }
    var img = new Image();
    one.busy = true;
    img.alt = "";
    if (one.policy) img.referrerPolicy = one.policy;
    img.onload = function () {
      missing.splice(missing.indexOf(one), 1);
      if (one.logo) one.box.classList.add("logo");
      if (one.square) one.box.classList.add("square");
      one.box.appendChild(img);
    };
    img.onerror = function () { one.busy = false; forget(one.src); if (one.tries < 3) retry(one); };
    img.src = one.src;
  }
  // Sobald wieder Internet da ist oder die App wieder vorne liegt, alle fehlenden Bilder holen.
  function fetchMissing() {
    missing.slice().forEach(function (one, n) { one.tries = 1; setTimeout(function () { fetchAgain(one); }, n * 80); });
  }
  window.addEventListener("online", fetchMissing);
  document.addEventListener("visibilitychange", function () { if (!document.hidden) fetchMissing(); });
  // sw.js merkt sich gesehene Bilder. Kaputte wieder vergessen und nicht zu viele fremde behalten.
  function forget(src) {
    if (window.caches) caches.open("bilder-1").then(function (c) { return c.delete(src, { ignoreVary: true }); }).catch(function () {});
  }
  if (window.caches && !demo) setTimeout(function () {
    caches.open("bilder-1").then(function (c) {
      return c.keys().then(function (keys) {
        var mine = {}, spare = [];
        Store.all().forEach(function (o) { var more = window.Tmdb && Tmdb.known(o); if (more) mine[more] = 1; if (o.cover) mine[o.cover] = 1; if (o.logo) mine[logoUrl(o.logo)] = 1; });
        spare = keys.filter(function (k) { return !mine[k.url]; });
        keys.forEach(function (k) { delete mine[k.url]; });
        if (navigator.serviceWorker && navigator.serviceWorker.controller) storeCovers(Object.keys(mine));
        return Promise.all(spare.slice(0, Math.max(0, spare.length - 300)).map(function (k) { return c.delete(k, { ignoreVary: true }); }));
      });
    }).catch(function () {});
  }, 8000);
  // Cover der eigenen Titel nach und nach holen, damit sie auch ohne Internet da sind. sw.js legt sie ab.
  function storeCovers(list) {
    var src = list.shift(), img = new Image();
    if (!src || navigator.onLine === false) return;
    function next() { setTimeout(function () { storeCovers(list); }, src.indexOf("wikimedia") > 0 ? 1500 : 250); }
    img.referrerPolicy = src.indexOf("mangabaka") > 0 ? "strict-origin-when-cross-origin" : "no-referrer";
    img.onload = next;
    img.onerror = function () { forget(src); next(); };
    img.src = src;
  }
  // Ab dem 15. Dezember öffnet sich der Jahresrückblick einmal von selbst, bis Ende Januar für das alte Jahr.
  function reviewDue() {
    var d = new Date(), m = d.getMonth();
    return m === 11 && d.getDate() >= 15 ? String(d.getFullYear()) : m === 0 ? String(d.getFullYear() - 1) : "";
  }
  function offerReview() {
    var y = reviewDue(), seen = "9999";
    try { seen = localStorage.getItem("media-manager-rueckblick") || ""; } catch (e) { /* ohne Speicher lieber nicht, sonst käme er jedes Mal */ }
    if (demo || !window.Rueckblick || !y || seen >= y || path() !== "" || view.find || document.hidden || typing()) return;
    if (Store.all().some(function (i) { return i.state === "Completed" && i.done.slice(0, 4) === y; })) actions.story(null, "", y);
  }
  document.addEventListener("visibilitychange", offerReview);
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";
  window.addEventListener("hashchange", function () {
    if (window.Rueckblick) Rueckblick.close();
    if (window.Scanner) Scanner.close();
    closeSheet();
    var p = path(), last = trail[trail.length - 1], back = trail[trail.length - 2] === p;
    if (p === last) return;
    places[last] = window.pageYOffset;
    if (back) trail.pop(); else trail.push(p);
    view.find = "";
    view.picture = null;
    view.sorting = "";
    document.body.classList.remove("finding");
    slide = back ? -1 : 1;
    // beim Zurückgehen wieder an dieselbe Stelle
    grow((back ? last : p).indexOf("t/") === 0 && (back ? last : p).slice(2), back, function () { draw(false, back ? places[p] : 0); });
  });
  window.addEventListener("storage", function () { Store.reload(); Profil.reload(); if (!typing()) draw(true); });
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
  document.querySelector(".skip").textContent = T("Zum Inhalt springen");
  $nav.setAttribute("aria-label", T("Bereiche"));
  trail.push(path());
  if (!demo) moveVolumes();
  draw();
  if (Own) Own.ready.then(function () {
    var ids = Object.keys(Own.all());
    // Bilder gelöschter Titel erst beim nächsten Start wegräumen, solange geht „Rückgängig“.
    ids.filter(function (id) { return id !== "profil" && !Store.get(id); }).forEach(function (id) { Own.set(id, "").catch(function () {}); });
    if (ids.length) draw(true);
  });
  offerReview();
  // Die großen Namenslisten erst laden, wenn die erste Seite steht. Wer schneller sucht, bekommt die Treffer nachgereicht.
  setTimeout(function () { // auf der Suche gleich, sonst erst nach den Bildern
    var files = ["personen.js", "katalog.js"].filter(function () { return !demo; }), left = files.length;
    files.forEach(function (f) {
      var s = document.createElement("script");
      s.src = f;
      s.onload = s.onerror = function () { if (!--left && path() === "neu" && view.q.trim()) search(); else if (!left && path() === "personen") drawPeople(); };
      document.body.appendChild(s);
    });
  }, path() === "neu" || path() === "personen" ? 60 : 2500);
  // 1.27 bis 1.30 konnten Cover von MyAnimeList und Apple holen. Reste davon löschen, auch alte Schlüssel. Der von tmdb.js heißt anders.
  try { ["tmdb", "filmcover", "cover", "coverliste"].forEach(function (k) { localStorage.removeItem("media-manager-" + k); }); } catch (e) { /* Speicher gesperrt */ }
  if (window.caches && !demo) caches.open("bilder-1").then(function (c) {
    return c.keys().then(function (keys) { keys.forEach(function (k) { if (/^https:\/\/(cdn\.myanimelist\.net|is\d-ssl\.mzstatic\.com)\//.test(k.url)) c.delete(k, { ignoreVary: true }); }); });
  }).catch(function () {});
  setTimeout(fillLogos, 3000);
  setTimeout(fillSeriesArt, 4000);
  setTimeout(fillQueue, 5000);
  window.addEventListener("online", function () { setTimeout(fillQueue, 2000); }); // ohne Netz bleibt die Reihe stehen
  dailyCopy();
  setTimeout(loadOwnNews, 2000);
  setInterval(loadOwnNews, 3600000); // jeder Titel wird höchstens alle sechs Stunden gefragt
  document.addEventListener("visibilitychange", function () { if (!document.hidden) { dailyCopy(); loadOwnNews(); newsChanged(); drawNav(path()); } });
  var wasWide = wide();
  window.addEventListener("resize", function () { if (wide() !== wasWide && !typing()) { wasWide = wide(); draw(true); } });
})();
