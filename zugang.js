// Privatmodus. Zum Veröffentlichen hier true durch false ersetzen, danach version.js und sw.js wie immer erhöhen.
var PRIVAT = true;

// Solange der Privatmodus an ist, startet die App nur, wenn auf dem Gerät schon Titel liegen oder der Zugangscode stimmt.
// Das hält Fremde fern, ist aber kein Tresor: Der Code der App bleibt öffentlich. Persönliche Daten stehen nirgends im Netz.
var Zugang = (function () {
  var KEY = "media-manager-zugang", SALT = "8342ba898b2f6ce9c83a41abf1f80cf7", HASH = "4ea7aed3d4122005175a77b7bcea91ea9a2b6af92822afc8aab60e931db6bde9";
  function open() {
    if (!PRIVAT || window.PRIVATE) return true;
    try {
      if (localStorage.getItem(KEY) !== "1" && !Store.all().length) return false;
      localStorage.setItem(KEY, "1"); // bleibt offen, auch wenn später alle Titel gelöscht sind
      return true;
    } catch (e) { return false; }
  }
  function bytes(hex) { return new Uint8Array(hex.match(/../g).map(function (x) { return parseInt(x, 16); })); }
  function check(code) {
    return crypto.subtle.importKey("raw", new TextEncoder().encode(code.trim().toLowerCase()), "PBKDF2", false, ["deriveBits"]).then(function (key) {
      return crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: bytes(SALT), iterations: 300000 }, key, 256);
    }).then(function (bits) { return [].map.call(new Uint8Array(bits), function (b) { return ("0" + b.toString(16)).slice(-2); }).join("") === HASH; });
  }
  function ask() {
    var main = document.getElementById("main"), form, wrong;
    document.documentElement.classList.add("locked");
    document.title = "Media Manager";
    main.innerHTML = '<div class="gate"><img src="icon-192.png" alt="" width="84" height="84"><h1>Media Manager</h1><p>' + T("Diese App ist gerade in einer privaten Testphase und nicht öffentlich.") + '</p><form><label>' + T("Zugangscode")
      + '<input name="code" type="password" required autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" aria-describedby="gate-wrong"></label><p id="gate-wrong" role="alert"></p><button class="primary">' + T("Öffnen") + "</button></form></div>";
    form = main.querySelector("form");
    wrong = document.getElementById("gate-wrong");
    form.addEventListener("submit", function (e) {
      var b = form.querySelector("button");
      e.preventDefault();
      b.disabled = true;
      wrong.textContent = "";
      check(form.elements.code.value).then(function (ok) {
        if (!ok) throw new Error("falsch");
        localStorage.setItem(KEY, "1");
        location.reload();
      }).catch(function () { b.disabled = false; wrong.textContent = T("Dieser Code stimmt nicht."); form.elements.code.focus(); });
    });
  }
  return { open: open, ask: ask };
})();
