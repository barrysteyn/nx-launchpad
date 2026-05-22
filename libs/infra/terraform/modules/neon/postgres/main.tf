locals {
  # Postgres role identifiers must not contain unquoted hyphens.
  # Any component (project_name, environment, app_name) may carry hyphens
  # in the workspace naming convention — sanitize after composition.
  role_name = replace(
    "${var.project_name}_${var.environment}_${var.app_name}",
    "-",
    "_",
  )
}

resource "neon_project" "this" {
  name                      = "${var.project_name}-${var.environment}-${var.app_name}"
  org_id                    = var.neon_org_id
  region_id                 = var.region_id
  pg_version                = var.pg_version
  history_retention_seconds = 21600 # 6h — fits Neon Free plan cap (24h is paid-plan only)

  default_endpoint_settings {
    autoscaling_limit_min_cu = var.min_cu
    autoscaling_limit_max_cu = var.max_cu
    suspend_timeout_seconds  = var.suspend_timeout_seconds
  }

  lifecycle {
    prevent_destroy = true
  }
}

resource "neon_role" "this" {
  project_id = neon_project.this.id
  branch_id  = neon_project.this.default_branch_id
  name       = local.role_name
}

resource "neon_database" "this" {
  project_id = neon_project.this.id
  branch_id  = neon_project.this.default_branch_id
  name       = var.app_name
  owner_name = neon_role.this.name
}
