import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const profile = JSON.parse(readFileSync(join(root, 'telegram/profile.json'), 'utf8'))
const apply = process.argv.includes('--apply')

const limits = {
  name: 64,
  short: 120,
  description: 512,
  menuButtonText: 64,
}

function checkLength(label, value, max) {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`${label} is empty`)
  if (value.length > max) throw new Error(`${label} is ${value.length} chars, limit ${max}`)
}

checkLength('name', profile.name, limits.name)
checkLength('menuButtonText', profile.menuButtonText, limits.menuButtonText)
for (const [lang, text] of Object.entries(profile.shortDescriptions)) {
  checkLength(`shortDescriptions[${lang || 'default'}]`, text, limits.short)
}
for (const [lang, text] of Object.entries(profile.descriptions)) {
  checkLength(`descriptions[${lang || 'default'}]`, text, limits.description)
}
if (!/^https:\/\//.test(profile.url)) throw new Error('Mini App URL must use HTTPS')

const payloads = [
  ['setMyName', { name: profile.name }],
  ...Object.entries(profile.shortDescriptions).map(([language_code, short_description]) => [
    'setMyShortDescription',
    language_code ? { short_description, language_code } : { short_description },
  ]),
  ...Object.entries(profile.descriptions).map(([language_code, description]) => [
    'setMyDescription',
    language_code ? { description, language_code } : { description },
  ]),
  ['setChatMenuButton', {
    menu_button: {
      type: 'web_app',
      text: profile.menuButtonText,
      web_app: { url: profile.url },
    },
  }],
]

if (!apply) {
  console.log('Dry run. Copy for BotFather or apply with --apply.\n')
  console.log(`Name: ${profile.name}`)
  console.log(`Menu button: ${profile.menuButtonText} -> ${profile.url}\n`)
  for (const [lang, text] of Object.entries(profile.shortDescriptions)) {
    console.log(`Short description [${lang || 'default'}] (${text.length}/${limits.short}):\n${text}\n`)
  }
  for (const [lang, text] of Object.entries(profile.descriptions)) {
    console.log(`Description [${lang || 'default'}] (${text.length}/${limits.description}):\n${text}\n`)
  }
  console.log('Bot photo: upload telegram/avatar.png in BotFather with /setuserpic.')
  console.log('Apply name, descriptions and menu button: TELEGRAM_BOT_TOKEN=... node scripts/telegram-profile.mjs --apply')
  process.exit(0)
}

const token = process.env.TELEGRAM_BOT_TOKEN
if (!token) {
  console.error('TELEGRAM_BOT_TOKEN is required for --apply.')
  process.exit(1)
}

async function call(method, payload) {
  const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  })
  const body = await response.json().catch(() => ({}))
  if (!response.ok || body.ok !== true) {
    throw new Error(`${method} failed: ${body.description ?? response.status}`)
  }
  console.log(`${method}: ok`)
}

for (const [method, payload] of payloads) await call(method, payload)
console.log('Done. Upload telegram/avatar.png in BotFather with /setuserpic if the bot photo is not set.')
