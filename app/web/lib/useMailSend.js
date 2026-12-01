// ============================================================================
// VNeGov — Trợ Lý Thủ Tục Số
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
import { useEffect, useRef, useState } from 'react'

/**
 * The state of the "send the sheet to my email" box, shared by the normal sheet and the Chữ lớn one so both say the same things.
 * onSend resolves when the mail left and rejects with a sentence for the citizen; the address lives only here and in the sentence
 * that says where the mail went.
 */
export function useMailSend(onSend) {
  const [open, setOpen] = useState(false)
  const [email, setEmail] = useState('')
  const [sending, setSending] = useState(false)
  const [sentTo, setSentTo] = useState('')
  const [failure, setFailure] = useState('')
  const input = useRef(null)
  const toggle = useRef(null)

  useEffect(() => { if (open) input.current?.focus() }, [open])
  // The form closes when the mail leaves and takes the focus with it; the toggle that opened it is where the person was.
  useEffect(() => { if (sentTo) toggle.current?.focus() }, [sentTo])

  async function send(event) {
    event.preventDefault()
    const address = email.trim()
    setSending(true)
    setSentTo('')
    setFailure('')
    try {
      await onSend(address)
      setSentTo(address)
      setEmail('')
      setOpen(false)
    } catch (e) {
      setFailure(e.message)
    } finally {
      setSending(false)
    }
  }

  // Opening the box again starts clean: the last attempt's failure is not the answer to the next one.
  const toggleOpen = (value) => {
    if (value) setFailure('')
    setOpen(value)
  }

  return { open, setOpen: toggleOpen, email, setEmail, sending, sentTo, failure, input, toggle, send }
}
