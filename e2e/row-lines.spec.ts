// A row's two lines (K340) and where its name sits in them (K354): a row without a note centres
// its name line in the row, level with its grip, and a row with a note keeps its two lines.
import { expect, test, type Locator, type Page } from '@playwright/test'
import { openApp, settle } from './support'

test.use({ viewport: { width: 1440, height: 900 } })

const mid = (b: { y: number; height: number }) => b.y + b.height / 2

/** A row's name line, its lines and its cell, measured in the layout. */
async function measure(page: Page, name: RegExp) {
  const row = page.getByTestId('exercise-grid').getByRole('row', { name })
  const box = async (l: Locator) => (await l.boundingBox())!
  return {
    cell: await box(row.getByRole('rowheader')),
    lines: await box(row.locator('[data-slot="row-lines"]')),
    nameLine: await box(row.locator('[data-slot="name-line"]')),
  }
}

test('a row without a note centres its name line in the row, level with its grip', async ({
  page,
}) => {
  await openApp(page)
  for (const name of [/Squats/, /Pull-ups/, /Back extensions/]) {
    const m = await measure(page, name)
    expect(Math.abs(mid(m.nameLine) - mid(m.cell))).toBeLessThan(1)
    expect(Math.abs(mid(m.nameLine) - mid(m.lines))).toBeLessThan(1)
  }
  await page.keyboard.press('e')
  await settle(page)
  for (const name of ['Squats', 'Pull-ups', 'Back extensions']) {
    const m = await measure(page, new RegExp(name))
    const grip = (await page.getByRole('button', { name: `Move ${name}` }).boundingBox())!
    expect(Math.abs(mid(m.nameLine) - mid(grip))).toBeLessThan(1)
  }
})

test('a row with a note keeps its name on the first line and its note on the second', async ({
  page,
}) => {
  await openApp(page)
  for (const name of [/Push-ups/, /Kettlebell halos/]) {
    const m = await measure(page, name)
    expect(Math.abs(m.nameLine.y - m.lines.y)).toBeLessThan(1)
    const note = (await page
      .getByTestId('exercise-grid')
      .getByRole('row', { name })
      .getByTestId('item-note')
      .boundingBox())!
    expect(note.y).toBeGreaterThanOrEqual(m.nameLine.y + m.nameLine.height - 1)
  }
})
