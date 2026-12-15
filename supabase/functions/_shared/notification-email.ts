// Renders notification emails in the SkillWorks email style (same palette as supabase/templates/*.html).
// All payload text is escaped; links are built only from the configured site URL plus an /app path.

export type EmailTemplate =
  | 'verify_email' | 'new_quotation' | 'quotation_accepted' | 'order_status' | 'deadline_reminder'
  | 'order_completed' | 'match_digest' | 'impact_summary'

export interface RenderedEmail { subject: string; html: string; text: string }

type Payload = Record<string, unknown>

const str = (v: unknown, max = 1000) => (typeof v === 'string' ? v : '').slice(0, max)

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
}

export function appLink(siteUrl: string, path: unknown): string {
  const p = typeof path === 'string' && /^\/app(\/[A-Za-z0-9/_-]*)?$/.test(path) ? path : '/app'
  return siteUrl.replace(/\/+$/, '') + p
}

const CTA: Record<Exclude<EmailTemplate, 'verify_email' | 'match_digest'>, string> = {
  new_quotation: 'Compare quotations',
  quotation_accepted: 'Review the order',
  order_status: 'View order',
  deadline_reminder: 'View order',
  order_completed: 'View order',
  impact_summary: 'View your impact',
}

function layout(siteUrl: string, heading: string, bodyHtml: string, cta: { label: string; url: string }, footerNote: string): string {
  const site = escapeHtml(siteUrl.replace(/\/+$/, ''))
  const url = escapeHtml(cta.url)
  return `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:0;background:#fff7ec;font-family:Nunito,'Segoe UI',Arial,sans-serif;color:#20271d;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fff7ec;padding:24px 12px;">
      <tr><td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border:1px solid #e9dfd0;border-radius:16px;">
          <tr><td style="background:#17491f;border-radius:16px 16px 0 0;padding:20px 28px;">
            <span style="font-size:22px;font-weight:800;color:#ffffff;">SkillWorks</span>
            <span style="display:block;font-size:13px;color:#e6edc7;">Local skills for repairs and useful new work</span>
          </td></tr>
          <tr><td style="padding:28px;">
            <h1 style="margin:0 0 12px;font-size:20px;color:#17491f;">${escapeHtml(heading)}</h1>
            ${bodyHtml}
            <table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:20px;"><tr>
              <td style="background:#c84b0e;border-radius:10px;">
                <a href="${url}" style="display:inline-block;padding:12px 22px;font-size:15px;font-weight:700;color:#ffffff;text-decoration:none;">${escapeHtml(cta.label)}</a>
              </td>
            </tr></table>
            <p style="margin:20px 0 0;font-size:13px;line-height:1.6;color:#625a50;">If the button does not work, copy this link into your browser:<br><a href="${url}" style="color:#17491f;word-break:break-all;">${url}</a></p>
          </td></tr>
          <tr><td style="border-top:1px solid #e9dfd0;padding:16px 28px;font-size:12px;line-height:1.6;color:#786e62;">
            ${escapeHtml(footerNote)}<br>
            SkillWorks · <a href="${site}" style="color:#17491f;">${site.replace(/^https?:\/\//, '')}</a>
          </td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`
}

const para = (s: string) => `<p style="margin:0 0 12px;font-size:15px;line-height:1.6;">${escapeHtml(s)}</p>`
const PREFS_NOTE = 'You can turn these emails off in SkillWorks under Notifications → Email preferences.'

export function renderNotificationEmail(template: EmailTemplate, payload: Payload, siteUrl: string): RenderedEmail {
  const prefs = appLink(siteUrl, '/app/notifications')
  if (template === 'verify_email') {
    const token = str(payload.token, 128)
    if (!/^[0-9a-f]{64}$/.test(token)) throw new Error('verify_email payload has no valid token')
    const url = `${appLink(siteUrl, '/app/notifications')}?verify=${token}`
    const body = 'Confirm this address to receive SkillWorks notification emails about your requests, quotations and orders. The link expires in 24 hours.'
    return {
      subject: 'Confirm your email for SkillWorks notifications',
      html: layout(siteUrl, 'Confirm your email address', para(body), { label: 'Confirm email', url },
        'If you did not ask for this, you can ignore this email. No notification emails will be sent.'),
      text: `Confirm your email address\n\n${body}\n\nConfirm email: ${url}\n\nIf you did not ask for this, you can ignore this email.`,
    }
  }
  if (template === 'match_digest') {
    const items = (Array.isArray(payload.items) ? payload.items : []).slice(0, 50) as Payload[]
    if (items.length === 0) throw new Error('match_digest payload has no items')
    const shown = items.slice(0, 10)
    const more = items.length - shown.length
    const url = appLink(siteUrl, '/app/incoming')
    const intro = items.length === 1 ? '1 new request matches your workshop.' : `${items.length} new requests match your workshop.`
    const list = `<ul style="margin:0 0 12px;padding-left:20px;font-size:15px;line-height:1.6;">${shown
      .map((i) => `<li><a href="${escapeHtml(appLink(siteUrl, i.link_path))}" style="color:#17491f;">${escapeHtml(str(i.title, 140))}</a></li>`).join('')}</ul>`
    return {
      subject: items.length === 1 ? 'A new request matches your workshop' : `${items.length} new requests match your workshop`,
      html: layout(siteUrl, 'New matching requests', para(intro) + list + (more > 0 ? para(`And ${more} more.`) : ''),
        { label: 'View requests', url }, PREFS_NOTE),
      text: `New matching requests\n\n${intro}\n${shown.map((i) => `- ${str(i.title, 140)}: ${appLink(siteUrl, i.link_path)}`).join('\n')}${more > 0 ? `\nAnd ${more} more.` : ''}\n\nView requests: ${url}\n\n${PREFS_NOTE} ${prefs}`,
    }
  }
  const title = str(payload.title, 160) || 'SkillWorks update'
  const body = str(payload.body)
  const url = appLink(siteUrl, payload.link_path)
  return {
    subject: title,
    html: layout(siteUrl, title, body ? para(body) : '', { label: CTA[template], url }, PREFS_NOTE),
    text: `${title}\n\n${body}\n\n${CTA[template]}: ${url}\n\n${PREFS_NOTE} ${prefs}`,
  }
}
