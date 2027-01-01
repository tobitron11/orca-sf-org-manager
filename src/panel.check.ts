// Scenarios for `orca plugin check` and `orca plugin shot --scenario`. `fresh` reads the real `sf`
// state read-only; the `demo-*` scenarios use made-up orgs for the README screenshots.
import { defineCheck } from 'orca/testing'
import type { OrgInfo } from './org-model'
import type { SfState } from './protocol'

const org = (alias: string, type: OrgInfo['type'], host: string, o: Partial<OrgInfo> = {}): OrgInfo => ({
  alias, type, username: `dev@${alias}.example.com`, instanceUrl: `https://${host}.my.salesforce.com`, connected: type !== 'expired', isProjectDefault: false, ...o
})

const ORGS: OrgInfo[] = [
  org('acme-uat', 'sandbox', 'acme--uat.sandbox', { isProjectDefault: true }),
  org('acme-prod', 'production', 'acme'),
  org('feature-login', 'scratch', 'speed-flow-4821.scratch'),
  org('demo-org', 'devedition', 'orgfarm-7a3c1e')
]
const EXPIRED: OrgInfo[] = [org('old-trial', 'expired', 'trailsignup-93b2'), org('spring-dev', 'expired', 'spring-dev-ed')]

const state = (o: Partial<SfState> = {}): SfState => ({
  ok: true, orgs: [...ORGS, ...EXPIRED], defaultAlias: 'acme-uat', defaultSource: 'Local', targetOrg: 'acme-uat',
  checkedAt: Date.parse('2027-01-01T09:41:00'), cwd: '/work/acme-crm', error: null, busy: null, cancellable: false, isProject: true, ...o
})

const demo = (s: SfState) => ({ requests: { 'sf.state': s, 'sf.refresh': s } })
const prod = state({
  orgs: [{ ...ORGS[1], isProjectDefault: true }, { ...ORGS[0], isProjectDefault: false }, ...ORGS.slice(2), ...EXPIRED],
  defaultAlias: 'acme-prod', targetOrg: 'acme-prod'
})

export default defineCheck({
  fresh: {},
  demo: demo(state()),
  'demo-production': demo(prod),
  'demo-not-project': demo(state({ isProject: false, defaultAlias: null, targetOrg: null, defaultSource: null, orgs: [...ORGS.map((o) => ({ ...o, isProjectDefault: false })), ...EXPIRED] }))
})
