# ============================================================================
# VNeGov — Chính Quyền Số
# Copyright (C) 2026  HUTECH-FOSS 2026
#
# Licensed under the Apache License, Version 2.0 (the "License");
# you may not use this file except in compliance with the License.
# You may obtain a copy of the License at
#
#     http://www.apache.org/licenses/LICENSE-2.0
#
# Unless required by applicable law or agreed to in writing, software
# distributed under the License is distributed on an "AS IS" BASIS,
# WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
# See the License for the specific language governing permissions and
# limitations under the License.
#
# SPDX-License-Identifier: Apache-2.0
# For more information, visit: https://github.com/ttadev24/VNeGov
# ============================================================================
path "pki/issue/goi" { capabilities = ["update"] }
path "pki/issue/giay" { capabilities = ["update"] }
path "pki/revoke" { capabilities = ["update"] }
# auto_rebuild stops pki/revoke from rebuilding the CRL, so the app rotates it right after revoking.
path "pki/crl/rotate" { capabilities = ["read"] }
path "pki/cert/*" { capabilities = ["read"] }
path "auth/token/renew-self" { capabilities = ["update"] }
path "kv/data/app/*" { capabilities = ["read"] }
path "kv/data/signers/goi" { capabilities = ["create", "read", "update"] }
path "kv/data/signers/giay/*" { capabilities = ["create", "read", "update"] }
path "kv/data/packages/*" { capabilities = ["create", "read", "update"] }
path "kv/metadata/signers/giay" { capabilities = ["list"] }
path "kv/metadata/packages" { capabilities = ["list"] }
