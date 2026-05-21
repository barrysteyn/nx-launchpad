terraform {
  backend "s3" {
    key = "services/rest-api/production/terraform.tfstate"
  }
}
