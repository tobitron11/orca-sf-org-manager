// SPIKE (throwaway): can the worker run `sf` directly and drive the status bar?
import { execFile } from 'node:child_process'
import type { OrcaWorkerApi } from 'orca/worker'

function sf(args: string[], cwd?: string): Promise<{ stdout: string; stderr: string; code: number }> {
  return new Promise((resolve) => {
    execFile('sf', args, { cwd, timeout: 20000, maxBuffer: 10_000_000 }, (err, stdout, stderr) =>
      resolve({ stdout, stderr, code: err ? ((err as any).code ?? 1) : 0 })
    )
  })
}

export default function activate(orca: OrcaWorkerApi): void {
  const run = async () => {
    const ws = await orca.host.call('workspace.list')
    orca.log('workspaces: ' + JSON.stringify(ws.workspaces.map((w) => w.path)))
    const cwd = ws.workspaces.find((w) => w.path.includes('Capstone_Team7'))?.path
    const r = await sf(['org', 'list', '--json'], cwd)
    orca.log(`org list code=${r.code} stdoutLen=${r.stdout.length} stderr=${r.stderr.slice(0, 200)}`)
    const c = await sf(['config', 'get', 'target-org', '--json'], cwd)
    orca.log('config get: ' + c.stdout.slice(0, 300))
    await orca.host.call('statusBar.update', { id: 'sf-org', text: 'SF: spike ok', tone: 'success' })
    return `cwd=${cwd} orgs=${r.stdout.length}B target=${c.stdout.length}B`
  }
  orca.commands.register('sf-org.spike', run)
  orca.panels.handle('spike.run', run)
}
