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
# Loaded only by the national instance. Each province gets one token that can ask the root to sign
# a CA for its own URI and nothing else; adding a province is adding one block.
# Runs once, on empty storage, like init.hcl.

initialize "federation-hcm" {
  request "policy" {
    operation = "update"
    path      = "sys/policies/acl/ky-ca-hcm"
    data = {
      policy = <<-POLICY
        path "pki-root/root/sign-intermediate" {
          capabilities = ["update"]
          allowed_parameters = {
            "uri_sans"       = ["urn:vnegov:tinh:hcm"]
            "common_name"    = []
            "csr"            = []
            "ttl"            = []
            "format"         = []
            "use_csr_values" = [false]
          }
        }
      POLICY
    }
  }
  request "token" {
    operation = "update"
    path      = "auth/token/create"
    data = {
      id = {
        eval_source     = "env"
        eval_type       = "string"
        env_var         = "BAO_FEDERATION_TOKEN_HCM"
        require_present = true
      }
      policies  = ["ky-ca-hcm"]
      no_parent = true
      period    = "768h"
    }
  }
}

initialize "federation-dong-nai" {
  request "policy" {
    operation = "update"
    path      = "sys/policies/acl/ky-ca-dong-nai"
    data = {
      policy = <<-POLICY
        path "pki-root/root/sign-intermediate" {
          capabilities = ["update"]
          allowed_parameters = {
            "uri_sans"       = ["urn:vnegov:tinh:dong-nai"]
            "common_name"    = []
            "csr"            = []
            "ttl"            = []
            "format"         = []
            "use_csr_values" = [false]
          }
        }
      POLICY
    }
  }
  request "token" {
    operation = "update"
    path      = "auth/token/create"
    data = {
      id = {
        eval_source     = "env"
        eval_type       = "string"
        env_var         = "BAO_FEDERATION_TOKEN_DONG_NAI"
        require_present = true
      }
      policies  = ["ky-ca-dong-nai"]
      no_parent = true
      period    = "768h"
    }
  }
}
