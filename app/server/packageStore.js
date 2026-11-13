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
import { isDeepStrictEqual } from 'node:util'
import { publish, validateService } from './designer.js'
import { GENERIC_ERROR, HttpError, refuse } from './forms.js'
import { instance } from './instance.js'
import { lawStatus } from './lawTime.js'
import { LOCKED_FIELDS, THU_TUC_KEYS, compose, defaultFlow, diffServices, guardErrors, lockedValues, nationalService, provinceFiles } from './layers.js'
import { NATIONAL, buildPackage, bumpMinor, compareVersions, fileNameOf, fingerprintOf, formatRef, parseRef, readPackage, refOf, resignPackage, verifyPackage } from './package.js'
import { cachedPackages } from './sources.js'
import { chainStatus, formatDateVN, isOutside } from './trust.js'
import { pemChain, rootOf } from './crl.js'
import { sourcePdfs } from './legalPdf.js'
import { storeBlank } from './toKhai.js'
import { boundedMap, versionAt as versionIn } from './procedureVersions.js'

export const STEPS = ['fetch', 'verify', 'schema', 'compose', 'guards', 'deploy', 'ledger']

const REFUSING_STEPS = STEPS.slice(0, STEPS.indexOf('guards') + 1)
const INSTALL_KINDS = ['cai', 'nang-cap', 'quay-lai']
// An upgrade asks its own questions before install: it keeps the draft, and replacing another publisher's package needs the overwrite flag.
const UPGRADE = { kind: 'nang-cap', overwrite: true }
// A rollback returns to a package that ran here before, so it may go below the running version and replace another publisher's.
const ROLLBACK = { kind: 'quay-lai', overwrite: true }
const RETRY_MS = 60 * 60 * 1000
const SYSTEM_ACTOR = 'he-thong'
const UNKNOWN_REF = 'khong-ro'
const MAX_REASON = 500
// Written next to an install whose certificate could not be checked against the revocation list (design mục 9).
const NO_CRL_NOTE = 'Không đọc được danh sách thu hồi chứng thư lúc cài; gói được cài mà chưa kiểm thu hồi.'
const MAX_QUERY = 100
const upsert = { method: 'POST', prefer: 'resolution=merge-duplicates' }
const enc = encodeURIComponent
const NOT_READY = 'Kho khoá chưa sẵn sàng, thử lại sau ít phút'
const LOOKUP_NOT_READY = 'Kho khoá chưa sẵn sàng nên chưa kiểm được chữ ký của gói quốc gia đã giữ; thử lại sau ít phút'
const SNAPSHOT_KEYS = ['@type', 'identifier', 'name', ...THU_TUC_KEYS]
// A read path that serves anyone (the assistant for a dated question) uses the copies held here only: no source download.
const HELD_ONLY = { heldOnly: true }
const LAYERED_LIMIT = 64
const FAILED_LAYERING_MS = 60 * 1000

export const todayVN = (now = new Date()) => now.toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' })

const citedIn = (pkg) => [pkg.data['thu-tuc.yaml']?.legislation].flat().flatMap((c) => (typeof c?.id === 'string' ? [c.id] : []))
const highestBy = (items) => items.toSorted((a, b) => compareVersions(a.version, b.version)).at(-1)

// The base a release builds on: the one already composed, else the newest national package held, else none.
function nationalBase(code, installation, held) {
  if (installation?.national_ref) return installation.national_ref
  const version = highestBy(held.filter((p) => p.code === code && p.layer === 'quoc-gia'))?.version
  return version ? formatRef(code, NATIONAL.id, version) : null
}

// dua_tren.tinh records the package a release was first derived from, so re-releasing one's own keeps that origin.
function derivedFrom(installation, held, publisher) {
  if (!installation) return null
  const running = parseRef(installation.package_ref)
  if (running.publisher !== publisher) return installation.package_ref
  return held.find((p) => p.publisher_id === publisher && p.version === running.version)?.based_on?.tinh ?? null
}

// The next package of this instance's own publisher for a code, as a release or a rebase signs it.
function ownManifest({ code, name, baseRef, installation, held, effectiveFrom }) {
  const me = instance()
  const own = highestBy(held.filter((p) => p.publisher_id === me.id))?.version
  return {
    dinh_dang: 1, ma: code, ten: name, phien_ban: own ? bumpMinor(own) : '1.0.0', lop: 'tinh', nha_phat_hanh: me.id,
    hieu_luc_tu: effectiveFrom, tham_dinh: false, dua_tren: { quoc_gia: baseRef, tinh: derivedFrom(installation, held, me.id) },
  }
}

// A cached catalog is data from another instance, so a ref that does not parse is skipped, not thrown.
function readRef(ref) {
  if (typeof ref !== 'string') return null
  try {
    return parseRef(ref)
  } catch {
    return null
  }
}

// A cached catalog may predate a field or hold an entry this code never parsed, so such an entry is not a candidate.
function catalogCandidate(d) {
  if (typeof d?.name !== 'string' || typeof d.effectiveFrom !== 'string') return null
  const parsed = readRef(d.ref)
  return parsed && { ...parsed, ref: d.ref, name: d.name, effectiveFrom: d.effectiveFrom }
}

// Per code, the publishers other than the national one that hold it in the enabled sources' cached catalogs.
function provincesByCode(rows) {
  const byCode = new Map()
  for (const source of rows.filter((r) => r.enabled)) {
    for (const d of cachedPackages(source)) {
      const parsed = readRef(d?.ref)
      if (!parsed || parsed.publisher === NATIONAL.id) continue
      if (!byCode.has(parsed.code)) byCode.set(parsed.code, new Set())
      byCode.get(parsed.code).add(parsed.publisher)
    }
  }
  return byCode
}

function overwriteReason(manifest, running, service) {
  if (service?.draft) return `Thủ tục ${manifest.ma} đang có bản nháp ở Xưởng, cài gói sẽ xoá bản nháp này`
  if (running) {
    const { publisher } = parseRef(running.package_ref)
    return publisher === manifest.nha_phat_hanh ? null : `Thủ tục ${manifest.ma} đang chạy gói của nhà phát hành ${publisher}`
  }
  return service?.status === 'xuat-ban' ? `Thủ tục ${manifest.ma} đang chạy nhưng chưa đóng gói` : null
}

function checkPlacement(manifest, running, service, { kind, overwrite }) {
  // A future package needs a running version to serve until its date, so only an upgrade may carry one.
  if (manifest.hieu_luc_tu > todayVN() && (!running || kind === 'cai')) {
    throw new HttpError(400, `Gói có hiệu lực từ ${manifest.hieu_luc_tu}, chưa cài được. Hẹn ngày chỉ dành cho nâng cấp`)
  }
  if (running && kind !== 'quay-lai') {
    const { publisher, version } = parseRef(running.package_ref)
    if (publisher === manifest.nha_phat_hanh && compareVersions(manifest.phien_ban, version) < 0) {
      throw new HttpError(409, `Phiên bản ${manifest.phien_ban} thấp hơn bản đang chạy ${version}`)
    }
  }
  const reason = overwrite ? null : overwriteReason(manifest, running, service)
  if (reason) throw Object.assign(new HttpError(409, reason), { overwrite: true })
}

// A fee is the province's own when it differs from the fee of the national layer under it.
const overrides = ({ service, national }) => national !== null && !isDeepStrictEqual(service.offers, national.data['thu-tuc.yaml']?.offers)
// The layer whose citations a side starts from: its national package, or its own thu-tuc.yaml when it has none.
const nationalCites = ({ national, pkg }) => citedIn(national ?? pkg)

// diffServices sorts by field; here a fee or citation change goes to the layer it came from.
function changesOf(before, after, override) {
  const { national, province } = diffServices(before.service, after.service)
  const fromNational = (c) => {
    if (c.field === 'offers') return !override.before && !override.after
    if (c.field === 'legislation') return !isDeepStrictEqual(nationalCites(before), nationalCites(after))
    return national.includes(c)
  }
  const marked = (c) => ({ ...c, override: c.field === 'offers' && override.after })
  // Each layer keeps its own rows first, so a moved row lands after them.
  return {
    national: [...national, ...province].filter(fromNational).map(marked),
    province: [...province, ...national].filter((c) => !fromNational(c)).map(marked),
  }
}

// Only citations whose text differs, null on the side that does not cite them.
function excerptChanges(before, after) {
  const [was, now] = [before, after].map((side) => new Map(side.excerpts.map((e) => [e.id, e.trich])))
  return [...new Set([...was.keys(), ...now.keys()])]
    .map((id) => ({ id, before: was.get(id) ?? null, after: now.get(id) ?? null }))
    .filter((e) => e.before !== e.after)
}

// What api.packages keeps of a signer: the public key is in trusted_publishers already.
const signerRow = (s) => (s.path === 'chung-thu' ? { path: s.path, cn: s.cn, chain: s.chain, notAfter: s.notAfter } : { path: s.path, fingerprint: s.fingerprint })
// A copy of a held manifest replaces it only when its certificate runs longer, so a sync never trades a re-signed copy for an older one.
const outlasts = (incoming, held) => Boolean(incoming?.notAfter && held?.notAfter) && new Date(incoming.notAfter) > new Date(held.notAfter)

// What a publish answers about the signer of the package it built, as the page's SignatureBlock reads it.
export function signatureOf(signer) {
  const base = signer.path === 'chung-thu'
    ? { status: 'chung-thu', cn: signer.cn, chain: signer.chain, notAfter: signer.notAfter }
    : { status: 'dau-van-tay', fingerprint: signer.fingerprint }
  return signer.revocation ? { ...base, revocation: { state: signer.revocation } } : base
}

// The Kho badge of one listed package: where its trust comes from, or why there is none.
function badgeOf(d, publisher, pin, ready) {
  const bad = (reason, publisherName = publisher) => ({ signature: { status: 'loi', reason }, publisherName })
  if (isOutside(publisher)) {
    const publicKey = d.publicKey
    const name = d.publisherName ?? pin?.name ?? publisher
    if (pin) return publicKey === pin.public_key ? { signature: { status: 'dau-van-tay', fingerprint: fingerprintOf(pin.public_key) }, publisherName: pin.name } : bad('Khoá khác với khoá đã tin cậy', pin.name)
    if (typeof publicKey !== 'string') return bad('Danh mục không mang khoá của nhà phát hành', name)
    return { signature: { status: 'chua-tin', publisherName: name, publicKey, fingerprint: fingerprintOf(publicKey) }, publisherName: name }
  }
  if (!d.chain) return bad('Gói không có chuỗi chứng thư')
  if (!ready) return bad('Kho khoá chưa sẵn sàng')
  const st = chainStatus({ chainPem: d.chain, publisherId: publisher, rootPems: ready.rootPems })
  return st.ok ? { signature: { status: 'chung-thu', cn: st.cn, chain: st.chain, notAfter: st.notAfter }, publisherName: st.cn } : bad(st.reason)
}

export function createPackageStore({ gw, bffToken, putFile, getFile, sync, sources, log, pki, crl, snapshots = new Map() }) {
  // shortcut: một tiến trình BFF, đổi sang khoá DB khi chạy nhiều bản
  const installing = new Set()

  const claim = (code) => {
    // busy: another install of the code is running, which says nothing about the package, so it is not a refusal.
    if (installing.has(code)) throw Object.assign(new HttpError(409, `Thủ tục ${code} đang được cài`), { busy: true })
    installing.add(code)
  }
  async function withLock(code, work) {
    claim(code)
    try {
      return await work()
    } finally {
      installing.delete(code)
    }
  }

  const event = (svc, p) => gw(svc, '/data/rpc/append_package_event', { method: 'POST', body: { p } })

  // Returns whether the refusal reached the ledger, so a retry can try to write it again.
  async function recordRefusal(ref, err, actor) {
    if (err.busy) return true
    // The ledger is kept for good, so internal error text is not written into it.
    const reason = err instanceof HttpError ? err.message : GENERIC_ERROR
    try {
      await event(await bffToken(), { kind: 'tu-choi', package_ref: ref ?? UNKNOWN_REF, reason: reason.slice(0, MAX_REASON), actor })
      return true
    } catch (ledgerErr) {
      log.error({ err: ledgerErr }, 'could not record a refused package')
      return false
    }
  }

  async function refusing(ref, actor, work) {
    try {
      return await work()
    } catch (err) {
      await recordRefusal(ref, err, actor)
      throw err
    }
  }

  // busy: a tree still being built says nothing about the package, so it is not a refusal.
  function keys() {
    const ready = pki()
    if (!ready) throw Object.assign(new HttpError(503, NOT_READY), { busy: true })
    return ready
  }

  // The state of a chain's certificate in its CA's list: 'ok', 'revoked' or 'unknown'. null when no list applies.
  async function revocationOf(chainPem) {
    if (!crl || !chainPem) return null
    const [leaf, ca] = pemChain(chainPem)
    const root = ca && rootOf(ca, keys().rootPems)
    return root ? crl.check({ leaf, ca, root }) : null
  }

  // checkExpiry is false only for a ref already held: an expired certificate blocks new trust, not what already runs.
  async function checkSigned(svc, pkg, { checkExpiry }) {
    const trustedKey = async (id) => (await gw(svc, `/data/trusted_publishers?id=eq.${enc(id)}&select=public_key`))[0]?.public_key ?? null
    pkg.signer = await verifyPackage(pkg, { rootPems: keys().rootPems, trustedKey, checkExpiry })
    // A revoked certificate blocks new trust like an expired one (design mục 9). A list that cannot be read only warns:
    // the install goes on and the signer carries revocation: 'unknown'.
    if (checkExpiry) {
      const found = await revocationOf(pkg.chainPem)
      if (found?.state === 'revoked') throw new HttpError(400, `Chứng thư của ${found.name} đã bị thu hồi ngày ${formatDateVN(found.revokedAt.toISOString())}.`)
      if (found) pkg.signer = { ...pkg.signer, revocation: found.state }
    }
    return pkg
  }

  const heldCopy = async (svc, ref) => {
    const { code, publisher, version } = parseRef(ref)
    const [row] = await gw(svc, `/data/packages?code=eq.${enc(code)}&publisher_id=eq.${enc(publisher)}&version=eq.${enc(version)}&select=storage_key,origin_url`)
    return row ?? null
  }

  function checkRef(manifest, ref) {
    if (refOf(manifest) !== ref) throw new HttpError(400, `Gói nhận được là ${refOf(manifest)}, không phải ${ref}`)
  }

  // Every copy can fail on its own, so a bad one only moves on to the next. A corrupt held copy falls through too;
  // `repair` marks that case so the good bytes replace it.
  // accept gets whether the ref is held, for every copy alike: a source copy of a held ref is a repair, not new trust.
  // heldOnly reads the held copy and nothing else, so a missing or corrupt one fails instead of being repaired.
  async function obtain(svc, ref, accept, { heldOnly = false } = {}) {
    keys()
    const held = await heldCopy(svc, ref)
    let tried = 0
    let failure = null
    const attempt = async (read, origin) => {
      tried += 1
      try {
        const bytes = await read()
        return { bytes, accepted: await accept(bytes, Boolean(held)), origin }
      } catch (err) {
        log.error({ err, ref, origin }, 'package copy refused')
        failure = err
        return null
      }
    }
    if (held) {
      const got = await attempt(async () => Buffer.from(await (await getFile(held.storage_key)).arrayBuffer()), held.origin_url)
      if (got) return got
    }
    for (const url of heldOnly ? [] : await sources.locate(ref)) {
      const got = await attempt(() => sources.download(url), url)
      if (got) return { ...got, repair: Boolean(held) }
    }
    if (!failure) throw new HttpError(404, heldOnly ? `Không tìm thấy gói ${ref} trong kho` : `Không tìm thấy gói ${ref} trong kho hay trên nguồn nào đang bật`)
    // Only messages written for users reach the browser; an S3 or parser error text stays in the log.
    const [status, message] = failure instanceof HttpError ? [failure.status, failure.message] : [502, GENERIC_ERROR]
    throw new HttpError(status, `${message} (đã thử ${tried} bản)`)
  }

  // A package is its manifest once held: only its signature may change. Two refs can map to one file name because codes
  // and publishers may hold "-". Returns false, or { held, replace } with replace when this copy should take the held one's place.
  async function isHeld(svc, pkg) {
    const ref = refOf(pkg.manifest)
    const [row] = await gw(svc, `/data/packages?file=eq.${enc(fileNameOf(ref))}&select=code,publisher_id,version,sha256,manifest_sha256,signer`)
    if (!row) return false
    const heldRef = formatRef(row.code, row.publisher_id, row.version)
    if (heldRef !== ref) throw new HttpError(409, `Gói ${ref} trùng tên tệp với gói ${heldRef} đang giữ`)
    if (row.manifest_sha256 !== pkg.manifestSha256) throw new HttpError(409, `Gói ${ref} đã có trong kho với nội dung khác. Gói đã giữ thì không đổi được, hãy phát hành phiên bản mới`)
    return { held: true, replace: row.sha256 !== pkg.sha256 && outlasts(pkg.signer, row.signer) }
  }

  const obtainSigned = (svc, ref, check = () => {}, options) => obtain(svc, ref, async (bytes, held) => {
    const pkg = readPackage(bytes)
    await checkSigned(svc, pkg, { checkExpiry: !held })
    checkRef(pkg.manifest, ref)
    check(pkg.manifest)
    return pkg
  }, options)

  const nationalOnly = (ref) => (m) => {
    if (m.lop !== 'quoc-gia' || m.nha_phat_hanh !== NATIONAL.id) throw new HttpError(400, `${ref} không phải gói quốc gia`)
  }

  async function obtainNational(svc, ref, options) {
    const got = await obtainSigned(svc, ref, nationalOnly(ref), options)
    return { ...got, stored: await isHeld(svc, got.accepted) }
  }

  async function guardsOf(svc, service, excerpts) {
    const [codes, articles] = await Promise.all([gw(svc, '/data/services?select=code'), gw(svc, '/data/law_articles?select=id,text')])
    const others = codes.map((c) => c.code).filter((c) => c !== service.identifier)
    return [...guardErrors({ service, excerpts, articles }), ...validateService(service, others, articles.map((a) => a.id))]
  }

  // A national row keeps its own values; a province row keeps the procedure install composed from it. A caller with no
  // composed procedure (a re-signed copy) leaves the column out, so the upsert keeps what the row already holds.
  async function keep(svc, { accepted: pkg, bytes, origin, stored, repair }, legislation, composedService) {
    if (stored && !stored.replace && !repair) return
    const { manifest: m } = pkg
    const service = m.lop === 'quoc-gia' ? nationalService(pkg) : composedService
    const file = fileNameOf(refOf(m))
    const storageKey = `packages/${file}`
    await putFile(storageKey, bytes, 'application/gzip')
    await gw(svc, '/data/packages', {
      ...upsert,
      body: [{
        code: m.ma, publisher_id: m.nha_phat_hanh, version: m.phien_ban, layer: m.lop, name: m.ten, effective_from: m.hieu_luc_tu,
        reviewed: m.tham_dinh, based_on: m.dua_tren, legislation, manifest: m, signature: pkg.signature, sha256: pkg.sha256,
        manifest_sha256: pkg.manifestSha256, chain: pkg.chainPem, signer: signerRow(pkg.signer),
        file, storage_key: storageKey, origin_url: origin, fetched_at: new Date().toISOString(), ...(service === undefined ? {} : { service }),
      }],
    })
  }

  async function record(svc, code, { ref, baseRef, running, kind, actor, note = null }) {
    // A schedule ends when its target is what now runs; a release or a rollback in between leaves it to the ticker.
    const applied = !running?.scheduled || running.scheduled === ref || running.scheduled === baseRef
    try {
      await gw(svc, '/data/installations', {
        ...upsert,
        body: [{
          service_code: code, package_ref: ref, national_ref: baseRef,
          previous: running?.package_ref === ref ? running.previous : running?.package_ref ?? null,
          ...(applied ? { scheduled: null, scheduled_from: null } : {}), installed_at: new Date().toISOString(), installed_by: actor,
        }],
      })
      await event(svc, { kind, package_ref: ref, reason: note, actor })
    } catch (err) {
      log.error({ err, ref }, 'package is live but its install record failed')
      throw new HttpError(502, `Thủ tục ${code} đã chạy với gói ${ref} nhưng chưa ghi được sổ cài`)
    }
  }

  async function install(request, actor, { onStep = () => {}, overwrite = false, kind = 'cai' } = {}) {
    const started = Date.now()
    if (!INSTALL_KINDS.includes(kind)) throw new HttpError(400, `Kiểu cài không hợp lệ: ${kind}`)
    let svc
    let ref = null
    let locked = null
    let current

    const lock = (code) => {
      claim(code)
      locked = code
    }
    const begin = (name) => {
      current = name
      onStep({ step: name, status: 'running' })
    }
    const finish = () => onStep({ step: current, status: 'done' })
    const step = async (name, work) => {
      begin(name)
      const result = await work()
      finish()
      return result
    }
    // Fetch ends when the first bytes arrive; later copies of a { ref } are tried inside the verify row.
    // An upload or a built package does not come through obtain, so whether its ref is held is looked up here.
    const verify = async (bytes, held) => {
      if (current === 'fetch') {
        finish()
        begin('verify')
      }
      const read = readPackage(bytes)
      ref ??= refOf(read.manifest)
      if (!locked) lock(read.manifest.ma)
      await checkSigned(svc, read, { checkExpiry: !(held ?? await heldCopy(svc, ref)) })
      checkRef(read.manifest, ref)
      return read
    }

    try {
      begin('fetch')
      if (request.ref !== undefined) {
        const { code } = parseRef(request.ref)
        ref = request.ref
        lock(code)
      }
      svc = await bffToken()
      const source = request.ref === undefined ? { bytes: request.upload ?? request.built, origin: null } : await obtain(svc, ref, verify)
      source.accepted ??= await verify(source.bytes)
      finish()
      const pkg = source.accepted
      const { manifest } = pkg
      const baseRef = manifest.dua_tren.quoc_gia ?? null

      const running = await step('schema', async () => {
        if (manifest.lop === 'quoc-gia') throw new HttpError(400, 'Gói quốc gia không cài trực tiếp được. Hãy dùng Lấy về rồi tạo lớp tỉnh trong Xưởng')
        if (baseRef && parseRef(baseRef).code !== manifest.ma) throw new HttpError(400, `Lớp nền ${baseRef} không cùng mã thủ tục ${manifest.ma}`)
        const code = enc(manifest.ma)
        const [[installed], [service], stored] = await Promise.all([
          gw(svc, `/data/installations?service_code=eq.${code}&select=package_ref,previous,scheduled`),
          gw(svc, `/data/services?code=eq.${code}&select=status,draft`),
          isHeld(svc, pkg),
        ])
        source.stored = stored
        checkPlacement(manifest, installed, service, { kind, overwrite })
        return installed
      })

      const { base, service, excerpts } = await step('compose', async () => {
        const national = baseRef ? await obtainNational(svc, baseRef) : null
        return { base: national, ...compose(national?.accepted ?? null, pkg) }
      })

      await step('guards', async () => {
        const errors = await guardsOf(svc, service, excerpts)
        if (errors.length) throw refuse(errors)
      })

      const published = await step('deploy', async () => {
        if (base) await keep(svc, base, citedIn(base.accepted))
        await keep(svc, source, service.legislation, service)
        return publish(svc, service, actor, { gw, sync: async () => ({}), afterPublish: putFile && ((published) =>
          // The service is already live; a template that could not be stored is rendered again at the next publish.
          storeBlank({ service: published, putFile }).catch((err) => log?.warn({ err, code: published.identifier }, 'blank form not stored'))) })
      })

      try {
        await step('ledger', () => record(svc, published.code, { ref, baseRef, running, kind, actor, note: pkg.signer?.revocation === 'unknown' ? NO_CRL_NOTE : null }))
      } finally {
        // The citizen flow needs only the service row and the deployment, so embeddings never delay the install.
        Promise.resolve().then(() => sync({ gw, svc })).catch((err) => log.error({ err }, 'chunk sync after install failed'))
      }
      return { ref, code: published.code, processKey: published.processKey, file: fileNameOf(ref), sha256: pkg.sha256, basedOn: baseRef, signer: signatureOf(pkg.signer), ms: Date.now() - started }
    } catch (err) {
      // The step line reaches the browser, so only messages written for users go out.
      onStep({ step: current, status: 'failed', message: err instanceof HttpError ? err.message : GENERIC_ERROR })
      if (REFUSING_STEPS.includes(current)) await recordRefusal(ref, err, actor)
      throw err
    } finally {
      if (locked) installing.delete(locked)
    }
  }

  // A release goes through install like any package, so its chain is checked like any other.
  async function release(service, actor) {
    const { signer } = keys()
    const svc = await bffToken()
    const code = enc(service.identifier)
    const [[installation], held, articles, laws] = await Promise.all([
      gw(svc, `/data/installations?service_code=eq.${code}&select=package_ref,national_ref`),
      gw(svc, `/data/packages?code=eq.${code}&select=code,publisher_id,version,layer,based_on`),
      gw(svc, '/data/law_articles?select=id,text,title,number,law_slug'),
      gw(svc, '/data/laws?select=slug,number,title,issuer,effective_from,source_url'),
    ])
    const baseRef = nationalBase(service.identifier, installation, held)
    // shortcut: version chosen outside the per-code lock, a concurrent release gets 409, add a lock when more than one designer releases
    const manifest = ownManifest({ code: service.identifier, name: service.name, baseRef, installation, held, effectiveFrom: todayVN() })
    // Install records its own refusals; these come before it, so they are recorded here the same way.
    const files = await refusing(refOf(manifest), actor, async () => {
      const national = baseRef ? (await obtainNational(svc, baseRef)).accepted : null
      const own = { ...service, 'x:flow': service['x:flow'] ?? defaultFlow(service.processingTime) }
      const files = provinceFiles(own, national, articles)
      // nguon/: the cited laws as PDF, so the package carries its own sources (docs/idea/02).
      for (const [name, bytes] of await sourcePdfs(Array.isArray(own.legislation) ? own.legislation : [], articles, laws)) files.set(name, bytes)
      return files
    })
    const { ref, code: installed, processKey, file, sha256, basedOn, signer: signedBy } = await install({ built: await buildPackage(manifest, files, signer) }, actor, { overwrite: true })
    return { code: installed, processKey, ref, file, sha256, basedOn, signer: signedBy }
  }

  // A ref names one signed content, so its values are read once per process; a failure is not kept, so the next load tries again.
  const lockedByRef = new Map()
  async function lockedValuesOf(svc, ref) {
    if (lockedByRef.has(ref)) return lockedByRef.get(ref)
    try {
      const values = lockedValues((await obtainNational(svc, ref)).accepted)
      lockedByRef.set(ref, values)
      return values
    } catch (err) {
      // The fields stay locked; the Studio only loses the offer to copy the national values back.
      log.error({ err, ref }, 'national layer unreadable for the Studio')
      return null
    }
  }

  // Per code, what a release would build on: the Studio locks the fields the national layer decides and offers its values back.
  async function packageInfo() {
    const svc = await bffToken()
    const me = instance()
    const [installs, nationals] = await Promise.all([
      gw(svc, '/data/installations?select=service_code,package_ref,national_ref'),
      gw(svc, '/data/packages?layer=eq.quoc-gia&select=code,version,layer'),
    ])
    const byCode = new Map(installs.map((i) => [i.service_code, i]))
    const codes = [...new Set([...byCode.keys(), ...nationals.map((p) => p.code)])]
    return new Map(await Promise.all(codes.map(async (code) => {
      const ref = byCode.get(code)?.package_ref ?? null
      const nationalRef = nationalBase(code, byCode.get(code), nationals)
      return [code, {
        ref, nationalRef, locked: nationalRef ? LOCKED_FIELDS : [], national: nationalRef ? await lockedValuesOf(svc, nationalRef) : null,
        foreign: ref !== null && parseRef(ref).publisher !== me.id,
      }]
    })))
  }

  // The national values a new draft starts from, or null when neither a held package nor a snapshot has the code.
  // Read only: a failed lookup is not a refusal, so the ledger is not written. A snapshot needs no key store.
  // heldOnly reads the held copy alone: a missing or corrupt one fails instead of being fetched again from a source.
  async function lookup(code, { heldOnly = false } = {}) {
    const svc = await bffToken()
    const held = await gw(svc, `/data/packages?code=eq.${enc(code)}&layer=eq.quoc-gia&select=version`)
    if (held.length) {
      const ref = formatRef(code, NATIONAL.id, highestBy(held).version)
      let got
      try {
        got = await obtainNational(svc, ref, heldOnly ? HELD_ONLY : undefined)
      } catch (err) {
        if (err.status === 503) throw new HttpError(503, LOOKUP_NOT_READY)
        throw err
      }
      return { source: 'national', locked: true, ref, reviewed: got.accepted.manifest.tham_dinh === true, service: nationalService(got.accepted) }
    }
    const snapshot = snapshots.get(code)
    if (!snapshot) return null
    const service = Object.fromEntries(SNAPSHOT_KEYS.filter((k) => Object.hasOwn(snapshot, k)).map((k) => [k, structuredClone(snapshot[k])]))
    return { source: 'snapshot', locked: false, ref: null, reviewed: false, service }
  }

  async function pull(ref, actor) {
    parseRef(ref)
    const svc = await bffToken()
    const got = await refusing(ref, actor, () => obtainNational(svc, ref))
    await keep(svc, got, citedIn(got.accepted))
    return { ref }
  }

  // The instance and the national publisher are trusted through the certificate tree, so no key is written here.
  async function ensureTrust() {
    const nationalUrl = process.env.NATIONAL_SOURCE_URL
    if (!nationalUrl) return
    const svc = await bffToken()
    // ignore-duplicates: a restart must not re-enable a source the operator turned off.
    await gw(svc, '/data/package_sources?on_conflict=url', {
      method: 'POST', prefer: 'resolution=ignore-duplicates',
      // catalog_signed: the national catalog is never accepted unsigned, even on its first refresh.
      body: [{ name: 'Nguồn quốc gia', url: nationalUrl, publisher_id: NATIONAL.id, catalog_signed: true }],
    })
  }

  // Datasets come from cached catalogs only, so a dead source never slows or breaks the listing.
  // `asOf` is a YYYY-MM-DD day the route has already checked; without one the laws are read as of today.
  async function available(q = '', asOf = todayVN()) {
    const svc = await bffToken()
    const [rows, trusted, installs, articles, kept, laws] = await Promise.all([
      sources.catalogs(),
      gw(svc, '/data/trusted_publishers?select=id,name,public_key'),
      gw(svc, '/data/installations?select=service_code,package_ref'),
      gw(svc, '/data/law_articles?select=id&replaced_by=not.is.null'),
      gw(svc, '/data/packages?select=code,publisher_id,version'),
      gw(svc, '/data/laws?select=slug,effective_from,effective_to'),
    ])
    // A pulled national package is held but never runs, so it is told apart from one still to fetch.
    const held = new Set(kept.map((p) => formatRef(p.code, p.publisher_id, p.version)))
    const pinned = new Map(trusted.map((t) => [t.id, t]))
    const ready = pki()
    const running = new Set(installs.map((i) => i.package_ref))
    const replaced = new Set(articles.map((a) => a.id))
    // An article id is `<law slug>/<article>`; a law the store does not hold is not pending, as a citation of it is `missing`.
    const pendingLaws = new Set(laws.filter((l) => lawStatus(l, asOf) === 'pending').map((l) => l.slug))
    const expiredLaws = new Set(laws.filter((l) => lawStatus(l, asOf) === 'expired').map((l) => l.slug))
    const lawOf = (id) => String(id).split('/')[0]
    const needle = String(q).trim().slice(0, MAX_QUERY).toLocaleLowerCase('vi')
    const own = instance().id
    const holders = provincesByCode(rows)
    const checked = new Map() // chain -> pending revocation check, so packages of one publisher ask once
    // This instance runs the code as its own package without any source having to list it.
    for (const i of installs) {
      if (parseRef(i.package_ref).publisher !== own) continue
      if (!holders.has(i.service_code)) holders.set(i.service_code, new Set())
      holders.get(i.service_code).add(own)
    }
    const seen = new Set()
    const found = []
    for (const source of rows.filter((r) => r.enabled)) {
      for (const d of cachedPackages(source)) {
        // A catalog cached before the dataset gained these fields stays out of the list until its next refresh.
        if (typeof d?.name !== 'string' || typeof d.effectiveFrom !== 'string' || typeof d.reviewed !== 'boolean' || !Array.isArray(d.legislation)) continue
        const parsed = readRef(d.ref)
        if (!parsed) continue
        const { code, publisher } = parsed
        if (publisher === own || seen.has(d.ref)) continue
        seen.add(d.ref)
        if (needle && ![d.name, code].some((v) => v.toLocaleLowerCase('vi').includes(needle))) continue
        const { signature, publisherName } = badgeOf(d, publisher, pinned.get(publisher), ready)
        if (signature.status === 'chung-thu') {
          if (!checked.has(d.chain)) checked.set(d.chain, revocationOf(d.chain).catch((err) => { log.error({ err }, 'revocation check failed'); return { state: 'unknown' } }))
          const found = await checked.get(d.chain)
          if (found) signature.revocation = { state: found.state, ...(found.revokedAt ? { revokedAt: found.revokedAt.toISOString() } : {}) }
        }
        found.push({
          ref: d.ref, code, name: d.name, publisher, publisherName, signature, layer: d.layer, version: d.version,
          effectiveFrom: d.effectiveFrom, reviewed: d.reviewed,
          legalOk: !d.legislation.some((id) => replaced.has(id) || expiredLaws.has(lawOf(id))),
          legalReplaced: d.legislation.some((id) => replaced.has(id)),
          legalExpired: d.legislation.some((id) => expiredLaws.has(lawOf(id))),
          legalPending: d.legislation.some((id) => pendingLaws.has(lawOf(id))), sourceName: source.name,
          installed: running.has(d.ref), held: held.has(d.ref), provinces: holders.get(code)?.size ?? 0,
        })
      }
    }
    return found
  }

  async function installed() {
    const svc = await bffToken()
    const [installs, held, published] = await Promise.all([
      gw(svc, '/data/installations?select=*&order=service_code'),
      gw(svc, '/data/packages?select=code,publisher_id,version,layer,name,effective_from,reviewed,based_on,file,signer&order=code,version'),
      gw(svc, '/data/services?status=eq.xuat-ban&select=code,name&order=code'),
    ])
    const now = new Date()
    const metaOf = new Map(held.map((p) => [formatRef(p.code, p.publisher_id, p.version), p]))
    const codes = new Set(installs.map((i) => i.service_code))
    return {
      packages: installs.map((i) => {
        const meta = metaOf.get(i.package_ref)
        return { ...i, package: meta ? { ...meta, expired: Boolean(meta.signer?.notAfter) && new Date(meta.signer.notAfter) < now } : null }
      }),
      unpackaged: published.filter((s) => !codes.has(s.code)).map(({ code, name }) => ({ code, name })),
      pulled: held.filter((p) => p.publisher_id === NATIONAL.id && !codes.has(p.code))
        .map((p) => ({ ref: formatRef(p.code, p.publisher_id, p.version), code: p.code, name: p.name, version: p.version, effective_from: p.effective_from })),
    }
  }

  // Per code, the newest national version above the composed one and the newest package of the province publisher it follows.
  async function updates() {
    const svc = await bffToken()
    const me = instance().id
    const [installs, held, rows] = await Promise.all([
      gw(svc, '/data/installations?select=service_code,package_ref,national_ref&order=service_code'),
      gw(svc, '/data/packages?select=code,publisher_id,version,name,effective_from,based_on'),
      sources.catalogs(),
    ])
    const candidates = [
      ...held.map((p) => ({ code: p.code, publisher: p.publisher_id, version: p.version, ref: formatRef(p.code, p.publisher_id, p.version), name: p.name, effectiveFrom: p.effective_from })),
      ...rows.filter((r) => r.enabled).flatMap((r) => cachedPackages(r).map(catalogCandidate).filter(Boolean)),
    ]
    const basedOn = new Map(held.map((p) => [formatRef(p.code, p.publisher_id, p.version), p.based_on]))
    const newest = (code, publisher, above) => highestBy(candidates.filter((c) => c.code === code && c.publisher === publisher && compareVersions(c.version, above) > 0))
    const found = []
    for (const i of installs) {
      const code = i.service_code
      const add = (kind, current, c) => c && found.push({ code, name: c.name, kind, current, target: c.ref, effectiveFrom: c.effectiveFrom })
      if (i.national_ref) add('national', i.national_ref, newest(code, NATIONAL.id, parseRef(i.national_ref).version))
      // An own package follows the province package it was derived from, compared with that version, not its own.
      const followed = parseRef(i.package_ref).publisher === me ? basedOn.get(i.package_ref)?.tinh : i.package_ref
      const lineage = followed ? parseRef(followed) : null
      if (lineage && lineage.publisher !== me) add('province', i.package_ref, newest(code, lineage.publisher, lineage.version))
    }
    return found
  }

  async function installationOf(svc, code) {
    const [row] = await gw(svc, `/data/installations?service_code=eq.${enc(code)}&select=service_code,package_ref,national_ref,scheduled,scheduled_from`)
    if (!row) throw new HttpError(404, `Thủ tục ${code} chưa đóng gói nên chưa nâng cấp được`)
    return row
  }

  // shortcut: retry times live in this process, so a restart retries at once; keep them in installations when more than one BFF runs
  const retries = new Map()

  const runs = (installation, target) => target === installation.package_ref || target === installation.national_ref
  // install refuses a national layer below the composed one, so such a schedule could only fail once an hour for ever.
  const outdated = (installation, target) => {
    const { publisher, version } = parseRef(target)
    return publisher === NATIONAL.id && Boolean(installation.national_ref) && compareVersions(version, parseRef(installation.national_ref).version) < 0
  }
  // A schedule that changes starts with no failed attempt behind it.
  async function setSchedule(svc, code, target, from) {
    await gw(svc, `/data/installations?service_code=eq.${enc(code)}`, { method: 'PATCH', body: { scheduled: target, scheduled_from: from } })
    retries.delete(code)
  }

  // A layer that does not compose is what the comparison screen shows in red, so its errors come back as guards.
  function composed(national, province) {
    try {
      return compose(national, province)
    } catch (err) {
      if (!err.errors) throw err
      return { service: null, excerpts: [], guards: err.errors }
    }
  }

  // The province files run on unchanged over the new national layer, under its name, as a rebase signs them.
  const rebased = (national, province) => composed(national, { manifest: { ...province.manifest, ten: national.manifest.ten }, data: province.data })

  // A province package as it runs: over the national layer it names, fetched and checked like install does.
  async function onBase(svc, pkg) {
    const baseRef = pkg.manifest.dua_tren.quoc_gia
    if (baseRef && parseRef(baseRef).code !== pkg.manifest.ma) throw new HttpError(400, `Lớp nền ${baseRef} không cùng mã thủ tục ${pkg.manifest.ma}`)
    const national = baseRef ? (await obtainNational(svc, baseRef)).accepted : null
    return { ...composed(national, pkg), national }
  }

  // What replacing the running package with `manifest` would lose, for the user to confirm; null when nothing is lost.
  function replaces(manifest, installation) {
    const { publisher } = parseRef(installation.package_ref)
    if (publisher === manifest.nha_phat_hanh) return null
    return `Gói ${refOf(manifest)} sẽ thay gói đang chạy ${installation.package_ref} của nhà phát hành ${publisher}, những chỗ gói đó khác sẽ không còn`
  }

  // The province files run on unchanged and only the national layer under them moves, so this instance signs the result.
  // provinceFiles is not used: it holds the locked fields to the old national layer, which a new one may change.
  async function rebase(svc, { code, target, installation, held }) {
    if (!installation.national_ref) throw new HttpError(400, `Thủ tục ${code} không ghép lớp quốc gia nên không nâng cấp lớp quốc gia được`)
    if (compareVersions(parseRef(target).version, parseRef(installation.national_ref).version) < 0) {
      throw new HttpError(409, `Lớp quốc gia ${target} thấp hơn lớp đang ghép ${installation.national_ref}`)
    }
    const [national, running] = await Promise.all([obtainNational(svc, target), obtainSigned(svc, installation.package_ref)])
    const nat = national.accepted.manifest
    const manifest = ownManifest({ code, name: nat.ten, baseRef: target, installation, held, effectiveFrom: nat.hieu_luc_tu })
    const result = rebased(national.accepted, { manifest, data: running.accepted.data })
    const files = new Map([...running.accepted.files].filter(([name]) => name !== 'thu-tuc.jsonld'))
    files.set('thu-tuc.jsonld', Buffer.from(JSON.stringify(result.service, null, 2)))
    // The province files are kept, so replacing the running package loses nothing and needs no confirmation.
    const reused = result.service && await signedBefore(svc, held, target, files)
    // The signed date is part of the package: a schedule for another day gets a package that starts on that day.
    const request = (from) => (reused?.manifest.hieu_luc_tu === from
      ? { ref: refOf(reused.manifest) }
      : buildPackage({ ...manifest, hieu_luc_tu: from }, files, keys().signer).then((built) => ({ built })))
    return { ...result, manifest, confirm: null, effectiveFrom: nat.hieu_luc_tu, request }
  }

  // A rebase that failed after its package was kept is retried on the same files and day: reusing that package keeps
  // one version per rebase instead of signing, and advertising in the catalog, a new one on every retry.
  async function signedBefore(svc, held, target, files) {
    const me = instance().id
    const last = highestBy(held.filter((p) => p.publisher_id === me))
    if (last?.based_on?.quoc_gia !== target) return null
    try {
      const { accepted } = await obtainSigned(svc, formatRef(last.code, me, last.version))
      const same = accepted.files.size === files.size && [...files].every(([name, bytes]) => accepted.files.get(name)?.equals(bytes))
      return same ? accepted : null
    } catch (err) {
      // An unreadable copy is only a missed reuse: a new version is signed as before.
      log.error({ err, version: last.version }, 'held own package unreadable for reuse')
      return null
    }
  }

  async function direct(svc, target, installation) {
    const { accepted: pkg } = await obtainSigned(svc, target, (m) => {
      if (m.lop !== 'tinh') throw new HttpError(400, `${target} không phải gói tỉnh`)
    })
    return {
      ...(await onBase(svc, pkg)), manifest: pkg.manifest, confirm: replaces(pkg.manifest, installation),
      effectiveFrom: pkg.manifest.hieu_luc_tu, request: () => ({ ref: target }),
    }
  }

  // What an upgrade would run and what the guards say of it, without writing anything.
  async function plan(svc, code, target, installation) {
    if (parseRef(target).code !== code) throw new HttpError(400, `Gói ${target} không phải của thủ tục ${code}`)
    const held = await gw(svc, `/data/packages?code=eq.${enc(code)}&select=code,publisher_id,version,layer,based_on`)
    const built = parseRef(target).publisher === NATIONAL.id ? await rebase(svc, { code, target, installation, held }) : await direct(svc, target, installation)
    return { ...built, guards: built.guards ?? await guardsOf(svc, built.service, built.excerpts) }
  }

  // Install's checks, run before a schedule is stored: the draft is not one of them, since an upgrade keeps it,
  // and the confirmation stays in `confirm` for the caller to ask.
  async function checked(svc, code, target, installation) {
    const planned = await plan(svc, code, target, installation)
    if (planned.guards.length) throw refuse(planned.guards)
    checkPlacement(planned.manifest, installation, null, UPGRADE)
    return planned
  }

  // Publishing over the service row clears its draft, so a designer's work in progress is put back afterwards,
  // also when a later step fails: the deploy may already have cleared it.
  async function keepingDraft(svc, code, work, done = 'nâng cấp') {
    const [row] = await gw(svc, `/data/services?code=eq.${enc(code)}&select=draft`)
    let finished = false
    try {
      const result = await work()
      finished = true
      return result
    } finally {
      if (row?.draft) {
        try {
          await gw(svc, `/data/services?code=eq.${enc(code)}`, { method: 'PATCH', body: { draft: row.draft } })
        } catch (err) {
          log.error({ err, code }, 'the Studio draft was not put back')
          // A failed work keeps its own error; only a finished one reports the lost draft.
          if (finished) throw new HttpError(502, `Thủ tục ${code} đã được ${done} nhưng chưa giữ lại được bản nháp ở Xưởng`)
        }
      }
    }
  }

  const apply = (svc, code, planned, from, actor) => keepingDraft(svc, code, async () => install(await planned.request(from), actor, UPGRADE))

  async function preview(code, target) {
    const svc = await bffToken()
    const installation = await installationOf(svc, code)
    const { service, excerpts, guards, manifest } = await plan(svc, code, target, installation)
    const placement = []
    try {
      checkPlacement(manifest, installation, null, UPGRADE)
    } catch (err) {
      if (!(err instanceof HttpError)) throw err
      placement.push(err.message)
    }
    return { service, excerpts, guards: [...guards, ...placement] }
  }

  // Two versions of one procedure as each would run, and what tells them apart, read without writing anything.
  // A national `b` is the rebase an upgrade would install: the province layer of `a` over that national layer.
  async function compare(a, b) {
    const [from, to] = [parseRef(a), parseRef(b)]
    if (from.code !== to.code) throw new HttpError(400, `Gói ${a} và ${b} không cùng một thủ tục`)
    const svc = await bffToken()
    const national = to.publisher === NATIONAL.id
    const province = (ref) => (m) => {
      if (m.lop !== 'tinh') throw new HttpError(400, `${ref} không phải gói tỉnh. Hãy so sánh từ gói tỉnh đang chạy`)
    }
    const [{ accepted: current }, { accepted: target }] = await Promise.all([
      obtainSigned(svc, a, province(a)),
      national ? obtainNational(svc, b) : obtainSigned(svc, b, province(b)),
    ])
    if (national && !current.manifest.dua_tren.quoc_gia) {
      throw new HttpError(400, `Thủ tục ${from.code} không ghép lớp quốc gia nên không nâng cấp lớp quốc gia được`)
    }
    const [onCurrent, onTarget] = await Promise.all([onBase(svc, current), national ? null : onBase(svc, target)])
    const before = { ...onCurrent, pkg: current }
    const after = national ? { ...rebased(target, current), national: target, pkg: current } : { ...onTarget, pkg: target }
    const guards = after.guards ?? await guardsOf(svc, after.service, after.excerpts)
    // A side that does not compose has nothing to diff; for the target its errors are the guards.
    const both = Boolean(before.service && after.service)
    const override = both ? { before: overrides(before), after: overrides(after) } : { before: false, after: false }
    return {
      before: before.service, after: after.service, guards, override,
      changes: both ? changesOf(before, after, override) : { national: [], province: [] },
      excerpts: both ? excerptChanges(before, after) : [],
    }
  }

  // Both refs name one signed content, so a layering is computed once per pair. A failure is kept for a while too, so a bad
  // copy is not read and checked again on every question; a key store still starting (busy) is not a failure of the copy.
  const layerings = boundedMap(LAYERED_LIMIT)
  async function layered(svc, nationalRef, runningRef) {
    const key = `${nationalRef} ${runningRef}`
    const hit = layerings.get(key)
    if (hit?.error && Date.now() - hit.at < FAILED_LAYERING_MS) throw hit.error
    if (hit && !hit.error) return hit.service
    try {
      const [national, current] = await Promise.all([
        obtainSigned(svc, nationalRef, nationalOnly(nationalRef), HELD_ONLY),
        obtainSigned(svc, runningRef, () => {}, HELD_ONLY),
      ])
      const { service } = rebased(national.accepted, current.accepted)
      layerings.set(key, { service })
      return service
    } catch (err) {
      if (!err.busy) layerings.set(key, { error: err, at: Date.now() })
      throw err
    }
  }

  // The procedure in force on `asOf` among the packages held here, read without writing anything. Which held packages may
  // answer is the installation's: what runs, what is scheduled and what ran before (procedureVersions.js). A national
  // package newer than the layer that runs is put under the province layer that runs now, as compare rebases it; one that
  // does not compose with it is only its national values (layered: false). layered: true says the layering was computed,
  // not that it would pass install's guards. With no version kept for that day the running service row answers, with no ref.
  // Read errors are thrown, never taken for a refusal, so a caller cannot show the national values as if they had been layered.
  async function versionAt(code, asOf) {
    const svc = await bffToken()
    const [rows, [installation]] = await Promise.all([
      gw(svc, `/data/packages?code=eq.${enc(code)}&select=code,publisher_id,version,layer,effective_from,service`),
      gw(svc, `/data/installations?service_code=eq.${enc(code)}&select=package_ref,national_ref,scheduled`),
    ])
    const running = installation?.package_ref ?? null
    const found = versionIn(rows, code, asOf, { running, scheduled: installation?.scheduled ?? null, nationalRef: installation?.national_ref ?? null })
    if (!found) {
      const [row] = await gw(svc, `/data/services?code=eq.${enc(code)}&status=eq.xuat-ban&select=jsonld`)
      return row ? { ref: null, layer: null, effectiveFrom: null, service: row.jsonld, running: true } : null
    }
    if (found.layer !== 'quoc-gia') return { ...found, running: found.ref === running }
    // A national package found while one runs is newer than its national layer (procedureVersions keeps no other).
    if (!installation?.national_ref) return { ...found, layered: false, running: false }
    const service = await layered(svc, found.ref, running)
    return service ? { ...found, service, layered: true, running: false } : { ...found, layered: false, running: false }
  }

  async function upgrade(code, target, from, actor, { overwrite = false } = {}) {
    const svc = await bffToken()
    const installation = await installationOf(svc, code)
    if (runs(installation, target)) {
      await setSchedule(svc, code, null, null)
      return { ref: installation.package_ref }
    }
    const planned = await refusing(target, actor, () => checked(svc, code, target, installation))
    if (from < planned.effectiveFrom) throw new HttpError(400, `Ngày nâng cấp không được sớm hơn ngày hiệu lực ${planned.effectiveFrom} của gói ${target}`)
    const now = from <= todayVN()
    // shortcut: installations has no column to keep a confirmation until the due day, so such an upgrade only runs now; add one if it must be scheduled
    if (planned.confirm && !now) throw new HttpError(400, `${planned.confirm}. Việc này cần xác nhận nên không hẹn ngày được, hãy nâng cấp vào ngày ${from}`)
    if (planned.confirm && !overwrite) {
      const ask = Object.assign(new HttpError(409, planned.confirm), { overwrite: true })
      await recordRefusal(target, ask, actor)
      throw ask
    }
    if (now) return { ref: (await apply(svc, code, planned, from, actor)).ref }
    await setSchedule(svc, code, target, from)
    await event(svc, { kind: 'hen', package_ref: target, reason: `Nâng cấp từ ngày ${from}`, actor })
    return { scheduled: from }
  }

  // A schedule stays until it runs, so a date missed while the server was down is applied on the next call.
  // A failing one is retried at most once an hour, which also bounds the tu-choi events install writes for it.
  async function applyDue(asOf) {
    const svc = await bffToken()
    const rows = await gw(svc, `/data/installations?scheduled_from=lte.${todayVN(asOf)}&select=service_code,package_ref,national_ref,scheduled,scheduled_from&order=service_code`)
    const due = new Set(rows.map((r) => r.service_code))
    for (const code of retries.keys()) if (!due.has(code)) retries.delete(code)
    const upgraded = []
    for (const row of rows) {
      const code = row.service_code
      const schedule = `${row.scheduled} ${row.scheduled_from}`
      // A remove, a cancel or an install of this code is running; the schedule is looked at again on the next tick.
      if (installing.has(code)) continue
      const last = retries.get(code)
      if (last?.schedule === schedule && Date.now() - last.at < RETRY_MS) continue
      const already = runs(row, row.scheduled)
      let stale = false
      let planned = null
      try {
        stale = !already && outdated(row, row.scheduled)
        if (already) {
          await setSchedule(svc, code, null, null)
        } else if (stale) {
          // The ledger has no kind for a dropped schedule, so it is a tu-choi that says why.
          const reason = `Bỏ hẹn nâng cấp lên ${row.scheduled} từ ngày ${row.scheduled_from}: lớp quốc gia đang ghép ${row.national_ref} đã cao hơn`
          await event(svc, { kind: 'tu-choi', package_ref: row.scheduled, reason, actor: SYSTEM_ACTOR })
          // Only this schedule is dropped: one stored after the rows were read stays.
          await gw(svc, `/data/installations?service_code=eq.${enc(code)}&scheduled=eq.${enc(row.scheduled)}&scheduled_from=eq.${enc(row.scheduled_from)}`, {
            method: 'PATCH', body: { scheduled: null, scheduled_from: null },
          })
        } else {
          const ready = await checked(svc, code, row.scheduled, row)
          // upgrade() never schedules these, but the running package may have changed since the schedule was stored.
          if (ready.confirm) throw new HttpError(409, `${ready.confirm}. Không ai xác nhận được khi đến hẹn, hãy nâng cấp trực tiếp ở thẻ Cập nhật`)
          planned = ready
          // The rows were read before the checks above, so a removal, a cancel or a new schedule in between must win.
          // shortcut: keepingDraft awaits a read of the draft before install takes its lock, so even one BFF can let a removal or a cancel that lands
          // in that window be overridden; it is unlikely and undone by removing again or rolling back. Hold one lock across the re-read and install if it is seen
          const [live] = await gw(svc, `/data/installations?service_code=eq.${enc(code)}&select=scheduled,scheduled_from`)
          if (live?.scheduled !== row.scheduled || live.scheduled_from !== row.scheduled_from) continue
          await apply(svc, code, planned, row.scheduled_from, SYSTEM_ACTOR)
          upgraded.push(code)
        }
        retries.delete(code)
      } catch (err) {
        log.error({ err, code, target: row.scheduled }, 'scheduled upgrade failed, retried in an hour')
        // Install writes tu-choi for its own steps; a refusal before it is written here, and retried at once if that write failed.
        const written = already || stale || planned ? true : await recordRefusal(row.scheduled, err, SYSTEM_ACTOR)
        if (written) retries.set(code, { schedule, at: Date.now() })
      }
    }
    return upgraded
  }

  // Held under the per-code lock like remove, so a due tick or an install does not run while the schedule is being dropped.
  // The ledger has no kind for a cancelled schedule, so it is a tu-choi that says so; the event goes first, as in remove.
  function unschedule(code, actor) {
    return withLock(code, async () => {
      const svc = await bffToken()
      const [row] = await gw(svc, `/data/installations?service_code=eq.${enc(code)}&select=scheduled,scheduled_from`)
      if (!row) throw new HttpError(404, `Thủ tục ${code} không có gói nào đang cài`)
      if (!row.scheduled) throw new HttpError(404, `Thủ tục ${code} không có hẹn nâng cấp nào`)
      await event(svc, { kind: 'tu-choi', package_ref: row.scheduled, reason: `Huỷ hẹn nâng cấp từ ngày ${row.scheduled_from}`, actor })
      await setSchedule(svc, code, null, null)
    })
  }

  // The previous package comes back through install, so it is fetched, checked and guarded as any install is; it is held, so an expired certificate does not block it.
  async function rollback(code, actor) {
    const svc = await bffToken()
    const [installation] = await gw(svc, `/data/installations?service_code=eq.${enc(code)}&select=package_ref,previous`)
    if (!installation) throw new HttpError(404, `Thủ tục ${code} không có gói nào đang cài`)
    if (!installation.previous) throw new HttpError(409, `Thủ tục ${code} chưa có bản trước để quay lại`)
    const { ref } = await keepingDraft(svc, code, () => install({ ref: installation.previous }, actor, ROLLBACK), 'quay lại')
    return { ref }
  }

  // Unpublishing leaves the archive and the Studio draft alone, and requests already filed run on the process they started with.
  // The per-code lock keeps an install or a due schedule from republishing the code while its row is being deleted.
  function remove(code, actor) {
    return withLock(code, async () => {
      const svc = await bffToken()
      const [installation] = await gw(svc, `/data/installations?service_code=eq.${enc(code)}&select=package_ref`)
      if (!installation) throw new HttpError(404, `Thủ tục ${code} không có gói nào đang cài`)
      try {
        // The event goes first so a failure part-way leaves the installation in place for a retry. A retry after a failed
        // status or delete writes a second `go`: the ledger may hold an event for a removal that did not finish, never the reverse.
        await event(svc, { kind: 'go', package_ref: installation.package_ref, reason: null, actor })
        await gw(svc, `/data/services?code=eq.${enc(code)}`, { method: 'PATCH', body: { status: 'nhap' } })
        await gw(svc, `/data/installations?service_code=eq.${enc(code)}`, { method: 'DELETE' })
      } catch (err) {
        log.error({ err, code }, 'package removal failed')
        throw new HttpError(502, `Chưa gỡ xong thủ tục ${code}, hãy kiểm tra rồi gỡ lại`)
      } finally {
        // Citizens and the assistant stop seeing the procedure once the status changes, so the chunks follow it in the background.
        Promise.resolve().then(() => sync({ gw, svc })).catch((err) => log.error({ err }, 'chunk sync after removal failed'))
      }
    })
  }

  // A renewed publisher certificate re-signs what this instance published, so installs elsewhere keep a valid chain. Only the
  // signature and chain change; the newer fetched_at moves the catalog's modified date, so other instances refresh and adopt it.
  async function resignOwn() {
    const { signer } = keys()
    const svc = await bffToken()
    const rows = await gw(svc, `/data/packages?publisher_id=eq.${enc(instance().id)}&select=code,publisher_id,version,storage_key,manifest_sha256,signer&order=code,version`)
    const done = []
    for (const row of rows.filter((r) => r.signer?.path === 'chung-thu' && outlasts(signer, r.signer))) {
      const ref = formatRef(row.code, row.publisher_id, row.version)
      try {
        await withLock(row.code, async () => {
          const held = Buffer.from(await (await getFile(row.storage_key)).arrayBuffer())
          // Storage is re-signed only when it still holds the manifest this instance published, signed by a key it trusts.
          const before = await checkSigned(svc, readPackage(held), { checkExpiry: false })
          if (before.manifestSha256 !== row.manifest_sha256) throw new Error(`stored package is not the published manifest ${row.manifest_sha256}`)
          const bytes = await resignPackage(held, signer)
          const pkg = await checkSigned(svc, readPackage(bytes), { checkExpiry: true })
          checkRef(pkg.manifest, ref)
          await putFile(row.storage_key, bytes, 'application/gzip')
          await gw(svc, `/data/packages?code=eq.${enc(row.code)}&publisher_id=eq.${enc(row.publisher_id)}&version=eq.${enc(row.version)}`, {
            method: 'PATCH',
            body: { signature: pkg.signature, sha256: pkg.sha256, chain: pkg.chainPem, signer: signerRow(pkg.signer), fetched_at: new Date().toISOString() },
          })
        })
        done.push(ref)
      } catch (err) {
        // A code being installed is re-signed on the next daily run.
        if (!err.busy) log.error({ err, ref }, 'could not re-sign an own package')
      }
    }
    return done
  }

  // Another publisher's renewal reaches this instance as a catalog copy of a held manifest whose chain runs longer. It is checked
  // as a new install would check it and stored through keep, as an install's replacement is.
  async function adoptResigned() {
    const { rootPems } = keys()
    const svc = await bffToken()
    const [rows, copies] = await Promise.all([
      gw(svc, '/data/packages?select=code,publisher_id,version,sha256,manifest_sha256,signer,legislation&order=code,publisher_id,version'),
      sources.copies(),
    ])
    const now = new Date()
    const adopted = []
    for (const row of rows) {
      const ref = formatRef(row.code, row.publisher_id, row.version)
      const longer = copies.filter((c) => c.ref === ref && c.manifestSha256 === row.manifest_sha256 && c.sha256 && c.sha256 !== row.sha256 && c.chain
        && outlasts(chainStatus({ chainPem: c.chain, publisherId: row.publisher_id, rootPems, now }), row.signer))
      for (const copy of longer) {
        try {
          const kept = await withLock(row.code, async () => {
            const bytes = await sources.download(copy.url)
            const pkg = await checkSigned(svc, readPackage(bytes), { checkExpiry: true })
            checkRef(pkg.manifest, ref)
            const stored = await isHeld(svc, pkg)
            if (!stored?.replace) return false
            await keep(svc, { accepted: pkg, bytes, origin: copy.url, stored }, row.legislation)
            return true
          })
          if (kept) {
            adopted.push(ref)
            break
          }
        } catch (err) {
          // A code being installed is looked at again on the next refresh.
          if (err.busy) break
          log.error({ err, ref, origin: copy.url }, 'could not adopt a re-signed package copy')
        }
      }
    }
    return adopted
  }

  return { install, release, packageInfo, lookup, pull, ensureTrust, available, installed, updates, preview, compare, versionAt, upgrade, applyDue, unschedule, rollback, remove, resignOwn, adoptResigned }
}
