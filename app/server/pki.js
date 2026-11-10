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
import { readFileSync } from 'node:fs'
import { X509Certificate, createHash } from 'node:crypto'
import { createVault } from './vault.js'

const TIMEOUT_MS = 10_000
const RENEW_BEFORE_MS = 30 * 24 * 3600 * 1000
const PEM_RE = /-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/g

const leafRole = (uris) => ({
  allow_any_name: true,
  enforce_hostnames: false,
  allowed_uri_sans: uris,
  key_type: 'any',
  key_usage: ['DigitalSignature'],
  ext_key_usage: [],
  // Both default to true and would add serverAuth/clientAuth: a signing certificate needs neither.
  server_flag: false,
  client_flag: false,
  use_csr_common_name: false,
  use_csr_sans: false,
  max_ttl: '17520h',
})

export function pemToDerB64(pem) {
  return pem.replace(/-----(BEGIN|END) CERTIFICATE-----/g, '').replace(/\s+/g, '')
}

export function derB64ToPem(b64) {
  return `-----BEGIN CERTIFICATE-----\n${b64.match(/.{1,64}/g).join('\n')}\n-----END CERTIFICATE-----\n`
}

const splitPems = (bundle) => bundle?.match(PEM_RE) ?? []
const samePem = (a, b) => pemToDerB64(a) === pemToDerB64(b)

// X509Certificate.subject is "CN=...\nO=..." lines; Node already decodes UTF-8.
export const cnOf = (pem) => new X509Certificate(pem).subject.match(/^CN=(.*)$/m)?.[1] ?? ''

// What OpenBao hands back for a CA that a province asked a root to sign must be that province's CA, for that CSR.
function checkProvinceCa(pem, csrPem, instanceId) {
  const cert = new X509Certificate(pem)
  const uris = (cert.subjectAltName ?? '').split(',').map((s) => s.trim()).filter((s) => s.startsWith('URI:'))
  const want = `urn:vnegov:tinh:${instanceId}`
  const csrDer = Buffer.from(csrPem.replace(/-----(BEGIN|END) CERTIFICATE REQUEST-----/g, '').replace(/\s+/g, ''), 'base64')
  const spki = cert.publicKey.export({ type: 'spki', format: 'der' })
  if (cert.ca !== true) return 'không phải CA'
  if (uris.length !== 1 || uris[0] !== `URI:${want}`) return `URI SAN phải đúng là ${want}`
  if (!csrDer.length || csrDer.indexOf(spki) < 0) return 'khoá công khai khác khoá trong yêu cầu ký (CSR) của tỉnh'
  return null
}

// Each certificate is issued by the next one, the last one by a trusted root, all valid at `now`.
export function chainsTo(chainPems, rootPems, now = new Date()) {
  try {
    const chain = chainPems.map((p) => new X509Certificate(p))
    const roots = rootPems.map((p) => new X509Certificate(p))
    const live = (c) => new Date(c.validFrom) <= now && now <= new Date(c.validTo)
    // checkIssued ignores basicConstraints when keyUsage is absent, so require CA:true explicitly.
    const issued = (c, by) => by.ca === true && c.checkIssued(by) && c.verify(by.publicKey)
    if (!chain.length || !chain.every(live)) return false
    for (let i = 0; i < chain.length - 1; i++) if (!issued(chain[i], chain[i + 1])) return false
    return roots.some((r) => live(r) && issued(chain.at(-1), r))
  } catch {
    return false
  }
}

export async function trustRoots(env, vault) {
  const listed = (env.TRUST_ROOTS ?? '').split(',').map((s) => s.trim()).filter(Boolean)
  if (listed.length) {
    return listed.map((b64) => {
      const pem = derB64ToPem(b64)
      try {
        new X509Certificate(pem)
      } catch {
        throw new Error('TRUST_ROOTS có giá trị không phải chứng thư (base64 của DER, ngăn bằng dấu phẩy)')
      }
      return pem
    })
  }
  // A province without its own root has no pki-root mount: OpenBao answers 4xx, not 404.
  const res = await vault.read('pki-root/cert/ca').catch((e) => {
    if (e.status >= 400 && e.status < 500) return null
    throw e
  })
  const pem = res?.data?.certificate
  if (!pem) throw new Error('Không có gốc tin cậy: đặt TRUST_ROOTS trong .env hoặc để OpenBao tự giữ gốc (OPENBAO_OWNS_ROOT=true)')
  // Same bytes as a root from TRUST_ROOTS, so every instance serves an identical goc.crt.
  return [derB64ToPem(pemToDerB64(pem))]
}

// Written on every boot so a changed role or URL takes effect without wiping OpenBao.
// The CRL addresses go into every certificate issued from now on, so they must be reachable from the verifiers:
// `crlUrl` is this instance's own list, `rootCrlUrl` the root's (only the instance that owns the root writes it).
export const DEFAULT_CRL_URL = 'http://app:8000/pki/crl/tinh.crl'
export const DEFAULT_ROOT_CRL_URL = 'http://app:8000/pki/crl/goc.crl'

export async function ensureConfig(vault, { instanceId, ownsRoot, crlUrl = DEFAULT_CRL_URL, rootCrlUrl = DEFAULT_ROOT_CRL_URL }) {
  // A province CA chains to the national root, so it must not issue names of another instance.
  await vault.write('pki-tinh/roles/vnegov-la', leafRole([
    `urn:vnegov:nha-phat-hanh:${instanceId}`, `urn:vnegov:co-quan:${instanceId}:*`, `urn:vnegov:nguoi-ky:${instanceId}:*`,
  ]))
  await vault.write('pki-tinh/config/urls', {
    crl_distribution_points: [crlUrl],
  })
  if (!ownsRoot) return
  // The root signs the province CAs and, directly, only the national publisher.
  await vault.write('pki-root/roles/vnegov-la', leafRole(['urn:vnegov:nha-phat-hanh:quoc-gia']))
  await vault.write('pki-root/config/urls', { crl_distribution_points: [rootCrlUrl] })
  // The root list is long-lived: provinces keep a copy, so a stopped national source does not stop them (design mục 9).
  await vault.write('pki-root/config/crl', { expiry: '720h' })
}

// Logs in with the province's own AppRole on every signing: a fresh token, so none can expire unused.
async function federationSign({ url, roleId, secretId }, body, doFetch) {
  const national = createVault({ url, roleId, secretId, fetch: doFetch })
  try {
    return (await national.write('pki-root/root/sign-intermediate', body)).data
  } catch (e) {
    // VaultError messages hold only method, path and status, never the secret id or a token.
    throw new Error(`Nguồn quốc gia không ký CA tỉnh (BAO_FEDERATION_URL=${url}): ${e.message}`)
  }
}

// A CA signed outside (a real root): `pem` is the certificate of this province, then any intermediates. The key is the one
// OpenBao generated for the CSR that scripts/init-instance.sh --goc-ngoai wrote out; set-signed refuses any other key.
async function importProvinceCa(vault, pem, { instanceId, roots }) {
  const [certificate, ...chainPems] = splitPems(pem)
  let wrong
  try {
    const cert = new X509Certificate(certificate)
    const uris = (cert.subjectAltName ?? '').split(',').map((s) => s.trim()).filter((s) => s.startsWith('URI:'))
    if (cert.ca !== true) wrong = 'không phải CA'
    else if (uris.length !== 1 || uris[0] !== `URI:urn:vnegov:tinh:${instanceId}`) wrong = `URI SAN phải đúng là urn:vnegov:tinh:${instanceId}`
  } catch {
    wrong = 'không đọc được chứng thư'
  }
  if (wrong) throw new Error(`Chứng thư CA tỉnh trong PROVINCE_CA_CERT_FILE sai: ${wrong}`)
  if (!chainsTo([certificate, ...chainPems], roots)) {
    throw new Error('Chứng thư CA tỉnh trong PROVINCE_CA_CERT_FILE không lên được gốc tin cậy trong TRUST_ROOTS')
  }
  await vault.write('pki-tinh/intermediate/set-signed', { certificate: [certificate, ...chainPems].join('\n') })
  return { certPem: certificate, chainPems }
}

export async function ensureProvinceCa(vault, { instanceId, instanceName, roots, federation, externalCa, ownsRoot = true, fetch: doFetch = fetch }) {
  // cert/ca answers 400 on an empty mount; the issuer list answers 404, which read() maps to null.
  if (await vault.read('pki-tinh/issuers?list=true')) {
    const { certificate, ca_chain: chain = [] } = (await vault.read('pki-tinh/issuer/default')).data
    return { certPem: certificate, chainPems: chain.filter((p) => !samePem(p, certificate)) }
  }
  // Without them a province would ask its own OpenBao, which has no root, and get a bare 4xx.
  if (!federation && !ownsRoot) {
    if (externalCa) return importProvinceCa(vault, externalCa, { instanceId, roots })
    throw new Error('Tỉnh không giữ gốc (OPENBAO_OWNS_ROOT=false) cần BAO_FEDERATION_URL, BAO_FEDERATION_ROLE_ID và BAO_FEDERATION_SECRET_ID trong .env để xin Nguồn quốc gia ký CA tỉnh (scripts/init-instance.sh), hoặc PROVINCE_CA_CERT_FILE khi dùng gốc ngoài (scripts/init-instance.sh <mã> --goc-ngoai)')
  }
  const common_name = `CA ${instanceName} (mô phỏng)`
  const uri_sans = `urn:vnegov:tinh:${instanceId}`
  const { csr } = (await vault.write('pki-tinh/intermediate/generate/internal', {
    common_name, uri_sans, key_type: 'ec', key_bits: 256,
  })).data
  // pathlen:0: the province CA signs leaves, never another CA. A string, because the federation policy
  // compares JSON numbers as json.Number and never matches them; OpenBao still reads "0" as the integer.
  const body = { csr, common_name, uri_sans, ttl: '43800h', format: 'pem', use_csr_values: false, max_path_length: '0' }
  const signed = federation
    ? await federationSign(federation, body, doFetch)
    : (await vault.write('pki-root/root/sign-intermediate', body)).data
  const chainPems = (signed.ca_chain ?? []).filter((p) => !samePem(p, signed.certificate))
  let wrong
  try {
    wrong = checkProvinceCa(signed.certificate, csr, instanceId)
  } catch {
    wrong = 'không đọc được chứng thư hoặc CSR'
  }
  if (wrong) throw new Error(`Chứng thư CA tỉnh do Nguồn quốc gia trả về sai: ${wrong}`)
  if (!chainsTo([signed.certificate, ...chainPems], roots)) {
    throw new Error('Chứng thư CA tỉnh do Nguồn quốc gia trả về không lên được gốc tin cậy trong TRUST_ROOTS')
  }
  await vault.write('pki-tinh/intermediate/set-signed', { certificate: [signed.certificate, ...chainPems].join('\n') })
  return { certPem: signed.certificate, chainPems }
}

export async function ensureLeaf(vault, { key, mount, cn, uri, ttl, now = new Date() }) {
  const path = `transit/keys/${key}`
  let info = (await vault.read(path))?.data
  if (!info) {
    await vault.write(path, { type: 'ecdsa-p256' })
    info = (await vault.read(path)).data
  }
  const current = splitPems(info.keys?.[info.latest_version]?.certificate_chain)
  if (current.length && new Date(new X509Certificate(current[0]).validTo) - now >= RENEW_BEFORE_MS) {
    return { certPem: current[0], chainPems: current.slice(1) }
  }
  // A new certificate gets a new key version; versions without a certificate are reused (crash after rotate).
  if (current.length) await vault.write(`${path}/rotate`)
  const { csr } = (await vault.write(`${path}/csr`)).data
  const signed = (await vault.write(`${mount}/sign/vnegov-la`, { csr, common_name: cn, uri_sans: uri, ttl })).data
  const chainPems = signed.ca_chain ?? [signed.issuing_ca]
  await vault.write(`${path}/set-certificate`, { certificate_chain: [signed.certificate, ...chainPems].join('\n') })
  return { certPem: signed.certificate, chainPems }
}

// Signs through the transit key, which never leaves OpenBao. Every sign re-reads the key, so a rotation
// or a missing certificate shows at once instead of producing a signature nobody can verify.
export function createSigner(vault, { key, leaf, rootPems }) {
  const roots = new Set(rootPems.map(pemToDerB64))
  const chain = [leaf.certPem, ...leaf.chainPems].filter((p, i) => i === 0 || !roots.has(pemToDerB64(p)))
  const cert = new X509Certificate(leaf.certPem)
  return {
    chainPem: chain.map((p) => p.trim()).join('\n') + '\n',
    cn: cnOf(leaf.certPem),
    notAfter: new Date(cert.validTo).toISOString(),
    async sign(bytes) {
      const info = (await vault.read(`transit/keys/${key}`))?.data
      const [head] = splitPems(info?.keys?.[info.latest_version]?.certificate_chain)
      if (!head || !samePem(head, leaf.certPem)) throw new Error('Khoá ký chưa có chứng thư')
      const input = createHash('sha256').update(bytes).digest('base64')
      const res = await vault.write(`transit/sign/${key}/sha2-256`, { input, prehashed: true, marshaling_algorithm: 'asn1' })
      const sig = res?.data?.signature
      if (typeof sig !== 'string' || !/^vault:v\d+:./.test(sig)) throw new Error('OpenBao trả chữ ký sai định dạng')
      return sig.replace(/^vault:v\d+:/, '')
    },
  }
}

// The same values OpenBao's self-init takes as false for this variable (strconv.ParseBool).
export const ownsRoot = (env) => !['false', 'f', '0'].includes(String(env.OPENBAO_OWNS_ROOT ?? '').toLowerCase())

const publisherLeaf = (env) => {
  const id = env.INSTANCE_ID ?? 'hcm'
  return { key: `nha-phat-hanh-${id}`, mount: 'pki-tinh', cn: `Sở Tư pháp ${env.INSTANCE_NAME ?? 'TP.HCM'}`, uri: `urn:vnegov:nha-phat-hanh:${id}`, ttl: '17520h' }
}

// ensureLeaf issues a new certificate once fewer than 30 days are left; only then does the signer change.
export async function renewPublisher(vault, env, pki, { now } = {}) {
  const leaf = publisherLeaf(env)
  const publisher = await ensureLeaf(vault, { ...leaf, now })
  if (samePem(publisher.certPem, pki.publisher.certPem)) return { signer: pki.signer, publisher: pki.publisher, renewed: false }
  return { signer: createSigner(vault, { key: leaf.key, leaf: publisher, rootPems: pki.rootPems }), publisher, renewed: true }
}

// The file compose mounts at /run/province-ca.pem from PROVINCE_CA_CERT_FILE (empty when there is none).
const externalCaFrom = (env) => {
  try {
    return readFileSync(env.PROVINCE_CA_CERT_PATH ?? '/run/province-ca.pem', 'utf8').trim() || undefined
  } catch {
    return undefined
  }
}

export async function ensurePki(vault, env = process.env, { fetch: doFetch = fetch } = {}) {
  const instanceId = env.INSTANCE_ID ?? 'hcm'
  const instanceName = env.INSTANCE_NAME ?? 'TP.HCM'
  const owns = ownsRoot(env)
  await ensureConfig(vault, { instanceId, ownsRoot: owns, crlUrl: env.PKI_CRL_URL || undefined, rootCrlUrl: env.PKI_ROOT_CRL_URL || undefined })
  const rootPems = await trustRoots(env, vault)
  const federation = env.BAO_FEDERATION_URL && env.BAO_FEDERATION_ROLE_ID && env.BAO_FEDERATION_SECRET_ID
    ? { url: env.BAO_FEDERATION_URL, roleId: env.BAO_FEDERATION_ROLE_ID, secretId: env.BAO_FEDERATION_SECRET_ID }
    : undefined
  const provinceCa = await ensureProvinceCa(vault, { instanceId, instanceName, roots: rootPems, federation, externalCa: externalCaFrom(env), ownsRoot: owns, fetch: doFetch })
  const leaf = publisherLeaf(env)
  const publisher = await ensureLeaf(vault, leaf)
  const signer = createSigner(vault, { key: leaf.key, leaf: publisher, rootPems })
  // federated: the province CA was signed by a root this instance does not hold (the national one, or an outside root
  // through PROVINCE_CA_CERT_FILE), so its publisher can be trusted by other instances; a root of its own is trusted by none.
  return { rootPems, provinceCa, publisher, signer, federated: !owns }
}
