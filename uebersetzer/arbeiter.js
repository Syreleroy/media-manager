// Übersetzt englische Texte auf dem Gerät, in einem eigenen Arbeiter, damit die App bedienbar bleibt.
// Rechenwerk: bergamot-translator 0.4.9, Sprachdateien: Mozilla Firefox Translations. Beides Mozilla Public License 2.0.
var Module = {}, ready, SPEICHER = "uebersetzer-1";
var GEMM = { int8_prepare_a: "int8PrepareAFallback", int8_prepare_b: "int8PrepareBFallback", int8_prepare_b_from_transposed: "int8PrepareBFromTransposedFallback",
  int8_prepare_b_from_quantized_transposed: "int8PrepareBFromQuantizedTransposedFallback", int8_prepare_bias: "int8PrepareBiasFallback",
  int8_multiply_and_add_bias: "int8MultiplyAndAddBiasFallback", int8_select_columns_of_b: "int8SelectColumnsOfBFallback" };
var CONFIG = "beam-size: 1\nnormalize: 1.0\nword-penalty: 0\ncpu-threads: 0\ngemm-precision: int8shiftAlphaAll\nskip-cost: true\nalignment: soft\nquiet: true\nquiet-translation: true\nmax-length-break: 128\nmini-batch-words: 1024\nworkspace: 128\nmax-length-factor: 2.0\n";

// Lädt eine Datei einmal aus dem Netz, danach aus dem Speicher des Geräts.
async function load(name, onBytes) {
  var store = null, hit = null;
  try { store = await caches.open(SPEICHER); hit = await store.match(name); } catch (e) { /* ohne Speicher eben jedes Mal */ }
  if (hit) { var kept = await hit.arrayBuffer(); onBytes(kept.byteLength); return kept; }
  var r = await fetch(name, { cache: "no-store" });
  if (!r.ok) throw new Error("Antwort " + r.status);
  var reader = r.body.getReader(), parts = [];
  for (;;) {
    var step = await reader.read();
    if (step.done) break;
    parts.push(step.value);
    onBytes(step.value.length);
  }
  var all = new Blob(parts);
  if (store) try { await store.put(name, new Response(all)); } catch (e) { /* Speicher voll */ }
  return all.arrayBuffer();
}
async function unpack(buffer) {
  var b = new Uint8Array(buffer, 0, 2);
  if (b[0] !== 0x1f || b[1] !== 0x8b) return buffer; // schon ausgepackt
  return new Response(new Blob([buffer]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
}
function start(wasm) {
  return new Promise(function (ok, no) {
    Module.instantiateWasm = function (info, accept) {
      var gemm = {};
      Object.keys(GEMM).forEach(function (k) { gemm[k] = function () { return Module.asm[GEMM[k]].apply(null, arguments); }; });
      WebAssembly.instantiate(wasm, Object.assign({}, info, { wasm_gemm: gemm })).then(function (r) { accept(r.instance); }).catch(no);
      return {};
    };
    Module.onRuntimeInitialized = ok;
    Module.onAbort = function () { no(new Error("abgebrochen")); };
    self.Module = Module;
    importScripts("bergamot.js");
  });
}
function memory(buffer, align) {
  var bytes = new Int8Array(buffer), m = new Module.AlignedMemory(bytes.byteLength, align);
  m.getByteArrayView().set(bytes);
  return m;
}
async function prepare(lang, sum) {
  var got = 0;
  function count(n) { got += n; postMessage({ part: Math.min(got / sum, 1) }); }
  var f = await Promise.all(["bergamot.wasm", lang + "/modell.bin", lang + "/liste.bin", lang + "/woerter.bin"].map(function (n) { return load(n, count); }));
  await start(f[0]);
  var list = new Module.AlignedMemoryList();
  list.push_back(memory(await unpack(f[3]), 64));
  var model = new Module.TranslationModel(CONFIG, memory(await unpack(f[1]), 256), memory(await unpack(f[2]), 64), list, null);
  return { model: model, service: new Module.BlockingService({ cacheSize: 0 }) };
}
onmessage = async function (e) {
  try {
    if (!ready) ready = prepare(e.data.lang, e.data.sum);
    var t = await ready, input = new Module.VectorString(), options = new Module.VectorResponseOptions();
    input.push_back(e.data.text);
    options.push_back({ alignment: false, html: false, qualityScores: false });
    var out = t.service.translate(t.model, input, options), text = out.get(0).getTranslatedText();
    input.delete(); options.delete(); out.delete();
    postMessage({ id: e.data.id, text: text });
  } catch (x) { ready = null; postMessage({ id: e.data.id, error: String(x && x.message || x) }); }
};
