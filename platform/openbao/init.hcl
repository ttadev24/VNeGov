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

# The system secrets the app reads at start-up instead of getting them in its container environment (ADR 0014).
# The national source runs no app, so its OpenBao (compose.source.yml) turns this off.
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
        # Guest accounts (M08); a machine set up before them gets it from scripts/upgrade-guest.sh.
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
        # The grants above would also issue past a role's names (sign-verbatim), hand out private
        # keys (issue, exported) or make a second root; deny wins over them.
        path "pki-tinh/sign-verbatim*"               { capabilities = ["deny"] }
        path "pki-tinh/issuer/+/sign-verbatim*"      { capabilities = ["deny"] }
        path "pki-tinh/issue/*"                      { capabilities = ["deny"] }
        path "pki-tinh/issuer/+/issue/*"             { capabilities = ["deny"] }
        path "pki-tinh/+/generate/exported"          { capabilities = ["deny"] }
        path "pki-tinh/issuers/generate/+/exported"  { capabilities = ["deny"] }
        path "pki-tinh/keys/generate/exported"       { capabilities = ["deny"] }
        path "pki-tinh/root/sign-self-issued"        { capabilities = ["deny"] }
        path "pki-tinh/issuer/+/sign-self-issued"    { capabilities = ["deny"] }
        path "pki-root/sign-verbatim*"               { capabilities = ["deny"] }
        path "pki-root/issuer/+/sign-verbatim*"      { capabilities = ["deny"] }
        path "pki-root/issue/*"                      { capabilities = ["deny"] }
        path "pki-root/issuer/+/issue/*"             { capabilities = ["deny"] }
        path "pki-root/+/generate/exported"          { capabilities = ["deny"] }
        path "pki-root/issuers/generate/+/exported"  { capabilities = ["deny"] }
        path "pki-root/keys/generate/exported"       { capabilities = ["deny"] }
        path "pki-root/root/sign-self-issued"        { capabilities = ["deny"] }
        path "pki-root/issuer/+/sign-self-issued"    { capabilities = ["deny"] }
        path "pki-tinh/revoke*"                      { capabilities = ["deny"] }
        path "pki-tinh/crl/rotate*"                  { capabilities = ["deny"] }
        path "pki-root/revoke*"                      { capabilities = ["deny"] }
        path "pki-root/crl/rotate*"                  { capabilities = ["deny"] }
        path "pki-root/root/generate/*"              { capabilities = ["deny"] }
        path "pki-root/issuers/generate/root/*"      { capabilities = ["deny"] }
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

# Revocation is an operator action (scripts/thu-hoi.sh), not something the app can do: this AppRole has no other power,
# and the app's own policy denies revoke on every mount (see below).
initialize "revoke" {
  request "policy" {
    operation = "update"
    path      = "sys/policies/acl/vnegov-revoke"
    data = {
      policy = <<-POLICY
        path "pki-tinh/revoke"      { capabilities = ["update"] }
        path "pki-tinh/crl/rotate"  { capabilities = ["read"] }
        path "pki-root/revoke"      { capabilities = ["update"] }
        path "pki-root/crl/rotate"  { capabilities = ["read"] }
        path "transit/keys/+"       { capabilities = ["read"] }
      POLICY
    }
  }
  request "role" {
    operation = "update"
    path      = "auth/approle/role/revoke"
    data = {
      token_policies = ["vnegov-revoke"]
      token_ttl      = "5m"
      token_max_ttl  = "15m"
      secret_id_ttl  = "0"
    }
  }
  request "role-id" {
    operation = "update"
    path      = "auth/approle/role/revoke/role-id"
    data = {
      role_id = {
        eval_source     = "env"
        eval_type       = "string"
        env_var         = "BAO_REVOKE_ROLE_ID"
        require_present = true
      }
    }
  }
  request "secret-id" {
    operation = "update"
    path      = "auth/approle/role/revoke/custom-secret-id"
    data = {
      secret_id = {
        eval_source     = "env"
        eval_type       = "string"
        env_var         = "BAO_REVOKE_SECRET_ID"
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
  # Before any province CA is signed, so each one gets the CRL address; the app writes it again on boot.
  request "urls" {
    operation = "update"
    path      = "pki-root/config/urls"
    data      = { crl_distribution_points = ["http://quoc-gia:8000/pki/crl/goc.crl"] }
  }
}
