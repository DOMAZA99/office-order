// Sends the purchase request email through your own SMTP account.
// The recipient is chosen from the RECIPIENTS list on the server, so this can't be used to mail arbitrary addresses.
var nodemailer = require("nodemailer");
var crypto = require("crypto");
var lib = require("./_lib");

var hits = new Map();
function limited(ip) {
  var now = Date.now(), win = 10 * 60 * 1000;
  var list = (hits.get(ip) || []).filter(function (t) { return now - t < win; });
  list.push(now);
  hits.set(ip, list);
  return list.length > 10;
}
function same(a, b) {
  var x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}
function fail(res, code, msg) { return res.status(code).json({ ok: false, error: msg }); }

module.exports = async function (req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return fail(res, 405, "ใช้ได้เฉพาะ POST"); }

  var env = process.env;
  var recipients = lib.parseRecipients(env.RECIPIENTS);
  if (!env.SMTP_HOST || !env.SMTP_USER || !env.SMTP_PASS || !recipients.length) return fail(res, 503, "ระบบส่งอีเมลยังไม่ได้ตั้งค่า");

  var ip = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "unknown";
  if (limited(ip)) return fail(res, 429, "ส่งบ่อยเกินไป รอสักครู่แล้วลองใหม่");

  var b = req.body;
  if (typeof b === "string") { try { b = JSON.parse(b); } catch (e) { b = null; } }
  if (!b || typeof b !== "object") return fail(res, 400, "ข้อมูลไม่ถูกต้อง");

  if (env.ACCESS_CODE && !same(b.code || "", env.ACCESS_CODE)) return fail(res, 401, "รหัสใช้งานไม่ถูกต้อง");

  var rcpt = recipients.filter(function (r) { return r.id === String(b.recipientId); })[0];
  if (!rcpt) return fail(res, 400, "เลือกผู้รับผิดชอบ");

  var requester = lib.clean(b.requester, 80);
  var dept = lib.clean(b.dept, 80);
  var note = String(b.note == null ? "" : b.note).replace(/\r/g, "").trim().slice(0, 1000);
  var date = /^\d{4}-\d{2}-\d{2}$/.test(b.date || "") ? b.date : "";
  var replyTo = lib.EMAIL_RE.test(String(b.replyTo || "").trim()) ? String(b.replyTo).trim() : "";
  if (!requester) return fail(res, 400, "กรอกชื่อผู้ขอซื้อ");

  if (!Array.isArray(b.lines) || !b.lines.length || b.lines.length > 100) return fail(res, 400, "รายการสินค้าไม่ถูกต้อง");
  var lines = [];
  for (var i = 0; i < b.lines.length; i++) {
    var l = b.lines[i] || {};
    var qty = Math.floor(Number(l.qty));
    var name = lib.clean(l.name, 120);
    if (!name || !(qty >= 1 && qty <= 99999)) return fail(res, 400, "รายการสินค้าไม่ถูกต้อง");
    lines.push({ name: name, spec: lib.clean(l.spec, 120), unit: lib.clean(l.unit, 20), qty: qty });
  }

  var no = lib.newNo(crypto.randomInt);
  var subject = "ขอสั่งซื้ออุปกรณ์สำนักงาน " + lines.length + " รายการ" + (dept ? " - " + dept : "") + " (" + no + ")";

  var text = ["เรียน " + rcpt.name, "", "ขอสั่งซื้ออุปกรณ์สำนักงานตามรายการดังนี้ (เลขที่ " + no + ")", ""];
  lines.forEach(function (l, n) { text.push((n + 1) + ". " + l.name + (l.spec ? " (" + l.spec + ")" : "") + " จำนวน " + l.qty + " " + l.unit); });
  text.push("", "รวม " + lines.length + " รายการ");
  if (date) text.push("ต้องการรับของภายในวันที่ " + lib.thDate(date));
  if (note) text.push("หมายเหตุ: " + note);
  text.push("", "ขอบคุณ", requester + (dept ? " แผนก" + dept : ""));

  var rows = lines.map(function (l, n) {
    return '<tr><td style="padding:6px 8px;border-bottom:1px solid #ddd">' + (n + 1) + '</td><td style="padding:6px 8px;border-bottom:1px solid #ddd">' + lib.esc(l.name) +
      (l.spec ? '<br><span style="color:#667;font-size:12px">' + lib.esc(l.spec) + "</span>" : "") +
      '</td><td style="padding:6px 8px;border-bottom:1px solid #ddd;text-align:right;white-space:nowrap">' + l.qty + " " + lib.esc(l.unit) + "</td></tr>";
  }).join("");
  var html = '<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#14202e;max-width:600px">' +
    "<p>เรียน " + lib.esc(rcpt.name) + "</p><p>ขอสั่งซื้ออุปกรณ์สำนักงานตามรายการดังนี้ (เลขที่ <strong>" + lib.esc(no) + "</strong>)</p>" +
    '<table style="border-collapse:collapse;width:100%"><thead><tr><th style="text-align:left;padding:6px 8px;border-bottom:2px solid #999">#</th><th style="text-align:left;padding:6px 8px;border-bottom:2px solid #999">รายการ</th><th style="text-align:right;padding:6px 8px;border-bottom:2px solid #999">จำนวน</th></tr></thead><tbody>' + rows + "</tbody></table>" +
    "<p>รวม " + lines.length + " รายการ</p>" +
    (date ? "<p>ต้องการรับของภายในวันที่ " + lib.esc(lib.thDate(date)) + "</p>" : "") +
    (note ? "<p>หมายเหตุ: " + lib.esc(note).replace(/\n/g, "<br>") + "</p>" : "") +
    "<p>ขอบคุณ<br>" + lib.esc(requester) + (dept ? " แผนก" + lib.esc(dept) : "") + "</p></div>";

  try {
    var port = Number(env.SMTP_PORT) || 465;
    var transport = nodemailer.createTransport({ host: env.SMTP_HOST, port: port, secure: port === 465, auth: { user: env.SMTP_USER, pass: env.SMTP_PASS } });
    var msg = { from: env.MAIL_FROM || env.SMTP_USER, to: rcpt.email, subject: subject, text: text.join("\n"), html: html };
    if (replyTo) msg.replyTo = replyTo;
    await transport.sendMail(msg);
    return res.status(200).json({ ok: true, no: no, to: rcpt.name });
  } catch (err) {
    console.error("send failed:", err && err.message);
    return fail(res, 502, "ส่งอีเมลไม่สำเร็จ ลองใหม่อีกครั้ง หรือแจ้งผู้ดูแลระบบ");
  }
};
