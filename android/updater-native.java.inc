  private static final long MAX_UPDATE_BYTES = 256L * 1024 * 1024;
  private final java.util.concurrent.atomic.AtomicBoolean updateDownloading =
      new java.util.concurrent.atomic.AtomicBoolean();

  private boolean isWeTubeUpdateUrl(java.net.URI uri) {
    if (!"https".equals(uri.getScheme()) || !"github.com".equals(uri.getHost())
        || uri.getRawUserInfo() != null || uri.getPort() != -1
        || uri.getRawQuery() != null || uri.getRawFragment() != null) {
      return false;
    }
    String channel = android.os.Process.is64Bit()
        ? "v[0-9]+\\.[0-9]+\\.[0-9]+/WeTube-arm64\\.apk"
        : "v[0-9]+\\.[0-9]+\\.[0-9]+-armv7-beta\\.[0-9]+/WeTube-armv7\\.apk";
    return uri.getRawPath().matches("/llqw0dni/WeTube/releases/download/" + channel);
  }

  private static boolean isUpdateAssetRedirect(java.net.URI uri) {
    return "https".equals(uri.getScheme()) && uri.getRawUserInfo() == null
        && uri.getPort() == -1 && uri.getRawFragment() == null
        && ("release-assets.githubusercontent.com".equals(uri.getHost())
            || "objects.githubusercontent.com".equals(uri.getHost()));
  }

  private static void downloadWeTubeUpdate(java.net.URI uri, java.io.File file)
      throws java.io.IOException {
    long deadline = android.os.SystemClock.elapsedRealtime() + 180_000L;
    for (int redirects = 0; redirects <= 3; redirects++) {
      java.net.HttpURLConnection connection =
          (java.net.HttpURLConnection) uri.toURL().openConnection();
      try {
        connection.setInstanceFollowRedirects(false);
        connection.setConnectTimeout(15_000);
        connection.setReadTimeout(15_000);
        int status = connection.getResponseCode();
        if (status == 301 || status == 302 || status == 303 || status == 307 || status == 308) {
          String location = connection.getHeaderField("Location");
          if (location == null) throw new java.io.IOException("Missing redirect destination");
          uri = uri.resolve(location);
          if (!isUpdateAssetRedirect(uri)) throw new java.io.IOException("Unexpected update host");
          continue;
        }
        long length = connection.getContentLengthLong();
        if (status != 200 || length > MAX_UPDATE_BYTES) {
          throw new java.io.IOException("Unexpected update response");
        }
        try (java.io.InputStream in = connection.getInputStream();
             java.io.FileOutputStream out = new java.io.FileOutputStream(file)) {
          byte[] buffer = new byte[32 * 1024];
          long received = 0;
          int count;
          while ((count = in.read(buffer)) != -1) {
            received += count;
            if (received > MAX_UPDATE_BYTES || android.os.SystemClock.elapsedRealtime() > deadline) {
              throw new java.io.IOException("Update transfer exceeded bounds");
            }
            out.write(buffer, 0, count);
          }
          if (received == 0 || (length >= 0 && received != length)) {
            throw new java.io.IOException("Incomplete update download");
          }
        }
        return;
      } finally {
        connection.disconnect();
      }
    }
    throw new java.io.IOException("Too many update redirects");
  }

  @SuppressWarnings("deprecation")  // Compare legacy signature arrays consistently on API 24+.
  private boolean verifyWeTubeUpdate(java.io.File apk) throws android.content.pm.PackageManager.NameNotFoundException, java.io.IOException {
    android.content.pm.PackageManager pm = mAppContext.getPackageManager();
    int flags = android.content.pm.PackageManager.GET_SIGNATURES;
    android.content.pm.PackageInfo installed = pm.getPackageInfo(mAppContext.getPackageName(), flags);
    android.content.pm.PackageInfo candidate = pm.getPackageArchiveInfo(apk.getPath(), flags);
    if (candidate == null || !installed.packageName.equals(candidate.packageName)
        || candidate.signatures == null || installed.signatures == null
        || !java.util.Arrays.equals(installed.signatures, candidate.signatures)) {
      return false;
    }
    String nativePrefix = android.os.Process.is64Bit() ? "lib/arm64-v8a/" : "lib/armeabi-v7a/";
    try (java.util.zip.ZipFile zip = new java.util.zip.ZipFile(apk)) {
      if (zip.getEntry(nativePrefix + "libchrobalt.so") == null) return false;
      java.util.Enumeration<? extends java.util.zip.ZipEntry> entries = zip.entries();
      while (entries.hasMoreElements()) {
        String name = entries.nextElement().getName();
        if (name.startsWith("lib/") && name.endsWith(".so") && !name.startsWith(nativePrefix)) {
          return false;
        }
      }
    }
    return android.os.Build.VERSION.SDK_INT >= 28
        ? candidate.getLongVersionCode() > installed.getLongVersionCode()
        : candidate.versionCode > installed.versionCode;
  }

  @CalledByNative
  protected boolean installAppFromURL(String url) {
    final java.net.URI uri;
    try {
      uri = java.net.URI.create(url);
      if (!isWeTubeUpdateUrl(uri)) return false;
    } catch (IllegalArgumentException error) {
      return false;
    }
    if (!updateDownloading.compareAndSet(false, true)) return false;
    android.os.Handler mainHandler = new android.os.Handler(android.os.Looper.getMainLooper());
    new Thread(() -> {
      java.io.File apk = null;
      boolean handedOff = false;
      try {
        java.io.File[] expired = mAppContext.getFilesDir().listFiles((dir, name) ->
            name.startsWith("wetube-update-") && name.endsWith(".apk"));
        if (expired != null) {
          long cutoff = System.currentTimeMillis() - 86_400_000L;
          for (java.io.File previous : expired) {
            if (previous.lastModified() < cutoff) previous.delete();
          }
        }
        apk = java.io.File.createTempFile("wetube-update-", ".apk", mAppContext.getFilesDir());
        downloadWeTubeUpdate(uri, apk);
        if (!verifyWeTubeUpdate(apk)) throw new java.io.IOException("Update identity mismatch");
        final java.io.File verified = apk;
        handedOff = mainHandler.post(() -> {
          try {
            android.net.Uri contentUri = androidx.core.content.FileProvider.getUriForFile(
                mAppContext, mAppContext.getPackageName() + ".fileprovider", verified);
            android.content.Intent intent = new android.content.Intent(android.content.Intent.ACTION_VIEW);
            intent.setDataAndType(contentUri, "application/vnd.android.package-archive");
            intent.addFlags(android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION
                | android.content.Intent.FLAG_ACTIVITY_NEW_TASK);
            mAppContext.startActivity(intent);
          } catch (RuntimeException error) {
            verified.delete();
            android.widget.Toast.makeText(mAppContext, "Could not open the WeTube update installer.",
                android.widget.Toast.LENGTH_LONG).show();
          } finally {
            updateDownloading.set(false);
          }
        });
      } catch (Exception error) {
        mainHandler.post(() -> android.widget.Toast.makeText(mAppContext,
            "Could not download or verify the WeTube update.", android.widget.Toast.LENGTH_LONG).show());
      } finally {
        if (!handedOff) {
          if (apk != null) apk.delete();
          updateDownloading.set(false);
        }
      }
    }, "WeTubeUpdate").start();
    return true;
  }
