variable "project_name" {
  description = "Project name used to namespace resources — must be set by each fork of this template"
  type        = string
}

variable "environment" {
  description = "Deployment environment — must be 'production' when running from this directory"
  type        = string
}

variable "cloudflare_account_id" {
  description = "Cloudflare account ID"
  type        = string
}

variable "cloudflare_api_token" {
  description = "Cloudflare API token"
  type        = string
  sensitive   = true
}

variable "neon_org_id" {
  description = "Neon organization id — required when NEON_API_KEY is project-scoped, ignored when it's org-wide"
  type        = string
  default     = null
}
