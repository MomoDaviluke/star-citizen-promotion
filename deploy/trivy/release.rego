# METADATA
# title: Require restricted release permissions, pinned actions and guarded production
# description: Restrict registry and identity grants to the signing job and require a staged rollout.
# custom:
#   id: SN001
#   severity: HIGH
#   input:
#     selector:
#       - type: yaml
package user.release.SN001

deny[msg] {
  object.get(input, "permissions", {}) != {"contents": "read"}
  msg := "Workflow must default to read-only repository access"
}

deny[msg] {
  some job
  permissions := input.jobs[job].permissions
  job != "build-sign-publish"
  permissions[_] == "write"
  msg := sprintf("Unexpected write permission for %s", [job])
}

deny[msg] {
  action := input.jobs[_].steps[_].uses
  not regex.match("@[a-f0-9]{40}$", action)
  msg := sprintf("Unpinned action %s", [action])
}

guarded {
  prod := input.jobs["deploy-production"]
  prod.environment == "production"
  prod.needs[_] == "deploy-staging"
  input.jobs["deploy-staging"].environment == "staging"
}

deny[msg] {
  not guarded
  msg := "Production must follow staging through protected environments"
}
