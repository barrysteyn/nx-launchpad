module "neon_postgres" {
  source       = "../../../../libs/infra/terraform/modules/neon/postgres"
  project_name = var.project_name
  environment  = var.environment
  app_name     = "rest-api"
  region_id    = "aws-us-east-1"
  pg_version   = 17
  neon_org_id  = var.neon_org_id
}

module "hyperdrive" {
  source       = "../../../../libs/infra/terraform/modules/cloudflare/hyperdrive"
  account_id   = var.cloudflare_account_id
  project_name = var.project_name
  environment  = var.environment
  app_name     = "rest-api"
  db_host      = module.neon_postgres.host
  db_database  = module.neon_postgres.database_name
  db_user      = module.neon_postgres.role_name
  db_password  = module.neon_postgres.role_password
}
