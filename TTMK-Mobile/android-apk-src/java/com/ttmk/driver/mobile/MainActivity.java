package com.ttmk.driver.mobile;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.MediaStore;
import android.provider.Settings;
import android.view.KeyEvent;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.DownloadListener;
import android.webkit.GeolocationPermissions;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

public class MainActivity extends Activity {
    private static final String VIRTUAL_HOST = "ttmk-driver.local";
    private static final String PREFS_NAME = "ttmk_native_ota_prefs";
    private static final int REQ_PERMS = 1001;
    private static final int REQ_FILE_CHOOSER = 1002;
    private static final int REQ_UNKNOWN_SOURCES = 1003;

    private static final String[] OTA_BUNDLE_FILES = new String[] {
        "index.html",
        "manifest.json",
        "sw.js",
        "version.json",
        "css/app.css",
        "js/ttmk-telemetry-pr.js",
        "js/ttmk-rbac-updater.js",
        "js/config-and-db.js",
        "js/modules-wizard.js",
        "js/reports-chat-voip.js",
        "js/driver-history-docs-ebook.js",
        "js/mobile-enterprise-addons.js",
        "js/app-main.js"
    };

    private WebView webView;
    private ValueCallback<Uri[]> filePathCallback;
    private File pendingCameraPhotoFile = null;
    private Uri pendingCameraPhotoUri = null;
    private File pendingApkToInstall = null;
    private volatile boolean updateInProgress = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        Window window = getWindow();
        window.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
        window.setStatusBarColor(Color.parseColor("#0f172a"));
        window.setNavigationBarColor(Color.parseColor("#0f172a"));

        syncOtaFolderWithApkVersion();
        requestDriverPermissionsIfNeeded();

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#0f172a"));

        android.widget.FrameLayout rootLayout = new android.widget.FrameLayout(this);
        rootLayout.setBackgroundColor(Color.parseColor("#0f172a"));
        rootLayout.addView(webView, new android.widget.FrameLayout.LayoutParams(
            android.widget.FrameLayout.LayoutParams.MATCH_PARENT,
            android.widget.FrameLayout.LayoutParams.MATCH_PARENT
        ));

        if (Build.VERSION.SDK_INT >= 30) {
            rootLayout.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
                @Override
                public android.view.WindowInsets onApplyWindowInsets(View v, android.view.WindowInsets insets) {
                    android.graphics.Insets bars = insets.getInsets(
                        android.view.WindowInsets.Type.systemBars() | android.view.WindowInsets.Type.displayCutout()
                    );
                    v.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                    return android.view.WindowInsets.CONSUMED;
                }
            });
        }
        setContentView(rootLayout);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setGeolocationEnabled(true);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);

        webView.addJavascriptInterface(new NativeUpdaterBridge(), "AndroidNativeUpdater");

        webView.setDownloadListener(new DownloadListener() {
            @Override
            public void onDownloadStart(String url, String userAgent, String contentDisposition, String mimetype, long contentLength) {
                if (url != null && (url.toLowerCase().contains(".apk") || "application/vnd.android.package-archive".equalsIgnoreCase(mimetype))) {
                    startNativeApkDownloadAndInstall(url);
                } else if (url != null && url.startsWith("http")) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
                    } catch (Exception ignored) {}
                }
            }
        });

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri == null) return false;
                String scheme = uri.getScheme() != null ? uri.getScheme().toLowerCase() : "";
                if ("tel".equals(scheme) || "mailto".equals(scheme) || "line".equals(scheme)) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, uri));
                    } catch (Exception ignored) {}
                    return true;
                }
                String pathLower = uri.getPath() != null ? uri.getPath().toLowerCase() : "";
                if (pathLower.endsWith(".apk")) {
                    String fullUrl = VIRTUAL_HOST.equalsIgnoreCase(uri.getHost())
                        ? "https://closec16522.github.io/TTMK-Control-Center/TTMK-Mobile/TTMK-Mobile-Driver.apk"
                        : uri.toString();
                    startNativeApkDownloadAndInstall(fullUrl);
                    return true;
                }
                return false;
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri != null && VIRTUAL_HOST.equalsIgnoreCase(uri.getHost())) {
                    String path = uri.getPath();
                    if (path == null || path.equals("/") || path.isEmpty()) {
                        path = "/index.html";
                    }
                    String cleanRel = path.startsWith("/") ? path.substring(1) : path;
                    String mime = guessMimeType(path);
                    Map<String, String> headers = new HashMap<>();
                    headers.put("Access-Control-Allow-Origin", "*");
                    headers.put("Cache-Control", "no-store, no-cache, must-revalidate");

                    // 1. Prefer Live OTA-updated file in getFilesDir()/ota_www/ if available!
                    try {
                        File otaRoot = new File(getFilesDir(), "ota_www");
                        File otaFile = new File(otaRoot, cleanRel);
                        if (otaFile.exists() && otaFile.isFile() && otaFile.length() > 0 &&
                            otaFile.getCanonicalPath().startsWith(otaRoot.getCanonicalPath())) {
                            InputStream otaIn = new FileInputStream(otaFile);
                            return new WebResourceResponse(mime, "UTF-8", 200, "OK", headers, otaIn);
                        }
                    } catch (Exception ignored) {}

                    // 2. Fallback seamlessly to bundled APK assets/www/
                    try {
                        InputStream is = getAssets().open("www/" + cleanRel);
                        return new WebResourceResponse(mime, "UTF-8", 200, "OK", headers, is);
                    } catch (Exception e) {
                        return null;
                    }
                }
                return super.shouldInterceptRequest(view, request);
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        request.grant(request.getResources());
                    }
                });
            }

            @Override
            public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback) {
                callback.invoke(origin, true, false);
            }

            @Override
            public boolean onShowFileChooser(WebView webView, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (filePathCallback != null) {
                    filePathCallback.onReceiveValue(null);
                }
                filePathCallback = callback;
                pendingCameraPhotoFile = null;
                pendingCameraPhotoUri = null;
                try {
                    boolean wantsImage = params.isCaptureEnabled();
                    String[] accepts = params.getAcceptTypes();
                    if (accepts != null) {
                        for (String a : accepts) {
                            if (a != null && (a.contains("image") || a.isEmpty())) {
                                wantsImage = true;
                                break;
                            }
                        }
                    }

                    Intent camIntent = null;
                    if (wantsImage && checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                        File camDir = new File(getCacheDir(), "camera_captures");
                        if (!camDir.exists()) camDir.mkdirs();
                        String fname = "ttmk_cam_" + System.currentTimeMillis() + ".jpg";
                        pendingCameraPhotoFile = new File(camDir, fname);
                        pendingCameraPhotoUri = Uri.parse("content://" + ApkUpdateProvider.AUTHORITY + "/camera/" + fname);

                        camIntent = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
                        camIntent.putExtra(MediaStore.EXTRA_OUTPUT, pendingCameraPhotoUri);
                        camIntent.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        if (camIntent.resolveActivity(getPackageManager()) == null) {
                            camIntent = null;
                        }
                    }

                    Intent pickerIntent = params.createIntent();
                    if (camIntent != null && params.isCaptureEnabled()) {
                        Intent chooser = Intent.createChooser(pickerIntent, "ถ่ายภาพสด หรือ เลือกรูปหลักฐาน");
                        chooser.putExtra(Intent.EXTRA_INITIAL_INTENTS, new Intent[] { camIntent });
                        startActivityForResult(chooser, REQ_FILE_CHOOSER);
                    } else if (camIntent != null) {
                        Intent chooser = Intent.createChooser(pickerIntent, "เลือกแหล่งที่มาของรูปภาพ");
                        chooser.putExtra(Intent.EXTRA_INITIAL_INTENTS, new Intent[] { camIntent });
                        startActivityForResult(chooser, REQ_FILE_CHOOSER);
                    } else {
                        startActivityForResult(pickerIntent, REQ_FILE_CHOOSER);
                    }
                } catch (Exception e) {
                    filePathCallback = null;
                    pendingCameraPhotoFile = null;
                    pendingCameraPhotoUri = null;
                    return false;
                }
                return true;
            }
        });

        webView.loadUrl("https://" + VIRTUAL_HOST + "/index.html");
    }

    /**
     * If the user installs a brand-new .APK with a higher versionCode than before,
     * clear stale ota_www files unless ota_www is already at an even newer semver.
     */
    private void syncOtaFolderWithApkVersion() {
        try {
            PackageInfo pInfo = getPackageManager().getPackageInfo(getPackageName(), 0);
            long currentCode = Build.VERSION.SDK_INT >= 28 ? pInfo.getLongVersionCode() : pInfo.versionCode;
            String currentVerName = pInfo.versionName != null ? pInfo.versionName : "2.4.2";

            SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
            long recordedCode = prefs.getLong("base_apk_version_code", -1L);
            String otaVer = prefs.getString("ota_active_version", "");

            if (recordedCode != currentCode) {
                if (otaVer.isEmpty() || compareSemver(currentVerName, otaVer) >= 0) {
                    deleteRecursive(new File(getFilesDir(), "ota_www"));
                    prefs.edit()
                        .putLong("base_apk_version_code", currentCode)
                        .putString("ota_active_version", "")
                        .apply();
                } else {
                    prefs.edit().putLong("base_apk_version_code", currentCode).apply();
                }
            }
        } catch (Exception ignored) {}
    }

    private int compareSemver(String a, String b) {
        String[] pa = a.replaceFirst("^v", "").split("[^0-9]+");
        String[] pb = b.replaceFirst("^v", "").split("[^0-9]+");
        for (int i = 0; i < 3; i++) {
            int na = (i < pa.length && !pa[i].isEmpty()) ? Integer.parseInt(pa[i]) : 0;
            int nb = (i < pb.length && !pb[i].isEmpty()) ? Integer.parseInt(pb[i]) : 0;
            if (na < nb) return -1;
            if (na > nb) return 1;
        }
        return 0;
    }

    private void deleteRecursive(File f) {
        if (f == null || !f.exists()) return;
        if (f.isDirectory()) {
            File[] children = f.listFiles();
            if (children != null) {
                for (File c : children) deleteRecursive(c);
            }
        }
        f.delete();
    }

    private void emitJsUpdateEvent(final String jsonPayload) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (webView != null) {
                    webView.evaluateJavascript(
                        "if(window.__onTtmkNativeUpdateEvent){window.__onTtmkNativeUpdateEvent(" + jsonPayload + ");}",
                        null
                    );
                }
            }
        });
    }

    private byte[] downloadBytes(String urlStr) throws Exception {
        HttpURLConnection conn = null;
        String currentUrl = urlStr;
        for (int redirects = 0; redirects < 5; redirects++) {
            conn = (HttpURLConnection) new URL(currentUrl).openConnection();
            conn.setConnectTimeout(15000);
            conn.setReadTimeout(30000);
            conn.setInstanceFollowRedirects(true);
            conn.setUseCaches(false);
            conn.setRequestProperty("Cache-Control", "no-cache");
            int code = conn.getResponseCode();
            if (code == HttpURLConnection.HTTP_MOVED_PERM || code == HttpURLConnection.HTTP_MOVED_TEMP || code == 307 || code == 308) {
                String loc = conn.getHeaderField("Location");
                conn.disconnect();
                currentUrl = loc;
                continue;
            }
            if (code != 200) {
                conn.disconnect();
                throw new Exception("HTTP " + code + " for " + urlStr);
            }
            InputStream in = conn.getInputStream();
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) != -1) {
                bos.write(buf, 0, n);
            }
            in.close();
            conn.disconnect();
            return bos.toByteArray();
        }
        throw new Exception("Too many redirects");
    }

    private void startNativeOtaBundleSync(final String remoteBaseUrl, final String targetVersion) {
        if (updateInProgress) return;
        updateInProgress = true;

        new Thread(new Runnable() {
            @Override
            public void run() {
                File stagingDir = new File(getFilesDir(), "ota_www_staging");
                File liveDir = new File(getFilesDir(), "ota_www");
                try {
                    deleteRecursive(stagingDir);
                    stagingDir.mkdirs();

                    String cleanBase = remoteBaseUrl.endsWith("/")
                        ? remoteBaseUrl.substring(0, remoteBaseUrl.length() - 1)
                        : remoteBaseUrl;

                    int total = OTA_BUNDLE_FILES.length;
                    for (int i = 0; i < total; i++) {
                        String rel = OTA_BUNDLE_FILES[i];
                        int pct = Math.round(((i + 1) * 100.0f) / total);
                        emitJsUpdateEvent("{\"type\":\"ota_progress\",\"percent\":" + pct + ",\"file\":\"" + rel + "\"}");

                        String fileUrl = cleanBase + "/" + rel + "?t=" + System.currentTimeMillis();
                        byte[] data = downloadBytes(fileUrl);
                        if (data == null || data.length == 0) {
                            throw new Exception("Empty file: " + rel);
                        }
                        File outFile = new File(stagingDir, rel);
                        File parent = outFile.getParentFile();
                        if (parent != null && !parent.exists()) parent.mkdirs();
                        FileOutputStream fos = new FileOutputStream(outFile);
                        fos.write(data);
                        fos.flush();
                        fos.close();
                    }

                    // Atomically swap staging files into live ota_www
                    if (!liveDir.exists()) liveDir.mkdirs();
                    copyDirectoryContents(stagingDir, liveDir);
                    deleteRecursive(stagingDir);

                    getSharedPreferences(PREFS_NAME, MODE_PRIVATE)
                        .edit()
                        .putString("ota_active_version", targetVersion)
                        .apply();

                    updateInProgress = false;
                    runOnUiThread(new Runnable() {
                        @Override
                        public void run() {
                            if (webView != null) {
                                webView.clearCache(true);
                                emitJsUpdateEvent("{\"type\":\"ota_complete\",\"version\":\"" + targetVersion + "\"}");
                                webView.loadUrl("https://" + VIRTUAL_HOST + "/index.html?ota_updated=" + targetVersion + "&t=" + System.currentTimeMillis());
                            }
                        }
                    });
                } catch (final Exception e) {
                    updateInProgress = false;
                    deleteRecursive(stagingDir);
                    String safeMsg = e.getMessage() != null ? e.getMessage().replace("\"", "'") : "OTA failed";
                    emitJsUpdateEvent("{\"type\":\"ota_error\",\"message\":\"" + safeMsg + "\"}");
                }
            }
        }).start();
    }

    private void copyDirectoryContents(File srcDir, File dstDir) throws Exception {
        File[] items = srcDir.listFiles();
        if (items == null) return;
        for (File item : items) {
            File target = new File(dstDir, item.getName());
            if (item.isDirectory()) {
                if (!target.exists()) target.mkdirs();
                copyDirectoryContents(item, target);
            } else {
                FileInputStream fis = new FileInputStream(item);
                FileOutputStream fos = new FileOutputStream(target);
                byte[] buf = new byte[8192];
                int n;
                while ((n = fis.read(buf)) != -1) fos.write(buf, 0, n);
                fis.close();
                fos.flush();
                fos.close();
            }
        }
    }

    private void startNativeApkDownloadAndInstall(final String apkUrl) {
        if (updateInProgress) return;
        updateInProgress = true;

        new Thread(new Runnable() {
            @Override
            public void run() {
                HttpURLConnection conn = null;
                try {
                    File outDir = new File(getCacheDir(), "apk_updates");
                    if (!outDir.exists()) outDir.mkdirs();
                    final File apkFile = new File(outDir, "TTMK-Mobile-Driver.apk");
                    if (apkFile.exists()) apkFile.delete();

                    String currentUrl = apkUrl;
                    for (int redirects = 0; redirects < 5; redirects++) {
                        conn = (HttpURLConnection) new URL(currentUrl).openConnection();
                        conn.setConnectTimeout(15000);
                        conn.setReadTimeout(45000);
                        conn.setInstanceFollowRedirects(true);
                        conn.setUseCaches(false);
                        int code = conn.getResponseCode();
                        if (code == HttpURLConnection.HTTP_MOVED_PERM || code == HttpURLConnection.HTTP_MOVED_TEMP || code == 307 || code == 308) {
                            String loc = conn.getHeaderField("Location");
                            conn.disconnect();
                            currentUrl = loc;
                            continue;
                        }
                        if (code != 200) {
                            conn.disconnect();
                            throw new Exception("HTTP " + code);
                        }
                        break;
                    }

                    int totalBytes = conn.getContentLength();
                    InputStream in = conn.getInputStream();
                    FileOutputStream fos = new FileOutputStream(apkFile);
                    byte[] buf = new byte[16384];
                    int downloaded = 0;
                    int lastPct = -1;
                    int n;
                    while ((n = in.read(buf)) != -1) {
                        fos.write(buf, 0, n);
                        downloaded += n;
                        int pct = totalBytes > 0 ? Math.min(100, Math.round((downloaded * 100.0f) / totalBytes)) : 50;
                        if (pct != lastPct && (pct % 5 == 0 || pct == 100)) {
                            lastPct = pct;
                            int kb = downloaded / 1024;
                            int totalKb = totalBytes > 0 ? (totalBytes / 1024) : kb;
                            emitJsUpdateEvent("{\"type\":\"apk_progress\",\"percent\":" + pct + ",\"kb\":" + kb + ",\"totalKb\":" + totalKb + "}");
                        }
                    }
                    fos.flush();
                    fos.close();
                    in.close();
                    conn.disconnect();

                    updateInProgress = false;
                    runOnUiThread(new Runnable() {
                        @Override
                        public void run() {
                            emitJsUpdateEvent("{\"type\":\"apk_ready\"}");
                            launchApkPackageInstaller(apkFile);
                        }
                    });
                } catch (final Exception e) {
                    updateInProgress = false;
                    String safeMsg = e.getMessage() != null ? e.getMessage().replace("\"", "'") : "Download error";
                    emitJsUpdateEvent("{\"type\":\"apk_error\",\"message\":\"" + safeMsg + "\"}");
                }
            }
        }).start();
    }

    private void launchApkPackageInstaller(File apkFile) {
        if (apkFile == null || !apkFile.exists()) return;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                if (!getPackageManager().canRequestPackageInstalls()) {
                    pendingApkToInstall = apkFile;
                    emitJsUpdateEvent("{\"type\":\"apk_need_install_permission\"}");
                    Intent permIntent = new Intent(
                        Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + getPackageName())
                    );
                    startActivityForResult(permIntent, REQ_UNKNOWN_SOURCES);
                    return;
                }
            }

            pendingApkToInstall = null;
            Uri contentUri = Uri.parse("content://" + ApkUpdateProvider.AUTHORITY + "/TTMK-Mobile-Driver.apk");
            Intent installIntent = new Intent(Intent.ACTION_VIEW);
            installIntent.setDataAndType(contentUri, "application/vnd.android.package-archive");
            installIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            installIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(installIntent);
        } catch (Exception e) {
            // Fallback to opening direct APK URL in system browser if custom ROM blocks intent
            try {
                startActivity(new Intent(
                    Intent.ACTION_VIEW,
                    Uri.parse("https://closec16522.github.io/TTMK-Control-Center/TTMK-Mobile/TTMK-Mobile-Driver.apk")
                ));
            } catch (Exception ignored) {}
        }
    }

    public class NativeUpdaterBridge {
        @JavascriptInterface
        public boolean isNativeApk() {
            return true;
        }

        @JavascriptInterface
        public String getApkVersionName() {
            try {
                PackageInfo p = getPackageManager().getPackageInfo(getPackageName(), 0);
                return p.versionName != null ? p.versionName : "2.4.2";
            } catch (Exception e) {
                return "2.4.2";
            }
        }

        @JavascriptInterface
        public String getActiveOtaVersion() {
            return getSharedPreferences(PREFS_NAME, MODE_PRIVATE).getString("ota_active_version", "");
        }

        @JavascriptInterface
        public void startInstantOtaUpdate(String remoteBaseUrl, String targetVersion) {
            startNativeOtaBundleSync(remoteBaseUrl, targetVersion);
        }

        @JavascriptInterface
        public void downloadAndInstallApk(String apkUrl) {
            startNativeApkDownloadAndInstall(apkUrl);
        }
    }

    private void requestDriverPermissionsIfNeeded() {
        String[] perms = new String[] {
            Manifest.permission.CAMERA,
            Manifest.permission.RECORD_AUDIO,
            Manifest.permission.ACCESS_FINE_LOCATION,
            Manifest.permission.ACCESS_COARSE_LOCATION
        };
        List<String> needed = new ArrayList<>();
        for (String p : perms) {
            if (checkSelfPermission(p) != PackageManager.PERMISSION_GRANTED) {
                needed.add(p);
            }
        }
        if (!needed.isEmpty()) {
            requestPermissions(needed.toArray(new String[0]), REQ_PERMS);
        }
    }

    private String guessMimeType(String path) {
        String lower = path.toLowerCase();
        if (lower.endsWith(".html")) return "text/html";
        if (lower.endsWith(".css")) return "text/css";
        if (lower.endsWith(".js")) return "application/javascript";
        if (lower.endsWith(".json")) return "application/json";
        if (lower.endsWith(".svg")) return "image/svg+xml";
        if (lower.endsWith(".png")) return "image/png";
        if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
        return "application/octet-stream";
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == REQ_FILE_CHOOSER && filePathCallback != null) {
            Uri[] results = null;
            if (resultCode == Activity.RESULT_OK) {
                if (pendingCameraPhotoFile != null && pendingCameraPhotoFile.exists() && pendingCameraPhotoFile.length() > 0 &&
                    (data == null || data.getData() == null)) {
                    results = new Uri[] { pendingCameraPhotoUri };
                } else {
                    results = WebChromeClient.FileChooserParams.parseResult(resultCode, data);
                    if ((results == null || results.length == 0) &&
                        pendingCameraPhotoFile != null && pendingCameraPhotoFile.exists() && pendingCameraPhotoFile.length() > 0) {
                        results = new Uri[] { pendingCameraPhotoUri };
                    }
                }
            }
            filePathCallback.onReceiveValue(results);
            filePathCallback = null;
            pendingCameraPhotoFile = null;
            pendingCameraPhotoUri = null;
        } else if (requestCode == REQ_UNKNOWN_SOURCES && pendingApkToInstall != null) {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O || getPackageManager().canRequestPackageInstalls()) {
                launchApkPackageInstaller(pendingApkToInstall);
            }
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (pendingApkToInstall != null && pendingApkToInstall.exists()) {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O || getPackageManager().canRequestPackageInstalls()) {
                launchApkPackageInstaller(pendingApkToInstall);
            }
        }
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        if (keyCode == KeyEvent.KEYCODE_BACK) {
            handleSmartBackNavigation();
            return true;
        }
        return super.onKeyDown(keyCode, event);
    }

    @Override
    public void onBackPressed() {
        handleSmartBackNavigation();
    }

    private void handleSmartBackNavigation() {
        if (webView != null) {
            String js = "(function(){"
                + "if(window.Swal && typeof Swal.isVisible==='function' && Swal.isVisible()){ Swal.close(); return 'CLOSED_SWAL'; }"
                + "var voip=document.getElementById('modal-voip-call');"
                + "if(voip && voip.classList.contains('active') && window.VoipEngine){ VoipEngine.hangupCall(true); return 'CLOSED_VOIP'; }"
                + "var modals=Array.prototype.slice.call(document.querySelectorAll('.fullscreen-modal.active, .fullscreen-modal.open'));"
                + "if(modals.length>0){"
                + "  modals.sort(function(a,b){"
                + "    var za=parseInt(window.getComputedStyle(a).zIndex,10)||80;"
                + "    var zb=parseInt(window.getComputedStyle(b).zIndex,10)||80;"
                + "    return za-zb;"
                + "  });"
                + "  var topM=modals[modals.length-1];"
                + "  topM.classList.remove('active'); topM.classList.remove('open');"
                + "  if(window.LiveCam) LiveCam.stop();"
                + "  return 'CLOSED_MODAL';"
                + "}"
                + "if(window.MobileState && MobileState.driver && MobileState.activeTab && MobileState.activeTab!=='home' && typeof switchBottomTab==='function'){"
                + "  switchBottomTab('home'); return 'SWITCHED_HOME';"
                + "}"
                + "return 'NONE';"
                + "})()";
            webView.evaluateJavascript(js, new ValueCallback<String>() {
                @Override
                public void onReceiveValue(String value) {
                    if (value == null || (!value.contains("CLOSED_") && !value.contains("SWITCHED_HOME"))) {
                        if (webView.canGoBack()) {
                            webView.goBack();
                        } else {
                            MainActivity.super.onBackPressed();
                        }
                    }
                }
            });
        } else {
            super.onBackPressed();
        }
    }
}
