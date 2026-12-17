group "default" {
  targets = ["dashboard"]
}

target "docker-metadata-action" {}

target "_release" {
  platforms = ["linux/amd64", "linux/arm64"]
  attest = ["type=provenance,mode=max", "type=sbom"]
}

target "_gh_action" {
  cache-from = [
    {
      type = "gha"
    }
  ]
  cache-to = [
    {
      type = "gha"
      mode = "max"
    }
  ]
}

target "dashboard" {
  inherits = [
    "docker-metadata-action",
  ]
  context    = "./"
  dockerfile = "Dockerfile"
}

target "dashboard_ci" {
  inherits = [
    "dashboard",
    "_release",
    "_gh_action",
  ]
}