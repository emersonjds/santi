import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { after, test } from 'node:test'

const web = import.meta.dirname
const root = mkdtempSync(join(tmpdir(), 'biome-config-'))
after(() => rmSync(root, { recursive: true, force: true }))
const {
  vcs: _vcs,
  tailwind: _tailwind,
  ...config
} = JSON.parse(readFileSync(join(web, 'biome.json'), 'utf8'))
writeFileSync(join(root, 'biome.json'), JSON.stringify(config))
cpSync(join(web, 'biome-plugins'), join(root, 'biome-plugins'), {
  recursive: true,
})

const fixture = (path, source) => {
  mkdirSync(join(root, dirname(path)), { recursive: true })
  writeFileSync(join(root, path), source)
  return path
}
const imports = (layer, from) =>
  fixture(
    `src/${layer}/from-${from}.ts`,
    `import { value } from '@/${from}/thing'\n\nexport const copy = value\n`
  )
const views = (path, cases) =>
  fixture(
    path,
    [
      'type Props = { on: boolean; n: number }',
      ...cases.map(
        (jsx, index) =>
          `export const View${index} = ({ on, n }: Props) => ${jsx}`
      ),
      '',
    ].join('\n')
  )

const upward = [
  imports('pages', 'app'),
  imports('widgets', 'pages'),
  imports('features', 'widgets'),
  imports('entities', 'features'),
  imports('shared', 'entities'),
  imports('shared', 'app'),
]
const downward = [
  imports('app', 'pages'),
  imports('pages', 'widgets'),
  imports('widgets', 'features'),
  imports('features', 'entities'),
  imports('entities', 'shared'),
]
const rawCopy = [
  '<p>Saved</p>',
  "<p aria-label='Saved' />",
  "<p>{on && 'Saved'}</p>",
  "<p>{on ? 'Saved' : 'Failed'}</p>",
  '<p>{`Saved ${n}`}</p>',
  "<p>{on ? (n ? 'Saved' : null) : null}</p>",
  "<p title={on ? 'Saved' : 'Failed'} />",
]
const allowed = [
  "<p className={on ? 'text-sm' : 'hidden'} />",
  '<p className={`flex ${n}`} />',
  "<a key={on ? 'a' : 'b'} href={on ? '/account' : '/'} data-state={on && 'open'} />",
  "<p>{on && n === 1 ? null : 'x'.length}</p>",
]
const translated = views('src/pages/account/account-page.tsx', rawCopy)
const translatedAllowed = views(
  'src/features/account/theme-control.tsx',
  allowed
)
const untranslated = views('src/pages/board/board-page.tsx', rawCopy)

const run = () => {
  try {
    return execFileSync(
      join(web, 'node_modules/.bin/biome'),
      ['lint', '--reporter=json', '--max-diagnostics=none', 'src'],
      { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }
    )
  } catch (error) {
    return error.stdout
  }
}
const diagnostics = JSON.parse(run()).diagnostics
const found = (path, category, line) =>
  diagnostics.some(
    (diagnostic) =>
      diagnostic.location.path === path &&
      diagnostic.category === category &&
      (line === undefined || diagnostic.location.start.line === line)
  )
const caseLine = (index) => index + 2

test('a layer importing from a layer above it fails (FSD, D37)', () => {
  for (const path of upward)
    assert.ok(found(path, 'lint/style/noRestrictedImports'), path)
})

test('a layer importing from a layer below it passes', () => {
  for (const path of downward)
    assert.ok(!found(path, 'lint/style/noRestrictedImports'), path)
})

test('raw copy fails in a translated file (D62)', () => {
  for (const [index, jsx] of rawCopy.entries())
    assert.ok(found(translated, 'plugin', caseLine(index)), jsx)
})

test('class names, keys and links stay allowed', () => {
  for (const [index, jsx] of allowed.entries())
    assert.ok(!found(translatedAllowed, 'plugin', caseLine(index)), jsx)
})

test('files outside the translated list are not checked for raw copy', () => {
  assert.ok(!found(untranslated, 'plugin'))
})
