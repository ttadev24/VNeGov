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
import { HttpError } from './forms.js'
import { instance } from './instance.js'
import { compose, guardErrors } from './layers.js'
import { compareVersions, fileNameOf, fingerprintOf, keyFromSeed, parseRef, readPackage, refOf, verifySignature } from './package.js'

export const STEPS = ['fetch', 'verify', 'schema', 'compose', 'guards', 'deploy', 'ledger']

const REFUSING_STEPS = STEPS.slice(0, STEPS.indexOf('guards') + 1)
const INSTALL_KINDS = ['cai', 'nang-cap', 'quay-lai']
const NATIONAL = { id: 'quoc-gia', name: 'Bộ Tư pháp (mô phỏng)' }
const SYSTEM_ACTOR = 'he-thong'
const UNKNOWN_REF = 'khong-ro'
const MAX_REASON = 500
const upsert = { method: 'POST', prefer: 'resolution=merge-duplicates' }
const enc = encodeURIComponent

export const todayVN = (now = new Date()) => now.toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' })

const citedIn = (pkg) => [pkg.data['thu-tuc.yaml']?.legislation].flat().flatMap((c) => (typeof c?.id === 'string' ? [c.id] : []))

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

  // A source can fail on its own, so a bad answer from one URL only moves on to the next.
  async function obtain(svc, ref, accept = (bytes) => bytes) {
    const { code, publisher, version } = parseRef(ref)
    const [held] = await gw(svc, `/data/packages?code=eq.${enc(code)}&publisher_id=eq.${enc(publisher)}&version=eq.${enc(version)}&select=storage_key,origin_url`)
    if (held) {
      const bytes = Buffer.from(await (await getFile(held.storage_key)).arrayBuffer())
      return { bytes, accepted: await accept(bytes), origin: held.origin_url, held: true }
    }
    let failure = new HttpError(404, `Không tìm thấy gói ${ref} trong kho hay trên nguồn nào đang bật`)
    for (const url of await sources.locate(ref)) {
      try {
        const bytes = await sources.download(url)
        return { bytes, accepted: await accept(bytes), origin: url, held: false }
      } catch (err) {
        log.error({ err, url }, 'package source failed')
        failure = err
      }
    }
    throw failure
  }

  const obtainNational = (svc, ref) => obtain(svc, ref, async (bytes) => {
    const pkg = readPackage(bytes)
    await checkSigned(svc, pkg)
    checkRef(pkg.manifest, ref)
    if (pkg.manifest.lop !== 'quoc-gia' || pkg.manifest.nha_phat_hanh !== NATIONAL.id) throw new HttpError(400, `${ref} không phải gói quốc gia`)
    return pkg
  })

  async function keep(svc, pkg, bytes, origin, legislation) {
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
    const step = async (name, work) => {
      current = name
      onStep({ step: name, status: 'running' })
      try {
        const result = await work()
        onStep({ step: name, status: 'done' })
        return result
      } catch (err) {
        onStep({ step: name, status: 'failed', message: err.message })
        throw err
      }
    }

    try {
      const source = await step('fetch', async () => {
        if (request.ref === undefined) {
          svc = await bffToken()
          return { bytes: request.upload ?? request.built, origin: null, held: false }
        }
        const { code } = parseRef(request.ref)
        ref = request.ref
        lock(code)
        svc = await bffToken()
        return obtain(svc, ref)
      })

      const pkg = await step('verify', async () => {
        const read = readPackage(source.bytes)
        ref ??= refOf(read.manifest)
        if (!locked) lock(read.manifest.ma)
        await checkSigned(svc, read)
        return read
      })
      const { manifest } = pkg
      const baseRef = manifest.dua_tren.quoc_gia ?? null

      const running = await step('schema', async () => {
        checkRef(manifest, ref)
        if (manifest.lop === 'quoc-gia') throw new HttpError(400, 'Gói quốc gia không cài trực tiếp được. Hãy dùng Lấy về rồi tạo lớp tỉnh trong Xưởng')
        if (baseRef && parseRef(baseRef).code !== manifest.ma) throw new HttpError(400, `Lớp nền ${baseRef} không cùng mã thủ tục ${manifest.ma}`)
        const code = enc(manifest.ma)
        const [[installed], [service]] = await Promise.all([
          gw(svc, `/data/installations?service_code=eq.${code}&select=package_ref,previous`),
          gw(svc, `/data/services?code=eq.${code}&select=status,draft`),
        ])
        checkPlacement(manifest, installed, service, { kind, overwrite })
        return installed
      })

      const { base, service, excerpts } = await step('compose', async () => {
        const national = baseRef ? await obtainNational(svc, baseRef) : null
        return { base: national, ...compose(national?.accepted ?? null, pkg) }
      })

      await step('guards', async () => {
        const [codes, articles] = await Promise.all([gw(svc, '/data/services?select=code'), gw(svc, '/data/law_articles?select=id,text')])
        const others = codes.map((c) => c.code).filter((c) => c !== service.identifier)
        const errors = [...guardErrors({ service, excerpts, articles }), ...validateService(service, others, articles.map((a) => a.id))]
        if (errors.length) throw Object.assign(new HttpError(400, errors.join('; ')), { errors })
      })

      const published = await step('deploy', async () => {
        if (base && !base.held) await keep(svc, base.accepted, base.bytes, base.origin, citedIn(base.accepted))
        if (!source.held) await keep(svc, pkg, source.bytes, source.origin, service.legislation)
        return publish(svc, service, actor, { gw, sync: async () => ({}) })
      })

      await step('ledger', async () => {
        await gw(svc, '/data/installations', {
          ...upsert,
          body: [{
            service_code: published.code, package_ref: ref, national_ref: baseRef,
            previous: running?.package_ref === ref ? running.previous : running?.package_ref ?? null,
            scheduled: null, scheduled_from: null, installed_at: new Date().toISOString(), installed_by: actor,
          }],
        })
        await gw(svc, '/data/rpc/append_package_event', { method: 'POST', body: { p: { kind, package_ref: ref, reason: null, actor } } })
      })

      // The citizen flow needs only the service row and the deployment, so embeddings never delay the install.
      Promise.resolve().then(() => sync({ gw, svc })).catch((err) => log.error({ err }, 'chunk sync after install failed'))
      return { ref, code: published.code, processKey: published.processKey, ms: Date.now() - started }
    } catch (err) {
      if (REFUSING_STEPS.includes(current)) await recordRefusal(ref, err, actor)
      throw err
    } finally {
      if (locked) installing.delete(locked)
    }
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
    if (!got.held) await keep(svc, got.accepted, got.bytes, got.origin, citedIn(got.accepted))
    return { ref }
  }

  async function ensureTrust() {
    const svc = await bffToken()
    const me = instance()
    const own = keyFromSeed(process.env.PACKAGE_SIGNING_SEED ?? '')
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

  return { install, pull, ensureTrust }
}
