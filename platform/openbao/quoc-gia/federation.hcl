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
initialize "federation-hcm" {
  request "policy" {
    operation = "update"
    path      = "sys/policies/acl/ky-ca-hcm"
    data = {
      policy = <<-POLICY
        path "pki-root/root/sign-intermediate" {
          capabilities = ["update"]
          # allowed_parameters only checks the parameters sent; these may not be left out either.
          required_parameters = ["csr", "common_name", "uri_sans", "use_csr_values", "max_path_length"]
          allowed_parameters = {
            "uri_sans"       = ["urn:vnegov:tinh:hcm"]
            "common_name"    = ["CA TP.HCM (mô phỏng)"]
            "csr"            = []
            "ttl"            = []
            "format"         = []
            "use_csr_values" = [false]
            # A string: the app sends "0", since a JSON number never matches here.
            "max_path_length" = ["0"]
          }
        }
      POLICY
    }
  }
  # An AppRole, not a token: each login gets a fresh token, so nothing expires while the province waits.
  request "role" {
    operation = "update"
    path      = "auth/approle/role/lien-thong-hcm"
    data = {
      token_policies          = ["ky-ca-hcm"]
      token_no_default_policy = true
      token_ttl               = "5m"
      token_max_ttl           = "5m"
      secret_id_ttl           = "0"
    }
  }
  request "role-id" {
    operation = "update"
    path      = "auth/approle/role/lien-thong-hcm/role-id"
    data = {
      role_id = {
        eval_source     = "env"
        eval_type       = "string"
        env_var         = "BAO_FEDERATION_ROLE_ID_HCM"
        require_present = true
      }
    }
  }
  request "secret-id" {
    operation = "update"
    path      = "auth/approle/role/lien-thong-hcm/custom-secret-id"
    data = {
      secret_id = {
        eval_source     = "env"
        eval_type       = "string"
        env_var         = "BAO_FEDERATION_SECRET_ID_HCM"
        require_present = true
      }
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
          # allowed_parameters only checks the parameters sent; these may not be left out either.
          required_parameters = ["csr", "common_name", "uri_sans", "use_csr_values", "max_path_length"]
          allowed_parameters = {
            "uri_sans"       = ["urn:vnegov:tinh:dong-nai"]
            "common_name"    = ["CA Đồng Nai (mô phỏng)"]
            "csr"            = []
            "ttl"            = []
            "format"         = []
            "use_csr_values" = [false]
            # A string: the app sends "0", since a JSON number never matches here.
            "max_path_length" = ["0"]
          }
        }
      POLICY
    }
  }
  # An AppRole, not a token: each login gets a fresh token, so nothing expires while the province waits.
  request "role" {
    operation = "update"
    path      = "auth/approle/role/lien-thong-dong-nai"
    data = {
      token_policies          = ["ky-ca-dong-nai"]
      token_no_default_policy = true
      token_ttl               = "5m"
      token_max_ttl           = "5m"
      secret_id_ttl           = "0"
    }
  }
  request "role-id" {
    operation = "update"
    path      = "auth/approle/role/lien-thong-dong-nai/role-id"
    data = {
      role_id = {
        eval_source     = "env"
        eval_type       = "string"
        env_var         = "BAO_FEDERATION_ROLE_ID_DONG_NAI"
        require_present = true
      }
    }
  }
  request "secret-id" {
    operation = "update"
    path      = "auth/approle/role/lien-thong-dong-nai/custom-secret-id"
    data = {
      secret_id = {
        eval_source     = "env"
        eval_type       = "string"
        env_var         = "BAO_FEDERATION_SECRET_ID_DONG_NAI"
        require_present = true
      }
    }
  }
}
