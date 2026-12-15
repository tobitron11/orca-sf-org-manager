// Runs the `sf` CLI as a plain child process (the worker is a trusted Node process).
import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { win32 } from 'node:path'

export type Exec = (
  file: string,
  args: string[],
  opts: { cwd?: string; timeoutMs: number; signal?: AbortSignal }
) => Promise<{ stdout: string; stderr: string; code: number | string }>

export type SfResult =
  | { ok: true; json: unknown }
  | { ok: false; reason: 'timeout' | 'bad-json' | 'sf-missing' | 'cancelled' }
  | { ok: false; reason: 'sf-error'; message: string }

/**
 * On Windows `sf` is an npm/installer `.cmd` shim, which execFile cannot start without a shell
 * (and a shell would re-parse user-typed aliases). Resolve the shim to `node <run.js>` instead.
 * Uses win32 path rules regardless of the host OS so the lookup is testable everywhere.
 */
export function resolveWindowsSf(
  env: Record<string, string | undefined>,
  exists: (p: string) => boolean
): { file: string; prefix: string[] } | null {
  const { join } = win32
  const dirs = (env.PATH ?? env.Path ?? '')
    .split(';')
    .map((d) => d.trim().replace(/^"(.*)"$/, '$1'))
    .filter(Boolean)
  const run = (node: string, script: string) => ({ file: node, prefix: ['--no-deprecation', script] })
  for (const dir of dirs) {
    if (!exists(join(dir, 'sf.cmd'))) continue
    // npm -g: <dir>\node_modules\@salesforce\cli\bin\run.js, node.exe next to the shim if present
    const npmRun = join(dir, 'node_modules', '@salesforce', 'cli', 'bin', 'run.js')
    if (exists(npmRun)) return run(exists(join(dir, 'node.exe')) ? join(dir, 'node.exe') : 'node', npmRun)
    // Installer: <root>\bin\sf.cmd + <root>\client\bin\{run.js,node.exe}. The installer's shim prefers an
    // auto-updated client in %LOCALAPPDATA%\sf\client, so do the same when that one is complete.
    const clients = [env.LOCALAPPDATA ? join(env.LOCALAPPDATA, 'sf', 'client', 'bin') : null, join(dir, '..', 'client', 'bin')]
    for (const bin of clients) {
      if (bin && exists(join(bin, 'run.js')) && exists(join(bin, 'node.exe'))) return run(join(bin, 'node.exe'), join(bin, 'run.js'))
    }
  }
  return null
}

let winSf: { file: string; prefix: string[] } | null = null // only successes are cached

export const defaultExec: Exec = (file, args, { cwd, timeoutMs, signal }) =>
  new Promise((resolve) => {
    if (process.platform === 'win32' && file === 'sf') {
      if (!winSf) winSf = resolveWindowsSf(process.env, existsSync)
      if (winSf) {
        args = [...winSf.prefix, ...args]
        file = winSf.file
      }
    }
    execFile(file, args, { cwd, timeout: timeoutMs, maxBuffer: 20_000_000, signal, windowsHide: true }, (err, stdout, stderr) => {
      const e = err as (NodeJS.ErrnoException & { killed?: boolean }) | null
      const code = !e ? 0 : signal?.aborted ? 'ABORTED' : e.killed ? 'ETIMEDOUT' : typeof e.code === 'string' ? e.code : (e.code ?? 1)
      resolve({ stdout: String(stdout), stderr: String(stderr), code })
    })
  })

/** Appends `--json`; stdout must parse as JSON, warnings on stderr are ignored. */
export async function runSf(args: string[], cwd: string | undefined, exec: Exec = defaultExec, timeoutMs = 20_000, signal?: AbortSignal): Promise<SfResult> {
  const r = await exec('sf', [...args, '--json'], { cwd, timeoutMs, signal })
  if (signal?.aborted || r.code === 'ABORTED') return { ok: false, reason: 'cancelled' }
  if (r.code === 'ENOENT') return { ok: false, reason: 'sf-missing' }
  if (r.code === 'ETIMEDOUT') return { ok: false, reason: 'timeout' }
  let json: unknown
  try {
    json = JSON.parse(r.stdout)
  } catch {
    return { ok: false, reason: 'bad-json' }
  }
  if (r.code !== 0) {
    const message = (json as { message?: unknown } | null)?.message
    return { ok: false, reason: 'sf-error', message: typeof message === 'string' ? message : `sf exited with ${r.code}` }
  }
  return { ok: true, json }
}
