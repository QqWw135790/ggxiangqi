package com.ggxiangqi.app;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.WindowInsets;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;
import android.window.OnBackInvokedDispatcher;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.HashMap;
import java.util.Map;

public final class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String ORIGIN = "https://" + HOST;
    private static final String SAMPLE = "example-bot.js";
    private static final int OPEN_BOT = 1;
    private static final int SAVE_BOT = 2;
    private static final int LACQUER = 0xff241612;
    private WebView room;
    private ValueCallback<Uri[]> chooser;

    @Override
    @SuppressLint("SetJavaScriptEnabled")
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        FrameLayout frame = new FrameLayout(this);
        frame.setBackgroundColor(LACQUER);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            frame.setOnApplyWindowInsetsListener((view, insets) -> {
                Insets edges = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                view.setPadding(edges.left, edges.top, edges.right, edges.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        room = new WebView(this);
        room.setBackgroundColor(LACQUER);
        frame.addView(room);
        setContentView(frame);

        WebSettings settings = room.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setBlockNetworkLoads(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setUseWideViewPort(true);
        room.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return serveAsset(request);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                // Downloads may arrive as navigations on older WebView versions.
                if (request.isForMainFrame() && request.hasGesture()
                        && (ORIGIN + "/" + SAMPLE).equals(request.getUrl().toString())) {
                    saveSample();
                }
                return true;
            }
        });
        room.setDownloadListener((url, agent, disposition, mime, size) -> {
            if ((ORIGIN + "/" + SAMPLE).equals(url)) saveSample();
        });
        room.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> result, FileChooserParams params) {
                if (chooser != null) chooser.onReceiveValue(null);
                chooser = result;
                // JS files are frequently labelled text/plain or application/octet-stream.
                // The page checks file extension and size before reading the selected file.
                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT)
                        .addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
                if (!openPicker(intent, OPEN_BOT)) completeChooser(null);
                return true;
            }
        });
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::handleBack);
        }
        // Some vendor WebViews override their Android version in the user agent.
        room.loadUrl(ORIGIN + "/index.html" + (Build.VERSION.SDK_INT <= 27 ? "#lite" : ""));
    }

    // A same-origin HTTPS address is required for ES modules and both Worker entry points.
    // Every request gets a local response, including misses. Never fall through to the network.
    private WebResourceResponse serveAsset(WebResourceRequest request) {
        Uri url = request.getUrl();
        String path = url.getEncodedPath();
        if ("GET".equals(request.getMethod()) && "https".equals(url.getScheme())
                && HOST.equals(url.getEncodedAuthority()) && path != null
                && path.matches("/(assets/)?[a-zA-Z0-9_-]+[a-zA-Z0-9_.-]*")) {
            String mime = mimeType(path);
            if (mime != null) {
                Map<String, String> headers = new HashMap<>();
                headers.put("X-Content-Type-Options", "nosniff");
                headers.put("Content-Security-Policy", "default-src 'none'; "
                        + "script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; "
                        // WebView versions before worker-src use child-src for dedicated workers.
                        + "child-src 'self'; frame-src 'none'; "
                        + "style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; "
                        + "font-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'");
                try {
                    InputStream data = getAssets().open("web" + path);
                    return new WebResourceResponse(mime, mime.startsWith("text/") ? "UTF-8" : null,
                            200, "OK", headers, data);
                } catch (IOException ignored) {
                    // A missing packaged asset is a local 404.
                }
            }
        }
        return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", null, null);
    }

    private static String mimeType(String path) {
        if (path.endsWith(".html")) return "text/html";
        if (path.endsWith(".js")) return "text/javascript";
        if (path.endsWith(".css")) return "text/css";
        if (path.endsWith(".svg")) return "image/svg+xml";
        if (path.endsWith(".jpg")) return "image/jpeg";
        if (path.endsWith(".webp")) return "image/webp";
        if (path.endsWith(".ttf")) return "font/ttf";
        if (path.endsWith(".wasm")) return "application/wasm";
        return null;
    }

    private boolean openPicker(Intent intent, int request) {
        try {
            startActivityForResult(intent, request);
            return true;
        } catch (ActivityNotFoundException e) {
            Toast.makeText(this, "找不到系统文件选择器", Toast.LENGTH_SHORT).show();
            return false;
        }
    }

    private void saveSample() {
        openPicker(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                .setType("text/javascript").putExtra(Intent.EXTRA_TITLE, SAMPLE), SAVE_BOT);
    }

    private void completeChooser(Uri uri) {
        ValueCallback<Uri[]> callback = chooser;
        chooser = null;
        if (callback != null) callback.onReceiveValue(uri == null ? null : new Uri[]{uri});
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        Uri uri = result == RESULT_OK && data != null ? data.getData() : null;
        boolean selected = uri != null && "content".equals(uri.getScheme());
        if (request == OPEN_BOT) {
            completeChooser(selected ? uri : null);
        } else if (request == SAVE_BOT && selected) {
            new Thread(() -> writeSample(uri), "export-sample").start();
        }
    }

    private void writeSample(Uri uri) {
        try (InputStream in = getAssets().open("web/" + SAMPLE);
             OutputStream out = getContentResolver().openOutputStream(uri, "wt")) {
            if (out == null) throw new IOException("Document unavailable");
            byte[] buffer = new byte[4096];
            int read;
            while ((read = in.read(buffer)) != -1) out.write(buffer, 0, read);
        } catch (IOException | SecurityException e) {
            runOnUiThread(() -> Toast.makeText(this, "无法保存示例 Bot", Toast.LENGTH_SHORT).show());
        }
    }

    @Override
    public void onBackPressed() {
        handleBack();
    }

    private void handleBack() {
        // Reuse the game's confirmation and pause rules. No native object is exposed to JS.
        room.evaluateJavascript("(() => {"
                + "const dialog=document.querySelector('#confirm[open]')||document.querySelector('dialog[open]');"
                + "if(dialog) dialog.close();"
                + "else if(document.querySelector('#menu:not([hidden])')) document.getElementById('views').click();"
                + "else if(document.body.classList.contains('playing')) document.getElementById('leave').click();"
                + "else return false; return true; })()", handled -> {
            if (!"true".equals(handled)) finish();
        });
    }

    @Override
    protected void onPause() {
        room.evaluateJavascript("(() => {const b=document.querySelector('#game:not([hidden]) #pause');"
                + "if(b && !b.hidden && b.textContent==='暂停') b.click();})()", null);
        room.onPause();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        room.onResume();
    }

    @Override
    protected void onDestroy() {
        completeChooser(null);
        ((FrameLayout) room.getParent()).removeView(room);
        room.destroy();
        super.onDestroy();
    }
}
