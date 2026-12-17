group "default" {
  targets = ["dashboard"]
}

target "docker-metadata-action" {}

target "_release" {
  platforms = ["linux/amd64", "linux/arm64"]
  attest = ["type=provenance,mode=max", "type=sbom"]
}

target "dashboard" {
  inherits = ["docker-metadata-action", "_release"]
  context    = "./"
  dockerfile = "Dockerfile"
}