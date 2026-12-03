// Shared helpers for the API routes. Files starting with "_" are not exposed as routes by Vercel.

function clean(s, max) {
  return String(s == null ? "" : s).replace(/[\r\n\t]+/g, " ").trim().slice(0, max);
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}

var EMAIL_RE = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;

// RECIPIENTS="สมชาย <somchai@example.com>; สมหญิง <somying@example.com>"
function parseRecipients(raw) {
  var out = [];
  String(raw || "").split(/[;\n]+/).forEach(function (part) {
    part = part.trim();
    if (!part) return;
    var m = part.match(/^(.*?)\s*<([^>]+)>$/);
    var name = m ? m[1].trim() : "";
    var email = (m ? m[2] : part).trim();
    if (!EMAIL_RE.test(email)) return;
    out.push({ id: String(out.length + 1), name: clean(name || email, 80), email: email });
  });
  return out;
}

function thDate(s) {
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || "");
  if (!m) return "";
  return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], 12)).toLocaleDateString("th-TH", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

function newNo(randomInt) {
  var d = new Date(Date.now() + 7 * 3600 * 1000); // Bangkok time
  var p = function (n) { return String(n).padStart(2, "0"); };
  return "PR-" + (d.getUTCFullYear() + 543) + p(d.getUTCMonth() + 1) + p(d.getUTCDate()) + "-" + randomInt(1000, 10000);
}

module.exports = { clean: clean, esc: esc, EMAIL_RE: EMAIL_RE, parseRecipients: parseRecipients, thDate: thDate, newNo: newNo };
