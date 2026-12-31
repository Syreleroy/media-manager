// Jahresrückblick zum Durchtippen: bildschirmfüllende Karten, zwei Ratefragen und am Ende ein Bild zum Teilen.
// Nichts läuft von selbst weiter, so bleibt Zeit zum Lesen. Alles wird auf dem Gerät gerechnet.
var Rueckblick = (function () {
  var use, box, cards, at, year, facts, guess, opener, shown = false;
  var LOOK = { red: ["#741a29", "#ffc9b8"], green: ["#0d4541", "#a4efd4"], blue: ["#292c69", "#c6caff"], brown: ["#573505", "#ffd980"], plum: ["#4b1b4f", "#f8c4f3"], night: ["#17191d", "#ffc9b8"] };

  function sum(list, f) { return list.reduce(function (n, i) { return n + (f(i) || 0); }, 0); }
  function month(m, how) { // 0 bis 11
    try { return new Date(2026, m, 1).toLocaleDateString(LANG, { month: how || "long" }); } catch (e) { return String(m + 1); }
  }
  function number(n) { try { return n.toLocaleString(LANG); } catch (e) { return String(n); } }
  // Alle Zahlen zu einem Jahr. "all" sind sämtliche Titel, "y" ist das Jahr als Text.
  function count(all, y) {
    var done = all.filter(function (i) { return i.state === "Completed" && i.done.slice(0, 4) === y; }).sort(function (a, b) { return a.done < b.done ? -1 : a.done > b.done ? 1 : a.added - b.added; });
    var f = { done: done, kinds: [], months: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], genres: [], tops: [] }, genres = {};
    KINDS.forEach(function (k) {
      var n = done.filter(function (i) { return i.kind === k; }).length, first = all.filter(function (i) { return i.kind === k && i.rank === 1; })[0];
      if (n) f.kinds.push({ kind: k, n: n });
      if (first) f.tops.push(first);
    });
    f.kinds.sort(function (a, b) { return b.n - a.n; });
    done.forEach(function (i) {
      f.months[Number(i.done.slice(5, 7)) - 1]++;
      i.genres.forEach(function (g) { genres[g] = (genres[g] || 0) + 1; });
    });
    f.genres = Object.keys(genres).map(function (g) { return { name: g, n: genres[g] }; }).sort(function (a, b) { return b.n - a.n; }).slice(0, 5);
    f.month = f.months.indexOf(Math.max.apply(null, f.months));
    f.best = done.filter(function (i) { return i.rating; }).sort(function (a, b) { return b.rating - a.rating || (a.rank || 99) - (b.rank || 99) || (b.fav ? 1 : 0) - (a.fav ? 1 : 0); }).slice(0, 3);
    function of(kinds) { return done.filter(function (i) { return kinds.indexOf(i.kind) >= 0; }); }
    f.hours = Math.round((sum(of(["Film"]), function (i) { return i.minutes; }) + sum(of(["Serie", "Anime", "Podcast"]), function (i) { return i.minutes * i.now; })) / 60);
    f.episodes = sum(of(["Serie", "Anime", "Podcast"]), function (i) { return i.now; });
    f.chapters = sum(of(["Manga"]), function (i) { return i.now; });
    f.pages = sum(of(["Buch"]), function (i) { return i.now; });
    return f;
  }

  // ---------- Karten ----------
  function big(n) { return '<span class="big' + (String(n).length > 3 ? " long" : "") + '" data-count="' + n + '" aria-hidden="true">' + number(n) + '</span><i class="hidden">' + number(n) + " </i>"; }
  function rows(list, most) { // Balken: [Name, Zahl]
    return '<ul class="sbars">' + list.map(function (r) { return "<li><span>" + use.esc(r[0]) + "</span><b>" + r[1] + '</b><i><u style="width:' + Math.max(4, r[1] / most * 100) + '%"></u></i></li>'; }).join("") + "</ul>";
  }
  function choices(card, list) { // Antworten zum Tippen, danach steht die Lösung da
    var g = guess[card.id];
    return '<div class="answers' + (list[0].pic ? " pics" : "") + '">' + list.map(function (a, n) {
      var right = n === card.right, mine = g && g.pick === n;
      // Nach der Antwort sind es keine Knöpfe mehr, dann blättert ein Tipp darauf weiter wie überall sonst.
      return (g ? "<div" : '<button type="button" data-story="guess" data-v="' + n + '"') + ' class="answer ' + (g ? right ? "right" : "wrong" : "") + '">' + (a.pic || "") + "<span>" + use.esc(a.name) + (g && (right || mine) ? use.icon(right ? "check" : "close") : "") + "</span>" + (g ? "</div>" : "</button>");
    }).join("") + "</div>";
  }
  function make() {
    var f = facts, n = f.done.length, list = [], T1 = f.kinds[0], o;
    function add(id, look, html, more) { list.push(Object.assign({ id: id, look: look, html: html }, more)); }
    add("start", "red", function () {
      return '<div class="fan" aria-hidden="true">' + f.best.concat(f.done.slice().reverse()).filter(function (i, k, all) { return all.indexOf(i) === k; }).slice(0, 3).map(function (i) { return use.cover(i, "mid"); }).join("") + "</div><h2>" + T("Dein {0}", '<span class="big">' + year + "</span>") + "</h2><p>" + T("Tippe rechts für weiter und links für zurück.") + "</p>";
    });
    add("sum", "green", function () { return "<h2>" + big(n) + T(n === 1 ? "Titel hast du in diesem Jahr beendet" : "Titel hast du beendet") + "</h2>" + (n > 2 ? '<div class="strip" aria-hidden="true">' + f.done.slice(-8).map(function (i) { return use.cover(i, "tiny"); }).join("") + "</div>" : ""); });
    if (f.kinds.length > 1) {
      if (T1.n > f.kinds[1].n) {
        var some = f.kinds.slice(0, 4).sort(function (a, b) { return KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind); });
        add("kind", "blue", function (card) {
          var g = guess.kind, name = T(use.many[T1.kind]);
          return "<h2>" + (g ? T(g.pick === card.right ? "Richtig, es sind {0}." : "Es sind {0}.", name) : T("Wovon hast du am meisten beendet?")) + "</h2>"
            + (g ? rows(f.kinds.map(function (k) { return [T(use.many[k.kind]), k.n]; }), T1.n) : choices(card, some.map(function (k) { return { name: T(use.many[k.kind]) }; })));
        }, { right: some.indexOf(T1) });
      } else add("kinds", "blue", function () { return "<h2>" + T("So verteilt sich dein Jahr") + "</h2>" + rows(f.kinds.map(function (k) { return [T(use.many[k.kind]), k.n]; }), T1.n); });
    }
    if (f.hours > 1 || f.episodes || f.chapters || f.pages) add("time", "brown", function () {
      var parts = [f.episodes ? use.amount(number(f.episodes), "Folge", "Folgen", f.episodes) : "", f.chapters ? use.amount(number(f.chapters), "Kapitel", "Kapitel", f.chapters) : "", f.pages ? use.amount(number(f.pages), "Seite", "Seiten", f.pages) : ""].filter(Boolean);
      return "<h2>" + (f.hours > 1 ? big(f.hours) + T("Stunden hast du ungefähr geschaut und gehört") : T("Das steckt in deinen beendeten Titeln")) + "</h2>" + (parts.length ? '<ul class="facts">' + parts.map(function (p) { return "<li>" + p + "</li>"; }).join("") + "</ul>" : "");
    });
    if (n > 2 && f.months.filter(Boolean).length > 1) add("month", "plum", function () {
      var most = f.months[f.month], alone = f.months.filter(function (m) { return m === most; }).length === 1; // bei Gleichstand keinen herausgreifen
      return "<h2>" + (alone ? T("Dein stärkster Monat war {0}", '<span class="large">' + use.esc(month(f.month)) + "</span>") + "</h2><p>" + T(most === 1 ? "Ein Titel beendet" : "{0} Titel beendet", most) + "</p>" : T("Dein Jahr Monat für Monat") + "</h2>") + '<i class="hidden">' + f.months.map(function (m, k) { return m ? month(k) + ": " + m : ""; }).filter(Boolean).join(", ") + '</i><ol class="months" aria-hidden="true">' + f.months.map(function (m, k) {
        return '<li class="' + (m === most ? "top" : "") + '"><i style="height:' + (m ? Math.max(6, m / most * 100) : 2) + '%"></i><span>' + use.esc(month(k, "narrow")) + "</span></li>";
      }).join("") + "</ol>";
    });
    if (n > 2 && f.done[0].done !== f.done[1].done) {
      // Drei Titel zur Wahl: der erste, einer aus der Mitte, ein später. Die Reihenfolge hängt am Namen, sie verrät nichts.
      var three = [f.done[0]];
      [Math.floor(n / 2), n - 1].concat(f.done.map(function (i, k) { return k; })).forEach(function (k) {
        var i = f.done[k];
        if (three.length < 3 && !three.some(function (x) { return x.title === i.title; })) three.push(i);
      });
      three.sort(function (a, b) { return a.title < b.title ? -1 : 1; });
      if (three.length > 2) add("first", "green", function (card) {
        var g = guess.first, day = use.date(f.done[0].done, { day: "numeric", month: "long" });
        return "<h2>" + (g ? T(g.pick === card.right ? "Richtig, mit {0} am {1}." : "Es war {0} am {1}.", use.esc(f.done[0].title), day) : T("Womit hat dein Jahr angefangen?")) + "</h2>" + choices(card, three.map(function (i) { return { name: i.title, pic: use.cover(i) }; }));
      }, { right: three.indexOf(f.done[0]) });
    }
    if (f.genres.length) add("genre", "blue", function () {
      return "<h2>" + (f.genres[1] && f.genres[1].n === f.genres[0].n ? T("Deine Genres") : T("Dein Genre war {0}", '<span class="large">' + use.esc(T(f.genres[0].name)) + "</span>")) + "</h2>" + (f.genres.length > 1 ? rows(f.genres.map(function (g) { return [T(g.name), g.n]; }), f.genres[0].n) : "");
    });
    if ((o = f.best[0])) add("best", "night", function () {
      return '<div class="glow" aria-hidden="true">' + use.cover(o, "behind") + '</div><div class="winner">' + use.cover(o, "mid") + "</div><h2>" + T("Dein Titel des Jahres") + '<span class="name">' + use.esc(o.title) + "</span></h2><p>" + T("{0} von 10", o.rating) + "</p>"
        + (f.best.length > 1 ? '<ol class="also" start="2">' + f.best.slice(1).map(function (i, k) { return "<li>" + use.cover(i, "tiny") + "<b>" + (k + 2) + "</b><span>" + use.esc(i.title) + "</span></li>"; }).join("") + "</ol>" : "");
    });
    if (f.tops.length) add("tops", "red", function () {
      return "<h2>" + T("Deine Nummer 1") + "</h2><p>" + T("Aus deinen Ranglisten") + '</p><ul class="tops">' + f.tops.map(function (i) { return "<li>" + use.cover(i, "tiny") + "<span>" + T(i.kind) + "<strong>" + use.esc(i.title) + "</strong></span></li>"; }).join("") + "</ul>";
    });
    add("end", "night", function () {
      return "<h2>" + T("Das war dein {0}", year) + '</h2><dl class="ends">' + ends().map(function (e) { return "<div><dt>" + use.esc(e[0]) + "</dt><dd>" + use.esc(e[1]) + "</dd></div>"; }).join("") + '</dl><button type="button" class="wide" data-story="share">' + use.icon("share") + T("Als Bild teilen") + '</button><button type="button" class="wide thin" data-story="again">' + T("Noch einmal ansehen") + "</button>";
    });
    return list;
  }
  function ends() {
    var f = facts;
    function top(list, name) { return list.filter(function (x) { return x.n === list[0].n; }).slice(0, 2).map(name).join(", "); }
    return [[T("Beendete Titel"), number(f.done.length)], [T("Am häufigsten"), top(f.kinds, function (k) { return T(use.many[k.kind]); })]].concat(f.hours > 1 ? [[T("Stunden, ungefähr"), number(f.hours)]] : [], f.genres.length ? [[T("Genre"), top(f.genres, function (g) { return T(g.name); })]] : [], f.best.length ? [[T("Titel des Jahres"), f.best[0].title]] : []);
  }

  // ---------- Zeigen und blättern ----------
  function draw(way) {
    var card = cards[at], look = LOOK[card.look], page = box.querySelector(".page"), calm = use.calmly();
    box.style.background = look[0];
    box.style.color = "#fff";
    document.querySelector("meta[name=theme-color]").content = look[0];
    box.setAttribute("data-card", card.id);
    box.querySelector(".marks").innerHTML = cards.map(function (c, n) { return "<i" + (n <= at ? ' class="on"' : "") + "></i>"; }).join("");
    box.querySelector(".where").textContent = T("Karte {0} von {1}", at + 1, cards.length);
    page.innerHTML = '<div class="card" style="--tone:' + look[1] + '">' + card.html(card) + "</div>";
    [].forEach.call(page.querySelectorAll("img[loading]"), function (i) { i.removeAttribute("loading"); });
    page.scrollTop = 0;
    box.querySelector("[data-story=back]").disabled = !at;
    box.querySelector("[data-story=next]").setAttribute("aria-label", T(at === cards.length - 1 ? "Fertig" : "Weiter"));
    var h = page.querySelector("h2");
    h.setAttribute("tabindex", "-1");
    h.focus({ preventScroll: true });
    if (calm || !way) return;
    // Ruhig: der Inhalt kommt kurz nacheinander herein, Balken wachsen, Zahlen zählen hoch.
    [].forEach.call(page.querySelectorAll(".card > *:not(.glow)"), function (e, n) {
      e.animate([{ opacity: 0, transform: "translateY(" + (way === "stay" ? 0 : 14) + "px)" }, { opacity: 1, transform: "none" }], { duration: 300, delay: n * 60, easing: "cubic-bezier(.2,.8,.2,1)", fill: "backwards" });
    });
    // Die Cover liegen erst aufeinander und fächern dann auf.
    [].forEach.call(page.querySelectorAll(".fan, .strip"), function (group) {
      var first = group.firstElementChild && group.firstElementChild.getBoundingClientRect();
      [].forEach.call(group.children, function (e, n) {
        var b = e.getBoundingClientRect(), rest = getComputedStyle(e).transform;
        e.animate([{ transform: "translate(" + (first.left - b.left) + "px," + (first.top - b.top) + "px) rotate(0deg)" }, { transform: rest === "none" ? "translate(0,0) rotate(0deg)" : rest }], { duration: 420, delay: 100 + n * 20, easing: "cubic-bezier(.2,.8,.2,1)", fill: "backwards" });
      });
    });
    [].forEach.call(page.querySelectorAll(".sbars u, .months i"), function (e, n) {
      var up = e.nodeName === "I";
      e.animate([{ transform: up ? "scaleY(0)" : "scaleX(0)" }, { transform: "none" }], { duration: 400, delay: 80 + n * 12, easing: "cubic-bezier(.2,.8,.2,1)", fill: "backwards" });
    });
    var num = page.querySelector("[data-count]");
    if (num) roll(num, Number(num.getAttribute("data-count")));
  }
  function roll(e, to) {
    var from = Date.now();
    (function tick() {
      var t = Math.min(1, (Date.now() - from) / 600);
      if (!e.parentNode || !box) return;
      e.textContent = number(Math.round(to * (1 - Math.pow(1 - t, 3))));
      if (t < 1) requestAnimationFrame(tick);
    })();
  }
  function go(step) {
    var card = cards[at];
    if (step > 0 && card.right !== undefined && !guess[card.id]) return answer(-1); // wer nicht raten mag, sieht die Lösung
    if (at + step < 0) return;
    if (at + step >= cards.length) return close();
    at += step;
    draw("move");
  }
  function answer(n) { guess[cards[at].id] = { pick: n }; draw("stay"); }
  function close() {
    if (!box) return;
    box.parentNode.removeChild(box);
    box = null;
    shown = false;
    document.documentElement.classList.remove("storying");
    document.removeEventListener("keydown", keys);
    setLook();
    var b = opener && document.querySelector('[data-do="story"]');
    (b || document.getElementById("main")).focus({ preventScroll: true });
  }
  function keys(e) {
    if (e.key === "Escape" || e.keyCode === 27) return close();
    if (e.keyCode === 39 || e.keyCode === 37) { e.preventDefault(); return go(e.keyCode === 39 ? 1 : -1); }
    if (e.keyCode !== 9) return;
    var all = [].filter.call(box.querySelectorAll("button"), function (b) { return !b.disabled; }), first = all[0], last = all[all.length - 1], now = document.activeElement;
    if (e.shiftKey && (now === first || !box.contains(now))) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && (now === last || !box.contains(now))) { e.preventDefault(); first.focus(); }
  }
  function open(tools, all, y) {
    if (shown) return;
    use = tools; year = y; facts = count(all, y); guess = {}; at = 0; shown = true; opener = true;
    cards = make();
    pictures();
    box = document.createElement("div");
    box.className = "story-year";
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-modal", "true");
    box.setAttribute("aria-label", T("Jahresrückblick") + " " + y);
    box.innerHTML = '<div class="marks" aria-hidden="true"></div><div class="headline"><span class="where"></span><button type="button" class="x" data-story="close" aria-label="' + T("Schließen") + '">' + use.icon("close") + '</button></div><div class="page"></div>'
      + '<div class="turn"><button type="button" data-story="back" aria-label="' + T("Zurück") + '">' + use.icon("back") + '</button><button type="button" data-story="next">' + use.icon("right") + "</button></div>";
    document.body.appendChild(box);
    document.documentElement.classList.add("storying");
    document.addEventListener("keydown", keys);
    var x = null, top = 0, swiped = 0;
    box.addEventListener("touchstart", function (e) { x = e.touches.length === 1 ? e.touches[0].clientX : null; top = e.touches[0].clientY; }, { passive: true });
    box.addEventListener("touchend", function (e) {
      if (x === null) return;
      var dx = e.changedTouches[0].clientX - x, dy = e.changedTouches[0].clientY - top;
      x = null;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) { swiped = Date.now(); go(dx < 0 ? 1 : -1); }
    }, { passive: true });
    box.addEventListener("click", function (e) {
      if (Date.now() - swiped < 400) return;
      var b = e.target.closest("button"), what = b && b.getAttribute("data-story");
      if (!b) { if (!e.target.closest(".headline")) go(e.clientX < window.innerWidth * .3 ? -1 : 1); return; }
      if (what === "guess") answer(Number(b.getAttribute("data-v")));
      else if (what === "next") go(1);
      else if (what === "back") go(-1);
      else if (what === "again") { guess = {}; at = 0; draw("move"); }
      else if (what === "share") share(b);
      else if (what === "close") close();
    });
    draw("move");
  }

  // ---------- Bild zum Teilen ----------
  // Drei Cover, das Jahr und die wichtigsten Zahlen. Fremde Bilder gehen nur, wenn der Dienst es erlaubt, sonst malt die App ihr Ersatzcover.
  var pics = {};
  function chosen() { return facts.best.concat(facts.done.slice().reverse()).filter(function (i, k, all) { return all.indexOf(i) === k; }).slice(0, 3); }
  function pictures() { // schon beim Öffnen laden, denn Teilen klappt nur gleich nach dem Tipp
    chosen().forEach(function (o) {
      var own = window.Pictures ? Pictures.get(o.id) : "", img;
      if (!own && window.Coverquellen) o = Object.assign({}, o, { cover: Coverquellen.cover(o, pictures) || o.cover });
      if (pics[o.id] || !own && !o.cover) return;
      img = pics[o.id] = new Image();
      if (!own) { img.crossOrigin = "anonymous"; img.referrerPolicy = o.cover.indexOf("mangabaka") > 0 ? "strict-origin-when-cross-origin" : "no-referrer"; }
      img.onerror = function () { delete pics[o.id]; };
      img.src = own || o.cover;
    });
  }
  function paintCover(g, o, x, y, w, turn) {
    var h = w * 1.5, img = pics[o.id], kind = document.createElement("i"), c, words = o.title.split(/\s+/), lines = [""], top;
    g.save();
    g.translate(x + w / 2, y + h / 2); g.rotate(turn * Math.PI / 180); g.translate(-w / 2, -h / 2);
    g.shadowColor = "rgba(0,0,0,.45)"; g.shadowBlur = 40; g.shadowOffsetY = 14;
    kind.className = "k-" + o.kind; box.appendChild(kind);
    c = getComputedStyle(kind).getPropertyValue("--k").trim() || "#444";
    box.removeChild(kind);
    g.fillStyle = c; g.fillRect(0, 0, w, h);
    g.shadowColor = "transparent";
    g.beginPath(); g.rect(0, 0, w, h); g.clip();
    if (img && img.complete && img.naturalWidth) {
      var k = Math.max(w / img.naturalWidth, h / img.naturalHeight);
      g.drawImage(img, (w - img.naturalWidth * k) / 2, (h - img.naturalHeight * k) / 2, img.naturalWidth * k, img.naturalHeight * k);
    } else {
      top = g.createLinearGradient(0, 0, 0, h); top.addColorStop(0, "rgba(0,0,0,0)"); top.addColorStop(1, "rgba(0,0,0,.6)");
      g.fillStyle = top; g.fillRect(0, 0, w, h);
      g.fillStyle = "#fff"; g.font = "800 " + w * .13 + "px Inter, -apple-system, sans-serif";
      words.forEach(function (word) { var l = lines[lines.length - 1]; if (l && g.measureText(l + " " + word).width > w * .84) lines.push(word); else lines[lines.length - 1] = l ? l + " " + word : word; });
      lines.slice(0, 5).forEach(function (l, n, all) { g.fillText(l, w * .08, h - w * .1 - (all.length - 1 - n) * w * .145, w * .86); });
    }
    g.restore();
  }
  function paint() {
    var c = document.createElement("canvas"), g = c.getContext("2d"), y = 1130, W = 1080, H = 1920, three = chosen();
    c.width = W; c.height = H;
    g.fillStyle = LOOK.red[0]; g.fillRect(0, 0, W, H);
    function put(text, x, top, size, weight, color) {
      g.fillStyle = color; g.font = weight + " " + size + "px Inter, -apple-system, sans-serif";
      while (g.measureText(text).width > W - x - 90 && text.length > 2) text = text.replace(/.…?$/, "").replace(/\s+$/, "") + "…";
      g.fillText(text, x, top);
    }
    put(T("Mein Jahr"), 90, 150, 56, 600, "#fff");
    put(year, 82, 385, 270, 800, LOOK.red[1]);
    if (three.length > 1) paintCover(g, three[1], 120, 520, 290, -8);
    if (three.length > 2) paintCover(g, three[2], 670, 520, 290, 8);
    if (three.length) paintCover(g, three[0], 370, 470, 340, 0);
    ends().forEach(function (e) {
      put(e[0], 90, y, 36, 500, "#fff");
      put(e[1], 90, y + 68, 64, 800, LOOK.red[1]);
      y += 146;
    });
    put("Media Manager", 90, H - 50, 34, 600, "#fff");
    return c;
  }
  function share(b) {
    b.disabled = true;
    function end() { b.disabled = false; }
    function draw2() {
      paint().toBlob(function (blob) {
        var name = "Media Manager " + year + ".png", file = null;
        try { file = new File([blob], name, { type: "image/png" }); } catch (e) { /* älteres Gerät */ }
        if (file && navigator.canShare && navigator.canShare({ files: [file] })) return navigator.share({ files: [file] }).then(end, end);
        var url = URL.createObjectURL(blob), a = document.createElement("a");
        a.href = url; a.download = name; a.target = "_blank";
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
        setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
        end();
      }, "image/png");
    }
    draw2();
  }
  return { open: open, close: close, count: count };
})();
