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
import { ACESFilmicToneMapping, DirectionalLight, Euler, PMREMGenerator, PerspectiveCamera, Quaternion, SRGBColorSpace, Scene, Vector3, WebGLRenderer } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { VOWELS, faceWeights, gazeWeights, morphKey, mouthWeights, syllableStarts } from './character.js'

const MODEL = '/nhan-vat/nhan-vat.glb'
const FRAME_MS = 1000 / 30
const EASE = 0.14 // share of the way to the target face and pose covered each frame

// Head motion per state, in radians: tilt to the side, nod down, and how far the idle sway turns the head.
const POSES = {
  idle: { tilt: 0, nod: 0, sway: 0.05 },
  listening: { tilt: 0.09, nod: 0.05, sway: 0.02 },
  thinking: { tilt: -0.05, nod: -0.06, sway: 0.03 },
  speaking: { tilt: 0, nod: 0.02, sway: 0.04 },
}
// The model is rigged in an A-pose; these turn the upper arms down to the sides (Biped local axes, found by probing).
const ARMS = { Bip01_L_UpperArm: [0, 0.85, -0.1], Bip01_R_UpperArm: [0, -0.85, -0.1] }

/**
 * The Rocketbox Business_Male_02 character (MIT, docs/adr/0022-nhan-vat-rocketbox.md), head and shoulders.
 * Rejects when no WebGL context can be made (before downloading the model) or when the model cannot be loaded.
 * level() gives how open the mouth should be, 0 to 1; the mouth stays shut unless the state is speaking.
 */
export async function createCharacter(canvas, { level }) {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true })
  renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio || 1, 2))
  renderer.setClearColor(0x000000, 0)
  renderer.outputColorSpace = SRGBColorSpace
  renderer.toneMapping = ACESFilmicToneMapping

  const scene = new Scene()
  const pmrem = new PMREMGenerator(renderer)
  const environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
  scene.environment = environment
  const key = new DirectionalLight(0xfff4e8, 1.6)
  key.position.set(-1, 2, 2.5)
  scene.add(key)
  const camera = new PerspectiveCamera(20, 1, 0.05, 20)

  let model
  try {
    model = (await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(MODEL)).scene
  } catch (err) {
    pmrem.dispose()
    environment.dispose()
    renderer.dispose()
    throw err
  }
  scene.add(model)

  const bones = {}
  const faces = []
  model.traverse((o) => {
    if (o.isBone) bones[o.name] = o
    if (o.morphTargetDictionary) {
      faces.push({ influences: o.morphTargetInfluences, index: Object.fromEntries(Object.entries(o.morphTargetDictionary).map(([k, i]) => [morphKey(k), i])) })
      o.frustumCulled = false // the skinned bounds are those of the bind pose
    }
  })
  const rest = Object.fromEntries(Object.entries(bones).map(([n, b]) => [n, b.quaternion.clone()]))
  const euler = new Euler()
  const offset = new Quaternion()
  // Sets a bone to its rest pose turned by x, y, z radians on its own axes; never accumulates frame to frame.
  const turn = (name, x, y, z) => {
    const b = bones[name]
    if (b) b.quaternion.copy(rest[name]).multiply(offset.setFromEuler(euler.set(x, y, z)))
  }
  for (const [name, r] of Object.entries(ARMS)) turn(name, ...r)
  model.updateMatrixWorld(true)
  const head = new Vector3()
  bones.Bip01_Head.getWorldPosition(head)

  const face = {} // the current weight of every shape driven so far, eased toward its target
  const apply = (target) => {
    for (const k of new Set([...Object.keys(face), ...Object.keys(target)])) {
      face[k] = (face[k] ?? 0) + ((target[k] ?? 0) - (face[k] ?? 0)) * EASE
      for (const f of faces) if (k in f.index) f.influences[f.index[k]] = face[k]
    }
  }

  const set = (weights) => {
    for (const [k, v] of Object.entries(weights)) for (const f of faces) if (k in f.index) f.influences[f.index[k]] = v
  }

  let state = 'idle'
  let mood = null
  let nodAt = -1e9
  const pose = { ...POSES.idle }
  let frame = 0
  let last = 0
  let running = false
  let nextBlink = 2000
  let nextSaccade = 0
  const gaze = { x: 0, y: 0 }
  let vowel = 'aa'
  let lastOpen = 0

  function draw(now) {
    frame = requestAnimationFrame(draw)
    if (now - last < FRAME_MS - 1) return
    last = now
    const t = now / 1000
    const target = POSES[state]
    for (const k of Object.keys(pose)) pose[k] += (target[k] - pose[k]) * EASE

    // Small eye jumps around the person in front; thinking looks up and aside.
    if (now >= nextSaccade) {
      nextSaccade = now + 700 + Math.random() * 1800
      gaze.x = state === 'thinking' ? 0.45 : (Math.random() - 0.5) * 0.3
      gaze.y = state === 'thinking' ? 0.45 : (Math.random() - 0.5) * 0.2
    }
    const blink = now >= nextBlink ? Math.sin(Math.min(1, (now - nextBlink) / 150) * Math.PI) : 0
    if (now >= nextBlink + 150) nextBlink = now + 2500 + Math.random() * 3500
    const open = state === 'speaking' ? Math.min(1, Math.max(0, level())) : 0
    if (syllableStarts(lastOpen, open)) vowel = VOWELS[Math.floor(Math.random() * VOWELS.length)]
    lastOpen = open
    apply({ ...faceWeights({ state, mood }), ...gazeWeights(gaze.x, gaze.y) })
    // The mouth already follows the voice frame by frame (speakingMouth); easing it again leaves it half open between syllables.
    set({ ...mouthWeights(open, vowel), eyeBlinkLeft: blink, eyeBlinkRight: blink })

    // Biped head axes: x turns, y tilts, z nods down. A nod follows a reply that pleased.
    const nod = pose.nod + 0.08 * Math.sin(Math.min(1, (now - nodAt) / 700) * Math.PI) + 0.03 * open
    const yaw = Math.sin(t * 0.5) * pose.sway + Math.sin(t * 0.23) * 0.02 + gaze.x * 0.06
    turn('Bip01_Neck', yaw * 0.4, pose.tilt * 0.4, nod * 0.4)
    turn('Bip01_Head', yaw * 0.6, pose.tilt * 0.6, nod * 0.6)
    const breath = Math.sin(t * 1.4)
    turn('Bip01_Spine1', 0, 0, breath * 0.01)
    turn('Bip01_L_Clavicle', 0, breath * 0.012, 0)
    turn('Bip01_R_Clavicle', 0, -breath * 0.012, 0)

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
    setMood(m) {
      if (m === 'happy' && mood !== 'happy') nodAt = performance.now()
      mood = m
    },
    resize(width, height) {
      if (!width || !height) return
      renderer.setSize(width, height, false)
      camera.aspect = width / height
      // From just above the hair down: to the chin and collar on the small phone stage, to the chest in the wide column.
      const span = height < 160 ? 0.4 : 0.55
      const middle = head.y + 0.26 - span / 2
      const far = span / 2 / Math.tan((camera.fov * Math.PI) / 360)
      camera.position.set(head.x, middle + 0.03, head.z + far)
      camera.lookAt(head.x, middle, head.z)
      camera.updateProjectionMatrix()
      renderer.render(scene, camera) // setSize clears the canvas; a paused character must stay on screen
    },
    pause,
    resume,
    dispose() {
      pause()
      scene.traverse((o) => {
        o.geometry?.dispose()
        for (const m of [o.material].flat()) {
          if (!m) continue
          for (const v of Object.values(m)) if (v?.isTexture) v.dispose()
          m.dispose()
        }
      })
      environment.dispose()
      pmrem.dispose()
      renderer.dispose()
    },
  }
}
