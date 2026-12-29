// Übersetzt englische Texte auf dem Gerät selbst. Der Text verlässt das Gerät nicht.
// Beim ersten Mal lädt die App dafür einmal rund 30 MB aus dem Ordner uebersetzer. Zu alte Geräte bekommen weiter den Link.
var Translate = (function () {
  var SIZE = {"de": 30894996, "fr": 30926766, "es": 30547648, "it": 31684129, "tr": 20275339}, MARK = "media-manager-translate", worker, jobs = {}, next = 0, done = {}, onPart = null, watch;
  var able = SIZE[LANG] && window.Worker && window.WebAssembly && window.DecompressionStream && window.caches;
  function installed() { try { return localStorage.getItem(MARK) === LANG; } catch (e) { return false; } }
  function mark(on) { try { if (on) localStorage.setItem(MARK, LANG); else localStorage.removeItem(MARK); } catch (e) { /* dann eben jedes Mal fragen */ } }
  function stop(error) {
    var open = jobs;
    clearTimeout(watch);
    if (worker) worker.terminate();
    worker = null;
    jobs = {};
    Object.keys(open).forEach(function (k) { open[k].no(new Error(error)); });
  }
  function alive() { // Antwortet der Arbeiter lange gar nicht, hat das Gerät ihn beendet
    clearTimeout(watch);
    if (Object.keys(jobs).length) watch = setTimeout(function () { stop("Zeit abgelaufen"); }, 60000);
  }
  function open() {
    worker = new Worker("uebersetzer/arbeiter.js");
    worker.onerror = function (e) { stop(e.message || "Fehler"); };
    worker.onmessage = function (e) {
      var d = e.data, job = jobs[d.id];
      if (d.part !== undefined) { if (onPart) onPart(d.part); }
      else if (job) {
        delete jobs[d.id];
        if (d.error) job.no(new Error(d.error)); else { mark(true); done[job.text] = d.text; job.ok(d.text); }
      }
      alive();
    };
  }
  // Der Name des Titels bleibt, wie er ist, sonst wird aus "Severance" eine "Abfindung".
  function run(text, name) {
    if (done[text]) return Promise.resolve(done[text]);
    var parts = name && name.length > 3 ? text.split(name) : [text];
    if (parts.length < 2) return ask(text);
    return ask(parts.join("Qx7")).then(function (t) {
      var out = t.split("Qx7");
      return out.length === parts.length ? done[text] = out.join(name) : ask(text);
    });
  }
  function ask(text) {
    return new Promise(function (ok, no) {
      var id = ++next;
      if (!worker) open();
      jobs[id] = { ok: ok, no: no, text: text };
      worker.postMessage({ id: id, text: text, lang: LANG, sum: SIZE[LANG] });
      alive();
    });
  }
  function remove() { stop("entfernt"); mark(false); done = {}; return caches.delete("uebersetzer-1"); }
  return { able: !!able, size: Math.round((SIZE[LANG] || 0) / 1e6), installed: installed, run: run, remove: remove, known: function (t) { return done[t]; }, onPart: function (f) { onPart = f; } };
})();
