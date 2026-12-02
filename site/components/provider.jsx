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
'use client';
import SearchDialog from '@/components/search';
import { RootProvider } from 'fumadocs-ui/provider/next';

// Keys are the Fumadocs source string followed by its notes in brackets, as @fuma-translate looks them up.
const translations = {
  'On this page(table of contents)': 'Trên trang này',
  'No Headings(table of contents)': 'Trang này không có mục nào',
  'Copy Anchor Link(heading anchor)(aria-label)': 'Chép liên kết tới mục này',
  'Copied Anchor Link(heading anchor)(aria-label)': 'Đã chép liên kết',
  'Open Search(search trigger)(aria-label)': 'Mở tìm kiếm',
  'Search(search trigger)': 'Tìm trong tài liệu',
  'Search(search dialog)': 'Tìm trong tài liệu',
  'Close Search(search dialog)(aria-label)': 'Đóng tìm kiếm',
  'No results found(search dialog)': 'Không tìm thấy kết quả',
  'Search failed(search dialog)': 'Tìm kiếm bị lỗi',
  'Search failed, showing results for {query}(search dialog)': 'Tìm kiếm bị lỗi, đang hiện kết quả cho {query}',
  'Open Sidebar(sidebar)(aria-label)': 'Mở thanh bên',
  'Close Sidebar(sidebar)(aria-label)': 'Đóng thanh bên',
  'Collapse Sidebar(sidebar)(aria-label)': 'Thu gọn thanh bên',
  'Copy Text(code block)(aria-label)': 'Chép mã',
  'Copied Text(code block)(aria-label)': 'Đã chép mã',
  'Edit on GitHub(edit page)': 'Sửa trên GitHub',
  'Last updated on(page footer)': 'Cập nhật lần cuối',
  'Previous Page(pagination)': 'Trang trước',
  'Next Page(pagination)': 'Trang sau',
  'Skip to Content(skip link)': 'Tới nội dung chính',
};

// The site has one light theme, so next-themes and its toggle are left out.
export function Provider({ children }) {
  return (
    <RootProvider search={{ SearchDialog }} theme={{ enabled: false }} i18n={{ translations }}>
      {children}
    </RootProvider>
  );
}
