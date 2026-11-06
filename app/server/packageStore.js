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
import { publish, validateService } from './designer.js'
import { GENERIC_ERROR, HttpError } from './forms.js'
import { instance } from './instance.js'
import { LOCKED_FIELDS, compose, defaultFlow, guardErrors, lockedValues, provinceFiles } from './layers.js'
import { buildPackage, bumpMinor, compareVersions, fileNameOf, fingerprintOf, instanceKey, parseRef, readPackage, refOf, verifySignature } from './package.js'

export const STEPS = ['fetch', 'verify', 'schema', 'compose', 'guards', 'deploy', 'ledger']

const REFUSING_STEPS = STEPS.slice(0, STEPS.indexOf('guards') + 1)
const INSTALL_KINDS = ['cai', 'nang-cap', 'quay-lai']
// The upgrade itself is the confirmation, and a scheduled one has nobody left to ask.
const UPGRADE = { kind: 'nang-cap', overwrite: true }
const NATIONAL = { id: 'quoc-gia', name: 'Bộ Tư pháp (mô phỏng)' }
const SYSTEM_ACTOR = 'he-thong'
const UNKNOWN_REF = 'khong-ro'
const MAX_REASON = 500
const MAX_QUERY = 100
const upsert = { method: 'POST', prefer: 'resolution=merge-duplicates' }
const enc = encodeURIComponent

export const todayVN = (now = new Date()) => now.toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' })

const citedIn = (pkg) => [pkg.data['thu-tuc.yaml']?.legislation].flat().flatMap((c) => (typeof c?.id === 'string' ? [c.id] : []))
const highest = (versions) => versions.toSorted(compareVersions).at(-1)
const highestBy = (items) => items.toSorted((a, b) => compareVersions(a.version, b.version)).at(-1)
const refuse = (errors) => Object.assign(new HttpError(400, errors.join('; ')), { errors })

// The base a release builds on: the one already composed, else the newest national package held, else none.
function nationalBase(code, installation, held) {
  if (installation?.national_ref) return installation.national_ref
  const version = highest(held.filter((p) => p.code === code && p.layer === 'quoc-gia').map((p) => p.version))
  return version ? `${code}/${NATIONAL.id}@${version}` : null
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
  const own = highest(held.filter((p) => p.publisher_id === me.id).map((p) => p.version))
  return {
    dinh_dang: 1, ma: code, ten: name, phien_ban: own ? bumpMinor(own) : '1.0.0', lop: 'tinh', nha_phat_hanh: me.id,
    hieu_luc_tu: effectiveFrom, tham_dinh: false, dua_tren: { quoc_gia: baseRef, tinh: derivedFrom(installation, held, me.id) },
  }
}

// A cached catalog may predate a field or hold an entry this code never parsed, so such an entry is not a candidate.
function catalogCandidate(d) {
  if (typeof d?.ref !== 'string' || typeof d.name !== 'string' || typeof d.effectiveFrom !== 'string') return null
  try {
    return { ...parseRef(d.ref), ref: d.ref, name: d.name, effectiveFrom: d.effectiveFrom }
  } catch {
    return null
  }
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

export function createPackageStore({ gw, bffToken, putFile, getFile, sync, sources, log }) {
  // shortcut: một tiến trình BFF, đổi sang khoá DB khi chạy nhiều bản
  const installing = new Set()

  async function recordRefusal(ref, err, actor) {
    try {
      await gw(await bffToken(), '/data/rpc/append_package_event', {
        method: 'POST', body: { p: { kind: 'tu-choi', package_ref: ref ?? UNKNOWN_REF, reason: err.message.slice(0, MAX_REASON), actor } },
      })
    } catch (ledgerErr) {
      log.error({ err: ledgerErr }, 'could not record a refused package')
    }
  }

  async function checkSigned(svc, pkg) {
    const publisher = pkg.manifest.nha_phat_hanh
    const [trusted] = await gw(svc, `/data/trusted_publishers?id=eq.${enc(publisher)}&select=public_key`)
    if (!trusted) throw new HttpError(400, `Nhà phát hành "${publisher}" chưa được tin cậy. Hãy thêm nguồn của nhà phát hành này rồi cài lại`)
    verifySignature(pkg, trusted.public_key)
  }

  function checkRef(manifest, ref) {
    if (refOf(manifest) !== ref) throw new HttpError(400, `Gói nhận được là ${refOf(manifest)}, không phải ${ref}`)
  }

  // Every copy can fail on its own, so a bad one only moves on to the next. A corrupt held copy falls through too;
  // `repair` marks that case so the good bytes replace it.
  async function obtain(svc, ref, accept) {
    const { code, publisher, version } = parseRef(ref)
    const [held] = await gw(svc, `/data/packages?code=eq.${enc(code)}&publisher_id=eq.${enc(publisher)}&version=eq.${enc(version)}&select=storage_key,origin_url`)
    let tried = 0
    let failure = null
    const attempt = async (read, origin) => {
      tried += 1
      try {
        const bytes = await read()
        return { bytes, accepted: await accept(bytes), origin }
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
    for (const url of await sources.locate(ref)) {
      const got = await attempt(() => sources.download(url), url)
      if (got) return { ...got, repair: Boolean(held) }
    }
    if (!failure) throw new HttpError(404, `Không tìm thấy gói ${ref} trong kho hay trên nguồn nào đang bật`)
    throw new HttpError(failure.status ?? 502, `${failure.message} (đã thử ${tried} bản)`)
  }

  // A package is immutable once held, and two refs can map to one file name because codes and publishers may hold "-".
  async function isHeld(svc, pkg) {
    const ref = refOf(pkg.manifest)
    const [row] = await gw(svc, `/data/packages?file=eq.${enc(fileNameOf(ref))}&select=code,publisher_id,version,sha256`)
    if (!row) return false
    const heldRef = `${row.code}/${row.publisher_id}@${row.version}`
    if (heldRef !== ref) throw new HttpError(409, `Gói ${ref} trùng tên tệp với gói ${heldRef} đang giữ`)
    if (row.sha256 !== pkg.sha256) throw new HttpError(409, `Gói ${ref} đã có trong kho với nội dung khác. Gói đã giữ thì không đổi được, hãy phát hành phiên bản mới`)
    return true
  }

  const obtainSigned = (svc, ref, check = () => {}) => obtain(svc, ref, async (bytes) => {
    const pkg = readPackage(bytes)
    await checkSigned(svc, pkg)
    checkRef(pkg.manifest, ref)
    check(pkg.manifest)
    return pkg
  })

  async function obtainNational(svc, ref) {
    const got = await obtainSigned(svc, ref, (m) => {
      if (m.lop !== 'quoc-gia' || m.nha_phat_hanh !== NATIONAL.id) throw new HttpError(400, `${ref} không phải gói quốc gia`)
    })
    return { ...got, stored: await isHeld(svc, got.accepted) }
  }

  async function guardsOf(svc, service, excerpts) {
    const [codes, articles] = await Promise.all([gw(svc, '/data/services?select=code'), gw(svc, '/data/law_articles?select=id,text')])
    const others = codes.map((c) => c.code).filter((c) => c !== service.identifier)
    return [...guardErrors({ service, excerpts, articles }), ...validateService(service, others, articles.map((a) => a.id))]
  }

  async function keep(svc, { accepted: pkg, bytes, origin, stored, repair }, legislation) {
    if (stored && !repair) return
    const { manifest: m } = pkg
    const file = fileNameOf(refOf(m))
    const storageKey = `packages/${file}`
    await putFile(storageKey, bytes, 'application/gzip')
    await gw(svc, '/data/packages', {
      ...upsert,
      body: [{
        code: m.ma, publisher_id: m.nha_phat_hanh, version: m.phien_ban, layer: m.lop, name: m.ten, effective_from: m.hieu_luc_tu,
        reviewed: m.tham_dinh, based_on: m.dua_tren, legislation, manifest: m, signature: pkg.signature, sha256: pkg.sha256,
        file, storage_key: storageKey, origin_url: origin, fetched_at: new Date().toISOString(),
      }],
    })
  }

  async function record(svc, code, { ref, baseRef, running, kind, actor }) {
    try {
      await gw(svc, '/data/installations', {
        ...upsert,
        body: [{
          service_code: code, package_ref: ref, national_ref: baseRef,
          previous: running?.package_ref === ref ? running.previous : running?.package_ref ?? null,
          scheduled: null, scheduled_from: null, installed_at: new Date().toISOString(), installed_by: actor,
        }],
      })
      await gw(svc, '/data/rpc/append_package_event', { method: 'POST', body: { p: { kind, package_ref: ref, reason: null, actor } } })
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
      if (installing.has(code)) throw new HttpError(409, `Thủ tục ${code} đang được cài`)
      installing.add(code)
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
    const verify = async (bytes) => {
      if (current === 'fetch') {
        finish()
        begin('verify')
      }
      const read = readPackage(bytes)
      ref ??= refOf(read.manifest)
      if (!locked) lock(read.manifest.ma)
      await checkSigned(svc, read)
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
          gw(svc, `/data/installations?service_code=eq.${code}&select=package_ref,previous`),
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
        await keep(svc, source, service.legislation)
        return publish(svc, service, actor, { gw, sync: async () => ({}) })
      })

      try {
        await step('ledger', () => record(svc, published.code, { ref, baseRef, running, kind, actor }))
      } finally {
        // The citizen flow needs only the service row and the deployment, so embeddings never delay the install.
        Promise.resolve().then(() => sync({ gw, svc })).catch((err) => log.error({ err }, 'chunk sync after install failed'))
      }
      return { ref, code: published.code, processKey: published.processKey, ms: Date.now() - started }
    } catch (err) {
      // The step line reaches the browser, so only messages written for users go out.
      onStep({ step: current, status: 'failed', message: err instanceof HttpError ? err.message : GENERIC_ERROR })
      if (REFUSING_STEPS.includes(current)) await recordRefusal(ref, err, actor)
      throw err
    } finally {
      if (locked) installing.delete(locked)
    }
  }

  // A release goes through install like any package, so it is checked against the key pinned for this instance.
  async function release(service, actor) {
    const svc = await bffToken()
    const code = enc(service.identifier)
    const [[installation], held, articles] = await Promise.all([
      gw(svc, `/data/installations?service_code=eq.${code}&select=package_ref,national_ref`),
      gw(svc, `/data/packages?code=eq.${code}&select=code,publisher_id,version,layer,based_on`),
      gw(svc, '/data/law_articles?select=id,text'),
    ])
    const baseRef = nationalBase(service.identifier, installation, held)
    // shortcut: version chosen outside the per-code lock, a concurrent release gets 409, add a lock when more than one designer releases
    const manifest = ownManifest({ code: service.identifier, name: service.name, baseRef, installation, held, effectiveFrom: todayVN() })
    let files
    try {
      const national = baseRef ? (await obtainNational(svc, baseRef)).accepted : null
      files = provinceFiles({ ...service, 'x:flow': service['x:flow'] ?? defaultFlow(service.processingTime) }, national, articles)
    } catch (err) {
      // Install records its own refusals; these come before it, so they are recorded here the same way.
      await recordRefusal(refOf(manifest), err, actor)
      throw err
    }
    const { ref, code: installed, processKey } = await install({ built: buildPackage(manifest, files, instanceKey()) }, actor, { overwrite: true })
    return { code: installed, processKey, ref }
  }

  async function lockedValuesOf(svc, ref) {
    try {
      return lockedValues((await obtainNational(svc, ref)).accepted)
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

  async function pull(ref, actor) {
    parseRef(ref)
    const svc = await bffToken()
    let got
    try {
      got = await obtainNational(svc, ref)
    } catch (err) {
      await recordRefusal(ref, err, actor)
      throw err
    }
    await keep(svc, got, citedIn(got.accepted))
    return { ref }
  }

  async function ensureTrust() {
    const svc = await bffToken()
    const me = instance()
    const own = instanceKey()
    const nationalKey = process.env.NATIONAL_PUBLIC_KEY
    const nationalUrl = process.env.NATIONAL_SOURCE_URL
    const publishers = [{ id: me.id, name: me.publisherName, public_key: own.publicKey, fingerprint: own.fingerprint, added_by: SYSTEM_ACTOR }]
    if (nationalKey) publishers.push({ ...NATIONAL, public_key: nationalKey, fingerprint: fingerprintOf(nationalKey), added_by: SYSTEM_ACTOR })
    await gw(svc, '/data/trusted_publishers', { ...upsert, body: publishers })
    if (!nationalUrl) return
    if (!nationalKey) {
      log.error('NATIONAL_SOURCE_URL is set without NATIONAL_PUBLIC_KEY; the national source was not added')
      return
    }
    // ignore-duplicates: a restart must not re-enable a source the operator turned off.
    await gw(svc, '/data/package_sources?on_conflict=url', {
      method: 'POST', prefer: 'resolution=ignore-duplicates',
      body: [{ name: 'Nguồn quốc gia', url: nationalUrl, publisher_id: NATIONAL.id }],
    })
  }

  // Datasets come from cached catalogs only, so a dead source never slows or breaks the listing.
  async function available(q = '') {
    const svc = await bffToken()
    const [rows, trusted, installs, articles] = await Promise.all([
      sources.list(),
      gw(svc, '/data/trusted_publishers?select=id,name'),
      gw(svc, '/data/installations?select=package_ref'),
      gw(svc, '/data/law_articles?select=id&replaced_by=not.is.null'),
    ])
    const names = new Map(trusted.map((t) => [t.id, t.name]))
    const running = new Set(installs.map((i) => i.package_ref))
    const replaced = new Set(articles.map((a) => a.id))
    const needle = String(q).trim().slice(0, MAX_QUERY).toLocaleLowerCase('vi')
    const own = instance().id
    const seen = new Set()
    const found = []
    for (const source of rows.filter((r) => r.enabled)) {
      for (const d of source.catalog?.packages ?? []) {
        // A catalog cached before the dataset gained these fields stays out of the list until its next refresh.
        if (typeof d.name !== 'string' || typeof d.effectiveFrom !== 'string' || typeof d.reviewed !== 'boolean' || !Array.isArray(d.legislation)) continue
        const { code, publisher } = parseRef(d.ref)
        if (publisher === own || seen.has(d.ref)) continue
        seen.add(d.ref)
        if (needle && ![d.name, code].some((v) => v.toLocaleLowerCase('vi').includes(needle))) continue
        found.push({
          ref: d.ref, code, name: d.name, publisher, publisherName: names.get(publisher) ?? publisher, layer: d.layer, version: d.version,
          effectiveFrom: d.effectiveFrom, reviewed: d.reviewed, legalOk: !d.legislation.some((id) => replaced.has(id)), sourceName: source.name,
          installed: running.has(d.ref), trusted: names.has(publisher),
        })
      }
    }
    return found
  }

  async function installed() {
    const svc = await bffToken()
    const [installs, held, published] = await Promise.all([
      gw(svc, '/data/installations?select=*&order=service_code'),
      gw(svc, '/data/packages?select=code,publisher_id,version,layer,name,effective_from,reviewed&order=code,version'),
      gw(svc, '/data/services?status=eq.xuat-ban&select=code,name&order=code'),
    ])
    const metaOf = new Map(held.map((p) => [`${p.code}/${p.publisher_id}@${p.version}`, p]))
    const codes = new Set(installs.map((i) => i.service_code))
    return {
      packages: installs.map((i) => ({ ...i, package: metaOf.get(i.package_ref) ?? null })),
      unpackaged: published.filter((s) => !codes.has(s.code)).map(({ code, name }) => ({ code, name })),
      pulled: held.filter((p) => p.publisher_id === NATIONAL.id && !codes.has(p.code))
        .map((p) => ({ ref: `${p.code}/${p.publisher_id}@${p.version}`, code: p.code, name: p.name, version: p.version, effective_from: p.effective_from })),
    }
  }

  // Per code, the newest national version above the composed one and the newest package of the province publisher it follows.
  async function updates() {
    const svc = await bffToken()
    const me = instance().id
    const [installs, held, rows] = await Promise.all([
      gw(svc, '/data/installations?select=service_code,package_ref,national_ref&order=service_code'),
      gw(svc, '/data/packages?select=code,publisher_id,version,name,effective_from,based_on'),
      sources.list(),
    ])
    const candidates = [
      ...held.map((p) => ({ code: p.code, publisher: p.publisher_id, version: p.version, ref: `${p.code}/${p.publisher_id}@${p.version}`, name: p.name, effectiveFrom: p.effective_from })),
      ...rows.filter((r) => r.enabled).flatMap((r) => (Array.isArray(r.catalog?.packages) ? r.catalog.packages : []).map(catalogCandidate).filter(Boolean)),
    ]
    const basedOn = new Map(held.map((p) => [`${p.code}/${p.publisher_id}@${p.version}`, p.based_on]))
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

  const runs = (installation, target) => target === installation.package_ref || target === installation.national_ref
  const setSchedule = (svc, code, target, from) =>
    gw(svc, `/data/installations?service_code=eq.${enc(code)}`, { method: 'PATCH', body: { scheduled: target, scheduled_from: from } })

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
    const composed = compose(national.accepted, { manifest, data: running.accepted.data })
    const files = new Map([...running.accepted.files].filter(([name]) => name !== 'thu-tuc.jsonld'))
    files.set('thu-tuc.jsonld', Buffer.from(JSON.stringify(composed.service, null, 2)))
    return { ...composed, effectiveFrom: nat.hieu_luc_tu, request: (from) => ({ built: buildPackage({ ...manifest, hieu_luc_tu: from }, files, instanceKey()) }) }
  }

  async function direct(svc, code, target) {
    const { accepted: pkg } = await obtainSigned(svc, target, (m) => {
      if (m.lop !== 'tinh') throw new HttpError(400, `${target} không phải gói tỉnh`)
    })
    const baseRef = pkg.manifest.dua_tren.quoc_gia
    if (baseRef && parseRef(baseRef).code !== code) throw new HttpError(400, `Lớp nền ${baseRef} không cùng mã thủ tục ${code}`)
    const national = baseRef ? (await obtainNational(svc, baseRef)).accepted : null
    return { ...compose(national, pkg), effectiveFrom: pkg.manifest.hieu_luc_tu, request: () => ({ ref: target }) }
  }

  // What an upgrade would run and what the guards say of it, without writing anything.
  async function plan(svc, code, target, installation) {
    if (parseRef(target).code !== code) throw new HttpError(400, `Gói ${target} không phải của thủ tục ${code}`)
    const held = await gw(svc, `/data/packages?code=eq.${enc(code)}&select=code,publisher_id,version,layer,based_on`)
    const built = parseRef(target).publisher === NATIONAL.id ? await rebase(svc, { code, target, installation, held }) : await direct(svc, code, target)
    return { ...built, guards: await guardsOf(svc, built.service, built.excerpts) }
  }

  async function checked(svc, code, target, installation) {
    const planned = await plan(svc, code, target, installation)
    if (planned.guards.length) throw refuse(planned.guards)
    return planned
  }

  async function preview(code, target) {
    const svc = await bffToken()
    const { service, excerpts, guards } = await plan(svc, code, target, await installationOf(svc, code))
    return { service, excerpts, guards }
  }

  async function upgrade(code, target, from, actor) {
    const svc = await bffToken()
    const installation = await installationOf(svc, code)
    if (runs(installation, target)) {
      await setSchedule(svc, code, null, null)
      return { ref: installation.package_ref }
    }
    let planned
    try {
      planned = await checked(svc, code, target, installation)
    } catch (err) {
      await recordRefusal(target, err, actor)
      throw err
    }
    if (from < planned.effectiveFrom) throw new HttpError(400, `Ngày nâng cấp không được sớm hơn ngày hiệu lực ${planned.effectiveFrom} của gói ${target}`)
    if (from <= todayVN()) return { ref: (await install(planned.request(from), actor, UPGRADE)).ref }
    await setSchedule(svc, code, target, from)
    await gw(svc, '/data/rpc/append_package_event', { method: 'POST', body: { p: { kind: 'hen', package_ref: target, reason: `Nâng cấp từ ngày ${from}`, actor } } })
    return { scheduled: from }
  }

  // shortcut: a failure repeating every tick is logged and written once per process, so a restart reports it once more; keep it in the database if that matters
  const reported = new Map()

  async function reportDue({ service_code: code, scheduled: target }, err, refused) {
    const key = `${target} ${err.message}`
    if (reported.get(code) === key) return
    reported.set(code, key)
    log.error({ err, code, target }, 'scheduled upgrade failed, the next tick retries')
    // Install writes tu-choi for its own steps; a refusal before it is written here.
    if (refused) await recordRefusal(target, err, SYSTEM_ACTOR)
  }

  // A schedule stays until it runs, so a date missed while the server was down is applied on the next call.
  async function applyDue(asOf) {
    const svc = await bffToken()
    const rows = await gw(svc, `/data/installations?scheduled_from=lte.${todayVN(asOf)}&select=service_code,package_ref,national_ref,scheduled,scheduled_from&order=service_code`)
    const upgraded = []
    for (const row of rows) {
      const code = row.service_code
      const already = runs(row, row.scheduled)
      let planned = null
      try {
        if (already) {
          await setSchedule(svc, code, null, null)
        } else {
          planned = await checked(svc, code, row.scheduled, row)
          await install(planned.request(row.scheduled_from), SYSTEM_ACTOR, UPGRADE)
          upgraded.push(code)
        }
        reported.delete(code)
      } catch (err) {
        await reportDue(row, err, !already && !planned)
      }
    }
    return upgraded
  }

  return { install, release, packageInfo, pull, ensureTrust, available, installed, updates, preview, upgrade, applyDue }
}
