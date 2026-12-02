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
import Link from 'next/link';
import { VnegovMark } from '@/components/VnegovMark';

export const metadata = { title: 'Không tìm thấy trang' };

export default function NotFound() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-5 bg-fd-background px-6 py-24 text-center text-fd-foreground">
      <VnegovMark size={48} />
      <p className="font-mono text-sm text-fd-muted-foreground">404</p>
      <h1 className="text-3xl font-bold tracking-tight">Không tìm thấy trang này</h1>
      <p className="max-w-md text-fd-muted-foreground">
        Đường dẫn có thể đã đổi hoặc trang chưa từng có. Bạn về trang chủ hoặc mở tài liệu để tìm tiếp.
      </p>
      <div className="flex flex-wrap justify-center gap-3">
        <Link
          href="/"
          className="rounded-lg bg-fd-primary px-4 py-2 font-semibold text-fd-primary-foreground hover:bg-fd-primary/90"
        >
          Về trang chủ
        </Link>
        <Link
          href="/docs/"
          className="rounded-lg border border-fd-border bg-fd-card px-4 py-2 font-semibold hover:bg-fd-accent"
        >
          Mở tài liệu
        </Link>
      </div>
    </main>
  );
}
