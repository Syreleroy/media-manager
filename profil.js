// Profil: Name und Bild. Die Figuren sind selbst gezeichnet, ein eigenes Foto liegt bei den eigenen Bildern unter „profil“.
var Profil = (function () {
  var KEY = "media-manager-profil", me = null;
  var TONES = ["red", "orange", "gold", "green", "teal", "blue", "violet", "pink"];
  // Augen, die bei allen Figuren gleich sind: Abstand von der Mitte, Höhe, Größe, Farbe
  function eyes(x, y, r, c) { return '<circle cx="' + (50 - x) + '" cy="' + y + '" r="' + r + '" fill="' + (c || "#17191d") + '"/><circle cx="' + (50 + x) + '" cy="' + y + '" r="' + r + '" fill="' + (c || "#17191d") + '"/>'; }
  function line(d, w, c) { return '<path d="' + d + '" fill="none" stroke="' + (c || "#17191d") + '" stroke-width="' + (w || 3.5) + '" stroke-linecap="round" stroke-linejoin="round"/>'; }
  function p(d, c) { return '<path d="' + d + '" fill="' + c + '"/>'; }
  var FIGURES = {
    fuchs: ["Fuchs", p("M20 22 40 40 60 40 80 22 84 58 50 90 16 58z", "#ffb066") + p("M16 58 40 56 50 78 60 56 84 58 50 90z", "#fff") + eyes(15, 54, 4.5) + p("M44 76h12l-6 8z", "#17191d")],
    katze: ["Katze", p("M22 20 42 36h16L78 20l4 38c0 18-14 30-32 30S18 76 18 58z", "#2b2e35") + eyes(15, 55, 8, "#ffe27a") + p("M34 48a2 7 0 1 0 2 0zM64 48a2 7 0 1 0 2 0z", "#17191d") + p("M46 66h8l-4 5z", "#ff9aa5") + line("M42 75q4 4 8 0q4 4 8 0", 2.6, "#fff")],
    geist: ["Geist", p("M22 88V48a28 28 0 0 1 56 0v40l-9-7-9.500 7-9.500-7-9.500 7-9.500-7z", "#fff") + eyes(11, 48, 5) + '<ellipse cx="50" cy="63" rx="5" ry="7" fill="#17191d"/>' + p("M27 58a5 3 0 1 0 10 0a5 3 0 1 0-10 0M63 58a5 3 0 1 0 10 0a5 3 0 1 0-10 0", "#ffc3c9")],
    roboter: ["Roboter", line("M50 30V17", 4, "#dfe5ea") + '<circle cx="50" cy="15" r="5" fill="#ffd34e"/><rect x="12" y="48" width="76" height="18" rx="6" fill="#aab4bd"/><rect x="20" y="29" width="60" height="55" rx="13" fill="#dfe5ea"/><rect x="28" y="40" width="44" height="20" rx="10" fill="#17191d"/>' + eyes(11, 50, 4.5, "#7ff0e0") + line("M38 72h24M44 69v6M50 69v6M56 69v6", 2.6)],
    popcorn: ["Popcorn", '<g fill="#fff3cf"><circle cx="30" cy="36" r="12"/><circle cx="48" cy="26" r="13"/><circle cx="68" cy="33" r="12"/><circle cx="50" cy="40" r="13"/></g>' + p("M20 42h60l-8 48H28z", "#fff") + p("M20 42h12l3 48h-7zM44 42h12l-1 48H45zM68 42h12l-8 48h-7z", "#e2434f") + eyes(10, 60, 4.5) + line("M43 70q7 7 14 0")],
    kassette: ["Kassette", '<rect x="12" y="26" width="76" height="52" rx="8" fill="#2b2e35"/><rect x="20" y="33" width="60" height="30" rx="5" fill="#fff1dc"/><circle cx="37" cy="47" r="9" fill="#17191d"/><circle cx="63" cy="47" r="9" fill="#17191d"/><circle cx="39" cy="45" r="3" fill="#fff"/><circle cx="65" cy="45" r="3" fill="#fff"/>' + line("M44 57q6 4 12 0", 2.8) + p("M30 78l4-9h32l4 9z", "#6b727c")],
    eule: ["Eule", p("M20 18q12 10 30 8q18 2 30-8q8 72-30 72T20 18z", "#a9714b") + '<circle cx="35" cy="46" r="15" fill="#fff"/><circle cx="65" cy="46" r="15" fill="#fff"/>' + eyes(14, 47, 7) + p("M43 56h14l-7 13z", "#ffc13d") + line("M38 76l6 4 6-4 6 4 6-4", 2.8, "#f3d3b4")],
    ninja: ["Ninja", '<circle cx="50" cy="52" r="35" fill="#24272e"/>' + p("M80 62l15-7-3 12 5 9-17-5z", "#e2434f") + '<rect x="19" y="42" width="62" height="20" rx="10" fill="#ffd9b8"/>' + eyes(13, 53, 4.5) + line("M30 45l11 4M70 45l-11 4", 3)],
    alien: ["Alien", p("M50 12c26 0 36 18 32 38S62 90 50 90 22 70 18 50 24 12 50 12z", "#a5e887") + p("M25 46q16 0 20 18-18 2-20-18zM75 46q-16 0-20 18 18 2 20-18z", "#17191d") + line("M44 77q6 4 12 0", 3)],
    baer: ["Bär", '<circle cx="25" cy="30" r="12" fill="#c98a5b"/><circle cx="75" cy="30" r="12" fill="#c98a5b"/><circle cx="50" cy="54" r="34" fill="#c98a5b"/><ellipse cx="50" cy="67" rx="15" ry="12" fill="#ffe6cf"/>' + eyes(14, 49, 4.5) + p("M44 61h12l-6 7z", "#17191d") + line("M16 56V50a34 34 0 0 1 68 0v6", 5, "#fff") + '<rect x="9" y="50" width="13" height="22" rx="6" fill="#fff"/><rect x="78" y="50" width="13" height="22" rx="6" fill="#fff"/>'],
    drache: ["Drache", p("M34 34 26 12l20 16h8l20-16-8 22 14 22c0 20-14 32-30 32S20 76 20 56z", "#5fc48d") + p("M50 16l6 14H44zM32 66q18-10 36 0q2 20-18 20T32 66z", "#c9f2d6") + eyes(14, 50, 5) + eyes(6, 71, 2) + p("M36 78l4 7 4-6zM64 78l-4 7-4-6z", "#fff")],
    mond: ["Mond", p("M62 14a37 37 0 1 0 22 60A40 40 0 0 1 62 14z", "#ffe08a") + line("M28 52q5 5 10 0M46 60q5 5 10 0") + line("M34 68q5 6 12 4", 3) + p("M76 26l2.500 6 6 2.500-6 2.500-2.500 6-2.500-6-6-2.500 6-2.500z", "#fff")]
  };

  function clean(o) {
    o = o && typeof o === "object" ? o : {};
    return { name: String(o.name || "").replace(/\s+/g, " ").trim().slice(0, 30), pic: o.pic === "foto" || Object.prototype.hasOwnProperty.call(FIGURES, o.pic) ? o.pic : "fuchs", tone: TONES.indexOf(o.tone) >= 0 ? o.tone : "blue" };
  }
  function get() {
    if (!me) try { me = clean(JSON.parse(localStorage.getItem(KEY))); } catch (e) { me = clean(); }
    return me;
  }
  function touched() { try { return !!localStorage.getItem(KEY); } catch (e) { return false; } }
  function set(change) {
    me = clean(Object.assign({}, get(), change));
    try { localStorage.setItem(KEY, JSON.stringify(me)); return true; } catch (e) { return false; }
  }
  function figure(id) { return '<svg viewBox="0 0 100 100" aria-hidden="true">' + FIGURES[id][1] + "</svg>"; }
  function avatar(cls) { // Foto, sonst die gewählte Figur
    var o = get(), photo = o.pic === "foto" && window.Pictures ? Pictures.get("profil") : "";
    return '<span class="avatar tone-' + o.tone + " " + (cls || "") + '">' + (photo ? '<img src="' + photo + '" alt="">' : figure(FIGURES[o.pic] ? o.pic : "fuchs")) + "</span>";
  }
  return { get: get, set: set, avatar: avatar, figure: figure, tones: TONES, reload: function () { me = null; },
    figures: Object.keys(FIGURES).map(function (k) { return [k, FIGURES[k][0]]; }),
    take: function (o) { if (o && !touched()) set(o); } }; // aus einer Sicherung, überschreibt nichts
})();
