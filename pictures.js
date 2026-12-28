// Eigene Bilder zu Titeln. Sie liegen verkleinert in der Datenbank des Browsers,
// weil der Speicher der Titelliste dafür zu klein ist.
var Pictures = (function () {
  var all = {}, db = null;
  var ready = new Promise(function (done) {
    try {
      var ask = indexedDB.open("media-manager", 1);
      ask.onupgradeneeded = function () { ask.result.createObjectStore("pictures"); };
      ask.onerror = function () { done(false); };
      ask.onsuccess = function () {
        db = ask.result;
        var walk = db.transaction("pictures").objectStore("pictures").openCursor();
        walk.onerror = function () { done(false); };
        walk.onsuccess = function () {
          var c = walk.result;
          if (!c) return done(true);
          if (valid(c.value)) all[c.key] = c.value;
          c["continue"]();
        };
      };
    } catch (e) { done(false); }
  });
  function valid(d) { return typeof d === "string" && d.length < 800000 && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/]+=*$/.test(d); }
  // Speichert ein Bild zu einem Titel, ohne Bild wird es gelöscht.
  function set(id, data) {
    return ready.then(function () {
      if (!db || data && !valid(data)) throw new Error("Kein Platz für Bilder");
      return new Promise(function (ok, no) {
        var t = db.transaction("pictures", "readwrite"), s = t.objectStore("pictures");
        if (data) s.put(data, id); else s["delete"](id);
        t.oncomplete = function () { if (data) all[id] = data; else delete all[id]; ok(); };
        t.onerror = t.onabort = function () { no(t.error); };
      });
    });
  }
  // Fotos sind mehrere Megabyte groß, für ein Cover reichen 500 mal 750 Punkte.
  function read(file) {
    return new Promise(function (ok, no) {
      var url = URL.createObjectURL(file), img = new Image();
      function end() { URL.revokeObjectURL(url); }
      img.onload = function () {
        try {
          var by = Math.min(1, Math.max(500 / img.naturalWidth, 750 / img.naturalHeight)), c = document.createElement("canvas");
          c.width = Math.max(1, Math.min(1500, Math.round(img.naturalWidth * by)));
          c.height = Math.max(1, Math.min(1500, Math.round(img.naturalHeight * by)));
          var g = c.getContext("2d"), w = c.width / by, h = c.height / by; // sehr breite oder hohe Bilder in der Mitte beschneiden
          g.fillStyle = "#fff"; // durchsichtige Stellen würden sonst schwarz
          g.fillRect(0, 0, c.width, c.height);
          g.drawImage(img, (img.naturalWidth - w) / 2, (img.naturalHeight - h) / 2, w, h, 0, 0, c.width, c.height);
          var data = c.toDataURL("image/jpeg", 0.82);
          end();
          if (valid(data)) ok(data); else no(new Error("Bild nicht lesbar"));
        } catch (e) { end(); no(e); }
      };
      img.onerror = function () { end(); no(new Error("Bild nicht lesbar")); };
      img.src = url;
    });
  }
  return { ready: ready, get: function (id) { return id && all[id] || ""; }, all: function () { return all; }, set: set, read: read, valid: valid };
})();
