// Primeri za pravila v rules.yml. »ruleid« pomeni, da mora pravilo naslednjo vrstico zaznati, »ok« pa, da je ne sme.
// Datoteka se ne izvaja in je izločena iz pregleda projekta (.semgrepignore).

async function swallowedErrors() {
  // ruleid: swallowed-error
  try { await save() } catch { }

  // ruleid: swallowed-error
  try {
    await save()
  } catch (error) {
    // Napaka ni pomembna.
  }

  // ruleid: swallowed-error
  try { await save() } catch (error) { } finally { close() }

  // ruleid: swallowed-error
  save().catch(() => {})

  // ok: swallowed-error
  try { await save() } catch (error) { console.error(error) }

  // ok: swallowed-error
  try { return await load() } catch { return null }
}

// ruleid: skipped-or-focused-test
test.skip('shrani dogodek', () => {})
// ruleid: skipped-or-focused-test
it.only('shrani dogodek', () => {})
// ruleid: skipped-or-focused-test
describe.only('dogodki', () => {})
// ruleid: skipped-or-focused-test
test.describe.skip('dogodki', () => {})
// ruleid: skipped-or-focused-test
test.todo('shrani dogodek')
// ruleid: skipped-or-focused-test
it.skip.each([1, 2])('shrani dogodek %i', () => {})
// ruleid: skipped-or-focused-test
xit('shrani dogodek', () => {})
// ruleid: skipped-or-focused-test
test('shrani dogodek', { skip: true }, () => {})
// ok: skipped-or-focused-test
test('shrani dogodek', () => {})
// ok: skipped-or-focused-test
items.only('prvi')

function unfinished() {
  // ruleid: unfinished-implementation
  throw new Error('Not implemented')
}

function unfinishedInSlovene() {
  // ruleid: unfinished-implementation
  throw new Error('Izvoz ni implementiran.')
}

// ruleid: unfinished-implementation
const limit = 10 // TODO preberi iz nastavitev

function finished() {
  // ok: unfinished-implementation
  throw new Error('Dogodek ne obstaja.')
}

// ruleid: unexplained-lint-suppression
const first = 1 // eslint-disable-line no-unused-vars
// ok: unexplained-lint-suppression
const second = 2 // eslint-disable-line no-unused-vars -- vrednost bere predloga
