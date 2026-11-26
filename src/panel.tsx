// Salesforce Org Manager panel: current org card + org list + management actions.
import {
  atom, Badge, Button, Callout, Card, Field, Heading, Input, plugin, read, Row, Select, set, Stack, Text, update,
  type PanelContext
} from 'orca'
import { TYPE_LABEL, TYPE_TONE, type OrgInfo } from './org-model'
import type { ActionResult, SfState } from './protocol'

const state = atom<SfState | null>(null)
const message = atom<ActionResult | null>(null)
const confirmDelete = atom<string | null>(null)
const typedAlias = atom('')
const confirmLogout = atom<string | null>(null)
const confirmExpired = atom(false)
const addOpen = atom(false)
const addAlias = atom('')
const addKind = atom<'production' | 'sandbox' | 'custom'>('sandbox')
const addUrl = atom('')

export function setup(ctx: PanelContext): void {
  ctx.subscriptions.push(plugin.on('sf.state', (s) => set(state, s)))
  void plugin.request('sf.state').then((s) => set(state, s))
  void plugin.request('sf.refresh').then((s) => set(state, s))
}

async function run(job: Promise<ActionResult>): Promise<void> {
  const r = await job
  set(message, r)
  set(confirmDelete, null)
  set(confirmLogout, null)
  set(confirmExpired, false)
  set(typedAlias, '')
}

function CurrentOrg({ s }: { s: SfState }) {
  const def = s.orgs.find((o) => o.isProjectDefault)
  if (!s.ok) return <Callout tone="warning" title="Org: unknown">Could not read orgs: {s.error ?? 'unknown error'}</Callout>
  if (!def) return <Callout tone="neutral" title="No default org">This project has no target-org. Pick one below.</Callout>
  const tone = TYPE_TONE[def.type]
  return (
    <Callout tone={tone} title={def.type === 'production' ? `PRODUCTION · ${def.alias}` : `${def.alias} · ${TYPE_LABEL[def.type]}`}>
      <Stack gap="xs">
        <Text size="xs">{def.username}</Text>
        <Text size="xs" muted>{def.instanceUrl}</Text>
        <Text size="xs" muted>Project default{s.defaultSource ? ` (${s.defaultSource.toLowerCase()} config)` : ''}{s.cwd ? ` · ${s.cwd}` : ''}</Text>
      </Stack>
    </Callout>
  )
}

function OrgRow({ o, busy, cwd }: { o: OrgInfo; busy: boolean; cwd: string }) {
  const deleting = read(confirmDelete) === o.alias
  const loggingOut = read(confirmLogout) === o.alias
  const canDelete = o.type === 'sandbox' || o.type === 'scratch'
  return (
    <Card title={o.alias} description={o.username}>
      <Stack gap="xs">
        <Row gap="xs" wrap>
          <Badge tone={TYPE_TONE[o.type]}>{TYPE_LABEL[o.type]}</Badge>
          {o.isProjectDefault ? <Badge tone="accent">DEFAULT</Badge> : null}
          <Badge tone={o.connected ? 'success' : 'warning'}>{o.connected ? 'Connected' : 'Not connected'}</Badge>
        </Row>
        <Row gap="xs" wrap>
          {!o.isProjectDefault && o.connected ? (
            <Button size="sm" disabled={busy} onPress={() => run(plugin.request('sf.setDefault', { alias: o.alias, cwd }))}>Set default</Button>
          ) : null}
          <Button size="sm" variant="ghost" disabled={busy} onPress={() => run(plugin.request('sf.relogin', { alias: o.alias }))}>
            {o.connected ? 'Re-login' : 'Re-login (expired)'}
          </Button>
          <Button size="sm" variant="ghost" disabled={busy} onPress={() => set(confirmLogout, o.alias)}>Remove login</Button>
          {canDelete ? (
            <Button size="sm" variant="ghost" tone="danger" disabled={busy} onPress={() => set(confirmDelete, o.alias)}>Delete org…</Button>
          ) : null}
        </Row>
        {loggingOut ? (
          <Callout tone="warning" title={`Remove local login for ${o.alias}?`}>
            <Text size="xs">Only forgets the login on this machine. The org itself is not touched.</Text>
            <Row gap="xs">
              <Button size="sm" tone="danger" onPress={() => run(plugin.request('sf.logout', { alias: o.alias }))}>Remove login</Button>
              <Button size="sm" variant="ghost" onPress={() => set(confirmLogout, null)}>Cancel</Button>
            </Row>
          </Callout>
        ) : null}
        {deleting ? (
          <Callout tone="danger" title={`Delete ${o.alias} permanently?`}>
            <Stack gap="xs">
              <Text size="xs">This destroys the {TYPE_LABEL[o.type]} org in Salesforce. Type the alias to confirm.</Text>
              <Input label="Alias" value={read(typedAlias)} placeholder={o.alias} onChange={(v) => set(typedAlias, v)} />
              <Row gap="xs">
                <Button size="sm" tone="danger" disabled={read(typedAlias) !== o.alias}
                  onPress={() => run(plugin.request('sf.delete', { alias: o.alias, confirmAlias: read(typedAlias) }))}>Delete org</Button>
                <Button size="sm" variant="ghost" onPress={() => { set(confirmDelete, null); set(typedAlias, '') }}>Cancel</Button>
              </Row>
            </Stack>
          </Callout>
        ) : null}
      </Stack>
    </Card>
  )
}

function AddOrg({ busy }: { busy: boolean }) {
  if (!read(addOpen)) return <Button icon="add" onPress={() => set(addOpen, true)}>Add org</Button>
  const kind = read(addKind)
  const alias = read(addAlias).trim()
  const valid = alias !== '' && !alias.startsWith('-') && (kind !== 'custom' || /^https:\/\/\S+$/.test(read(addUrl)))
  return (
    <Card title="Add org">
      <Stack gap="xs">
        <Input label="Alias" value={read(addAlias)} onChange={(v) => set(addAlias, v)} />
        <Select label="Login" value={kind} onChange={(v) => set(addKind, v as 'production' | 'sandbox' | 'custom')}
          options={[{ value: 'sandbox', label: 'Sandbox (test.salesforce.com)' }, { value: 'production', label: 'Production / Dev Edition (login.salesforce.com)' }, { value: 'custom', label: 'Custom domain…' }]} />
        {kind === 'custom' ? <Input label="Instance URL" placeholder="https://acme.my.salesforce.com" value={read(addUrl)} onChange={(v) => set(addUrl, v)} /> : null}
        <Row gap="xs">
          <Button disabled={!valid || busy} onPress={async () => {
            await run(plugin.request('sf.add', { alias, loginKind: kind, url: read(addUrl) }))
            set(addOpen, false); set(addAlias, ''); set(addUrl, '')
          }}>Log in via browser</Button>
          <Button variant="ghost" onPress={() => set(addOpen, false)}>Cancel</Button>
        </Row>
      </Stack>
    </Card>
  )
}

export default function Panel() {
  const s = read(state)
  const msg = read(message)
  if (!s) return <Text muted>Loading orgs…</Text>
  const busy = s.busy !== null || !s.ok
  const live = s.orgs.filter((o) => o.type !== 'expired')
  const expired = s.orgs.filter((o) => o.type === 'expired')
  return (
    <Stack gap="md">
      <Row justify="between">
        <Heading level={2}>Salesforce Orgs</Heading>
        <Button size="sm" variant="ghost" icon="refresh" tooltip="Refresh" disabled={busy} onPress={() => run(plugin.request('sf.refresh').then((n) => { set(state, n); return { ok: true, message: 'Refreshed' } }))} />
      </Row>
      <CurrentOrg s={s} />
      {s.busy ? <Text muted size="xs">{s.busy}… (a browser window may open)</Text> : null}
      {msg ? <Callout tone={msg.ok ? 'success' : 'danger'}>{msg.message}</Callout> : null}
      <Stack gap="xs">{live.map((o) => <OrgRow key={o.username} o={o} busy={busy} cwd={s.cwd ?? ''} />)}</Stack>
      <AddOrg busy={busy} />
      {expired.length > 0 ? (
        <Stack gap="xs">
          <Row justify="between">
            <Heading level={3}>Expired ({expired.length})</Heading>
            <Button size="sm" variant="ghost" tone="danger" disabled={busy} onPress={() => set(confirmExpired, true)}>Remove all expired</Button>
          </Row>
          {read(confirmExpired) ? (
            <Callout tone="warning" title={`Remove ${expired.length} expired logins?`}>
              <Stack gap="xs">
                <Text size="xs">{expired.map((o) => o.alias).join(', ')}</Text>
                <Row gap="xs">
                  <Button size="sm" tone="danger" onPress={() => run(plugin.request('sf.removeExpired'))}>Remove logins</Button>
                  <Button size="sm" variant="ghost" onPress={() => set(confirmExpired, false)}>Cancel</Button>
                </Row>
              </Stack>
            </Callout>
          ) : null}
          {expired.map((o) => <OrgRow key={o.username} o={o} busy={busy} cwd={s.cwd ?? ''} />)}
        </Stack>
      ) : null}
      <Text muted size="xs">Checked {s.checkedAt ? new Date(s.checkedAt).toLocaleTimeString() : '–'}. Default is stored in this project's .sf/config.json.</Text>
    </Stack>
  )
}
