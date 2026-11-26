import { assert, test } from 'orca/testing'
import { classifyOrg, parseOrgList, parseTargetOrg, statusFor } from './org-model'

const row = (o: Record<string, unknown>) => ({
  alias: 'x', username: 'x@x.com', isSandbox: false, isScratch: false, connectedStatus: 'Connected',
  instanceUrl: 'https://acme.my.salesforce.com', ...o
})
const list = (nonScratch: unknown[], scratch: unknown[] = []) => ({
  result: { nonScratchOrgs: nonScratch, scratchOrgs: scratch }
})

test('classifies orgs by flags, url and connection state', () => {
  assert.equal(classifyOrg(row({ isSandbox: true })), 'sandbox')
  assert.equal(classifyOrg(row({ instanceUrl: 'https://a--devpro.sandbox.my.salesforce.com' })), 'sandbox')
  assert.equal(classifyOrg(row({ isScratch: true })), 'scratch')
  assert.equal(classifyOrg(row({ instanceUrl: 'https://orgfarm-1.my.salesforce.com' })), 'devedition')
  assert.equal(classifyOrg(row({ instanceUrl: 'https://mindful-dev-ed.trailblaze.my.salesforce.com' })), 'devedition')
  assert.equal(classifyOrg(row({ instanceUrl: 'https://trailsignup-1.my.salesforce.com' })), 'devedition')
  assert.equal(classifyOrg(row({})), 'production')
  assert.equal(classifyOrg(row({ isSandbox: true, connectedStatus: 'DomainNotFoundError' })), 'expired')
  assert.equal(classifyOrg(row({ isSandbox: null, instanceUrl: undefined })), 'unknown')
})

test('parseOrgList marks the project default by alias or username', () => {
  const json = list([row({ alias: 'a' }), row({ alias: 'b', username: 'b@b.com' })])
  assert.equal(parseOrgList(json, 'b').find((o) => o.isProjectDefault)?.alias, 'b')
  assert.equal(parseOrgList(json, 'b@b.com').find((o) => o.isProjectDefault)?.alias, 'b')
  assert.equal(parseOrgList(json, null).some((o) => o.isProjectDefault), false)
})

test('parseOrgList merges scratch orgs, dedupes and keeps aliases with spaces', () => {
  const json = list([row({ alias: 'Data 360 Lab' })], [row({ alias: 's', username: 's@s.com', isScratch: true }), row({ alias: 'Data 360 Lab' })])
  const orgs = parseOrgList(json, null)
  assert.equal(orgs.length, 2)
  assert.equal(orgs[0].alias, 'Data 360 Lab')
})

test('parseOrgList tolerates garbage', () => {
  assert.deepEqual(parseOrgList(null, null), [])
  assert.deepEqual(parseOrgList({ result: {} }, null), [])
})

test('parseTargetOrg reads value and source, null when unset', () => {
  assert.deepEqual(parseTargetOrg({ result: [{ name: 'target-org', value: 'cap', location: 'Local' }] }), { value: 'cap', source: 'Local' })
  assert.deepEqual(parseTargetOrg({ result: [] }), { value: null, source: null })
  assert.deepEqual(parseTargetOrg(null), { value: null, source: null })
})

test('statusFor: production is danger and loud, sandbox success, expired warning', () => {
  const org = (o: object) => parseOrgList(list([row({ alias: 'p', ...o })]), 'p')
  const prod = statusFor(org({}), true)
  assert.equal(prod.tone, 'danger')
  assert.match(prod.text, /PRODUCTION/)
  const sb = statusFor(org({ isSandbox: true }), true)
  assert.equal(sb.tone, 'success')
  assert.match(sb.text, /p · Sandbox/)
  assert.equal(statusFor(org({ connectedStatus: 'DomainNotFoundError' }), true).tone, 'warning')
  assert.match(statusFor([], true).text, /No default org/)
  assert.match(statusFor([], false).text, /Org: unknown/)
})
