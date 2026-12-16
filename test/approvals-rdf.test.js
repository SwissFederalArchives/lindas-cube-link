import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

const approvals = createRequire(import.meta.url).resolve('approvals/bin/index.js')
const expected = `@prefix sh: <http://www.w3.org/ns/shacl#> .
_:report sh:conforms false; sh:result [
  sh:resultPath _:b628; sh:focusNode <urn:cube>;
  sh:sourceShape [ sh:path _:b628; sh:maxCount 0 ];
  sh:resultMessage "Cube cannot be expired"
] .
_:b628 sh:alternativePath ( <urn:validThrough> <urn:expires> ) .
`
const equivalent = `@prefix sh: <http://www.w3.org/ns/shacl#> .
_:b1212 sh:alternativePath ( <urn:validThrough> <urn:expires> ) .
_:other sh:resultMessage "Cube cannot be expired";
  sh:sourceShape [ sh:maxCount 0; sh:path _:b1212 ];
  sh:focusNode <urn:cube>; sh:resultPath _:b1212 .
_:r sh:result _:other; sh:conforms false .
`

function verify (t, actual, approved = expected) {
  const dir = mkdtempSync(join(tmpdir(), 'cube-link-approvals-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const file = join(dir, 'report.approved.txt')
  writeFileSync(file, approved)
  const result = spawnSync(process.execPath, [approvals, 'report', '--outdir', dir, '--reporter', 'gitdiff'], {
    input: actual,
    encoding: 'utf8'
  })
  assert.ifError(result.error)
  assert.equal(readFileSync(file, 'utf8'), approved, 'expected file must stay unchanged')
  return { ...result, received: existsSync(join(dir, 'report.received.txt')) }
}

test('accepts equivalent complete reports with different blank-node IDs and triple order', t => {
  const result = verify(t, equivalent)
  assert.equal(result.status, 0, result.stderr)
  assert.equal(result.received, false)
})

for (const [name, before, after] of [
  ['conformance', 'sh:conforms false', 'sh:conforms true'],
  ['message', 'Cube cannot be expired', 'Different violation'],
  ['blank-node relationship', 'sh:resultPath _:b1212', 'sh:resultPath _:different'],
  ['RDF list order', '<urn:validThrough> <urn:expires>', '<urn:expires> <urn:validThrough>']
]) {
  test(`rejects a changed ${name}`, t => {
    const result = verify(t, equivalent.replace(before, after))
    assert.equal(result.status, 1, result.stderr)
    assert.equal(result.received, true)
  })
}

test('rejects malformed report output', t => {
  assert.equal(verify(t, 'not valid Turtle').status, 1)
})

test('preserves ordinary non-RDF approval comparisons', t => {
  assert.equal(verify(t, 'plain text\n', 'plain text\n').status, 0)
})
