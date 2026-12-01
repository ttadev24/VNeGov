# ============================================================================
# VNeGov — Trợ Lý Thủ Tục Số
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
initialize "mounts" {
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

# The system secrets the app reads at start-up instead of getting them in its container environment (ADR 0014).
# After "approle" on purpose: a new KV v2 mount upgrades in the background and refuses requests until it is done, and a
# write that comes too early fails the first start for good ("refusing to unseal"). Keep this block last.
initialize "secrets" {
  when = {
    eval_source = "env"
    eval_type   = "bool"
    env_var     = "OPENBAO_APP_SECRETS"
  }

  request "app" {
    operation = "update"
    path      = "kv/data/app"
    data = {
      data = {
        bff_client_secret = {
          eval_source     = "env"
          eval_type       = "string"
          env_var         = "BFF_CLIENT_SECRET"
          require_present = true
        }
        s3_access_key = {
          eval_source     = "env"
          eval_type       = "string"
          env_var         = "S3_ACCESS_KEY"
          require_present = true
        }
        s3_secret_key = {
          eval_source     = "env"
          eval_type       = "string"
          env_var         = "S3_SECRET_KEY"
          require_present = true
        }
        # Secret of the vnegov-guest client, which manages the MCP accounts; a machine set up before it gets it from scripts/upgrade-mcp.sh.
        guest_client_secret = {
          eval_source     = "env"
          eval_type       = "string"
          env_var         = "GUEST_CLIENT_SECRET"
          require_present = true
        }
      }
    }
  }
}
