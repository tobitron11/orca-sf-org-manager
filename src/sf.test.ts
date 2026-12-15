import { assert, test } from 'orca/testing'
import { win32 } from 'node:path'
import { resolveWindowsSf, runSf, type Exec } from './sf'
import { buildAction } from './actions'

const ok = (stdout: string): Exec => async () => ({ stdout, stderr: '', code: 0 })

test('runSf passes args as an array (alias with spaces stays one arg) and parses JSON', async () => {
  let seen: string[] = []
  const exec: Exec = async (_f, args) => { seen = args; return { stdout: '{"result":[]}', stderr: 'warning: update available', code: 0 } }
  const r = await runSf(['config', 'set', 'target-org', 'Data 360 Operational Excellence Hands-On Lab'], '/p', exec)
  assert.equal(r.ok, true)
  assert.deepEqual(seen, ['config', 'set', 'target-org', 'Data 360 Operational Excellence Hands-On Lab', '--json'])
})

test('runSf reports sf-missing, timeout and bad-json instead of guessing', async () => {
  const missing: Exec = async () => ({ stdout: '', stderr: '', code: 'ENOENT' })
  assert.deepEqual(await runSf(['org', 'list'], '/p', missing), { ok: false, reason: 'sf-missing' })
  const slow: Exec = async () => ({ stdout: '', stderr: '', code: 'ETIMEDOUT' })
  assert.deepEqual(await runSf(['org', 'list'], '/p', slow), { ok: false, reason: 'timeout' })
  assert.deepEqual(await runSf(['org', 'list'], '/p', ok('Warning: not json {')), { ok: false, reason: 'bad-json' })
})

test('runSf returns sf error JSON (non-zero exit) as failed with message', async () => {
  const exec: Exec = async () => ({ stdout: '{"status":1,"message":"No authorization found"}', stderr: '', code: 1 })
  const r = await runSf(['org', 'logout'], '/p', exec)
  assert.deepEqual(r, { ok: false, reason: 'sf-error', message: 'No authorization found' })
})

test('resolveWindowsSf maps the npm sf.cmd shim to node + run.js (no shell)', () => {
  const { join } = win32
  const dir = 'C:\\npm'
  const files = new Set([join(dir, 'sf.cmd'), join(dir, 'node_modules', '@salesforce', 'cli', 'bin', 'run.js')])
  const r = resolveWindowsSf({ Path: 'C:\\other;' + dir }, (p) => files.has(p))
  assert.deepEqual(r, { file: 'node', prefix: ['--no-deprecation', join(dir, 'node_modules', '@salesforce', 'cli', 'bin', 'run.js')] })
  assert.equal(resolveWindowsSf({ PATH: 'C:\\other' }, () => false), null)
})

test('resolveWindowsSf uses the installer client, preferring a complete auto-updated one', () => {
  const bundled = 'C:\\Program Files\\sf\\client\\bin'
  const updated = 'C:\\Users\\u\\AppData\\Local\\sf\\client\\bin'
  const base = ['C:\\Program Files\\sf\\bin\\sf.cmd', bundled + '\\run.js', bundled + '\\node.exe']
  const env = { PATH: '"C:\\Program Files\\sf\\bin"', LOCALAPPDATA: 'C:\\Users\\u\\AppData\\Local' }
  const files = new Set(base)
  assert.deepEqual(resolveWindowsSf(env, (p) => files.has(p)), { file: bundled + '\\node.exe', prefix: ['--no-deprecation', bundled + '\\run.js'] })
  files.add(updated + '\\run.js') // incomplete update (no node.exe): keep the bundled client
  assert.equal(resolveWindowsSf(env, (p) => files.has(p))?.file, bundled + '\\node.exe')
  files.add(updated + '\\node.exe')
  assert.deepEqual(resolveWindowsSf(env, (p) => files.has(p)), { file: updated + '\\node.exe', prefix: ['--no-deprecation', updated + '\\run.js'] })
})

const org = (type: string, alias = 'a') => ({ alias, username: 'u', instanceUrl: 'https://x.my.salesforce.com', type, connected: true, isProjectDefault: false }) as any

test('buildAction builds the sf args per action', () => {
  assert.deepEqual(buildAction({ kind: 'setDefault', alias: 'A B' }), ['config', 'set', 'target-org', 'A B'])
  assert.deepEqual(buildAction({ kind: 'add', alias: 'new', loginKind: 'sandbox' }), ['org', 'login', 'web', '--alias', 'new', '--instance-url', 'https://test.salesforce.com'])
  assert.deepEqual(buildAction({ kind: 'add', alias: 'new', loginKind: 'production' }), ['org', 'login', 'web', '--alias', 'new', '--instance-url', 'https://login.salesforce.com'])
  assert.deepEqual(buildAction({ kind: 'add', alias: 'n', loginKind: 'custom', url: 'https://acme.my.salesforce.com' }), ['org', 'login', 'web', '--alias', 'n', '--instance-url', 'https://acme.my.salesforce.com'])
  assert.deepEqual(buildAction({ kind: 'relogin', org: org('sandbox', 'dev19') }), ['org', 'login', 'web', '--alias', 'dev19', '--instance-url', 'https://x.my.salesforce.com'])
  assert.deepEqual(buildAction({ kind: 'logout', org: org('sandbox', 'dev19') }), ['org', 'logout', '--target-org', 'u', '--no-prompt'])
})

test('buildAction never sets the global default and rejects unsafe input', () => {
  assert.equal(buildAction({ kind: 'setDefault', alias: 'x' }).includes('--global'), false)
  assert.throws(() => buildAction({ kind: 'add', alias: '--evil', loginKind: 'sandbox' }))
  assert.throws(() => buildAction({ kind: 'add', alias: '', loginKind: 'sandbox' }))
  assert.throws(() => buildAction({ kind: 'add', alias: 'n', loginKind: 'custom', url: 'http://insecure' }))
  assert.throws(() => buildAction({ kind: 'setDefault', alias: '-g' }))
})

