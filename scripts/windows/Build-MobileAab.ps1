param(
  [Parameter(Mandatory = $true)]
  [string]$ApiUrl,
  [ValidateSet('preview', 'production')]
  [string]$Environment = 'preview',
  [ValidateRange(0, 2099999999)]
  [int]$LastPlayVersionCode = 0,
  [switch]$PlanOnly
)

$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$mobile = Join-Path $repo 'mobile'
$android = Join-Path $mobile 'android'
$appPath = Join-Path $mobile 'app.json'
$appConfig = (Get-Content -LiteralPath $appPath -Raw | ConvertFrom-Json).expo
$packageVersion = (Get-Content -LiteralPath (Join-Path $mobile 'package.json') -Raw | ConvertFrom-Json).version
if ($appConfig.version -ne $packageVersion -or $packageVersion -notmatch '^\d+\.\d+\.\d+$') {
  throw 'La version de mobile/app.json y mobile/package.json debe coincidir antes de compilar.'
}
try { $parsed = [Uri]$ApiUrl } catch { throw 'ApiUrl debe ser una URL HTTPS valida.' }
if ($parsed.Scheme -ne 'https' -or $parsed.AbsolutePath -ne '/api' -or $parsed.Query -or $parsed.Fragment -or $parsed.UserInfo -or $parsed.Host -match '^(localhost|127\.0\.0\.1)$') {
  throw 'ApiUrl debe usar HTTPS y terminar exactamente en /api.'
}

# El codigo local es un piso. Si hubo cargas desde otro equipo, usar -LastPlayVersionCode.
$usedCodes = [System.Collections.Generic.List[int]]::new()
$usedCodes.Add([int]$appConfig.android.versionCode)
$usedCodes.Add($LastPlayVersionCode)
$gradlePath = Join-Path $android 'app/build.gradle'
if (Test-Path -LiteralPath $gradlePath) {
  $nativeCode = [regex]::Match([System.IO.File]::ReadAllText($gradlePath), '(?m)^\s*versionCode\s+(\d+)')
  if ($nativeCode.Success) { $usedCodes.Add([int]$nativeCode.Groups[1].Value) }
}
$artifactDir = Join-Path $mobile 'apk'
if (Test-Path -LiteralPath $artifactDir) {
  Get-ChildItem -LiteralPath $artifactDir -File | ForEach-Object {
    $match = [regex]::Match($_.Name, '-vc(\d+)(?:-|\.)')
    if ($match.Success) { $usedCodes.Add([int]$match.Groups[1].Value) }
  }
}
$nextCode = [int](($usedCodes | Measure-Object -Maximum).Maximum) + 1
if ($nextCode -gt 2100000000) { throw 'El siguiente versionCode excede el limite permitido.' }
$artifact = Join-Path $artifactDir "Sistema-Escolar-$packageVersion-vc$nextCode-$Environment.aab"
Write-Output "VersionCode: $nextCode"
Write-Output "AAB previsto: $artifact"
if ($PlanOnly) { return }

$keystore = Join-Path $env:USERPROFILE 'escolar-android/escolar-release.jks'
$passwordFile = Join-Path $env:USERPROFILE 'escolar-android/escolar-release-password.txt'
if (-not (Test-Path -LiteralPath $keystore) -or -not (Test-Path -LiteralPath $passwordFile)) {
  throw 'Falta el keystore local o su archivo de contrasena en ~/escolar-android.'
}
if (-not $env:ANDROID_HOME -or -not (Test-Path -LiteralPath (Join-Path $env:ANDROID_HOME 'build-tools/36.0.0'))) {
  throw 'Falta ANDROID_HOME o Android Build Tools 36.0.0.'
}
$previous = @{}
foreach ($name in 'APP_ENV', 'EXPO_PUBLIC_API_URL', 'NODE_ENV', 'ESCOLAR_KEYSTORE_PATH', 'ESCOLAR_KEYSTORE_PASSWORD', 'ESCOLAR_KEY_PASSWORD') {
  $previous[$name] = [Environment]::GetEnvironmentVariable($name)
}
try {
  $env:APP_ENV = $Environment
  $env:EXPO_PUBLIC_API_URL = $ApiUrl
  $env:NODE_ENV = 'production'
  $env:ESCOLAR_KEYSTORE_PATH = $keystore
  $env:ESCOLAR_KEYSTORE_PASSWORD = [System.IO.File]::ReadAllText($passwordFile)
  $env:ESCOLAR_KEY_PASSWORD = $env:ESCOLAR_KEYSTORE_PASSWORD

  Push-Location $mobile
  try {
    if (-not (Test-Path 'node_modules')) { & npm ci; if ($LASTEXITCODE -ne 0) { throw 'npm ci fallo.' } }
    $packagePath = Join-Path $mobile 'package.json'
    $packageOriginal = [System.IO.File]::ReadAllText($packagePath)
    try {
      # Regenerar Android aplica los permisos de app.json incluso si hubo una compilacion previa.
      & npx expo prebuild --platform android --clean --no-install
      if ($LASTEXITCODE -ne 0) { throw 'expo prebuild fallo.' }
      $packageText = [System.IO.File]::ReadAllText($packagePath)
      $packageText = $packageText.Replace('"android": "expo run:android"', '"android": "expo start --android"').Replace('"ios": "expo run:ios"', '"ios": "expo start --ios"')
      [System.IO.File]::WriteAllText($packagePath, $packageText)

    $gradle = [System.IO.File]::ReadAllText($gradlePath)
    if (-not $gradle.Contains('ESCOLAR_KEYSTORE_PATH')) {
      $signing = @'
        release {
            storeFile file(System.getenv('ESCOLAR_KEYSTORE_PATH'))
            storePassword System.getenv('ESCOLAR_KEYSTORE_PASSWORD')
            keyAlias 'escolar'
            keyPassword System.getenv('ESCOLAR_KEY_PASSWORD')
        }
'@
      if (-not $gradle.Contains('    signingConfigs {')) { throw 'No se encontro signingConfigs en Gradle.' }
      $gradle = $gradle.Replace('    signingConfigs {', "    signingConfigs {`n$signing")
    }
    $releaseBlock = $gradle.IndexOf('        release {', $gradle.IndexOf('    buildTypes {'))
    if ($releaseBlock -lt 0) { throw 'No se encontro buildTypes.release.' }
    $before = $gradle.Substring(0, $releaseBlock)
    $release = $gradle.Substring($releaseBlock).Replace('signingConfig signingConfigs.debug', 'signingConfig signingConfigs.release')
    $gradle = $before + $release
    $gradle = [regex]::Replace($gradle, '(?m)^\s*versionCode\s+\d+', "        versionCode $nextCode")
    $gradle = [regex]::Replace($gradle, '(?m)^\s*versionName\s+["''][^"'']+["'']', ('        versionName "{0}"' -f $packageVersion))
    if (-not $gradle.Contains('proguard-android.txt') -and -not $gradle.Contains('proguard-android-optimize.txt')) {
      throw 'No se encontro el archivo ProGuard predeterminado.'
    }
    $gradle = $gradle.Replace('proguard-android.txt', 'proguard-android-optimize.txt')
    [System.IO.File]::WriteAllText($gradlePath, $gradle)

    Push-Location $android
    try {
      & .\gradlew.bat ':app:clean' ':app:bundleRelease' '--no-daemon' '--no-parallel' '--max-workers=2' '-Dorg.gradle.jvmargs=-Xmx1536m -XX:MaxMetaspaceSize=384m -XX:ActiveProcessorCount=4' '-Pandroid.enableMinifyInReleaseBuilds=true' '-Pandroid.enableShrinkResourcesInReleaseBuilds=true'
      if ($LASTEXITCODE -ne 0) { throw 'Gradle bundleRelease fallo.' }
    } finally { Pop-Location }
    $bundle = Join-Path $android 'app/build/outputs/bundle/release/app-release.aab'
    $mapping = Join-Path $android 'app/build/outputs/mapping/release/mapping.txt'
    $bundleManifest = Join-Path $android 'app/build/intermediates/packaged_manifests/release/processReleaseManifestForPackage/AndroidManifest.xml'
    if (-not (Test-Path -LiteralPath $bundle) -or -not (Test-Path -LiteralPath $mapping)) {
      throw 'Falta el AAB o el mapa de R8: no se entrega un bundle sin optimizacion verificada.'
    }
    if (-not (Test-Path -LiteralPath $bundleManifest)) { throw 'Falta el manifiesto del bundle.' }
    $manifestText = [System.IO.File]::ReadAllText($bundleManifest)
    if ($manifestText -notmatch ('android:versionCode="{0}"' -f $nextCode) -or $manifestText -notmatch ('android:versionName="{0}"' -f [regex]::Escape($packageVersion))) {
      throw 'El manifiesto del bundle no coincide con versionCode y versionName solicitados.'
    }
    foreach ($permiso in 'READ_EXTERNAL_STORAGE', 'WRITE_EXTERNAL_STORAGE', 'SYSTEM_ALERT_WINDOW') {
      if ($manifestText.Contains('android.permission.' + $permiso + '"')) {
        throw "El manifiesto incluye un permiso innecesario: $permiso"
      }
    }
    foreach ($permiso in 'INTERNET', 'POST_NOTIFICATIONS', 'USE_BIOMETRIC') {
      if (-not $manifestText.Contains('android.permission.' + $permiso + '"')) {
        throw "Falta un permiso necesario en el manifiesto: $permiso"
      }
    }
    & jarsigner -verify $bundle | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'La firma del AAB no es valida.' }
    New-Item -ItemType Directory -Path $artifactDir -Force | Out-Null
    Copy-Item -LiteralPath $bundle -Destination $artifact -Force
    # Persistir el codigo solo despues de crear y verificar el artefacto.
    $appText = [System.IO.File]::ReadAllText($appPath)
    $appText = [regex]::new('"versionCode"\s*:\s*\d+').Replace($appText, ('"versionCode": ' + $nextCode), 1)
    [System.IO.File]::WriteAllText($appPath, $appText)
    Write-Output "AAB: $artifact"
    Write-Output "SHA256: $((Get-FileHash -LiteralPath $artifact -Algorithm SHA256).Hash)"
    Write-Output "R8 mapping: $mapping"
    } finally { [System.IO.File]::WriteAllText($packagePath, $packageOriginal) }
  } finally { Pop-Location }
} finally {
  foreach ($name in $previous.Keys) { [Environment]::SetEnvironmentVariable($name, $previous[$name]) }
}
