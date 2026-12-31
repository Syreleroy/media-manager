// Automatische Kopien der Titelliste, eine je Tag, die letzten sieben. Sie liegen in der Datenbank des Browsers
// und helfen, wenn etwas versehentlich gelöscht wurde. Wird die App selbst gelöscht, sind auch sie weg.
var Kopien = (function () {
  var KEEP = 7;
  function run(mode, job) {
    return new Promise(function (ok, no) {
      try {
        var ask = indexedDB.open("media-manager-kopien", 1);
        ask.onupgradeneeded = function () { ask.result.createObjectStore("tage"); };
        ask.onerror = function () { no(ask.error); };
        ask.onsuccess = function () {
          var db = ask.result, t = db.transaction("tage", mode), out = job(t.objectStore("tage"));
          t.oncomplete = function () { db.close(); ok(out && out.result); };
          t.onerror = t.onabort = function () { db.close(); no(t.error); };
        };
      } catch (e) { no(e); }
    });
  }
  function days() { return run("readonly", function (s) { return s.getAllKeys(); }).then(function (k) { return (k || []).sort().reverse(); }); }
  function get(day) { return run("readonly", function (s) { return s.get(day); }); }
  // Der erste Stand des Tages zählt. So überschreibt ein Versehen nicht gleich die gute Kopie.
  function daily(day, text) {
    return days().then(function (all) {
      if (all.indexOf(day) >= 0) return false;
      return run("readwrite", function (s) {
        s.put(text, day);
        all.slice(KEEP - 1).forEach(function (old) { s["delete"](old); });
      }).then(function () { return true; });
    });
  }
  return { days: days, get: get, daily: daily };
})();
