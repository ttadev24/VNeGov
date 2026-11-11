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
import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from '@playwright/test'
import { callTool, decodeJwt, discover, keycloakLogin, oauthLogin, refresh, rpc, within } from './lib/mcpClient.mjs'

// Design 2026-11-11-mcp-cam-rut, section 1 criteria 1-4: grant, plug in, revoke, re-grant, roles, unplug.
const env = process.env
for (const name of ['ENV_FILE', 'APP_PORT', 'KEYCLOAK_PORT', 'MCP_PUBLIC_URL', 'DEMO_USER_PASSWORD', 'MCP_CONNECTOR_SECRET']) {
  if (!env[name]) throw new Error(`${name} is not set: run ./scripts/e2e-mcp.sh`)
}
const APP = `http://localhost:${env.APP_PORT}`
const MCP = env.MCP_PUBLIC_URL
const ISSUER = `${env.KEYCLOAK_PUBLIC_URL ?? `http://localhost:${env.KEYCLOAK_PORT}`}/realms/vnegov`
const ROOT = fileURLToPath(new URL('..', import.meta.url))
const CONNECTOR = { clientId: 'mcp-claude', clientSecret: env.MCP_CONNECTOR_SECRET }
const TOOLS = ['hoi_tro_ly', 'kiem_chung_giay', 'tim_thu_tuc', 'tra_dieu_luat', 'tra_phuong', 'xem_thu_tuc']
const REVOKE_LIMIT_MS = 6000 // design D4: the 5-second introspection cache plus the revoke itself
const UNPLUG_LIMIT_MS = 13_000 // 5 + 4 + 3 s, see step (i)

// One account per run, so a stack kept with KEEP=1 can run the scenario again.
const stamp = Date.now().toString(36)
const grantee = { name: `Nguyễn Thử MCP ${stamp}`, email: `syt.${stamp}@e2e.vnegov.local`, unit: 'Sở Y tế (thử)' }
const username = `mcp.${grantee.email}`
const newPassword = `E2e-${stamp}-Doi-Mat-Khau`
// Argument text that must never reach the log screen or the event API (design D14).
const ASK_MARK = `DauVetCauHoi${stamp}`

const dc = (...args) => execFileSync('docker', ['compose', '--env-file', env.ENV_FILE, ...args], { cwd: ROOT, encoding: 'utf8', stdio: 'pipe', maxBuffer: 64 * 1024 * 1024 })
const directToken = async (user) => {
  const res = await fetch(`${ISSUER}/protocol/openid-connect/token`, {
    method: 'POST',
    body: new URLSearchParams({ grant_type: 'password', client_id: 'vnegov-web', username: user, password: env.DEMO_USER_PASSWORD }),
  })
  return (await res.json()).access_token
}
/** A failed MCP answer as the assertion message: who answered (gateway or server) shows in the body and the header. */
const answer = (res) => `HTTP ${res.status} ${JSON.stringify(res.body).slice(0, 200)} ${res.headers.get('www-authenticate') ?? ''}`
const appGet = (path, token) =>fetch(`${APP}${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} })

async function webLogin(browser, user, path = '/truy-cap-mcp') {
  const context = await browser.newContext()
  const page = await context.newPage()
  await page.goto(path)
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).first().click()
  await page.locator('#username').waitFor()
  await keycloakLogin(page, { username: user, password: env.DEMO_USER_PASSWORD }, page.waitForURL(`${APP}${path}**`))
  return { context, page }
}

async function shot(page, name) {
  if (!env.SHOTS) return
  mkdirSync(env.SHOTS, { recursive: true })
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 900 })
    await page.waitForTimeout(300)
    await page.screenshot({ path: join(env.SHOTS, `${name}-${width}.png`), fullPage: true })
  }
  await page.setViewportSize({ width: 1280, height: 900 })
}

/** The checks of criterion 1 with a working token: six tools, sourced answers, a graceful hoi_tro_ly without an LLM. */
async function plugsIn(token) {
  const init = await rpc(MCP, token, 'initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'vnegov-e2e', version: '1' } })
  expect(init.status, answer(init)).toBe(200)
  expect(init.body.result.serverInfo.name).toBeTruthy()

  const list = await rpc(MCP, token, 'tools/list', {})
  expect(list.status, answer(list)).toBe(200)
  expect(list.body.result.tools.map((t) => t.name).sort()).toEqual(TOOLS)
  for (const t of list.body.result.tools) expect(t.annotations?.readOnlyHint, t.name).toBe(true)

  const services = await callTool(MCP, token, 'tim_thu_tuc', { tu_khoa: 'kết hôn' })
  expect(services.status).toBe(200)
  expect(services.result.isError).toBeFalsy()
  const found = services.result.structuredContent.ket_qua
  expect(found.length).toBeGreaterThan(0)
  for (const s of found) expect(s.nguon).toMatch(new RegExp(`^${APP}/id/service/`))

  const wards = await callTool(MCP, token, 'tra_phuong', { ten: 'Sài Gòn' })
  expect(wards.status).toBe(200)
  expect(wards.result.isError).toBeFalsy()
  const ward = wards.result.structuredContent.ket_qua.find((w) => w.ten === 'Phường Sài Gòn')
  expect(ward).toBeTruthy()
  expect(ward.nguon).toBe(`${APP}/id/area/${ward.ma}`)
}

test('MCP plug-in: grant, plug in, revoke, re-grant, roles, unplug', async ({ browser }) => {
  let so, tempPassword, as, first, second

  await test.step('(a) Sở grants access and sees the temporary password once', async () => {
    so = await webLogin(browser, 'quantri')
    const page = so.page
    await expect(page.getByRole('heading', { name: 'Truy cập AI', level: 2 })).toBeVisible()
    await expect(page.getByText('MCP đang chạy')).toBeVisible()
    await expect(page.getByText(`Địa chỉ máy chủ MCP: ${MCP}`)).toBeVisible()
    await page.getByLabel('Họ tên').fill(grantee.name)
    await page.getByLabel('Email').fill(grantee.email)
    await page.getByLabel('Đơn vị').fill(grantee.unit)
    await page.getByRole('button', { name: 'Cấp quyền', exact: true }).click()
    const box = page.getByRole('group', { name: `Mật khẩu tạm của ${username}` })
    await expect(box).toBeVisible()
    await expect(box.getByText('Chỉ hiện một lần.')).toBeVisible()
    tempPassword = (await box.locator('code').textContent()).trim()
    expect(tempPassword.length).toBeGreaterThanOrEqual(16)
    const row = page.getByRole('row').filter({ hasText: grantee.name })
    await expect(row).toContainText(grantee.unit)
    await expect(row).toContainText('Đang cấp')
    await shot(page, 'truy-cap-mcp-granted')

    await box.getByRole('button', { name: 'Đã lưu, ẩn đi' }).click()
    await expect(box).toBeHidden()
    await page.reload()
    await expect(page.getByRole('row').filter({ hasText: grantee.name })).toBeVisible()
    expect(await page.content()).not.toContain(tempPassword)
    const listed = await (await appGet('/api/mcp/access', await directToken('quantri'))).text()
    expect(listed).not.toContain(tempPassword)
  })

  await test.step('(b) /mcp without a token: 401 naming the resource metadata, metadata correct', async () => {
    const res = await rpc(MCP, null, 'tools/list', {})
    expect(res.status).toBe(401)
    const header = res.headers.get('www-authenticate')
    expect(header).toMatch(/^Bearer /)
    const found = await discover(MCP)
    expect(found.prmUrl).toBe(`${new URL(MCP).origin}/.well-known/oauth-protected-resource/mcp`)
    expect(header).toContain(`resource_metadata="${found.prmUrl}"`)
    expect(found.prm.resource).toBe(MCP)
    expect(found.prm.authorization_servers).toEqual([ISSUER])
    expect(found.prm.scopes_supported).toContain('mcp')
    expect(found.as.issuer).toBe(ISSUER)
    expect(found.as.authorization_endpoint).toBe(`${ISSUER}/protocol/openid-connect/auth`)
    expect(found.as.token_endpoint).toBe(`${ISSUER}/protocol/openid-connect/token`)
    expect(found.as.code_challenge_methods_supported).toContain('S256')
    as = found.as
  })

  await test.step('(c) the new account logs in over OAuth, changes the temporary password and calls the tools', async () => {
    const ext = await browser.newContext()
    first = await oauthLogin(await ext.newPage(), { authUrl: as.authorization_endpoint, tokenUrl: as.token_endpoint, ...CONNECTOR,
      username, password: tempPassword, newPassword })
    await ext.close()
    expect(first.passwordChanged).toBe(true)
    const claims = decodeJwt(first.accessToken)
    expect(claims.iss).toBe(ISSUER)
    expect([claims.aud].flat()).toContain(MCP)
    expect(claims.azp).toBe('mcp-claude')
    expect(claims.preferred_username).toBe(username)
    expect(claims.scope.split(' ')).toContain('mcp')
    expect(first.refreshToken).toBeTruthy()
    await plugsIn(first.accessToken)

    // No LLM in this stack, so the BFF's answer path fails (as /public/ask does): the tool answers with a tool error the AI
    // can read (mcp/bff.py: busy, or a BFF error), no JSON-RPC error, and the server keeps serving.
    const ask = await callTool(MCP, first.accessToken, 'hoi_tro_ly', { cau_hoi: `Đăng ký kết hôn cần gì? ${ASK_MARK}` })
    expect(ask.status).toBe(200)
    expect(ask.error).toBeNull()
    expect(ask.result.isError).toBe(true)
    expect(ask.result.content[0].text).toMatch(/^(Hệ thống đang bận\. Thử lại sau \d+ giây|VNeGov trả lỗi, vui lòng thử lại sau\.)/)
    expect((await rpc(MCP, first.accessToken, 'tools/list', {})).status).toBe(200)
  })

  await test.step('(d) the log on the screen shows the calls and nothing of their arguments', async () => {
    const page = so.page
    await page.reload()
    const log = page.locator('section[aria-labelledby="h-mcp-log"]')
    for (const tool of ['tim_thu_tuc', 'tra_phuong', 'hoi_tro_ly']) {
      await expect(log.getByRole('row').filter({ hasText: `Gọi công cụ ${tool}` }).filter({ hasText: username }).first()).toBeVisible()
    }
    await expect(log.getByRole('row').filter({ hasText: 'Tạo tài khoản' }).filter({ hasText: username }).first()).toContainText('Bởi quantri')
    const shown = await log.textContent()
    for (const arg of ['kết hôn', 'Sài Gòn', ASK_MARK]) expect(shown).not.toContain(arg)
    const events = await (await appGet('/api/mcp/events?limit=200', await directToken('quantri'))).text()
    for (const arg of ['kết hôn', 'Sài Gòn', ASK_MARK, tempPassword]) expect(events).not.toContain(arg)
    const row = page.getByRole('row').filter({ hasText: grantee.name })
    await expect(row).not.toContainText('Chưa có lệnh gọi')
    await shot(page, 'truy-cap-mcp-so')
  })

  await test.step('(e) Sở revokes: the same access token is refused within 6 s, the refresh token is dead', async () => {
    const page = so.page
    await page.getByRole('button', { name: `Thu hồi ${grantee.name}` }).click()
    const dialog = page.getByRole('dialog', { name: 'Thu hồi quyền' })
    await expect(dialog).toContainText(grantee.email)
    const clicked = Date.now()
    await dialog.getByRole('button', { name: 'Thu hồi', exact: true }).click()
    const refused = await within(REVOKE_LIMIT_MS, async () => {
      const res = await rpc(MCP, first.accessToken, 'tools/list', {})
      return res.status === 200 ? null : res
    }, { what: 'the revoked token being refused' })
    const ms = Date.now() - clicked
    console.log(`revoke: the access token was refused after ${ms} ms with HTTP ${refused.value.status}`)
    // The revoke (contract C5) leaves the group and ends the session in one go, so once the 5-second cache runs out
    // introspection says inactive (401, design D4); a probe landing between those two Keycloak calls sees the role gone (403).
    const header = refused.value.headers.get('www-authenticate')
    if (refused.value.status === 403) expect(header).toContain('error="insufficient_scope"')
    else {
      expect(refused.value.status).toBe(401)
      expect(header).toContain('error="invalid_token"')
    }
    expect(ms).toBeLessThanOrEqual(REVOKE_LIMIT_MS)
    await within(REVOKE_LIMIT_MS, async () => (await rpc(MCP, first.accessToken, 'tools/list', {})).status === 401,
      { what: 'the revoked token being inactive' })
    const again = await refresh(as.token_endpoint, CONNECTOR, first.refreshToken)
    expect(again.status).toBe(400)
    expect(again.body.error).toBe('invalid_grant')
    await expect(dialog).toBeHidden()
    await expect(page.getByRole('row').filter({ hasText: grantee.name })).toContainText('Đã thu hồi')
  })

  await test.step('(f) Sở grants again: a fresh login works, the old token stays refused', async () => {
    const page = so.page
    await page.getByRole('button', { name: `Cấp lại ${grantee.name}` }).click()
    const dialog = page.getByRole('dialog', { name: 'Cấp lại quyền' })
    await dialog.getByRole('button', { name: 'Cấp lại', exact: true }).click()
    await expect(page.getByRole('row').filter({ hasText: grantee.name })).toContainText('Đang cấp')
    const ext = await browser.newContext()
    second = await oauthLogin(await ext.newPage(), { authUrl: as.authorization_endpoint, tokenUrl: as.token_endpoint, ...CONNECTOR,
      username, password: newPassword })
    await ext.close()
    expect(second.passwordChanged).toBe(false)
    expect((await rpc(MCP, second.accessToken, 'tools/list', {})).status).toBe(200)
    expect((await callTool(MCP, second.accessToken, 'tim_thu_tuc', { tu_khoa: 'kết hôn' })).result.isError).toBeFalsy()
    // The revoke ended the old session, so its token is not brought back by the new grant.
    expect((await rpc(MCP, first.accessToken, 'tools/list', {})).status).toBe(401)
  })

  await test.step('(g) Bộ sees the read-only banner and no write button', async () => {
    const bo = await webLogin(browser, 'quantri.bo')
    const page = bo.page
    await expect(page.getByText('Bạn xem truy cập AI với vai Bộ: chỉ xem danh sách và nhật ký, không cấp hay thu hồi quyền.')).toBeVisible()
    await expect(page.getByRole('row').filter({ hasText: grantee.name })).toContainText('Đang cấp')
    await expect(page.getByRole('heading', { name: 'Cấp quyền mới' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: /^(Cấp quyền|Thu hồi|Cấp lại)/ })).toHaveCount(0)
    await expect(page.getByRole('columnheader', { name: 'Thao tác' })).toHaveCount(0)
    const token = await directToken('quantri.bo')
    const write = await fetch(`${APP}/api/mcp/access`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Bộ thử', email: `bo.${stamp}@e2e.vnegov.local`, unit: 'Bộ' }) })
    expect(write.status).toBe(403)
    await shot(page, 'truy-cap-mcp-bo')
    await bo.context.close()
  })

  await test.step('(h) a citizen is stopped at the gate', async () => {
    const citizen = await webLogin(browser, 'dan.an')
    const page = citizen.page
    await expect(page.getByRole('heading', { name: 'Chưa có quyền mở trang này' })).toBeVisible()
    await expect(page.getByText('Tài khoản của bạn không có vai Sở hoặc Bộ nên không mở được trang này.')).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Truy cập AI', level: 2 })).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Truy cập AI' })).toHaveCount(0)
    expect((await appGet('/api/mcp/access', await directToken('dan.an'))).status).toBe(403)
    await citizen.context.close()
  })

  await test.step('(i) unplugged: /mcp 503, the rest runs, the portal says so, smoke.sh passes; plugged back in it works', async () => {
    dc('stop', 'mcp')
    try {
      // The gateway keeps the stopped container's address for dns_resolver_valid (5 s, platform/apisix/config.yaml) plus
      // the DNS client's fixed 4-second stale window, and a call sent then waits out the 3-second connect timeout (504):
      // at most 12 s of 504 before every answer is 503.
      const codes = []
      await within(UNPLUG_LIMIT_MS, async () => {
        const res = await fetch(MCP, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })
        codes.push(res.status)
        return res.status === 503
      }, { every: 500, what: '/mcp answering 503' })
      console.log(`unplug: /mcp answered ${codes.join(', ')}`)
      expect(codes.filter((c) => c !== 503 && c !== 504)).toEqual([])
      for (let i = 0; i < 5; i++) expect((await fetch(MCP, { method: 'POST', body: '{}' })).status).toBe(503)

      expect((await appGet('/api/me', await directToken('quantri'))).status).toBe(200)
      expect((await appGet('/public/instance')).status).toBe(200)
      // The status is cached for 30 seconds (app/server/status.js).
      await within(40_000, async () => {
        const res = await appGet('/public/status')
        return res.ok && (await res.json()).services.find((s) => s.id === 'mcp')?.state === 'down'
      }, { every: 2000, what: '/public/status reporting mcp down' })
      const portal = await browser.newPage()
      await portal.goto('/')
      await expect(portal.locator('.sys-services li').filter({ hasText: 'Cổng MCP cho AI ngoài' })).toContainText('Ngừng')
      await portal.close()
      await so.page.reload()
      await expect(so.page.getByText('MCP: Ngừng')).toBeVisible()

      const smoke = execFileSync('./scripts/smoke.sh', { cwd: ROOT, encoding: 'utf8', env: { ...env, ENV_FILE: env.ENV_FILE } })
      expect(smoke).toContain('ok   mcp: off, the gateway answers /mcp with 503')
      expect(smoke).not.toContain('FAIL')
    } finally {
      dc('start', 'mcp')
    }
    await within(60_000, async () => (await fetch(MCP, { method: 'POST', body: '{}' })).status === 401, { every: 1000, what: 'mcp answering again' })
    const renewed = await refresh(as.token_endpoint, CONNECTOR, second.refreshToken)
    expect(renewed.status).toBe(200)
    try {
      await plugsIn(renewed.body.access_token)
    } catch (e) {
      console.log(dc('logs', '--no-color', '--since', '2m', 'mcp').split('\n').filter((l) => /ERROR|WARN|503|failed/i.test(l)).slice(-20).join('\n'))
      throw e
    }
  })

  await test.step('the temporary password and the asked text are in no service log', async () => {
    const logs = dc('logs', '--no-color', 'app', 'mcp')
    expect(logs).not.toContain(tempPassword)
    expect(logs).not.toContain(ASK_MARK)
    expect(logs).not.toContain(first.accessToken.slice(-40))
  })
  await so.context.close()
})
