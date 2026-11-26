import { assert, mockHost, mountWorker, test } from 'orca/testing'
import { createActivate, deactivate } from './worker'
import type { Exec } from './sf'

const org = (alias: string, o: Record<string, unknown> = {}) => ({
  alias, username: `${alias}@x.com`, isSandbox: true, isScratch: false, connectedStatus: 'Connected',
  instanceUrl: `https://${alias}.sandbox.my.salesforce.com`, ...o
})
const LIST = { result: { nonScratchOrgs: [
  org('capstone-final'), org('Data 360 Lab', { isSandbox: false, instanceUrl: 'https://trailsignup-1.my.salesforce.com' }),
  org('prod-org', { isSandbox: false, instanceUrl: 'https://acme.my.salesforce.com' }),
  org('old', { connectedStatus: 'DomainNotFoundError' })
], scratchOrgs: [] } }

function fakeExec(target: string | null, calls: string[][] = []): Exec {
  return async (_f, args) => {
    calls.push(args)
    const key = args.join(' ')
    if (key.startsWith('config get')) return { stdout: JSON.stringify({ result: target ? [{ name: 'target-org', value: target, location: 'Local' }] : [] }), stderr: '', code: 0 }
    if (key.startsWith('org list')) return { stdout: JSON.stringify(LIST), stderr: '', code: 0 }
    return { stdout: '{"status":0,"result":{}}', stderr: '', code: 0 }
  }
}
const mod = (activate: any) => ({ default: activate, deactivate }) as any
const host = () => mockHost({ results: {
  'workspace.readContext': { workspaceId: 'w1', branch: 'main', displayName: 'main', terminals: [] },
  'workspace.list': { workspaces: [{ id: 'w1', kind: 'worktree', name: 'main', path: '/proj', branch: 'main', hostId: null }], truncated: false },
  'statusBar.update': { ok: true }
} })

test('state is read in the focused workspace dir and drives the status bar', async () => {
  const calls: string[][] = []
  const h = host()
  const w = await mountWorker(mod(createActivate(fakeExec('capstone-final', calls))), { host: h })
  const s: any = await w.request('sf.refresh')
  assert.equal(s.ok, true)
  assert.equal(s.cwd, '/proj')
  assert.equal(s.defaultAlias, 'capstone-final')
  const upd: any = h.callsOf('statusBar.update').at(-1)
  assert.equal(upd.id, 'sf-org')
  assert.match(upd.text, /capstone-final · Sandbox/)
  assert.equal(upd.tone, 'success')
  await w.deactivate()
})

test('a production default shows danger tone', async () => {
  const h = host()
  const w = await mountWorker(mod(createActivate(fakeExec('prod-org'))), { host: h })
  await w.request('sf.refresh')
  const upd: any = h.callsOf('statusBar.update').at(-1)
  assert.equal(upd.tone, 'danger')
  assert.match(upd.text, /PRODUCTION/)
  await w.deactivate()
})

test('no default org and failed sf are shown honestly', async () => {
  const h1 = host()
  const w1 = await mountWorker(mod(createActivate(fakeExec(null))), { host: h1 })
  await w1.request('sf.refresh')
  assert.match((h1.callsOf('statusBar.update').at(-1) as any).text, /No default org/)
  await w1.deactivate()
  const broken: Exec = async () => ({ stdout: '', stderr: '', code: 'ENOENT' })
  const h2 = host()
  const w2 = await mountWorker(mod(createActivate(broken)), { host: h2 })
  const s: any = await w2.request('sf.refresh')
  assert.equal(s.ok, false)
  assert.match((h2.callsOf('statusBar.update').at(-1) as any).text, /Org: unknown/)
  await w2.deactivate()
})

test('setDefault quotes nothing, runs project-local in cwd and refuses unknown aliases', async () => {
  const calls: string[][] = []
  const w = await mountWorker(mod(createActivate(fakeExec('capstone-final', calls))), { host: host() })
  await w.request('sf.refresh')
  const r: any = await w.request('sf.setDefault', { alias: 'Data 360 Lab' })
  assert.equal(r.ok, true)
  assert.deepEqual(calls.find((c) => c[0] === 'config' && c[1] === 'set'), ['config', 'set', 'target-org', 'Data 360 Lab', '--json'])
  assert.equal(calls.some((c) => c.includes('--global')), false)
  const bad: any = await w.request('sf.setDefault', { alias: 'nope' })
  assert.equal(bad.ok, false)
  await w.deactivate()
})

test('delete is refused for production, dev/demo and expired orgs; wrong typed alias refused', async () => {
  const calls: string[][] = []
  const w = await mountWorker(mod(createActivate(fakeExec('capstone-final', calls))), { host: host() })
  await w.request('sf.refresh')
  for (const alias of ['prod-org', 'Data 360 Lab', 'old']) {
    const r: any = await w.request('sf.delete', { alias, confirmAlias: alias })
    assert.equal(r.ok, false)
  }
  assert.equal((await w.request('sf.delete', { alias: 'capstone-final', confirmAlias: 'x' }) as any).ok, false)
  assert.equal(calls.some((c) => c[1] === 'delete'), false)
  const ok: any = await w.request('sf.delete', { alias: 'capstone-final', confirmAlias: 'capstone-final' })
  assert.equal(ok.ok, true)
  assert.deepEqual(calls.find((c) => c[1] === 'delete'), ['org', 'delete', 'sandbox', '--target-org', 'capstone-final', '--no-prompt', '--json'])
  await w.deactivate()
})

test('removeExpired logs out only expired orgs', async () => {
  const calls: string[][] = []
  const w = await mountWorker(mod(createActivate(fakeExec('capstone-final', calls))), { host: host() })
  await w.request('sf.refresh')
  const r: any = await w.request('sf.removeExpired')
  assert.equal(r.ok, true)
  const logouts = calls.filter((c) => c[1] === 'logout')
  assert.deepEqual(logouts, [['org', 'logout', '--target-org', 'old', '--no-prompt', '--json']])
  await w.deactivate()
})
