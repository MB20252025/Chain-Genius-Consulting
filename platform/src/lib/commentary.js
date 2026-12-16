// Is a built SCIE PDF out of date with the consultant's commentary? (16 Dec 2026)
// Compares the commentary text printed in the PDF with the saved text. Older PDFs (built before the printed text was recorded)
// fall back to the save-time rule. Uploaded PDFs carry no printed commentary and are never "stale".
const norm = t => String(t || '').replace(/\r\n/g, '\n').trim();
export function commentaryStale(f) {
  if (f.source !== 'scie' || f.kind !== 'report') return false;
  if (f.built_commentary != null) return norm(f.built_commentary) !== norm(f.commentary);
  return !!(f.commentary_at && (!f.built_at || f.built_at < f.commentary_at));
}
export const sameCommentary = (a, b) => norm(a) === norm(b);
