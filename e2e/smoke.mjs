/**
 * Test de fumée sur le build : lancer une partie, régler le temps, envoyer la bande.
 * En bureau puis en téléphone. Usage : pnpm build && pnpm e2e
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { launch } from './browser.mjs'
import { serveBuild } from './serve.mjs'

const { url, close } = await serveBuild()
const browser = await launch()
let failed = false

async function scenario(name, viewport, run) {
  const page = await browser.newPage({ viewport })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on(
    'console',
    (m) => m.type() === 'error' && !m.text().includes('fonts.g') && errors.push(m.text()),
  )
  try {
    await run(page)
    assert.deepEqual(errors, [], 'erreurs dans la page')
    console.log(`ok   ${name}`)
  } catch (e) {
    failed = true
    console.log(`FAIL ${name}\n     ${e.message}`)
    await page.screenshot({ path: `ci-out/e2e-${name}.png` }).catch(() => {})
  } finally {
    await page.close()
  }
}

const date = (page) => page.locator('[data-testid=date]').textContent()

async function startGame(page, { secrets = true } = {}) {
  await page.goto(url)
  await page.fill('input[name=seed]', 'fumee')
  if (!secrets) await page.uncheck('input[name=secrets]')
  await page.click('button[type=submit]')
  await page.waitForSelector('[data-testid=date]')
}

await scenario('partie', { width: 1280, height: 720 }, async (page) => {
  await startGame(page)
  assert.match(await date(page), /vers 12 000 av\. J\.-C\./)
  assert.equal(await page.locator('[data-testid=population]').textContent(), '12')
  assert.equal(await page.locator('.failure').count(), 0, 'la carte WebGL doit s’afficher')

  // Le temps est en pause au départ.
  await page.waitForTimeout(500)
  assert.match(await date(page), /vers 12 000/)

  // Vitesse 2 au clavier, Espace pour lancer. Pas plus vite : la première question (mois 3)
  // met le jeu en pause, et l’Espace suivant le relancerait.
  await page.keyboard.press('Digit2')
  await page.keyboard.press('Space')
  await page.waitForFunction(
    () => !document.querySelector('[data-testid=date]')?.textContent?.includes('12 000'),
  )
  assert.equal(await page.locator('[data-testid=speed-2]').getAttribute('aria-pressed'), 'true')

  // Espace remet en pause : la date se fige.
  await page.keyboard.press('Space')
  await page.waitForTimeout(200)
  const frozen = await date(page)
  await page.waitForTimeout(600)
  assert.equal(await date(page), frozen)

  // La bande est choisie au départ ; un clic droit l'envoie.
  const map = page.locator('[data-testid=map]')
  const box = await map.boundingBox()
  await page.mouse.click(box.x + box.width / 2 + 60, box.y + box.height / 2, { button: 'right' })
  await page.click('[data-testid=speed-3]')
  await page.click('[data-testid=pause]')
  await page.waitForTimeout(1500)

  // Molette et glisser ne cassent rien.
  await page.mouse.move(box.x + 300, box.y + 300)
  await page.mouse.wheel(0, 400)
  await page.mouse.down()
  await page.mouse.move(box.x + 380, box.y + 340, { steps: 5 })
  await page.mouse.up()
  await page.screenshot({ path: 'ci-out/e2e-partie.png' })

  // J ouvre le journal ; Tab choisit et montre le camp ; Échap referme.
  await page.keyboard.press('KeyJ')
  await page.waitForSelector('[data-testid=journal]')
  await page.screenshot({ path: 'ci-out/e2e-journal.png' })
  await page.keyboard.press('Escape')
  await page.waitForSelector('[data-testid=journal]', { state: 'detached' })
  await page.mouse.click(box.x + 300, box.y + 500)
  await page.keyboard.press('Tab')
  await page.waitForSelector('[data-testid=camp-selection]')
})

await scenario('menu devant les messages', { width: 1280, height: 720 }, async (page) => {
  // Une partie avancée, où les menus de la barre du haut sont là.
  await page.goto(url)
  const save = readFileSync('tests/fixtures/saves/v17-batiments.json', 'utf8')
  await page.evaluate((text) => {
    localStorage.setItem('nkg-ages:sauvegarde', text)
    const summary = { seed: 'x', dateLabel: 'x', savedAt: 1 }
    localStorage.setItem('nkg-ages:sauvegarde:resume', JSON.stringify(summary))
  }, save)
  await page.reload()
  await page.getByRole('button', { name: /Reprendre/ }).click()
  await page.waitForSelector('[data-testid=date]')
  // Un message couvrant la place du menu, comme ceux qui s'empilent en haut de l'écran.
  await page.evaluate(() => {
    const notice = document.createElement('p')
    notice.style.cssText = 'width:640px;height:300px;margin:0;pointer-events:auto'
    document.querySelector('.notices').append(notice)
  })
  await page.click('[data-testid=open-usage]')
  // Playwright refuse de cliquer un bouton recouvert.
  await page.click('[data-testid=use-garder]', { timeout: 3000 })
})

await scenario('savoirs', { width: 1280, height: 720 }, async (page) => {
  // Arbre entièrement découvert : on éprouve le lancement et la file.
  await startGame(page, { secrets: false })
  // T ouvre la planche des savoirs ; on lance le panier, puis le portage se met en file.
  await page.keyboard.press('KeyT')
  await page.waitForSelector('[data-testid=tree]')
  await page.click('[data-testid=tree-panier]')
  await page.click('[data-testid=tree-action]')
  await page.waitForSelector('[data-testid=research-current]')
  await page.click('[data-testid=tree-portage]')
  assert.equal(await page.locator('[data-testid=tree-action]').textContent(), 'Mettre en file')
  await page.click('[data-testid=tree-action]')
  await page.waitForSelector('[data-testid=research-queue]')
  // Un double-clic dans un vrai navigateur (la planche ne doit pas bouger au premier clic) :
  // nouvelle recherche, la file est remplacée par le chemin du savoir.
  await page.dblclick('[data-testid=tree-propulseur]')
  await page.waitForSelector('[data-testid=tree-propulseur][data-state=queued]')
  assert.notEqual(
    await page.locator('[data-testid=tree-portage]').getAttribute('data-state'),
    'queued',
  )
  assert.equal(await page.locator('[data-testid=tree-busy-panier]').count(), 1)
  // Un clic dans le vide relâche le savoir.
  await page.click('[data-testid=tree] .top h2')
  assert.equal(await page.locator('[data-testid=tree-action]').count(), 0)
  if (process.env.E2E_SHOTS) await page.screenshot({ path: 'ci-out/planche.png' })
  await page.keyboard.press('Escape')
  await page.waitForSelector('[data-testid=tree]', { state: 'detached' })
})

await scenario('savoirs secrets', { width: 1280, height: 720 }, async (page) => {
  await startGame(page)
  // Au départ, le panier est encore secret (la tribu n'a pas cueilli) ; le feu se lance.
  await page.keyboard.press('KeyT')
  await page.waitForSelector('[data-testid=tree]')
  await page.click('[data-testid=tree-panier]')
  const action = page.locator('[data-testid=tree-action]')
  assert.ok(await action.isDisabled(), 'un savoir secret ne se lance pas')
  assert.equal(await action.getAttribute('title'), 'Savoir encore secret')
  await page.click('[data-testid=tree-feu]')
  await page.click('[data-testid=tree-action]')
  await page.waitForSelector('[data-testid=research-current]')
})

await scenario('telephone', { width: 390, height: 844 }, async (page) => {
  await startGame(page)
  const bar = await page.locator('.topbar').boundingBox()
  assert.ok(bar.x >= 0 && bar.x + bar.width <= 390, 'la barre du haut tient dans l’écran')
  const scroll = await page.evaluate(() => document.documentElement.scrollWidth)
  assert.ok(scroll <= 390, 'pas de défilement horizontal')
  await page.screenshot({ path: 'ci-out/e2e-telephone.png' })
})

await browser.close()
await close()
process.exit(failed ? 1 : 0)
