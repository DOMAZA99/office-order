// Tells the web page who can receive requests (names only, never email addresses).
var lib = require("./_lib");

module.exports = function (req, res) {
  res.setHeader("Cache-Control", "no-store");
  var recipients = lib.parseRecipients(process.env.RECIPIENTS);
  var configured = !!(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS && recipients.length);
  res.status(200).json({
    configured: configured,
    needsCode: !!process.env.ACCESS_CODE,
    recipients: recipients.map(function (r) { return { id: r.id, name: r.name }; })
  });
};
