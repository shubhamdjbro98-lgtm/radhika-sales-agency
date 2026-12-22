$src = "C:\Users\Admin\OneDrive\Documents\Default Project\radhika-sales-agency"
$dst = "C:\Users\Admin\OneDrive\Documents\Default Project\radhika-sales-agency-deploy.zip"
if (Test-Path -LiteralPath $dst) { Remove-Item -LiteralPath $dst -Force }
$tmp = Join-Path $env:TEMP "rsa-deploy"
if (Test-Path -LiteralPath $tmp) { Remove-Item -LiteralPath $tmp -Recurse -Force }
New-Item -ItemType Directory -Path $tmp | Out-Null
robocopy $src $tmp /E /XD node_modules data .git /XF .env server-run.log make-deploy-zip.ps1 | Out-Null
Compress-Archive -Path (Join-Path $tmp "*") -DestinationPath $dst -Force
Remove-Item -LiteralPath $tmp -Recurse -Force
Write-Output "ZIP_CREATED=$dst"
