package com.ttmk.driver.mobile;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;

import java.io.File;
import java.io.FileNotFoundException;

/**
 * Zero-dependency ContentProvider to expose downloaded OTA .APK files to Android PackageInstaller
 * via content://com.ttmk.driver.mobile.apkprovider/TTMK-Mobile-Driver.apk
 */
public class ApkUpdateProvider extends ContentProvider {
    public static final String AUTHORITY = "com.ttmk.driver.mobile.apkprovider";

    @Override
    public boolean onCreate() {
        return true;
    }

    private File resolveUriFile(Uri uri) {
        String path = uri != null ? uri.getPath() : "";
        if (path != null && path.startsWith("/camera/")) {
            String name = new File(path).getName();
            File camDir = new File(getContext().getCacheDir(), "camera_captures");
            if (!camDir.exists()) camDir.mkdirs();
            return new File(camDir, name);
        }
        File dir = new File(getContext().getCacheDir(), "apk_updates");
        return new File(dir, "TTMK-Mobile-Driver.apk");
    }

    @Override
    public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        File targetFile = resolveUriFile(uri);
        String path = uri != null ? uri.getPath() : "";
        if (path != null && path.startsWith("/camera/") && mode != null && mode.contains("w")) {
            try {
                if (!targetFile.exists()) targetFile.createNewFile();
            } catch (Exception ignored) {}
            return ParcelFileDescriptor.open(
                targetFile,
                ParcelFileDescriptor.MODE_CREATE | ParcelFileDescriptor.MODE_TRUNCATE | ParcelFileDescriptor.MODE_READ_WRITE
            );
        }
        if (!targetFile.exists()) {
            throw new FileNotFoundException("File not found: " + targetFile.getAbsolutePath());
        }
        return ParcelFileDescriptor.open(targetFile, ParcelFileDescriptor.MODE_READ_ONLY);
    }

    @Override
    public String getType(Uri uri) {
        String path = uri != null ? uri.getPath() : "";
        if (path != null && path.startsWith("/camera/")) {
            return "image/jpeg";
        }
        return "application/vnd.android.package-archive";
    }

    @Override
    public Cursor query(Uri uri, String[] projection, String selection, String[] selectionArgs, String sortOrder) {
        File targetFile = resolveUriFile(uri);
        String[] cols = projection != null ? projection : new String[] {
            OpenableColumns.DISPLAY_NAME,
            OpenableColumns.SIZE
        };
        MatrixCursor cursor = new MatrixCursor(cols, 1);
        if (targetFile.exists()) {
            Object[] row = new Object[cols.length];
            for (int i = 0; i < cols.length; i++) {
                if (OpenableColumns.DISPLAY_NAME.equals(cols[i])) {
                    row[i] = targetFile.getName();
                } else if (OpenableColumns.SIZE.equals(cols[i])) {
                    row[i] = Long.valueOf(targetFile.length());
                } else {
                    row[i] = null;
                }
            }
            cursor.addRow(row);
        }
        return cursor;
    }

    @Override
    public Uri insert(Uri uri, ContentValues values) {
        return null;
    }

    @Override
    public int delete(Uri uri, String selection, String[] selectionArgs) {
        return 0;
    }

    @Override
    public int update(Uri uri, ContentValues values, String selection, String[] selectionArgs) {
        return 0;
    }
}
