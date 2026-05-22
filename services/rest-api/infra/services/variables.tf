variable "project_name" {
  description = "Project name prefix for all resources"
  type        = string
}

variable "environment" {
  description = "Environment name (staging | production)"
  type        = string
}

variable "cloudflare_account_id" {
  description = "Cloudflare account ID"
  type        = string
}

variable "neon_org_id" {
  description = "Neon organization id — required when NEON_API_KEY is project-scoped, ignored when it's org-wide"
  type        = string
  default     = null
}
