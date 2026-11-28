/* Stage 3C Phase 2 (owner approval 28 Nov 2026): reads an uploaded workbook in a background thread (Web Worker), so the page stays
 * responsive and the reading can be cancelled. It runs the SAME spreadsheet library and the reader options sent by the page
 * (js/excel-import.js), so the workbook is identical to the one read on the page; the analysis itself stays on the page, unchanged.
 * Messages in: {buf: ArrayBuffer (transferred), opts, lib: URL of the spreadsheet library}. Out: {stage:'loading'|'reading'},
 * then {stage:'done', wb} or {stage:'error', message}. The page falls back to reading on the page if this worker cannot start. */
self.onmessage = function (e) {
  var d = e.data || {};
  try {
    if (typeof self.XLSX === 'undefined') { self.postMessage({ stage: 'loading' }); importScripts(d.lib); }
    self.postMessage({ stage: 'reading' });
    var wb = self.XLSX.read(d.buf, d.opts);
    self.postMessage({ stage: 'done', wb: wb });
  } catch (err) {
    self.postMessage({ stage: 'error', message: String((err && err.message) || err) });
  }
};
