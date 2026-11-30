// Text typed into a terminal: one line, and nothing a shell would run. Names from Git may hold any
// character Git allows; the prompts built from them must stay plain words for a shell.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { isTypeable, typeable } from '../src/core/typeable.ts'
import { mergeHintPrompt, mergeWatchPrompt, resolveConflictsPrompt, reviewFeedbackPrompt, testFixPrompt } from '../src/core/prompts.ts'
import { setLocale } from '../src/i18n/index.ts'

// Legal Git branch names (checked below) with command substitution, backticks and a semicolon.
// Each would create a marker folder if a shell ran it (mkdir exists in sh and in PowerShell).
const BRANCHES = ['feature$(mkdir${IFS}m1)', 'feature`mkdir${IFS}m2`', 'feature;mkdir${IFS}m3']
// Paths and commit subjects may also hold spaces.
const PATH = 'src/$(mkdir m4)/a`mkdir m5`.ts;mkdir m6'
const SUBJECT = 'Fix; mkdir m7 && mkdir m8 | mkdir m9'
const MARKERS = ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7', 'm8', 'm9']

const ASCII_SYNTAX = /[`$;|&<>(){}!%^\\"']/

/** Every prompt the plugin can hand to an agent, built from the names above. */
function allPrompts(): string[] {
  const prompts: string[] = []
  for (const source of BRANCHES) {
    prompts.push(
      resolveConflictsPrompt({ target: 'main', source, files: [PATH] }),
      resolveConflictsPrompt({
        target: 'main',
        source,
        files: [PATH],
        op: { kind: 'rebase', branch: source, step: { current: 1, total: 2, commit: 'abc1234', subject: SUBJECT } }
      }),
      resolveConflictsPrompt({
        target: source,
        source: 'abc1234',
        files: [PATH],
        op: { kind: 'cherry-pick', branch: null, step: { current: 1, total: 1, commit: 'abc1234', subject: SUBJECT } }
      }),
      reviewFeedbackPrompt({ target: 'main', source, path: PATH, note: 'Bitte umbenennen' }),
      testFixPrompt({ target: 'main', source, command: 'npm test', exitCode: 1, tail: [SUBJECT, PATH] }),
      mergeHintPrompt({ source, open: 1 }),
      mergeHintPrompt({ source, open: 0, kind: 'rebase' }),
      mergeWatchPrompt({ base: source })
    )
  }
  return prompts
}

function inBothLanguages<T>(fn: () => T): T[] {
  try {
    setLocale('de')
    const de = fn()
    setLocale('en')
    return [de, fn()]
  } finally {
    setLocale('de')
  }
}

test('the branch names of these tests are legal Git branch names', () => {
  for (const name of BRANCHES) execFileSync('git', ['check-ref-format', '--branch', name], { stdio: 'ignore' })
})

test('typeable: one line, shell syntax as full-width look-alikes, control characters gone', () => {
  assert.equal(typeable('a $(b) `c`; d'), 'a ＄（b） ｀c｀； d')
  assert.equal(typeable('eins\r\nzwei\n\n  drei\t4'), 'eins · zwei · drei 4')
  assert.equal(typeable('x\u001b[31my\u0007z'), 'x [31my z')
  assert.equal(typeable("it's \"so\" | & < > { } ! % ^ \\"), 'itʼs ＂so＂ ｜ ＆ ＜ ＞ ｛ ｝ ！ ％ ＾ ＼')
  assert.equal(typeable('feature/login-v2 → main: a.txt, b.ts'), 'feature/login-v2 → main: a.txt, b.ts')
  for (const name of [...BRANCHES, PATH, SUBJECT]) assert.ok(isTypeable(typeable(name)), name)
  assert.ok(!isTypeable('a;b') && !isTypeable('a\nb') && !isTypeable('a\u001bb'))
})

test('prompts for agents contain no backticks, in both languages', () => {
  const benign = () => [
    resolveConflictsPrompt({ target: 'main', source: 'feature', files: ['a.txt'] }),
    resolveConflictsPrompt({ target: 'main', source: 'feature', files: ['a.txt'], op: { kind: 'rebase', branch: 'feature', step: null } }),
    resolveConflictsPrompt({ target: 'main', source: 'abc', files: ['a.txt'], op: { kind: 'cherry-pick', branch: null, step: null } }),
    reviewFeedbackPrompt({ target: 'main', source: 'feature', path: 'a.txt', note: 'x' }),
    testFixPrompt({ target: 'main', source: 'feature', command: 'npm test', exitCode: 1, tail: ['FAIL'] }),
    mergeHintPrompt({ source: 'feature', open: 1 }),
    mergeHintPrompt({ source: 'feature', open: 1, kind: 'cherry-pick' }),
    mergeWatchPrompt({ base: 'main' })
  ]
  for (const p of inBothLanguages(benign).flat()) assert.ok(!p.includes('`'), p)
})

test('every prompt, as typed, holds no shell syntax, whatever the names from Git hold', () => {
  for (const p of inBothLanguages(allPrompts).flat()) {
    const line = typeable(p)
    assert.ok(!ASCII_SYNTAX.test(line), line)
    assert.ok(!/[\r\n]/.test(line))
  }
})

/** Runs `line` as a command line of `shell` in a fresh folder; returns the markers it created. */
function markersAfter(shell: string, args: string[], line: string): string[] {
  const dir = mkdtempSync(join(tmpdir(), 'merge-review-typeable-'))
  try {
    spawnSync(shell, [...args, line], { cwd: dir, stdio: 'ignore', timeout: 30_000, windowsHide: true })
    return readdirSync(dir).filter((f) => MARKERS.includes(f))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

function has(shell: string): boolean {
  return spawnSync(shell, ['-c', 'exit 0'], { stdio: 'ignore', windowsHide: true }).status === 0
}

test('a POSIX shell runs nothing of a typed prompt', { skip: !has('sh') && 'no sh on this machine' }, () => {
  // The check itself works: the raw name does run in a shell.
  assert.deepEqual(markersAfter('sh', ['-c'], `echo ${BRANCHES[0]}`), ['m1'])
  for (const p of inBothLanguages(allPrompts).flat()) {
    assert.deepEqual(markersAfter('sh', ['-c'], typeable(p)), [], typeable(p))
  }
})

test('PowerShell runs nothing of a typed prompt', { skip: !has('pwsh') && 'no pwsh on this machine' }, () => {
  const pwsh = (line: string) => markersAfter('pwsh', ['-NoProfile', '-NonInteractive', '-Command'], line)
  // The check itself works: the raw path does run in PowerShell.
  assert.ok(pwsh(`Write-Output ${PATH}`).includes('m4'))
  for (const p of inBothLanguages(() => allPrompts().slice(0, 8)).flat()) {
    assert.deepEqual(pwsh(typeable(p)), [], typeable(p))
  }
})
