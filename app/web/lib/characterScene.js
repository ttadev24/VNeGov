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
import {
  Color, CylinderGeometry, DataTexture, DirectionalLight, Group, HemisphereLight, Mesh, MeshToonMaterial, NearestFilter, PerspectiveCamera,
  RedFormat, Scene, SphereGeometry, TorusGeometry, WebGLRenderer,
} from 'three'

const FRAME_MS = 1000 / 30
const EASE = 0.12 // share of the way to the target pose covered each frame

// The pose each state leans toward; breathing, blinking and the mouth are added on top.
const POSES = {
  idle: { tilt: 0, lean: 0, look: 0, sway: 0.05, swaySpeed: 0.5 },
  listening: { tilt: 0.14, lean: 0.08, look: 0, sway: 0.02, swaySpeed: 0.5 },
  thinking: { tilt: -0.05, lean: 0, look: 1, sway: 0.16, swaySpeed: 0.8 },
  speaking: { tilt: 0, lean: 0.03, look: 0, sway: 0.04, swaySpeed: 0.7 },
}

/**
 * A head-and-shoulders character drawn from basic shapes with three-step toon shading. Throws when no WebGL context can be made.
 * level() gives how open the mouth should be, 0 to 1; the mouth stays shut unless the state is speaking.
 */
export function createCharacter(canvas, { colors, level }) {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true })
  renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio || 1, 2))
  renderer.setClearColor(0x000000, 0)

  const scene = new Scene()
  const camera = new PerspectiveCamera(28, 1, 0.1, 20)
  camera.position.set(0, -0.1, 5)
  camera.lookAt(0, -0.15, 0)
  scene.add(new HemisphereLight(0xffffff, 0x999999, 1.6))
  const key = new DirectionalLight(0xffffff, 1.8)
  key.position.set(-2, 3, 4)
  scene.add(key)

  const steps = new DataTexture(new Uint8Array([90, 170, 255]), 3, 1, RedFormat)
  steps.minFilter = NearestFilter
  steps.magFilter = NearestFilter
  steps.needsUpdate = true
  const toon = (color) => new MeshToonMaterial({ color: new Color(color), gradientMap: steps })
  const mesh = (geometry, material, x = 0, y = 0, z = 0) => {
    const m = new Mesh(geometry, material)
    m.position.set(x, y, z)
    return m
  }
  const skin = toon(colors.skin)
  const dark = toon(colors.eyes)

  const body = new Group()
  scene.add(body)
  const shoulders = mesh(new SphereGeometry(1, 32, 16), toon(colors.shirt), 0, -1.15)
  shoulders.scale.set(1.25, 0.62, 0.78)
  const scarf = mesh(new TorusGeometry(0.3, 0.1, 12, 32), toon(colors.accent), 0, -0.58)
  scarf.rotation.x = Math.PI / 2
  body.add(shoulders, scarf, mesh(new CylinderGeometry(0.17, 0.2, 0.32, 16), skin, 0, -0.45))

  const head = new Group()
  head.position.y = 0.14
  body.add(head)
  const face = mesh(new SphereGeometry(0.62, 32, 24), skin)
  face.scale.set(1, 1.03, 0.95)
  const hair = mesh(new SphereGeometry(0.66, 32, 24, 0, Math.PI * 2, 0, Math.PI * 0.52), toon(colors.hair), 0, 0.04, -0.04)
  hair.rotation.x = -0.3
  const eyes = [-0.21, 0.21].map((x) => {
    const e = mesh(new SphereGeometry(0.075, 16, 12), dark, x, 0.04, 0.56)
    e.scale.z = 0.5
    return e
  })
  const mouth = mesh(new SphereGeometry(0.1, 16, 12), dark, 0, -0.25, 0.56)
  mouth.scale.set(1.3, 0.12, 0.4)
  head.add(face, hair, ...eyes, mouth, mesh(new SphereGeometry(0.11, 12, 8), skin, -0.6, 0), mesh(new SphereGeometry(0.11, 12, 8), skin, 0.6, 0))

  let state = 'idle'
  const pose = { ...POSES.idle }
  let frame = 0
  let last = 0
  let nextBlink = 2500
  let running = false

  function draw(now) {
    frame = requestAnimationFrame(draw)
    if (now - last < FRAME_MS - 1) return
    last = now
    const t = now / 1000
    const target = POSES[state]
    for (const k of Object.keys(pose)) pose[k] += (target[k] - pose[k]) * EASE

    body.position.y = Math.sin(t * 1.6) * 0.015
    shoulders.scale.y = 0.62 + Math.sin(t * 1.6) * 0.008
    head.rotation.z = pose.tilt
    head.position.z = pose.lean
    head.rotation.y = Math.sin(t * pose.swaySpeed) * pose.sway
    const open = state === 'speaking' ? Math.min(1, Math.max(0, level())) : 0
    head.rotation.x = -0.1 * pose.look + Math.sin(t * 4) * 0.03 * open
    mouth.scale.y = 0.12 + open * 0.75
    for (const e of eyes) e.position.y = 0.04 + 0.05 * pose.look

    const blinking = now >= nextBlink && now < nextBlink + 120
    if (now >= nextBlink + 120) nextBlink = now + 2500 + Math.random() * 2500
    for (const e of eyes) e.scale.y = blinking ? 0.1 : 1

    renderer.render(scene, camera)
  }

  function resume() {
    if (running) return
    running = true
    frame = requestAnimationFrame(draw)
  }

  function pause() {
    running = false
    cancelAnimationFrame(frame)
  }

  resume()
  return {
    setState(s) { if (POSES[s]) state = s },
    resize(width, height) {
      if (!width || !height) return
      renderer.setSize(width, height, false)
      camera.aspect = width / height
      camera.updateProjectionMatrix()
      renderer.render(scene, camera) // setSize clears the canvas; a paused character must stay on screen
    },
    pause,
    resume,
    dispose() {
      pause()
      scene.traverse((o) => {
        o.geometry?.dispose()
        o.material?.dispose()
      })
      steps.dispose()
      renderer.dispose()
    },
  }
}
