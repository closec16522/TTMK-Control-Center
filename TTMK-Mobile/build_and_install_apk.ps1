param([switch]$SkipAdb)
$ErrorActionPreference = "Stop"

$sdkRoot = "C:\Users\Administrator\AppData\Local\Android\Sdk"
$adbFlow = "C:\Users\Administrator\AppData\Roaming\flow-automation\phone-tools\scrcpy-win64-v4.1\adb.exe"
$jdkRoot = "C:\Users\Administrator\AppData\Local\Android\jdk17"
$deviceSerial = "E685NZJZAIXGAE9L"

$javac = Get-ChildItem -Path $jdkRoot -Filter "javac.exe" -Recurse | Select-Object -First 1 -ExpandProperty FullName
$javaHome = Split-Path (Split-Path $javac -Parent) -Parent
$env:JAVA_HOME = $javaHome
$env:PATH = "$javaHome\bin;$env:PATH"
$keytool = Join-Path $javaHome "bin\keytool.exe"

$buildToolsDir = Get-ChildItem "$sdkRoot\build-tools" -Directory | Sort-Object Name -Descending | Select-Object -First 1 -ExpandProperty FullName
$platformJar = Get-ChildItem "$sdkRoot\platforms" -Filter "android.jar" -Recurse | Sort-Object FullName -Descending | Select-Object -First 1 -ExpandProperty FullName

$aapt2 = Join-Path $buildToolsDir "aapt2.exe"
$d8 = Join-Path $buildToolsDir "d8.bat"
$zipalign = Join-Path $buildToolsDir "zipalign.exe"
$apksigner = Join-Path $buildToolsDir "apksigner.bat"

$projDir = "c:\TTMK\TTMK-Mobile\android-apk-src"
$buildDir = Join-Path $projDir "build"
if (Test-Path $buildDir) { Remove-Item -Recurse -Force $buildDir }
New-Item -ItemType Directory -Force -Path "$buildDir\gen", "$buildDir\obj", "$buildDir\dex", "$buildDir\assets\www\css", "$buildDir\assets\www\js", "$buildDir\assets\www\vendor" | Out-Null

# Auto-sync version.json with APP_VERSION in js/config-and-db.js (using .NET UTF-8 reader/writer so PowerShell 5.1 never corrupts BOM-less UTF-8 Thai!)
$cfgContent = [System.IO.File]::ReadAllText("c:\TTMK\TTMK-Mobile\js\config-and-db.js", [System.Text.Encoding]::UTF8)
if ($cfgContent -match "APP_VERSION:\s*'([^']+)'") {
    $appVer = $Matches[1]
    $verJsonPath = "c:\TTMK\TTMK-Mobile\version.json"
    if (Test-Path $verJsonPath) {
        $vj = [System.IO.File]::ReadAllText($verJsonPath, [System.Text.Encoding]::UTF8) | ConvertFrom-Json
        $vj.version = $appVer
        $vj.publishedAt = (Get-Date -Format "dd/MM/yyyy HH:mm")
        [System.IO.File]::WriteAllText($verJsonPath, ($vj | ConvertTo-Json -Depth 4), (New-Object System.Text.UTF8Encoding($false)))
    }
}

Copy-Item "c:\TTMK\ttmk-telemetry-pr.js" "c:\TTMK\TTMK-Mobile\js\ttmk-telemetry-pr.js" -Force
Copy-Item "c:\TTMK\ttmk-rbac-updater.js" "c:\TTMK\TTMK-Mobile\js\ttmk-rbac-updater.js" -Force

Copy-Item "c:\TTMK\TTMK-Mobile\index.html" "$buildDir\assets\www\"
Copy-Item "c:\TTMK\TTMK-Mobile\manifest.json" "$buildDir\assets\www\"
Copy-Item "c:\TTMK\TTMK-Mobile\sw.js" "$buildDir\assets\www\"
if (Test-Path "c:\TTMK\TTMK-Mobile\version.json") {
    Copy-Item "c:\TTMK\TTMK-Mobile\version.json" "$buildDir\assets\www\"
}
Copy-Item "c:\TTMK\TTMK-Mobile\css\*" "$buildDir\assets\www\css\" -Recurse
Copy-Item "c:\TTMK\TTMK-Mobile\js\*" "$buildDir\assets\www\js\" -Recurse
Copy-Item "c:\TTMK\TTMK-Mobile\vendor\*" "$buildDir\assets\www\vendor\" -Recurse

$compiledResZip = "$buildDir\compiled_res.zip"
& $aapt2 compile --dir "$projDir\res" -o $compiledResZip

# Link WITHOUT -A so Windows aapt2 doesn't write backslash paths; Python adds POSIX forward-slash assets + classes.dex
$unalignedApk = "$buildDir\unaligned.apk"
& $aapt2 link -o $unalignedApk `
    -I $platformJar `
    --manifest "$projDir\AndroidManifest.xml" `
    --java "$buildDir\gen" `
    --auto-add-overlay `
    $compiledResZip

$rJava = Get-ChildItem "$buildDir\gen" -Filter "R.java" -Recurse | Select-Object -First 1 -ExpandProperty FullName
$appJavaFiles = Get-ChildItem "$projDir\java" -Filter "*.java" -Recurse | Select-Object -ExpandProperty FullName
& $javac -encoding UTF-8 --release 11 -cp $platformJar -d "$buildDir\obj" $rJava $appJavaFiles

$classFiles = Get-ChildItem "$buildDir\obj" -Filter "*.class" -Recurse | Select-Object -ExpandProperty FullName
& $d8 --lib $platformJar --output "$buildDir\dex" $classFiles

python -c "
import zipfile, os
apk = r'$unalignedApk'
dex = r'$buildDir\dex\classes.dex'
assets_root = r'$buildDir\assets'
with zipfile.ZipFile(apk, 'a', compression=zipfile.ZIP_DEFLATED) as zf:
    zf.write(dex, 'classes.dex')
    for root, _, files in os.walk(assets_root):
        for f in files:
            full = os.path.join(root, f)
            rel = os.path.relpath(full, assets_root).replace('\\', '/')
            zf.write(full, 'assets/' + rel)
"

$alignedApk = "$buildDir\aligned.apk"
& $zipalign -f -p 4 $unalignedApk $alignedApk

$keystore = "$projDir\ttmk-debug.keystore"
if (-not (Test-Path $keystore)) {
    & $keytool -genkeypair -v -keystore $keystore -storepass android -alias androiddebugkey -keypass android -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=TTMK Mobile,O=TTMK Logistics,C=TH"
}

$finalApk = "c:\TTMK\TTMK-Mobile\TTMK-Mobile-Driver.apk"
& $apksigner sign --ks $keystore --ks-pass pass:android --key-pass pass:android --out $finalApk $alignedApk
Write-Host "APK Ready: $finalApk ($((Get-Item $finalApk).Length) bytes)"

if ((-not $SkipAdb) -and (Test-Path $adbFlow)) {
    $devOut = & $adbFlow devices
    if ($devOut -match "$deviceSerial\s+device") {
        & $adbFlow -s $deviceSerial shell am force-stop com.ttmk.driver.mobile
        & $adbFlow -s $deviceSerial install -r -g $finalApk
        & $adbFlow -s $deviceSerial shell input keyevent KEYCODE_WAKEUP
        & $adbFlow -s $deviceSerial shell am start -W -n com.ttmk.driver.mobile/.MainActivity
        Write-Host "=== RE-DEPLOYED & LAUNCHED ON REDMI 14C ==="
    } else {
        Write-Host "=== APK BUILT SUCCESSFULLY (Device $deviceSerial not attached, skipping ADB install) ==="
    }
}
