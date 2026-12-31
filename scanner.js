// Liest den Strichcode auf der Rückseite eines Buches. Kamerabilder bleiben auf dem Gerät, nur die Nummer geht in die Suche.
var Scanner = (function () {
  var box, video, stream, timer, done, opener, step = 0, last = "", lib = null;

  // 978 oder 979 am Anfang ist eine ISBN, alles andere etwa eine Packung oder eine Zeitschrift.
  function sum13(s) { var n = 0; for (var i = 0; i < 12; i++) n += Number(s.charAt(i)) * (i % 2 ? 3 : 1); return String((10 - n % 10) % 10); }
  function isbn(text) { // auch getippt, mit Strichen und in der alten Form mit zehn Stellen
    var s = String(text || "").replace(/^\s*isbn(-1[03])?:?/i, "").replace(/[\s\u2010-\u2013-]/g, "").toUpperCase(), n = 0;
    if (/^97[89]\d{10}$/.test(s)) return sum13(s) === s.charAt(12) ? s : "";
    if (!/^\d{9}[\dX]$/.test(s)) return "";
    for (var i = 0; i < 10; i++) n += (10 - i) * (s.charAt(i) === "X" ? 10 : Number(s.charAt(i)));
    return n % 11 ? "" : "978" + s.slice(0, 9) + sum13("978" + s.slice(0, 9));
  }
  function load() {
    return lib || (lib = new Promise(function (yes, no) {
      if (window.Strichcode) return yes();
      var s = document.createElement("script");
      s.src = "strichcode.js";
      s.onload = function () { yes(); };
      s.onerror = function () { lib = null; no(new Error("nicht geladen")); };
      document.body.appendChild(s);
    }));
  }

  // Ein Ausschnitt in Grau, auf Wunsch gedreht (Winkel in Grad): Bücher liegen selten ganz gerade, und seit iOS 26 liefert die Kamera in Apps vom Home-Bildschirm teils gedrehte Bilder.
  function read(from, w, h, max, angle) {
    var k = Math.min(1, max / Math.max(w, h)), c = document.createElement("canvas"), turn = Math.abs(angle) > 45, g, d, grey, a, b, W;
    w = Math.round(w * k); h = Math.round(h * k);
    c.width = turn ? h : w; c.height = turn ? w : h;
    g = c.getContext("2d", { willReadFrequently: true });
    if (angle) { g.translate(c.width / 2, c.height / 2); g.rotate(angle * Math.PI / 180); g.translate(-w / 2, -h / 2); }
    g.drawImage(from, 0, 0, w, h);
    d = g.getImageData(0, 0, c.width, c.height).data;
    grey = new Uint8ClampedArray(c.width * c.height);
    for (a = 0, b = 0; a < grey.length; a++, b += 4) grey[a] = (d[b] * 77 + d[b + 1] * 151 + d[b + 2] * 28) >> 8;
    // Je drei Zeilen mitteln, das glättet das Rauschen bei wenig Licht.
    for (W = c.width, a = W; a < grey.length - W; a++) grey[a - W] = (grey[a - W] + grey[a] + grey[a + W]) / 3;
    return Strichcode.lesen(grey, c.width, c.height);
  }
  var ANGLES = [0, 90, 12, 78, -12, 102];
  function say(text) { var p = box && box.querySelector(".tip"); if (p && p.textContent !== text) p.textContent = text; }
  function found(code) {
    var right = isbn(code), end = done;
    if (!right) { say(T("Das ist keine ISBN. Bücher haben eine Nummer, die mit 978 oder 979 beginnt.")); return false; }
    var mine = box;
    clearTimeout(timer);
    box.classList.add("caught"); // der Rahmen rastet kurz ein, dann geht es weiter
    say(T("ISBN {0} erkannt, das Buch wird gesucht.", right));
    setTimeout(function () { if (box === mine) { close(); end(right); } }, 280);
    return true;
  }
  function watch() {
    if (!box || !stream) return;
    var code = "";
    if (video.videoWidth && !document.hidden) {
      try { code = read(video, video.videoWidth, video.videoHeight, 960, ANGLES[step % ANGLES.length]); } catch (e) { /* Bild noch nicht bereit */ }
      if (!code) step++;
    }
    // Erst zweimal dasselbe gilt, ein einzelnes Bild kann sich verlesen.
    if (code && code === last && found(code)) return;
    if (code) last = code;
    timer = setTimeout(watch, 90);
  }
  function noCamera() {
    box.classList.add("blind");
    say(T("Die Kamera ist nicht verfügbar oder nicht erlaubt. Mach stattdessen ein Foto vom Strichcode."));
  }
  function start() {
    var mine = box;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return noCamera();
    navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } } }).then(function (s) {
      if (box !== mine) return stop(s); // schon wieder geschlossen
      stream = s;
      video.srcObject = s;
      var p = video.play();
      if (p && p.catch) p.catch(function () { /* startet mit dem nächsten Tippen */ });
      say(T("Halte den Strichcode auf der Rückseite des Buches ins Bild."));
      load().then(function () { if (box === mine) watch(); }, function () { say(T("Das ging nicht. Prüfe die Internetverbindung und versuch es noch einmal.")); });
    }, function () { if (box === mine) noCamera(); });
  }
  function photo(file) {
    var img = new Image(), url = URL.createObjectURL(file), mine = box;
    say(T("Das Foto wird gelesen…"));
    img.onload = function () {
      load().then(function () {
        if (box !== mine) return;
        var code = "";
        [1600, 1000, 600].some(function (max) { return ANGLES.some(function (angle) { return (code = read(img, img.naturalWidth, img.naturalHeight, max, angle)); }); });
        if (!code) say(T("Auf dem Foto ist kein Strichcode zu erkennen. Geh näher heran und halte das Gerät ruhig."));
        else found(code);
      }).catch(function () { if (box === mine) say(T("Das ging nicht. Prüfe die Internetverbindung und versuch es noch einmal.")); }).then(function () { URL.revokeObjectURL(url); });
    };
    img.onerror = function () { URL.revokeObjectURL(url); say(T("Dieses Bild lässt sich nicht öffnen.")); };
    img.src = url;
  }

  function stop(s) { s.getTracks().forEach(function (t) { t.stop(); }); }
  function close() {
    if (!box) return;
    clearTimeout(timer);
    if (stream) stop(stream);
    stream = null;
    video.srcObject = null;
    document.removeEventListener("keydown", keys);
    document.documentElement.classList.remove("storying");
    box.parentNode.removeChild(box);
    box = null;
    if (opener && document.body.contains(opener)) opener.focus({ preventScroll: true });
  }
  function keys(e) {
    if (e.key === "Escape" || e.keyCode === 27) return close();
    if (e.keyCode !== 9) return;
    var all = box.querySelectorAll("button, input"), now = document.activeElement;
    if (e.shiftKey && (now === all[0] || !box.contains(now))) { e.preventDefault(); all[all.length - 1].focus(); }
    else if (!e.shiftKey && (now === all[all.length - 1] || !box.contains(now))) { e.preventDefault(); all[0].focus(); }
  }
  // icon: Symbole der App, then: bekommt die ISBN, typed: wer lieber tippt
  function open(icon, then, typed) {
    if (box) return;
    opener = document.activeElement; done = then; last = ""; step = 0;
    box = document.createElement("div");
    box.className = "scanner";
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-modal", "true");
    box.setAttribute("aria-label", T("ISBN scannen"));
    box.innerHTML = '<div class="over"><h2>' + T("ISBN scannen") + '</h2><button type="button" class="x" aria-label="' + T("Schließen") + '">' + icon("close") + '</button></div>'
      + '<div class="view"><video playsinline muted autoplay aria-hidden="true"></video><i aria-hidden="true"><u></u></i></div>'
      + '<div class="under"><p class="tip" role="status">' + T("Die Kamera startet…") + '</p><div><label class="shoot">' + icon("camera") + T("Foto machen") + '<input type="file" accept="image/*" capture="environment"></label><button type="button" class="typed">' + T("Nummer eintippen") + '</button></div><p class="local">' + T("Das Kamerabild bleibt auf deinem Gerät.") + "</p></div>";
    video = box.querySelector("video");
    video.muted = true;
    box.querySelector(".x").onclick = close;
    box.querySelector(".typed").onclick = function () { close(); typed(); };
    box.querySelector("input").onchange = function () { if (this.files[0]) photo(this.files[0]); this.value = ""; };
    box.querySelector(".view").onclick = function () { if (video.paused && stream) video.play(); };
    document.body.appendChild(box);
    document.documentElement.classList.add("storying");
    document.addEventListener("keydown", keys);
    box.querySelector(".x").focus({ preventScroll: true });
    start();
  }
  // Im Hintergrund die Kamera freigeben und beim Zurückkommen neu starten.
  document.addEventListener("visibilitychange", function () {
    if (!box) return;
    if (document.hidden) { clearTimeout(timer); if (stream) stop(stream); stream = null; }
    else if (!stream && !box.classList.contains("blind")) start();
  });
  return { open: open, close: close, isbn: isbn };
})();
