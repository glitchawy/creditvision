
function esc(str: string): string {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export interface LeadEmailProps {
  recipientName?: string;
  subject: string;
  body: string;
  companyName: string;
  senderName: string;
}

export function renderLeadEmail(props: LeadEmailProps): string {
  const { recipientName, body, companyName, senderName, subject } = props;
  const greeting = recipientName ? `Hi ${esc(recipientName)},` : "Hi there,";
  const bodyLines = body
    .split("\n")
    .map(l => l.trim())
    .filter(Boolean);

  return `<!DOCTYPE html>
<html lang="en" dir="ltr">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta http-equiv="X-UA-Compatible" content="IE=edge" />
  <title>${esc(subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f0f2f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">

  <!--[if !mso]><!-->
  <div style="display:none;overflow:hidden;line-height:1px;opacity:0;max-height:0;max-width:0;" aria-hidden="true">
    ${esc(body.slice(0, 150))}&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;
  </div>
  <!--<![endif]-->

  <!-- Outer wrapper -->
  <table width="100%" border="0" cellspacing="0" cellpadding="0" role="presentation"
    style="background-color:#f0f2f5;min-width:100%;">
    <tr>
      <td align="center" style="padding:40px 16px;">

        <!-- Card -->
        <table width="600" border="0" cellspacing="0" cellpadding="0" role="presentation"
          style="max-width:600px;width:100%;background-color:#ffffff;border-radius:10px;
                 box-shadow:0 4px 16px rgba(0,0,0,0.10);overflow:hidden;">

          <!-- Header -->
          <tr>
            <td style="background-color:#1d3461;padding:30px 40px;">
              <table width="100%" border="0" cellspacing="0" cellpadding="0" role="presentation">
                <tr>
                  <td>
                    <p style="margin:0;font-size:22px;font-weight:700;color:#ffffff;letter-spacing:-0.4px;line-height:1.2;">
                      ${esc(companyName)}
                    </p>
                    <p style="margin:5px 0 0 0;font-size:12px;color:rgba(255,255,255,0.55);
                               letter-spacing:0.5px;text-transform:uppercase;font-weight:500;">
                      Debt Settlement Services
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Accent bar -->
          <tr>
            <td style="background-color:#2979c8;height:4px;font-size:0;line-height:0;">&nbsp;</td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding:40px 40px 24px 40px;">
              <p style="margin:0 0 28px 0;font-size:17px;font-weight:600;color:#1d3461;line-height:1.4;">
                ${greeting}
              </p>
              ${bodyLines
                .map(
                  line =>
                    `<p style="margin:0 0 18px 0;font-size:15px;line-height:1.7;color:#374151;">${esc(line)}</p>`
                )
                .join("\n              ")}
            </td>
          </tr>

          <!-- Divider -->
          <tr>
            <td style="padding:0 40px;">
              <table width="100%" border="0" cellspacing="0" cellpadding="0" role="presentation">
                <tr>
                  <td style="border-top:1px solid #e5e7eb;font-size:0;line-height:0;">&nbsp;</td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Signature -->
          <tr>
            <td style="padding:24px 40px 36px 40px;">
              <p style="margin:0 0 4px 0;font-size:14px;color:#6b7280;">Best regards,</p>
              <p style="margin:0 0 2px 0;font-size:15px;font-weight:700;color:#1d3461;">${esc(senderName)}</p>
              <p style="margin:0;font-size:13px;color:#9ca3af;">${esc(companyName)}</p>
            </td>
          </tr>

          <!-- CAN-SPAM footer -->
          <tr>
            <td style="background-color:#f9fafb;border-top:1px solid #e5e7eb;
                       border-radius:0 0 10px 10px;padding:18px 40px;">
              <p style="margin:0;font-size:11px;color:#9ca3af;line-height:1.6;text-align:center;">
                You are receiving this email because your information was submitted in connection with
                debt relief services. If you believe this was sent in error or wish to opt out,
                please reply with <strong>REMOVE</strong> in the subject line.<br />
                &copy; ${new Date().getFullYear()} ${esc(companyName)} &nbsp;&bull;&nbsp; Debt Settlement Services
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function renderLeadEmailText(props: {
  recipientName?: string;
  body: string;
  companyName: string;
  senderName: string;
}): string {
  const greeting = props.recipientName ? `Hi ${props.recipientName},` : "Hi there,";
  return [
    greeting,
    "",
    props.body,
    "",
    "Best regards,",
    props.senderName,
    props.companyName,
    "",
    "---",
    "To opt out, reply with REMOVE in the subject line.",
    `© ${new Date().getFullYear()} ${props.companyName}`,
  ].join("\n");
}
