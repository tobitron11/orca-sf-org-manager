// Runs the `sf` CLI as a plain child process (the worker is a trusted Node process).
import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'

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
 */
export function resolveWindowsSf(
  env: Record<string, string | undefined>,
  exists: (p: string) => boolean
): { file: string; prefix: string[] } | null {
  const dirs = (env.PATH ?? env.Path ?? '').split(';').filter(Boolean)
  for (const dir of dirs) {
    if (!exists(join(dir, 'sf.cmd'))) continue
    const layouts = [
      { run: join(dir, 'node_modules', '@salesforce', 'cli', 'bin', 'run.js'), node: join(dir, 'node.exe') }, // npm -g
      { run: join(dir, '..', 'client', 'bin', 'run.js'), node: join(dir, '..', 'client', 'bin', 'node.exe') } // installer
    ]
    for (const l of layouts) {
      if (exists(l.run)) return { file: exists(l.node) ? l.node : 'node', prefix: ['--no-deprecation', l.run] }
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
