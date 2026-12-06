# M20 Post-Commit Validation Plan

Run only after a separate owner authorization identifies the exact paths and permits the commit. This plan does not authorize staging, commit, push, tag, or publication.

## Fresh clone of the authorized local commit

Use a new, uniquely named temporary clone sourced from the local repository so no push is implied. Replace <AUTHORIZED_COMMIT_SHA> only after recording the owner-authorized commit SHA.

```powershell
$repoRoot = 'C:\AI-SELF-PROGRESS\AI-SKILLS-PUBLIC-CANDIDATE'
$authorizedCommitSha = '<AUTHORIZED_COMMIT_SHA>'
$validationRoot = Join-Path $env:TEMP ('AI-Engineering-Knowledge-m20-' + [guid]::NewGuid().ToString('N'))

git clone --no-hardlinks $repoRoot $validationRoot
if ($LASTEXITCODE -ne 0) { throw 'Clone failed.' }
git -C $validationRoot checkout --detach $authorizedCommitSha
if ($LASTEXITCODE -ne 0) { throw 'Checkout failed.' }
$actualSha = git -C $validationRoot rev-parse HEAD
if ($actualSha -ne $authorizedCommitSha) { throw 'Clone is not at the authorized commit SHA.' }

Push-Location $validationRoot
try {
  npm ci
  if ($LASTEXITCODE -ne 0) { throw 'npm ci failed.' }
  npm test
  if ($LASTEXITCODE -ne 0) { throw 'npm test failed.' }
  npm run check
  if ($LASTEXITCODE -ne 0) { throw 'npm run check failed.' }
  npm run validate
  if ($LASTEXITCODE -ne 0) { throw 'npm run validate failed.' }
  npm run integrity -- --check
  if ($LASTEXITCODE -ne 0) { throw 'npm run integrity -- --check failed.' }
  git status --short --branch
} finally {
  Pop-Location
}

# After reviewing the exact resolved target, remove only this newly-created validation clone.
$tempPrefix = [System.IO.Path]::GetFullPath($env:TEMP).TrimEnd('\') + '\'
$resolvedValidationRoot = [System.IO.Path]::GetFullPath($validationRoot)
if ($resolvedValidationRoot.StartsWith($tempPrefix, [System.StringComparison]::OrdinalIgnoreCase) -and
    (Split-Path $validationRoot -Leaf).StartsWith('AI-Engineering-Knowledge-m20-', [System.StringComparison]::Ordinal)) {
  Remove-Item -LiteralPath $resolvedValidationRoot -Recurse
} else {
  throw 'Refusing cleanup because validation clone path is outside the expected temporary location.'
}
```

## Required recorded evidence

1. Exact authorized paths and owner authorization reference; no additional paths.
2. New commit SHA and clone HEAD equality.
3. Fresh-clone npm ci, npm test, npm run check, npm run validate, and npm run integrity -- --check results.
4. Verification of required distribution files and exclusions, including all 32 M16-M19 reports and six M20 reports absent from the payload.
5. Confirmation that the clone was removed only after validation and that no push/publication occurred.

Do not report clean-clone success until the clone of the newly committed SHA actually passes these checks.
