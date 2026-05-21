terraform {
  backend "s3" {
    key = "services/rest-api/staging/terraform.tfstate"
  }
}
