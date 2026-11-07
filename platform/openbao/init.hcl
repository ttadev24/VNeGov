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
# Runs once, on empty storage. PKI roles and URLs are written by the app on every boot.

initialize "mounts" {
  request "transit" {
    operation = "update"
    path      = "sys/mounts/transit"
    data      = { type = "transit" }
  }
  request "pki-tinh" {
    operation = "update"
    path      = "sys/mounts/pki-tinh"
    data = {
      type   = "pki"
      config = { max_lease_ttl = "43800h" }
    }
  }
  request "kv" {
    operation = "update"
    path      = "sys/mounts/kv"
    data = {
      type    = "kv"
      options = { version = "2" }
    }
  }
}

initialize "approle" {
  request "enable" {
    operation = "update"
    path      = "sys/auth/approle"
    data      = { type = "approle" }
  }
  request "policy" {
    operation = "update"
    path      = "sys/policies/acl/vnegov-app"
    data = {
      policy = <<-POLICY
        path "transit/keys/*"    { capabilities = ["create", "read", "update", "list"] }
        path "transit/sign/*"    { capabilities = ["update"] }
        path "transit/verify/*"  { capabilities = ["update"] }
        path "pki-tinh/*"        { capabilities = ["create", "read", "update", "list"] }
        path "pki-root/*"        { capabilities = ["create", "read", "update", "list"] }
        path "kv/data/app"       { capabilities = ["create", "read", "update"] }
        path "kv/metadata/app"   { capabilities = ["create", "read", "update"] }
      POLICY
    }
  }
  request "role" {
    operation = "update"
    path      = "auth/approle/role/app"
    data = {
      token_policies = ["vnegov-app"]
      token_ttl      = "1h"
      token_max_ttl  = "24h"
      secret_id_ttl  = "0"
    }
  }
  request "role-id" {
    operation = "update"
    path      = "auth/approle/role/app/role-id"
    data = {
      role_id = {
        eval_source     = "env"
        eval_type       = "string"
        env_var         = "BAO_APP_ROLE_ID"
        require_present = true
      }
    }
  }
  request "secret-id" {
    operation = "update"
    path      = "auth/approle/role/app/custom-secret-id"
    data = {
      secret_id = {
        eval_source     = "env"
        eval_type       = "string"
        env_var         = "BAO_APP_SECRET_ID"
        require_present = true
      }
    }
  }
}

# Only the national instance owns the simulated root; provinces get their CA signed by it.
initialize "root" {
  when = {
    eval_source = "env"
    eval_type   = "bool"
    env_var     = "OPENBAO_OWNS_ROOT"
  }

  request "mount" {
    operation = "update"
    path      = "sys/mounts/pki-root"
    data = {
      type   = "pki"
      config = { max_lease_ttl = "87600h" }
    }
  }
  request "generate" {
    operation = "update"
    path      = "pki-root/root/generate/internal"
    data = {
      common_name  = "Gốc VNeGov (mô phỏng)"
      organization = "VNeGov (mô phỏng)"
      key_type     = "ec"
      key_bits     = 256
      ttl          = "87600h"
    }
  }
}
