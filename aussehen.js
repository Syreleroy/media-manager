// Aussehen, Schrift und Kontrast schon vor dem ersten Bild festlegen, sonst springt oder blitzt es beim Öffnen.
function setLook() {
  var root = document.documentElement, want = { look: "", text: "", contrast: "" };
  function has(q) { return !!window.matchMedia && matchMedia(q).matches; }
  try { Object.keys(want).forEach(function (k) { want[k] = localStorage.getItem("media-manager-" + k) || ""; }); } catch (e) { /* Speicher gesperrt */ }
  var look = want.look || (has("(prefers-color-scheme: dark)") ? "dark" : "light"), size = Number(want.text) || deviceText();
  root.setAttribute("data-look", look);
  if (want.contrast === "more" || has("(prefers-contrast: more)")) root.setAttribute("data-contrast", "more"); else root.removeAttribute("data-contrast");
  root.style.fontSize = 16 * size + "px";
  if (size >= 1.15) root.setAttribute("data-text", size >= 1.4 ? "huge" : "big"); else root.removeAttribute("data-text");
  document.querySelector("meta[name=theme-color]").content = look === "dark" ? "#131517" : "#ffffff";
  return want;
}
// iPhone und iPad verraten die eingestellte Textgröße nur über ihre eigene Schrift. Normal sind 17 Punkt.
function deviceText() {
  if (!/iPad|iPhone|iPod/.test(navigator.userAgent) && !(navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) return 1;
  var probe = document.createElement("span");
  probe.style.cssText = "font:-apple-system-body;position:absolute;visibility:hidden";
  document.documentElement.appendChild(probe);
  var size = parseFloat(getComputedStyle(probe).fontSize) / 17 || 1;
  document.documentElement.removeChild(probe);
  return Math.max(1, Math.min(size, 2));
}
setLook();
["(prefers-color-scheme: dark)", "(prefers-contrast: more)"].forEach(function (q) {
  if (window.matchMedia && matchMedia(q).addListener) matchMedia(q).addListener(setLook);
});
document.addEventListener("visibilitychange", function () { if (!document.hidden) setLook(); });
