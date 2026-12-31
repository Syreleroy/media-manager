// Alle Titel liegen nur auf diesem Gerät, im Speicher der App.
var KINDS = ["Film", "Serie", "Anime", "Manga", "Buch", "Podcast", "Spiel"];
var STATES = ["Watchlist", "In-progress", "Completed", "Dropped"];

var Store = (function () {
  var PLACES = 500; // so viele Plätze hat jede Rangliste
  var KEY = "media-manager", items = [], people = [], lists = [], log = {}, gone = {}, meta = { backup: "" };
  var listener = null, loose = false; // nur für Fassungen, die zusätzlich woanders speichern

  function text(v, max) { return typeof v === "string" ? v.slice(0, max) : typeof v === "number" ? String(v) : ""; }
  function count(v) { v = Number(v); return isFinite(v) && v > 0 ? Math.min(Math.round(v), 99999) : null; }
  function web(v) { v = text(v, 1000); return /^https?:\/\//i.test(v) ? v : ""; }
  function day(v) { v = text(v, 10); return /^\d{4}-\d\d-\d\d$/.test(v) ? v : ""; }

  // Bringt jeden Titel in dieselbe Form, auch wenn eine Sicherungsdatei verändert wurde.
  function clean(o) {
    if (!o || typeof o !== "object" || !text(o.title, 300).trim()) return null;
    var state = STATES.indexOf(o.state) >= 0 ? o.state : "Watchlist";
    return {
      id: text(o.id, 80).replace(/[^\w-]/g, "") || newId(), src: text(o.src, 80), kind: KINDS.indexOf(o.kind) >= 0 ? o.kind : "Film",
      title: text(o.title, 300).trim(), year: text(o.year, 20), cover: /^apple:/.test(o.src) && /mzstatic\.com/.test(o.cover) ? "" : web(o.cover), link: web(o.link), by: text(o.by, 300),
      genres: (Array.isArray(o.genres) ? o.genres : []).map(function (g) { return text(g, 40); }).filter(Boolean).slice(0, 12),
      minutes: count(o.minutes), text: text(o.text, 2000), where: text(o.where, 200), state: state,
      now: count(o.now) || 0, total: count(o.total), seasons: count(o.seasons), volumes: count(o.volumes), show: count(o.show), run: text(o.run, 20), rating: Math.min(count(o.rating) || 0, 10), rank: count(o.rank),
      fav: "fav" in o ? !!o.fav : !!count(o.rank), // bis 1.11 waren Herz und Rangliste dasselbe
      logo: text(o.logo, 250), about: text(o.about, 2000), lang: text(o.lang, 5), aboutLink: web(o.aboutLink), checked: Number(o.checked) || 0,
      scores: (Array.isArray(o.scores) ? o.scores : []).filter(function (s) { return s && s.by && s.value; }).slice(0, 6)
        .map(function (s) { return { by: text(s.by, 40), value: text(s.value, 40), at: text(s.at, 20) }; }),
      began: when(o.began), ended: when(o.ended), adapted: text(o.adapted, 4), reach: /^\d+\/\d+$/.test(o.reach) ? text(o.reach, 12) : "", animesAt: Number(o.animesAt) || 0,
      animes: (Array.isArray(o.animes) ? o.animes : []).filter(function (a) { return a && a.name && when(a.from); }).slice(0, 6).map(function (a) { return { name: text(a.name, 200), from: when(a.from), to: when(a.to), film: !!a.film }; }),
      cast: (Array.isArray(o.cast) ? o.cast : []).map(cleanPerson).filter(Boolean).slice(0, 16),
      note: text(o.note, 5000), done: day(o.done), added: Number(o.added) || Date.now(), changed: Number(o.changed) || Date.now()
    };
  }
  function when(v) { return /^\d{4}(-\d\d-\d\d)?$/.test(v) ? v : ""; } // ein Tag oder nur ein Jahr
  function cleanPerson(p) {
    if (!p || !/^Q\d+$/.test(p.id) || !text(p.name, 200)) return null;
    return { id: p.id, name: text(p.name, 200), role: text(p.role, 200), photo: text(p.photo, 300), added: Number(p.added) || 0 };
  }
  function cleanList(l) { // eigene Liste: Name und Kennungen der Titel
    if (!l || !text(l.name, 60).trim()) return null;
    var seen = {};
    return { id: text(l.id, 80).replace(/[^\w-]/g, "") || newId(), name: text(l.name, 60).trim(), changed: Number(l.changed) || Date.now(),
      items: (Array.isArray(l.items) ? l.items : []).filter(function (i) { return typeof i === "string" && !seen[i] && (seen[i] = 1); }).slice(0, 2000) };
  }
  function cleanLog(d) { // je Tag: wie viele Folgen, Kapitel, Seiten oder Stunden und wie viele Minuten
    var out = {};
    Object.keys(d && typeof d === "object" ? d : {}).forEach(function (k) {
      var one = {};
      if (!day(k) || !d[k] || typeof d[k] !== "object") return;
      KINDS.concat("min").forEach(function (n) { if (count(d[k][n])) one[n] = count(d[k][n]); });
      if (Object.keys(one).length) out[k] = one;
    });
    return out;
  }
  function newId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  function today() {
    var d = new Date();
    return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2);
  }

  function load() {
    var raw = null;
    try {
      raw = localStorage.getItem(KEY);
      var d = raw ? JSON.parse(raw) : {};
      items = (Array.isArray(d.items) ? d.items : []).map(clean).filter(Boolean);
      people = (Array.isArray(d.people) ? d.people : []).map(cleanPerson).filter(Boolean);
      lists = (Array.isArray(d.lists) ? d.lists : []).map(cleanList).filter(Boolean);
      log = cleanLog(d.log);
      gone = d.gone && typeof d.gone === "object" ? d.gone : {};
      meta = { backup: text(d.backup, 10) };
    } catch (e) {
      // Unlesbares nicht überschreiben, sondern beiseitelegen.
      try { if (raw) localStorage.setItem(KEY + "-unlesbar", raw); } catch (x) { /* Speicher gesperrt */ }
      items = [];
      people = [];
    }
  }
  function save(quiet) {
    if (listener && !quiet) setTimeout(listener, 0);
    try {
      localStorage.setItem(KEY, JSON.stringify({ app: "media-manager", version: 1, backup: meta.backup, gone: gone, items: items, people: people, lists: lists, log: log }));
      return true;
    } catch (e) { return loose; }
  }
  function get(id) { return items.filter(function (i) { return i.id === id; })[0]; }
  function bySrc(src) { return src ? items.filter(function (i) { return i.src === src; })[0] : null; }

  function add(o) {
    var item = clean(Object.assign({}, o, { id: newId(), added: Date.now(), changed: Date.now() }));
    if (!item) return null;
    items.push(item);
    if (save()) return item;
    items.pop();
    return null;
  }
  function addAll(list) { // viele auf einmal, gespeichert wird nur einmal
    var was = items, fresh = list.map(function (o) { return clean(Object.assign({}, o, { id: newId() })); }).filter(Boolean);
    items = items.concat(fresh);
    if (save()) return fresh.map(function (i) { return i.id; });
    items = was;
    return null;
  }
  function dropAll(ids) { // nimmt sie wieder heraus
    items = items.filter(function (i) { return ids.indexOf(i.id) < 0; });
    ids.forEach(function (id) { gone[id] = Date.now(); });
    tidyRanks();
    save();
  }
  function update(id, change) {
    var item = get(id);
    if (!item) return null;
    var before = Object.assign({}, item);
    Object.assign(item, change);
    if (change.state && change.state !== before.state) {
      if (change.state === "Completed") {
        if (!item.done) item.done = today();
        if (item.total) item.now = item.total;
      } else item.done = "";
    }
    if (change.kind && change.kind !== before.kind && item.rank) { item.rank = null; leave(before.kind, before.rank); }
    Object.assign(item, clean(item), { changed: Date.now() });
    tidyRanks();
    return save() ? item : null;
  }
  // Nachgeladene Infos zählen nicht als Änderung, sonst käme jeder geöffnete Titel nach vorn.
  function setInfo(id, info, complete) {
    var item = get(id);
    if (!item) return null;
    Object.assign(item, info, complete ? { checked: Date.now() } : {});
    Object.assign(item, clean(item));
    save(true);
    return item;
  }
  // Eine Folge weiter. Beim letzten Mal ist der Titel fertig.
  function step(id, by) {
    var item = get(id);
    if (!item) return null;
    var now = Math.max(0, item.now + by);
    if (item.total) now = Math.min(now, item.total);
    var change = { now: now };
    count_(item, now - item.now);
    // Läuft ein Titel noch, ist er nach der neuesten Folge nicht fertig.
    if (by > 0 && item.total && now === item.total && item.run !== "läuft") change.state = "Completed";
    else if (item.state === "Watchlist" && now > 0 || item.state === "Completed" && by < 0) change.state = "In-progress";
    return update(id, change);
  }
  // Für die Statistik. Große Sprünge sind Nachgetragenes und zählen nicht als heute gesehen.
  function count_(item, by) {
    var t = today(), one = log[t] || {}, each = item.kind === "Spiel" ? 60 : item.kind === "Serie" || item.kind === "Anime" || item.kind === "Podcast" ? item.minutes || 0 : 0;
    if (!by || Math.abs(by) > (item.kind === "Buch" ? 500 : 24)) return;
    by = Math.max(by, -(one[item.kind] || 0)); // Zurücknehmen geht nur für heute
    one[item.kind] = (one[item.kind] || 0) + by;
    one.min = Math.max(0, (one.min || 0) + by * each);
    log[t] = one;
    if (!Object.keys(one).some(function (k) { return one[k]; })) delete log[t];
  }
  function remove(id) {
    var item = get(id);
    items = items.filter(function (i) { return i.id !== id; });
    gone[id] = Date.now();
    if (item.rank) leave(item.kind, item.rank);
    save();
    return item;
  }
  function restore(item) { delete gone[item.id]; item.changed = Date.now(); items.push(item);
    var place = item.rank;
    item.rank = null;
    if (place) placeRank(item.id, place);
    save();
  }

  function ranked(kind) {
    return items.filter(function (i) { return i.kind === kind && i.rank; }).sort(function (a, b) { return a.rank - b.rank || a.changed - b.changed; });
  }
  // Ein Platz ist eine feste Zahl von 1 bis 500, dazwischen darf etwas frei bleiben.
  function taken(kind) { var at = {}; ranked(kind).forEach(function (i) { at[i.rank] = i; }); return at; }
  function put(item, place) { if (item.rank !== place) { item.rank = place; item.changed = Date.now(); } }
  function freeRank(kind) { for (var at = taken(kind), n = 1; n <= PLACES; n++) if (!at[n]) return n; return 0; }
  function tidyRanks() { // zwei Titel auf demselben Platz: der zweite rückt auf den nächsten freien
    KINDS.forEach(function (k) {
      var at = {};
      ranked(k).forEach(function (i) {
        var n = Math.min(i.rank, PLACES);
        while (at[n] && n < PLACES) n++;
        while (at[n] && n) n--;
        put(i, n || null);
        at[n] = i;
      });
    });
  }
  function leave(kind, place) { // wer direkt dahinter steht, rückt auf, bis zur nächsten Lücke
    for (var at = taken(kind), n = place + 1; at[n]; n++) put(at[n], n - 1);
  }
  function setRank(id, on) {
    var item = get(id), was = item.rank;
    if (on) { if (!was) put(item, freeRank(item.kind) || null); }
    else if (was) { put(item, null); leave(item.kind, was); }
    save();
  }
  function placeRank(id, place) {
    var item = get(id), was = item.rank, n = place, at;
    if (!was && !freeRank(item.kind)) return false;
    if (was === place) return true;
    if (was) { put(item, null); leave(item.kind, was); }
    at = taken(item.kind);
    while (at[n] && n <= PLACES) n++;
    if (n <= PLACES) for (; n > place; n--) put(at[n - 1], n); // Platz machen: die anderen rücken eins nach hinten
    else { for (n = place; at[n]; n--); for (; n < place; n++) put(at[n + 1], n); } // hinten ist alles voll, also nach vorn
    put(item, place);
    save();
    return true;
  }
  function moveRank(id, by) {
    var item = get(id), place = item.rank + by, other = taken(item.kind)[place];
    if (place < 1 || place > PLACES) return;
    if (other) put(other, item.rank);
    put(item, place);
    save();
  }

  // ---------- Eigene Listen ----------
  function list(id) { return lists.filter(function (l) { return l.id === id; })[0]; }
  function inList(l) { return l.items.map(get).filter(Boolean); } // gelöschte Titel bleiben gemerkt, falls „Rückgängig“ kommt
  function keepLists(next) {
    var was = lists;
    lists = next;
    if (save()) return true;
    lists = was;
    return false;
  }
  function addList(name, first) {
    var l = cleanList({ name: name, items: first ? [first] : [] });
    return l && keepLists([l].concat(lists)) ? l : null;
  }
  function changeList(id, change) {
    return keepLists(lists.map(function (l) { return l.id === id ? cleanList(Object.assign({}, l, change, { changed: Date.now() })) || l : l; }));
  }
  function toggleInList(id, item) {
    var has = list(id).items;
    return changeList(id, { items: has.indexOf(item) >= 0 ? has.filter(function (i) { return i !== item; }) : [item].concat(has) });
  }
  function removeList(id) { var l = list(id); keepLists(lists.filter(function (x) { return x !== l; })); return l; }

  function person(id) { return people.filter(function (p) { return p.id === id; })[0]; }
  function keepPerson(p, on) {
    var before = people;
    people = people.filter(function (x) { return x.id !== p.id; });
    if (on) people.unshift(cleanPerson(Object.assign({}, p, { added: Date.now() })));
    if (save()) return true;
    people = before;
    return false;
  }

  function backupText(pictures) {
    return JSON.stringify(Object.assign({ app: "media-manager", version: 1, saved: today(), items: items, people: people, lists: lists, log: log }, window.Profil ? { profile: Profil.get() } : {}, pictures ? { pictures: pictures } : {}), null, 1);
  }
  function markBackup() { meta.backup = today(); save(); }
  // Ergänzt neue Titel. Gibt es einen Titel schon, bleibt die zuletzt geänderte Fassung.
  function importText(raw) {
    var d = JSON.parse(raw);
    if (!d || d.app !== "media-manager" || !Array.isArray(d.items)) throw new Error("Falsche Datei");
    var before = JSON.stringify(items), result = { added: 0, updated: 0 }, now_ = {}, was = [lists, log];
    d.items.map(clean).filter(Boolean).forEach(function (n) {
      var old = get(n.id) || bySrc(n.src);
      now_[n.id] = old ? old.id : n.id;
      if (!old) { if (gone[n.id]) { delete gone[n.id]; n.changed = Date.now(); } items.push(n); result.added++; }
      else if (n.changed > old.changed) { Object.assign(old, n, { id: old.id }); result.updated++; }
    });
    var known = people.slice();
    (Array.isArray(d.people) ? d.people : []).map(cleanPerson).filter(Boolean).forEach(function (p) { if (!person(p.id)) people.push(p); });
    tidyRanks();
    lists = lists.slice();
    (Array.isArray(d.lists) ? d.lists : []).map(cleanList).filter(Boolean).forEach(function (l) {
      var old = list(l.id);
      l.items = l.items.map(function (i) { return now_[i] || i; });
      if (!old) lists.push(l); else if (l.changed > old.changed) lists[lists.indexOf(old)] = l;
    });
    log = Object.assign({}, log);
    d.log = cleanLog(d.log);
    Object.keys(d.log).forEach(function (t) { // derselbe Tag auf zwei Geräten: je Art zählt die größere Zahl
      var a = log[t] || {}, b = d.log[t], one = {};
      KINDS.concat("min").forEach(function (k) { if (a[k] || b[k]) one[k] = Math.max(a[k] || 0, b[k] || 0); });
      log[t] = one;
    });
    if (!save()) { items = JSON.parse(before); people = known; lists = was[0]; log = was[1]; throw new Error("Speicher voll"); }
    if (window.Profil) Profil.take(d.profile);
    return result;
  }

  // Abgleich mit einem zweiten Speicher: Je Titel gilt die jüngste Änderung, auch beim Löschen.
  // Gibt zurück, was dort fehlt oder veraltet ist, und ob sich hier etwas geändert hat.
  function sync(remote) {
    var there = {}, push = [], news = false;
    remote.forEach(function (r) {
      var mine = get(r.id), at = Number(r.changed) || 0;
      there[r.id] = at;
      if (at <= (mine ? mine.changed : gone[r.id] || 0)) return;
      if (r.deleted) {
        gone[r.id] = at;
        if (mine) { items = items.filter(function (i) { return i !== mine; }); news = true; }
        return;
      }
      var n = clean(r);
      if (!n) return;
      n.changed = at;
      delete gone[n.id];
      if (mine) items[items.indexOf(mine)] = n; else items.push(n);
      news = true;
    });
    if (remote.length) save(true);
    items.forEach(function (i) { if (!(there[i.id] >= i.changed)) push.push(Object.assign({}, i)); });
    Object.keys(gone).forEach(function (id) { if (there[id] < gone[id]) push.push({ id: id, deleted: true, changed: gone[id] }); });
    return { push: push, news: news };
  }

  load();
  return { PLACES: PLACES, all: function () { return items; }, get: get, bySrc: bySrc, add: add, addAll: addAll, dropAll: dropAll, update: update, setInfo: setInfo, step: step, remove: remove, restore: restore,
    ranked: ranked, freeRank: freeRank, setRank: setRank, moveRank: moveRank, placeRank: placeRank, backupText: backupText, importText: importText, markBackup: markBackup,
    lastBackup: function () { return meta.backup; }, today: today, reload: load, sync: sync,
    people: function () { return people; }, person: person, keepPerson: keepPerson,
    lists: function () { return lists; }, list: list, inList: inList, addList: addList, changeList: changeList, toggleInList: toggleInList, removeList: removeList,
    restoreList: function (l) { return keepLists([l].concat(lists)); }, log: function () { return log; },
    onSave: function (f) { listener = f; loose = true; } };
})();
