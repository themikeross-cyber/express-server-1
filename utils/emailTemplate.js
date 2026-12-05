const ICON_URL = "https://www.cadencemobile.app/icon-192.png";

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function emailTemplate({ heading, message, buttonLabel, link }) {
  const safeHeading = escapeHtml(heading);
  const safeMessage = escapeHtml(message);
  const safeButton = escapeHtml(buttonLabel);
  const safeLink = escapeHtml(link);

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${safeHeading}</title>
</head>
<body style="margin:0;padding:0;background-color:#F6F1E7;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#F6F1E7;">
    <tr>
      <td align="center" style="padding:32px 16px;">
        <table role="presentation" width="560" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:560px;">
          <tr>
            <td align="center" style="background-color:#FFFDF8;border-radius:12px;padding:32px 28px 28px 28px;">
              <img src="${ICON_URL}" width="56" height="56" alt="Cadence" style="display:block;width:56px;height:56px;border:0;margin:0 auto 20px auto;">
              <p style="margin:0 0 12px 0;font-family:Arial, Helvetica, sans-serif;font-size:24px;line-height:32px;font-weight:bold;color:#1C1A1B;">${safeHeading}</p>
              <p style="margin:0 0 24px 0;font-family:Arial, Helvetica, sans-serif;font-size:16px;line-height:24px;color:#1C1A1B;">${safeMessage}</p>
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 auto 24px auto;">
                <tr>
                  <td align="center" bgcolor="#FCBA28" style="border-radius:8px;background-color:#FCBA28;">
                    <a href="${safeLink}" style="display:inline-block;padding:12px 24px;font-family:Arial, Helvetica, sans-serif;font-size:16px;line-height:20px;font-weight:bold;color:#1C1A1B;text-decoration:none;border-radius:8px;background-color:#FCBA28;">${safeButton}</a>
                  </td>
                </tr>
              </table>
              <p style="margin:0 0 8px 0;font-family:Arial, Helvetica, sans-serif;font-size:13px;line-height:18px;color:#7A7268;">If the button doesn't work, paste this link into your browser:</p>
              <p style="margin:0;font-family:Arial, Helvetica, sans-serif;font-size:13px;line-height:18px;color:#7A7268;word-break:break-all;"><a href="${safeLink}" style="color:#7A7268;text-decoration:underline;">${safeLink}</a></p>
            </td>
          </tr>
          <tr>
            <td align="center" style="padding:16px 12px 0 12px;">
              <p style="margin:0 0 4px 0;font-family:Arial, Helvetica, sans-serif;font-size:12px;line-height:18px;color:#7A7268;">Cadence · cadencemobile.app</p>
              <p style="margin:0;font-family:Arial, Helvetica, sans-serif;font-size:12px;line-height:18px;color:#7A7268;">If you didn't request this, you can ignore this email.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const text = [
    heading,
    "",
    message,
    "",
    `${buttonLabel}: ${link}`,
    "",
    "If the button doesn't work, paste this link into your browser:",
    link,
    "",
    "Cadence · cadencemobile.app",
    "If you didn't request this, you can ignore this email.",
  ].join("\n");

  return { html, text };
}
