// Applies the branded Auth email templates in supabase/templates to the hosted project.
// Subjects match auth.email.template in supabase/config.jsonc (used by the local stack).
// Usage: SUPABASE_ACCESS_TOKEN=... SUPABASE_PROJECT_REF=... node scripts/apply-auth-email-templates.ts
import { readFileSync } from 'node:fs'

const token = process.env.SUPABASE_ACCESS_TOKEN
const ref = process.env.SUPABASE_PROJECT_REF
if (!token || !ref) throw new Error('Set SUPABASE_ACCESS_TOKEN and SUPABASE_PROJECT_REF')

const subjects = {
  recovery: 'Reset your SkillWorks password',
  confirmation: 'Confirm your SkillWorks email',
  magic_link: 'Your SkillWorks sign-in link',
  email_change: 'Confirm your new SkillWorks email',
  invite: "You're invited to SkillWorks",
}

const body: Record<string, string> = {}
for (const [name, subject] of Object.entries(subjects)) {
  body[`mailer_subjects_${name}`] = subject
  body[`mailer_templates_${name}_content`] = readFileSync(`supabase/templates/${name}.html`, 'utf8')
}

const res = await fetch(`https://api.supabase.com/v1/projects/${ref}/config/auth`, {
  method: 'PATCH',
  headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})
if (!res.ok) throw new Error(`Supabase returned ${res.status}: ${await res.text()}`)
console.log(`Applied ${Object.keys(subjects).join(', ')} templates to ${ref}`)
