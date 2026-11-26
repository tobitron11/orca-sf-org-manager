// Salesforce Org Manager worker: reads `sf` state for the focused workspace, drives the status bar,
// answers the panel. `sf` runs as a child process (trusted-worker); nothing here writes to an org
// except the explicit user actions built in actions.ts.
import type { OrcaWorkerApi } from 'orca/worker'
import { buildAction, type Action } from './actions'
import { parseOrgList, parseTargetOrg, statusFor, type OrgInfo } from './org-model'
import type { ActionResult, SfState } from './protocol'
import { defaultExec, runSf, type Exec } from './sf'

const REFRESH_MS = 60_000
const LOGIN_TIMEOUT_MS = 300_000

const EMPTY: SfState = { ok: false, orgs: [], defaultAlias: null, defaultSource: null, checkedAt: 0, cwd: null, error: null, busy: null }

let timer: ReturnType<typeof setInterval> | undefined
export function deactivate(): void {
  if (timer) clearInterval(timer)
  timer = undefined
}

export function createActivate(exec: Exec = defaultExec) {
  return function activate(orca: OrcaWorkerApi): void {
    let state: SfState = { ...EMPTY }
    let lastCwd: string | null = null
    let chain: Promise<unknown> = Promise.resolve()

    /** Serialize everything that touches sf so refreshes and actions never interleave. */
    const queue = <T>(job: () => Promise<T>): Promise<T> => {
      const next = chain.then(job, job)
      chain = next.catch(() => undefined)
      return next
    }

    async function resolveCwd(): Promise<string | null> {
      try {
        const ctx = await orca.host.call('workspace.readContext')
        const list = await orca.host.call('workspace.list')
        const hit = list.workspaces.find((w) => w.id === ctx?.workspaceId)
        if (hit?.path) lastCwd = hit.path
      } catch (e) {
        orca.log(`cwd lookup failed: ${String(e)}`)
      }
      return lastCwd
    }

    async function publish(): Promise<void> {
      const view = statusFor(state.orgs, state.ok)
      await orca.host
        .call('statusBar.update', { id: 'sf-org', text: view.text, tone: view.tone, tooltip: view.tooltip, icon: view.icon })
        .catch((e) => orca.log(`statusBar.update failed: ${String(e)}`))
      orca.panels.post('sf.state', state)
    }

    async function doRefresh(): Promise<SfState> {
      const cwd = await resolveCwd()
      const cfg = await runSf(['config', 'get', 'target-org'], cwd ?? undefined, exec)
      const list = await runSf(['org', 'list'], cwd ?? undefined, exec)
      if (!list.ok) {
        state = { ...state, ok: false, cwd, checkedAt: Date.now(), error: list.reason === 'sf-error' ? list.message : list.reason }
      } else {
        const target = cfg.ok ? parseTargetOrg(cfg.json) : { value: null, source: null }
        const orgs = parseOrgList(list.json, target.value)
        const def = orgs.find((o) => o.isProjectDefault)
        state = { ok: true, orgs, defaultAlias: def?.alias ?? target.value, defaultSource: target.source, checkedAt: Date.now(), cwd, error: null, busy: null }
      }
      await publish()
      return state
    }
    const refresh = () => queue(doRefresh)

    async function act(a: Action, label: string, timeoutMs = 20_000): Promise<ActionResult> {
      let args: string[]
      try {
        args = buildAction(a)
      } catch (e) {
        return { ok: false, message: (e as Error).message }
      }
      state = { ...state, busy: label }
      orca.panels.post('sf.state', state)
      const r = await runSf(args, state.cwd ?? undefined, exec, timeoutMs)
      await doRefresh()
      return r.ok ? { ok: true, message: `${label}: done` } : { ok: false, message: `${label}: ${r.reason === 'sf-error' ? r.message : r.reason}` }
    }

    const find = (alias: string): OrgInfo | undefined => state.orgs.find((o) => o.alias === alias)
    const missing = (alias: string): ActionResult => ({ ok: false, message: `Unknown org "${alias}"` })

    orca.panels.handle('sf.state', () => state)
    orca.panels.handle('sf.refresh', () => refresh())
    orca.panels.handle('sf.setDefault', ({ alias }) =>
      queue(async () => (find(alias) ? act({ kind: 'setDefault', alias }, `Set default ${alias}`) : missing(alias)))
    )
    orca.panels.handle('sf.add', ({ alias, loginKind, url }) =>
      queue(() => act({ kind: 'add', alias, loginKind, url }, `Add ${alias}`, LOGIN_TIMEOUT_MS))
    )
    orca.panels.handle('sf.relogin', ({ alias }) =>
      queue(async () => {
        const org = find(alias)
        return org ? act({ kind: 'relogin', org }, `Re-login ${alias}`, LOGIN_TIMEOUT_MS) : missing(alias)
      })
    )
    orca.panels.handle('sf.logout', ({ alias }) => queue(async () => (find(alias) ? act({ kind: 'logout', alias }, `Remove login ${alias}`) : missing(alias))))
    orca.panels.handle('sf.delete', ({ alias, confirmAlias }) =>
      queue(async () => {
        const org = find(alias)
        return org ? act({ kind: 'delete', org, confirmAlias }, `Delete ${alias}`, 120_000) : missing(alias)
      })
    )
    orca.panels.handle('sf.removeExpired', () =>
      queue(async () => {
        const expired = state.orgs.filter((o) => o.type === 'expired')
        let failed = 0
        for (const o of expired) if (!(await act({ kind: 'logout', alias: o.alias }, `Remove login ${o.alias}`)).ok) failed++
        return { ok: failed === 0, message: `Removed ${expired.length - failed} of ${expired.length} expired logins` }
      })
    )

    orca.events.on('workspace.changed', () => void refresh())
    deactivate()
    timer = setInterval(() => void refresh(), REFRESH_MS)
    void refresh()
  }
}

export default createActivate()
