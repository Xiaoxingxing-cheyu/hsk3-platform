#!/usr/bin/env node
/**
 * Extract user-visible Russian strings from JSX so they can be translated.
 *
 * Scans src/**\/*.jsx for `ru="..."` (static) and reports:
 *   - static strings  -> go into src/i18n/en.js
 *   - dynamic ones    -> `ru={...}` need a manual `en` prop at the call site
 *
 * Usage: node scripts/extract-i18n.mjs [--json]
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, dirname, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const SRC = join(ROOT, 'src')
const asJson = process.argv.includes('--json')

function walk(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) walk(full, out)
    else if (entry.endsWith('.jsx') || entry.endsWith('.js')) out.push(full)
  }
  return out
}

const staticPattern = /\bru="([^"]+)"/g
const dynamicPattern = /\bru=\{[^}]+\}/g

const staticStrings = new Map() // ru -> Set(files)
const dynamic = []

for (const file of walk(SRC)) {
  const code = readFileSync(file, 'utf8')
  const rel = relative(ROOT, file).replace(/\\/g, '/')

  for (const match of code.matchAll(staticPattern)) {
    const value = match[1]
    if (!staticStrings.has(value)) staticStrings.set(value, new Set())
    staticStrings.get(value).add(rel)
  }
  for (const match of code.matchAll(dynamicPattern)) {
    dynamic.push({ file: rel, snippet: match[0].slice(0, 90) })
  }
}

if (asJson) {
  console.log(
    JSON.stringify(
      {
        static: [...staticStrings.keys()].sort((a, b) => a.localeCompare(b, 'ru')),
        dynamic: dynamic.map((d) => d.snippet),
      },
      null,
      2,
    ),
  )
} else {
  console.log(`Статических строк: ${staticStrings.size}`)
  console.log(`Динамических ru={...}: ${dynamic.length}\n`)
  for (const [value, files] of staticStrings) {
    console.log(`${value}\t← ${[...files].length} файл(ов)`)
  }
}
