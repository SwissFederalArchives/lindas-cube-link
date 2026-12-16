import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { Parser } from 'n3'
import rdf from 'rdf-ext'

// Compare complete RDF reports, independently of blank-node labels and triple order.
const [approvedFile, option] = process.argv.slice(2)
if (!approvedFile?.endsWith('.approved.txt') || (option && option !== '--approve')) {
  console.error('Usage: node compare-rdf.js <report.approved.txt> [--approve]')
  process.exit(1)
}
const receivedFile = approvedFile.replace(/\.approved\.txt$/, '.received.txt')
const actual = readFileSync(0, 'utf8')
const parse = text => rdf.dataset(new Parser().parse(text))

writeFileSync(receivedFile, actual)
try {
  const actualGraph = parse(actual)
  if (!actualGraph.size) throw new Error('Empty RDF report')
  if (option === '--approve') {
    writeFileSync(approvedFile, actual)
  } else if (!actualGraph.equals(parse(readFileSync(approvedFile, 'utf8')))) {
    throw new Error(`RDF report differs: ${receivedFile}`)
  }
  rmSync(receivedFile, { force: true })
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
