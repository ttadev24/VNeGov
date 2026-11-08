// ============================================================================
// VNeGov — Chính Quyền Số
// Copyright (C) 2026  HUTECH-FOSS 2026
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at
//
//     http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.
//
// SPDX-License-Identifier: Apache-2.0
// For more information, visit: https://github.com/ttadev24/VNeGov
// ============================================================================
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { X509Certificate, createHash } from 'node:crypto'
import {
  pemToDerB64, derB64ToPem, chainsTo, createSigner, cnOf, trustRoots, ensureConfig, ensureProvinceCa, ensureLeaf, ownsRoot, renewPublisher,
} from './pki.js'

const fx = (name) => readFileSync(new URL(`./fixtures/pki/${name}.pem`, import.meta.url), 'utf8')
const ROOT = fx('goc')
const FOREIGN = fx('goc-la')
const CA = fx('tinh-hcm')
const CSR = fx('tinh-hcm-csr')
const LEAF = fx('nha-phat-hanh-hcm')
const DAY = 24 * 3600 * 1000

// Fake OpenBao: `reads` answers GETs (missing path = 404 = null), `on` answers writes; every write is recorded.
function fakeVault({ reads = {}, on = {} } = {}) {
  const writes = []
  return {
    writes,
    reads,
    read: async (path) => (typeof reads[path] === 'function' ? reads[path]() : reads[path] ?? null),
    write: async (path, body = {}) => {
      writes.push({ path, body })
      return (typeof on[path] === 'function' ? on[path](body) : on[path]) ?? {}
    },
  }
}

test('pemToDerB64 and derB64ToPem round-trip the fixture root', () => {
  const b64 = pemToDerB64(ROOT)
  assert.match(b64, /^[A-Za-z0-9+/=]+$/)
  assert.equal(derB64ToPem(b64), ROOT)
})

test('chainsTo accepts province CA + publisher leaf to the fixture root', () => {
  assert.equal(chainsTo([LEAF, CA], [ROOT]), true)
  assert.equal(chainsTo([CA], [FOREIGN, ROOT]), true)
  // A chain that also carries the root itself is fine.
  assert.equal(chainsTo([LEAF, CA, ROOT], [ROOT]), true)
})

test('chainsTo rejects a chain to a foreign root', () => {
  assert.equal(chainsTo([LEAF, CA], [FOREIGN]), false)
  assert.equal(chainsTo([LEAF], [ROOT]), false) // missing link
  assert.equal(chainsTo([CA, LEAF], [ROOT]), false) // wrong order
  assert.equal(chainsTo([], [ROOT]), false)
  assert.equal(chainsTo(['not a pem'], [ROOT]), false)
})

test('chainsTo rejects an issuer that is not a CA, even without keyUsage', () => {
  const root2 = fx('goc-2')
  const notCa = fx('la-khong-ca') // CA:false, no keyUsage, issued by root2
  const underLeaf = fx('cap-boi-la') // signed with notCa's key
  assert.equal(chainsTo([notCa], [root2]), true)
  assert.equal(chainsTo([underLeaf, notCa], [root2]), false)
  // A non-CA certificate cannot act as a trust root either.
  assert.equal(chainsTo([underLeaf], [notCa]), false)
})

test('chainsTo rejects an expired certificate', () => {
  const after = new Date(new X509Certificate(LEAF).validTo).getTime() + DAY
  assert.equal(chainsTo([LEAF, CA], [ROOT], new Date(after)), false)
})

test('ensureProvinceCa does nothing when pki-tinh already has a CA', async () => {
  const vault = fakeVault({
    reads: {
      'pki-tinh/issuers?list=true': { data: { keys: ['id-1'] } },
      'pki-tinh/issuer/default': { data: { certificate: CA, ca_chain: [CA, ROOT] } },
    },
  })
  const got = await ensureProvinceCa(vault, { instanceId: 'hcm', instanceName: 'TP.HCM', roots: [ROOT] })
  assert.equal(vault.writes.length, 0)
  assert.deepEqual(got, { certPem: CA, chainPems: [ROOT] })
})

test('ensureProvinceCa signs locally without federation', async () => {
  const vault = fakeVault({
    on: {
      'pki-tinh/intermediate/generate/internal': { data: { csr: CSR } },
      'pki-root/root/sign-intermediate': { data: { certificate: CA, issuing_ca: ROOT, ca_chain: [ROOT] } },
    },
  })
  const got = await ensureProvinceCa(vault, { instanceId: 'hcm', instanceName: 'TP.HCM', roots: [ROOT] })
  assert.deepEqual(vault.writes.map((w) => w.path), [
    'pki-tinh/intermediate/generate/internal',
    'pki-root/root/sign-intermediate',
    'pki-tinh/intermediate/set-signed',
  ])
  assert.deepEqual(vault.writes[0].body, {
    common_name: 'CA TP.HCM (mô phỏng)', uri_sans: 'urn:vnegov:tinh:hcm', key_type: 'ec', key_bits: 256,
  })
  assert.deepEqual(vault.writes[1].body, {
    csr: CSR, common_name: 'CA TP.HCM (mô phỏng)', uri_sans: 'urn:vnegov:tinh:hcm',
    ttl: '43800h', format: 'pem', use_csr_values: false, max_path_length: '0',
  })
  assert.equal(vault.writes[2].body.certificate, [CA, ROOT].join('\n'))
  assert.deepEqual(got, { certPem: CA, chainPems: [ROOT] })
})

const FEDERATION = { url: 'http://quoc-gia-bao:8200', roleId: 'fed-role', secretId: 'fed-secret' }

// Fake national OpenBao: the AppRole login answers a token, sign-intermediate answers `sign`.
function nationalFetch(sign = { ok: true, status: 200, json: async () => ({ data: { certificate: CA, ca_chain: [ROOT] } }) }) {
  const calls = []
  const fetch = async (url, opts) => {
    calls.push({ url, ...opts })
    if (url.endsWith('/auth/approle/login')) {
      return { ok: true, status: 200, json: async () => ({ auth: { client_token: 'fed-tok' } }) }
    }
    return typeof sign === 'function' ? sign() : sign
  }
  return { calls, fetch }
}

test('ensureProvinceCa logs in to the national source with its AppRole, then asks it to sign', async () => {
  const vault = fakeVault({ on: { 'pki-tinh/intermediate/generate/internal': { data: { csr: CSR } } } })
  const { calls, fetch } = nationalFetch()
  await ensureProvinceCa(vault, { instanceId: 'hcm', instanceName: 'TP.HCM', roots: [ROOT], federation: FEDERATION, fetch })
  assert.deepEqual(calls.map((c) => c.url), [
    'http://quoc-gia-bao:8200/v1/auth/approle/login',
    'http://quoc-gia-bao:8200/v1/pki-root/root/sign-intermediate',
  ])
  assert.deepEqual(JSON.parse(calls[0].body), { role_id: 'fed-role', secret_id: 'fed-secret' })
  assert.equal(calls[1].headers['X-Vault-Token'], 'fed-tok')
  // Exactly the parameters the policy of federation.hcl allows and requires; any other one gets 403.
  assert.deepEqual(JSON.parse(calls[1].body), {
    csr: CSR, common_name: 'CA TP.HCM (mô phỏng)', uri_sans: 'urn:vnegov:tinh:hcm',
    ttl: '43800h', format: 'pem', use_csr_values: false, max_path_length: '0',
  })
  assert.deepEqual(vault.writes.map((w) => w.path), [
    'pki-tinh/intermediate/generate/internal', 'pki-tinh/intermediate/set-signed',
  ])
})

test('ensureProvinceCa refuses a federation certificate that does not chain to TRUST_ROOTS', async () => {
  const vault = fakeVault({ on: { 'pki-tinh/intermediate/generate/internal': { data: { csr: CSR } } } })
  const { fetch } = nationalFetch()
  await assert.rejects(
    ensureProvinceCa(vault, { instanceId: 'hcm', instanceName: 'TP.HCM', roots: [FOREIGN], federation: FEDERATION, fetch }),
    { message: 'Chứng thư CA tỉnh do Nguồn quốc gia trả về không lên được gốc tin cậy trong TRUST_ROOTS' },
  )
  assert.ok(!vault.writes.some((w) => w.path === 'pki-tinh/intermediate/set-signed'))
})

const noSecret = (e) => e.message.includes('BAO_FEDERATION_URL') && !/fed-secret|fed-role|fed-tok/.test(e.message)

test('ensureProvinceCa reports an unreachable national source by BAO_FEDERATION_URL, without the secret', async () => {
  const vault = fakeVault({ on: { 'pki-tinh/intermediate/generate/internal': { data: { csr: CSR } } } })
  const fetch = async () => { throw new TypeError('fetch failed') }
  await assert.rejects(
    ensureProvinceCa(vault, { instanceId: 'hcm', instanceName: 'TP.HCM', roots: [ROOT], federation: FEDERATION, fetch }),
    noSecret,
  )
})

test('ensureProvinceCa reports a refused AppRole login without the secret', async () => {
  const vault = fakeVault({ on: { 'pki-tinh/intermediate/generate/internal': { data: { csr: CSR } } } })
  const fetch = async () => ({ ok: false, status: 400, json: async () => ({ errors: ['invalid role or secret ID'] }) })
  await assert.rejects(
    ensureProvinceCa(vault, { instanceId: 'hcm', instanceName: 'TP.HCM', roots: [ROOT], federation: FEDERATION, fetch }),
    (e) => noSecret(e) && e.message.includes('400'),
  )
})

test('ensureProvinceCa reports a refused signing without the secret', async () => {
  const vault = fakeVault({ on: { 'pki-tinh/intermediate/generate/internal': { data: { csr: CSR } } } })
  const { fetch } = nationalFetch({ ok: false, status: 403, json: async () => ({ errors: ['permission denied'] }) })
  await assert.rejects(
    ensureProvinceCa(vault, { instanceId: 'hcm', instanceName: 'TP.HCM', roots: [ROOT], federation: FEDERATION, fetch }),
    (e) => noSecret(e) && e.message.includes('403'),
  )
  assert.ok(!vault.writes.some((w) => w.path === 'pki-tinh/intermediate/set-signed'))
})

// Transit key whose state follows the writes: create, rotate, set-certificate.
function leafVault() {
  const key = { latest_version: 0, keys: {} }
  const vault = fakeVault({
    reads: { 'transit/keys/nha-phat-hanh-hcm': () => (key.latest_version ? { data: structuredClone(key) } : null) },
    on: {
      'transit/keys/nha-phat-hanh-hcm': () => { key.latest_version = 1; key.keys[1] = { public_key: 'P1' } },
      'transit/keys/nha-phat-hanh-hcm/rotate': () => { key.latest_version += 1; key.keys[key.latest_version] = {} },
      'transit/keys/nha-phat-hanh-hcm/csr': { data: { csr: 'CSR' } },
      'pki-tinh/sign/vnegov-la': { data: { certificate: LEAF, issuing_ca: CA, ca_chain: [CA, ROOT] } },
      'transit/keys/nha-phat-hanh-hcm/set-certificate': (b) => { key.keys[key.latest_version].certificate_chain = b.certificate_chain },
    },
  })
  return { vault, key }
}
const LEAF_OPTS = {
  key: 'nha-phat-hanh-hcm', mount: 'pki-tinh', cn: 'Sở Tư pháp TP.HCM', uri: 'urn:vnegov:nha-phat-hanh:hcm', ttl: '17520h',
}

test('ensureLeaf issues once and is a no-op on the second call', async () => {
  const { vault } = leafVault()
  const first = await ensureLeaf(vault, LEAF_OPTS)
  assert.deepEqual(vault.writes.map((w) => w.path), [
    'transit/keys/nha-phat-hanh-hcm',
    'transit/keys/nha-phat-hanh-hcm/csr',
    'pki-tinh/sign/vnegov-la',
    'transit/keys/nha-phat-hanh-hcm/set-certificate',
  ])
  assert.deepEqual(vault.writes[0].body, { type: 'ecdsa-p256' })
  assert.deepEqual(vault.writes[2].body, {
    csr: 'CSR', common_name: 'Sở Tư pháp TP.HCM', uri_sans: 'urn:vnegov:nha-phat-hanh:hcm', ttl: '17520h',
  })
  assert.equal(vault.writes[3].body.certificate_chain, [LEAF, CA, ROOT].join('\n'))
  assert.deepEqual(first, { certPem: LEAF, chainPems: [CA, ROOT] })

  const n = vault.writes.length
  const second = await ensureLeaf(vault, LEAF_OPTS)
  assert.equal(vault.writes.length, n)
  assert.equal(second.certPem.trim(), LEAF.trim())
  assert.equal(second.chainPems.length, 2)
})

test('ensureLeaf rotates and reissues when the certificate expires within 30 days', async () => {
  const { vault, key } = leafVault()
  await ensureLeaf(vault, LEAF_OPTS)
  const n = vault.writes.length
  const validTo = new Date(new X509Certificate(LEAF).validTo).getTime()

  await ensureLeaf(vault, { ...LEAF_OPTS, now: new Date(validTo - 31 * DAY) })
  assert.equal(vault.writes.length, n, '31 days left: keep')

  await ensureLeaf(vault, { ...LEAF_OPTS, now: new Date(validTo - 10 * DAY) })
  assert.deepEqual(vault.writes.slice(n).map((w) => w.path), [
    'transit/keys/nha-phat-hanh-hcm/rotate',
    'transit/keys/nha-phat-hanh-hcm/csr',
    'pki-tinh/sign/vnegov-la',
    'transit/keys/nha-phat-hanh-hcm/set-certificate',
  ])
  assert.equal(key.latest_version, 2)
  assert.ok(key.keys[2].certificate_chain)
})

test('renewPublisher keeps the signer while the certificate lasts and builds a new one once renewed', async () => {
  const { vault, key } = leafVault()
  const env = { INSTANCE_ID: 'hcm', INSTANCE_NAME: 'TP.HCM' }
  const publisher = await ensureLeaf(vault, LEAF_OPTS)
  const signer = createSigner(vault, { key: 'nha-phat-hanh-hcm', leaf: publisher, rootPems: [ROOT] })
  const pki = { rootPems: [ROOT], publisher, signer }
  const kept = await renewPublisher(vault, env, pki)
  assert.deepEqual([kept.renewed, kept.signer], [false, signer])

  // The stored certificate ends within 30 days: OpenBao issues a new one on a new key version.
  key.keys[1].certificate_chain = [fx('nha-phat-hanh-hcm-het-han'), CA, ROOT].join('\n')
  const old = { ...pki, publisher: { certPem: fx('nha-phat-hanh-hcm-het-han'), chainPems: [CA, ROOT] } }
  const renewed = await renewPublisher(vault, env, old)
  assert.equal(renewed.renewed, true)
  assert.equal(key.latest_version, 2)
  assert.equal(renewed.publisher.certPem, LEAF)
  assert.equal(renewed.signer.notAfter, new Date(new X509Certificate(LEAF).validTo).toISOString())
  assert.equal(renewed.signer.chainPem, `${LEAF.trim()}\n${CA.trim()}\n`)
})

test('trustRoots reads TRUST_ROOTS before the local root', async () => {
  const vault = fakeVault({ reads: { 'pki-root/cert/ca': { data: { certificate: FOREIGN } } } })
  const env = { TRUST_ROOTS: `${pemToDerB64(ROOT)}, ${pemToDerB64(FOREIGN)}` }
  assert.deepEqual(await trustRoots(env, vault), [ROOT, FOREIGN])
  assert.deepEqual(await trustRoots({ TRUST_ROOTS: '' }, vault), [FOREIGN])
  await assert.rejects(trustRoots({}, fakeVault()), /TRUST_ROOTS/)
  await assert.rejects(trustRoots({ TRUST_ROOTS: 'abc' }, vault), /TRUST_ROOTS/)
})

test('the local root comes back in the same bytes as one from TRUST_ROOTS', async () => {
  // OpenBao returns the PEM without a trailing newline.
  const vault = fakeVault({ reads: { 'pki-root/cert/ca': { data: { certificate: ROOT.trimEnd() } } } })
  assert.deepEqual(await trustRoots({}, vault), await trustRoots({ TRUST_ROOTS: pemToDerB64(ROOT) }, vault))
})

test('ensureConfig writes the pki-tinh role and CRL URL on every call, and pki-root only when the instance owns the root', async () => {
  const role = (uris) => ({
    allow_any_name: true, enforce_hostnames: false, allowed_uri_sans: uris, key_type: 'any',
    key_usage: ['DigitalSignature'], ext_key_usage: [], server_flag: false, client_flag: false,
    use_csr_common_name: false, use_csr_sans: false, max_ttl: '17520h',
  })
  // A province CA issues only its own names; the root issues only the national publisher.
  const dongNai = ['urn:vnegov:nha-phat-hanh:dong-nai', 'urn:vnegov:co-quan:dong-nai:*', 'urn:vnegov:nguoi-ky:dong-nai:*']
  const province = fakeVault()
  const own = 'http://app-dong-nai:8000/pki/crl/tinh.crl' // what compose.instance.yml sets as PKI_CRL_URL
  await ensureConfig(province, { instanceId: 'dong-nai', ownsRoot: false, crlUrl: own })
  await ensureConfig(province, { instanceId: 'dong-nai', ownsRoot: false, crlUrl: own })
  assert.deepEqual(province.writes.slice(0, 2), [
    { path: 'pki-tinh/roles/vnegov-la', body: role(dongNai) },
    { path: 'pki-tinh/config/urls', body: { crl_distribution_points: ['http://app-dong-nai:8000/pki/crl/tinh.crl'] } },
  ])
  assert.deepEqual(province.writes.slice(2), province.writes.slice(0, 2))

  const national = fakeVault()
  await ensureConfig(national, { instanceId: 'hcm', ownsRoot: true, rootCrlUrl: 'http://quoc-gia:8000/pki/crl/goc.crl' })
  assert.deepEqual(national.writes[0], {
    path: 'pki-tinh/roles/vnegov-la',
    body: role(['urn:vnegov:nha-phat-hanh:hcm', 'urn:vnegov:co-quan:hcm:*', 'urn:vnegov:nguoi-ky:hcm:*']),
  })
  assert.deepEqual(national.writes.slice(2), [
    { path: 'pki-root/roles/vnegov-la', body: role(['urn:vnegov:nha-phat-hanh:quoc-gia']) },
    { path: 'pki-root/config/urls', body: { crl_distribution_points: ['http://quoc-gia:8000/pki/crl/goc.crl'] } },
    { path: 'pki-root/config/crl', body: { expiry: '720h' } },
  ])
  // Without the addresses a single instance points at its own app, which serves both lists.
  const single = fakeVault()
  await ensureConfig(single, { instanceId: 'hcm', ownsRoot: true })
  assert.deepEqual(single.writes.filter((w) => w.path.endsWith('config/urls')).map((w) => w.body.crl_distribution_points[0]),
    ['http://app:8000/pki/crl/tinh.crl', 'http://app:8000/pki/crl/goc.crl'])
})

test('ownsRoot reads OPENBAO_OWNS_ROOT as OpenBao does', () => {
  for (const v of [undefined, '', 'true', 'TRUE', '1']) assert.equal(ownsRoot({ OPENBAO_OWNS_ROOT: v }), true, String(v))
  for (const v of ['false', 'False', 'FALSE', '0']) assert.equal(ownsRoot({ OPENBAO_OWNS_ROOT: v }), false, v)
})

test('ensureProvinceCa names the federation settings when a province has no way to be signed', async () => {
  const vault = fakeVault()
  await assert.rejects(
    ensureProvinceCa(vault, { instanceId: 'dong-nai', instanceName: 'Đồng Nai', roots: [ROOT], ownsRoot: false }),
    (e) => ['OPENBAO_OWNS_ROOT=false', 'BAO_FEDERATION_URL', 'BAO_FEDERATION_ROLE_ID', 'BAO_FEDERATION_SECRET_ID']
      .every((k) => e.message.includes(k)),
  )
  assert.equal(vault.writes.length, 0)
})

// Federation result checks: each wrong certificate is refused before set-signed.
async function refused(certificate, message) {
  const vault = fakeVault({ on: { 'pki-tinh/intermediate/generate/internal': { data: { csr: CSR } } } })
  const { fetch } = nationalFetch({ ok: true, status: 200, json: async () => ({ data: { certificate, ca_chain: [ROOT] } }) })
  await assert.rejects(
    ensureProvinceCa(vault, { instanceId: 'hcm', instanceName: 'TP.HCM', roots: [ROOT], federation: FEDERATION, fetch }),
    message,
  )
  assert.ok(!vault.writes.some((w) => w.path === 'pki-tinh/intermediate/set-signed'))
}

test('federation result that is not a CA is refused before set-signed', async () => {
  await refused(LEAF, /không phải CA/)
})

test('federation result with another URI SAN is refused', async () => {
  await refused(ROOT, /urn:vnegov:tinh:hcm/) // a CA, but with no tinh SAN
})

test('federation result whose key differs from the CSR is refused', async () => {
  const vault = fakeVault({ on: { 'pki-tinh/intermediate/generate/internal': { data: { csr: fx('csr-khac-khoa') } } } })
  const { fetch } = nationalFetch() // answers CA, whose key is not the one in the CSR
  await assert.rejects(
    ensureProvinceCa(vault, { instanceId: 'hcm', instanceName: 'TP.HCM', roots: [ROOT], federation: FEDERATION, fetch }),
    /khoá công khai khác khoá/,
  )
  assert.ok(!vault.writes.some((w) => w.path === 'pki-tinh/intermediate/set-signed'))
})

test('federation network error keeps e.cause.code in the message', async () => {
  const vault = fakeVault({ on: { 'pki-tinh/intermediate/generate/internal': { data: { csr: CSR } } } })
  const fetch = async () => { throw new TypeError('fetch failed', { cause: { code: 'ECONNREFUSED' } }) }
  await assert.rejects(
    ensureProvinceCa(vault, { instanceId: 'hcm', instanceName: 'TP.HCM', roots: [ROOT], federation: FEDERATION, fetch }),
    /ECONNREFUSED/,
  )
})

test('chainsTo refuses a not-yet-valid certificate and an expired root', () => {
  assert.equal(chainsTo([LEAF, CA], [ROOT], new Date('2000-01-01')), false)
  assert.equal(chainsTo([LEAF, CA], [ROOT], new Date('2100-01-01')), false)
})

test('cnOf returns the UTF-8 common name', () => {
  assert.equal(cnOf(LEAF), 'Sở Tư pháp TP.HCM')
})

const SIG = 'MEUCIQDfake'
function signerVault(chain = [LEAF, CA, ROOT].join('\n')) {
  return fakeVault({
    reads: { 'transit/keys/k': { data: { latest_version: 2, keys: { 2: { certificate_chain: chain } } } } },
    on: { 'transit/sign/k/sha2-256': { data: { signature: `vault:v2:${SIG}` } } },
  })
}
const signerOpts = { key: 'k', leaf: { certPem: LEAF, chainPems: [CA, ROOT] }, rootPems: [ROOT] }

test('signer strips the vault prefix and sends a prehashed sha2-256 digest', async () => {
  const vault = signerVault()
  const bytes = Buffer.from('manifest')
  assert.equal(await createSigner(vault, signerOpts).sign(bytes), SIG)
  assert.deepEqual(vault.writes, [{
    path: 'transit/sign/k/sha2-256',
    body: { input: createHash('sha256').update(bytes).digest('base64'), prehashed: true, marshaling_algorithm: 'asn1' },
  }])
})

test('signer refuses when the latest key version has no certificate', async () => {
  for (const chain of ['', [CA, LEAF].join('\n')]) {
    const vault = signerVault(chain)
    await assert.rejects(createSigner(vault, signerOpts).sign(Buffer.from('x')), /Khoá ký chưa có chứng thư/)
    assert.equal(vault.writes.length, 0)
  }
})

test('signer chainPem leaves out the root', () => {
  const s = createSigner(signerVault(), signerOpts)
  assert.equal(s.chainPem, `${LEAF.trim()}\n${CA.trim()}\n`)
  assert.equal(s.cn, 'Sở Tư pháp TP.HCM')
  assert.equal(s.notAfter, new Date(new X509Certificate(LEAF).validTo).toISOString())
})

test('signer rejects a malformed transit reply with a clear error', async () => {
  for (const data of [{}, { signature: 'abc' }, { signature: 5 }]) {
    const vault = signerVault()
    vault.write = async () => ({ data })
    await assert.rejects(createSigner(vault, signerOpts).sign(Buffer.from('x')), /chữ ký sai định dạng/)
  }
})

test('ensureProvinceCa imports a CA signed by an outside root when the province has no federation', async () => {
  const vault = fakeVault()
  const got = await ensureProvinceCa(vault, { instanceId: 'hcm', instanceName: 'TP.HCM', roots: [ROOT], externalCa: fx('tinh-hcm'), ownsRoot: false })
  assert.deepEqual(vault.writes, [{ path: 'pki-tinh/intermediate/set-signed', body: { certificate: fx('tinh-hcm').trim() } }])
  assert.equal(got.certPem.trim(), fx('tinh-hcm').trim())
})

test('ensureProvinceCa refuses an outside CA for another province, a leaf, or a root it does not trust', async () => {
  const attempt = (externalCa, roots = [ROOT]) => ensureProvinceCa(fakeVault(), { instanceId: 'hcm', instanceName: 'TP.HCM', roots, externalCa, ownsRoot: false })
  await assert.rejects(attempt(fx('tinh-dong-nai')), /URI SAN phải đúng là urn:vnegov:tinh:hcm/)
  await assert.rejects(attempt(fx('nha-phat-hanh-hcm')), /không phải CA/)
  await assert.rejects(attempt(fx('tinh-hcm'), [FOREIGN]), /không lên được gốc tin cậy/)
  await assert.rejects(attempt('not a certificate'), /không đọc được chứng thư/)
})

test('a province with neither federation nor an outside CA is told both ways out', async () => {
  await assert.rejects(ensureProvinceCa(fakeVault(), { instanceId: 'hcm', instanceName: 'TP.HCM', roots: [ROOT], ownsRoot: false }),
    /BAO_FEDERATION_URL.*PROVINCE_CA_CERT_FILE/)
})
