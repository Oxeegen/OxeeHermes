// README captures (.github/README.md) for the 1.0 interface, on the functional demo home:
//
//   node oxeegen/scripts/functional/launch.mjs ~/.cache/oxee-hermes-functional/home <out> \
//     oxeegen/scripts/functional/readme-shots.mjs --lang en
//
// Stills go to <out>/NN-*.png, the two animations to <out>/rec/{hero,sidebar}/NNNN.png; turn each into a
// GIF with ffmpeg (-framerate 7, scale=1100, palettegen/paletteuse) and copy everything to
// oxeegen/assets/screenshots/. The files panel stays hidden: it would show the demo home's path.
import fs from 'node:fs'
import path from 'node:path'

const OUT = process.argv[3]
export default async ({ page, shot, settle }) => {
  let rec = null
  const record = name => {
    const dir = path.join(OUT, 'rec', name)
    fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true })
    const state = { stop: false, n: 0 }
    state.done = (async () => { while (!state.stop) { await page.screenshot({ path: path.join(dir, String(state.n++).padStart(4, '0') + '.png') }); await page.waitForTimeout(60) } })()
    rec = state
  }
  const stop = async () => { rec.stop = true; await rec.done }
  const btn = name => page.getByRole('button', { name, exact: true }).first()
  const click = async (loc, ms = 1500) => { await loc.first().click(); await settle(ms) }
  const hideRight = async () => { await btn('Hide right sidebar').click({ timeout: 2000 }).catch(() => undefined); await settle(800) }
  const composer = () => page.locator('[data-slot="composer-root"] [contenteditable], [data-slot="composer-root"] textarea').first()
  const nav = async name => { await click(btn(name), 2500) }

  await page.keyboard.press('Escape'); await settle(1500)
  await click(btn('Chats'), 1500)
  await click(btn('New chat'), 2000)
  await hideRight()
  await page.mouse.click(900, 250); await settle(600)
  await shot('01-home')

  record('hero')
  await settle(700)
  await composer().click()
  await page.keyboard.type('Turn the meeting notes into a board presentation for Thursday', { delay: 35 })
  await settle(1200)
  await page.keyboard.press('Control+A'); await page.keyboard.press('Delete')
  await click(page.getByText('Q3 report summary'), 1200)
  await hideRight(); await settle(1500)
  for (let i = 0; i < 8; i++) { await page.mouse.move(800, 450); await page.mouse.wheel(0, 200); await settle(180) }
  await settle(1500)
  await stop()

  await page.mouse.wheel(0, 4000); await settle(1000)
  await shot('02-conversation')
  await click(btn('Toggle light / dark'), 1500)
  await shot('03-conversation-dark')
  await click(btn('Toggle light / dark'), 1200)

  await click(page.getByText('Overdue invoice reminders'), 2500)
  await hideRight()
  await page.mouse.move(800, 450); await page.mouse.wheel(0, 4000); await settle(1000)
  await shot('04-invoices')

  await click(page.getByRole('button', { name: /^Model · / }), 1500)
  await shot('05-model-picker')
  await page.keyboard.press('Escape'); await settle(800)

  record('sidebar')
  await settle(800)
  await click(btn('Hide chats'), 1800)
  await click(btn('Chats'), 1800)
  await stop()

  await nav('Routines')
  await click(page.getByText('Invoice reminders', { exact: true }), 2000)
  await shot('06-cron')
  await page.keyboard.press('Escape'); await settle(800)

  await nav('Oxee Hermes Market')
  await click(page.getByRole('tab', { name: /^Skills/ }).or(page.getByText(/^Skills$/)), 2500)
  await shot('07-capabilities')

  await nav('Connections')
  await click(page.getByRole('tab', { name: /^Messaging/ }).or(page.getByText(/^Messaging$/)), 2500)
  await shot('08-messaging')

  await nav('Agents')
  await click(btn('Oxee Hermes · This device'), 2500)
  await click(page.getByText(/^Voice$/), 2500)
  await click(page.getByRole('combobox').or(page.getByRole('button', { name: /Chloé/ })), 1500)
  await shot('09-settings-voice')
}
