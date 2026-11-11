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
import { useEffect, useState } from 'react'
import { publicApi } from '../../lib/api.js'
import { instanceLabel } from '../../lib/instanceLabel.js'

export default function InstanceTag() {
  const [info, setInfo] = useState(null)
  const [wards, setWards] = useState(null)
  useEffect(() => {
    // A failed read leaves the tag out (or without its count): the shell never guesses the province.
    publicApi('/instance').then(setInfo, () => {})
    publicApi('/areas').then((list) => setWards(list.length), () => {})
  }, [])
  const tag = instanceLabel(info, wards)
  if (!tag) return null
  return (
    <span className="instance-tag" title={`Bạn đang ở instance ${tag.name}`}>
      <span className="instance-code">{tag.code}</span>{tag.name}{tag.wards && <small>{tag.wards}</small>}
    </span>
  )
}
