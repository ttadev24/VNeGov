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
import { useState } from 'react'
import { Dialog } from 'radix-ui'
import { List, X } from '@phosphor-icons/react'
import Sidebar from './Sidebar.js'

// Below 1024px the sidebar opens as a sheet from the left; Radix traps focus and returns it to the menu button on close.
export default function MobileSheet({ groups, path }) {
  const [open, setOpen] = useState(false)
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <button type="button" className="icon-btn menu-btn" aria-label="Mở menu"><List aria-hidden="true" /></button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="nav-sheet-overlay" />
        <Dialog.Content className="nav-sheet" aria-describedby={undefined}>
          <Dialog.Title className="visually-hidden">Điều hướng</Dialog.Title>
          <Dialog.Close asChild>
            <button type="button" className="icon-btn nav-sheet-close" aria-label="Đóng menu"><X aria-hidden="true" /></button>
          </Dialog.Close>
          <Sidebar groups={groups} path={path} onNavigate={() => setOpen(false)} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
