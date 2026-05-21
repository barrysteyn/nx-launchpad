output "connection_uri" {
  description = "Postgres connection URI for drizzle-kit migrate"
  value       = module.neon_postgres.connection_uri
  sensitive   = true
}

output "hyperdrive_id" {
  description = "Hyperdrive binding id for wrangler.jsonc"
  value       = module.hyperdrive.id
}

output "neon_project_id" {
  description = "Neon project id"
  value       = module.neon_postgres.project_id
}
