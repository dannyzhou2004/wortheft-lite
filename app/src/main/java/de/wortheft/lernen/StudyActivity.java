package de.wortheft.lernen;

import android.app.Activity;
import android.content.Intent;
import android.content.ActivityNotFoundException;
import android.content.SharedPreferences;
import android.webkit.WebChromeClient;
import android.webkit.ValueCallback;
import android.graphics.Color;
import android.graphics.Insets;
import android.os.Build;
import android.os.Bundle;


import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.view.WindowInsets;
import android.window.OnBackInvokedDispatcher;
import android.widget.FrameLayout;
import android.widget.Toast;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import android.net.Uri;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

public final class StudyActivity extends Activity {
    private static final String PAGE = "https://appassets.androidplatform.net/assets/index.html";

    private WebView page;
    private StudySound sound;
    private OnlineLookup online;
    private OfflineSpeech offlineSpeech;
    private static final int PICK_WORD_PACK = 601;
    private static final int SAVE_USAGE_LOG = 602;
    private static final String PENDING_USAGE_LOG = "pendingUsageLog";
    private ValueCallback<Uri[]> pendingFile;
    private String pendingUsageLog;


    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        // Animate the system surface only. No timer holds the first interactive frame.
        if (state == null && Build.VERSION.SDK_INT >= 31) {
            getSplashScreen().setOnExitAnimationListener(splash -> {
                if (!android.animation.ValueAnimator.areAnimatorsEnabled()) {
                    splash.remove();
                    return;
                }
                android.view.View icon = splash.getIconView();
                if (icon != null) icon.animate().scaleX(1.09f).scaleY(1.09f).setDuration(240).start();
                splash.animate().alpha(0f).setDuration(260).withEndAction(splash::remove).start();
            });
        }
        if (state != null) pendingUsageLog = state.getString(PENDING_USAGE_LOG);
        getWindow().setDecorFitsSystemWindows(false);
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(0xFFF6F4EA);
        root.setOnApplyWindowInsetsListener((view, insets) -> {
            Insets safe = insets.getInsets(WindowInsets.Type.systemBars()
                    | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
            view.setPadding(safe.left, safe.top, safe.right, safe.bottom);
            return WindowInsets.CONSUMED;
        });
        page = new WebView(this);
        page.setBackgroundColor(0xFFF6F4EA);
        page.getSettings().setJavaScriptEnabled(true);
        page.getSettings().setMediaPlaybackRequiresUserGesture(false);
        page.getSettings().setDomStorageEnabled(true);
        page.getSettings().setAllowFileAccess(false);
        page.getSettings().setAllowContentAccess(false);
        page.setWebViewClient(new WebViewClient() {
            @Override public void onPageFinished(WebView view, String url) {
                view.postVisualStateCallback(0, new WebView.VisualStateCallback() {
                    @Override public void onComplete(long requestId) { view.postInvalidateOnAnimation(); }
                });
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                if (request.isForMainFrame() && request.hasGesture() && "https".equals(url.getScheme())
                        && "tatoeba.org".equals(url.getHost()) && url.getPort() == -1
                        && url.getUserInfo() == null && url.getQuery() == null && url.getFragment() == null
                        && url.getPath().matches("/en/sentences/show/[0-9]+")) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, url)); }
                    catch (ActivityNotFoundException e) {
                        Toast.makeText(StudyActivity.this, "未找到可打开出处的浏览器", Toast.LENGTH_SHORT).show();
                    }
                    return true;
                }
                return !PAGE.equals(request.getUrl().toString());
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
                String name = assetName(req.getUrl());
                if (name != null) {
                    try {
                        String mime = assetType(name);
                        return new WebResourceResponse(mime, mime.startsWith("text/") || mime.endsWith("javascript")
                                ? "utf-8" : null, getAssets().open(name));
                    } catch (IOException ignored) { }
                }
                return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found",
                        java.util.Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
            }
        });
        page.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                    FileChooserParams params) {
                if (pendingFile != null) pendingFile.onReceiveValue(null);
                pendingFile = callback;
                Intent select = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                select.addCategory(Intent.CATEGORY_OPENABLE);
                select.setType("*/*");
                select.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{
                        "application/json", "text/json", "text/plain", "application/octet-stream"});
                try {
                    startActivityForResult(select, PICK_WORD_PACK);
                } catch (ActivityNotFoundException failure) {
                    pendingFile = null;
                    callback.onReceiveValue(null);
                    Toast.makeText(StudyActivity.this, "未找到可用的文件选择器。", Toast.LENGTH_SHORT).show();
                }
                return true;
            }
        });
        sound = new StudySound(this);
        page.addJavascriptInterface(sound, "WortheftSound");
        ModelSettings settings = new ModelSettings(this);
        online = new OnlineLookup(this, page, settings);
        page.addJavascriptInterface(settings, "ModelSettings");
        page.addJavascriptInterface(online, "WortheftProvider");
        offlineSpeech = new OfflineSpeech(this, page);
        page.addJavascriptInterface(offlineSpeech, "WortheftOfflineSpeech");
        page.addJavascriptInterface(new UsageLogExport(), "WortheftLogs");
        page.addJavascriptInterface(new ReleaseNotice(), "WortheftReleaseNotice");
        root.addView(page);
        setContentView(root);
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::handleBack);
        }
        page.loadUrl(PAGE);
    }

    @Override protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        if (pendingUsageLog != null) state.putString(PENDING_USAGE_LOG, pendingUsageLog);
    }

    @Override protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == SAVE_USAGE_LOG) { finishUsageLog(resultCode, data); return; }
        if (requestCode != PICK_WORD_PACK || pendingFile == null) return;
        ValueCallback<Uri[]> callback = pendingFile;
        pendingFile = null;
        Uri uri = resultCode == RESULT_OK && data != null ? data.getData() : null;
        callback.onReceiveValue(uri != null && "content".equals(uri.getScheme()) ? new Uri[]{uri} : null);
    }

    public final class UsageLogExport {
        @JavascriptInterface public void save(String body) {
            runOnUiThread(() -> {
                if (pendingUsageLog != null || isFinishing() || isDestroyed()) return;
                try { pendingUsageLog = checkedUsageLog(body); }
                catch (JSONException failure) { usageLogResult("failed"); return; }
                Intent target = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                        .setType("application/json").putExtra(Intent.EXTRA_TITLE, "Wortheft-usage-log.json");
                try { startActivityForResult(target, SAVE_USAGE_LOG); }
                catch (ActivityNotFoundException failure) { pendingUsageLog = null; usageLogResult("failed"); }
            });
        }
    }

    private static String checkedUsageLog(String body) throws JSONException {
        if (body == null || body.length() > 128_000) throw new JSONException("Invalid log size");
        JSONObject input = new JSONObject(body);
        JSONArray source = input.getJSONArray("records");
        String version = input.getString("app_version");
        String exported = input.getString("exported_at");
        if (input.getInt("schema_version") != 1 || source.length() > 500 || !"0.1".equals(version) || !validLogTime(exported))
            throw new JSONException("Invalid log header");
        JSONArray safe = new JSONArray();
        for (int i = 0; i < source.length(); i++) {
            JSONObject row = source.getJSONObject(i);
            String at = row.getString("at"), event = row.getString("event"), value = row.getString("value");
            if (!validLogTime(at) || !validLogValue(event, value)) throw new JSONException("Invalid log event");
            safe.put(new JSONObject().put("at", at).put("event", event).put("value", value));
        }
        return new JSONObject().put("schema_version", 1).put("app_version", version).put("exported_at", exported)
                .put("records", safe).toString(2);
    }

    private static boolean validLogTime(String value) {
        return value.matches("[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\\.[0-9]{3}Z");
    }

    private static boolean validLogValue(String event, String value) {
        String[] allowed;
        switch (event) {
            case "app.open": allowed = new String[]{"open"}; break;
            case "nav.tab": allowed = new String[]{"words","training","materials","mine"}; break;
            case "study.open": allowed = new String[]{"daily","review","drill","sb","fvg"}; break;
            case "study.answer": allowed = new String[]{"correct","wrong"}; break;
            case "study.action": allowed = new String[]{"hint","skip","slash","next"}; break;
            case "dictionary.open": allowed = new String[]{"search","lookup"}; break;
            case "audio.play": case "audio.error": allowed = new String[]{"bundle","offline","ai"}; break;
            case "settings.open": allowed = new String[]{"general","voice","effects","log"}; break;
            case "settings.voice": allowed = new String[]{"offline","ai"}; break;
            case "effects.import": allowed = new String[]{"success","failed"}; break;
            case "log.export": allowed = new String[]{"saved","failed","cancelled"}; break;
            default: return false;
        }
        return Arrays.asList(allowed).contains(value);
    }

    private void finishUsageLog(int resultCode, Intent data) {
        String export = pendingUsageLog;
        pendingUsageLog = null;
        Uri destination = data == null ? null : data.getData();
        if (resultCode != RESULT_OK || destination == null) { usageLogResult("cancelled"); return; }
        if (export == null || !"content".equals(destination.getScheme())) { usageLogResult("failed"); return; }
        new Thread(() -> {
            String result = "failed";
            try (OutputStream out = getContentResolver().openOutputStream(destination, "wt")) {
                if (out != null) { out.write(export.getBytes(StandardCharsets.UTF_8)); out.flush(); }
                result = out == null ? "failed" : "saved";
            } catch (IOException | RuntimeException failure) { result = "failed"; }
            String status = result;
            runOnUiThread(() -> usageLogResult(status));
        }, "wortheft-log-export").start();
    }

    private void usageLogResult(String result) {
        if (!isDestroyed()) page.evaluateJavascript("window.wortheftLogExport?.(" + JSONObject.quote(result) + ")", null);
    }

    private static String assetName(Uri url) {
        String path = url.getPath();
        if (!"https".equals(url.getScheme()) || !"appassets.androidplatform.net".equals(url.getAuthority())
                || path == null || !path.startsWith("/assets/")) return null;
        String name = path.substring("/assets/".length());
        if (name.isEmpty() || name.contains("..") || name.contains("\\") || name.startsWith("/")) return null;
        return name;
    }

    private static String assetType(String name) {
        if (name.endsWith(".html")) return "text/html";
        if (name.endsWith(".js")) return "application/javascript";
        if (name.endsWith(".css")) return "text/css";
        if (name.endsWith(".svg")) return "image/svg+xml";
        if (name.endsWith(".webp")) return "image/webp";
        if (name.endsWith(".png")) return "image/png";
        if (name.endsWith(".jpg") || name.endsWith(".jpeg")) return "image/jpeg";
        if (name.endsWith(".woff2")) return "font/woff2";
        if (name.endsWith(".mp3")) return "audio/mpeg";
        if (name.endsWith(".json")) return "application/json";
        return "application/octet-stream";
    }

    private void handleBack() {
        page.evaluateJavascript("typeof window.wortheftBack === 'function' && window.wortheftBack() === true",
                consumed -> { if (!"true".equals(consumed)) finish(); });
    }

    @SuppressWarnings("deprecation") @Override public void onBackPressed() {
        handleBack();
    }

    @Override protected void onResume() {
        super.onResume();
        sound.setActive(true);
        online.setActive(true);
        offlineSpeech.setActive(true);
    }

    private final class ReleaseNotice {
        private final SharedPreferences preferences = getSharedPreferences("release_notice", MODE_PRIVATE);

        @JavascriptInterface public String seenVersion() {
            return preferences.getString("version", "");
        }

        @JavascriptInterface public boolean markShown(String version) {
            return "0.1".equals(version)
                    && preferences.edit().putString("version", version).commit();
        }
    }

    @Override protected void onPause() {
        sound.setActive(false);
        online.setActive(false);
        offlineSpeech.setActive(false);
        super.onPause();
    }

    @Override protected void onDestroy() {
        if (pendingFile != null) { pendingFile.onReceiveValue(null); pendingFile = null; }
        page.removeJavascriptInterface("WortheftSound");
        page.removeJavascriptInterface("ModelSettings");
        page.removeJavascriptInterface("WortheftProvider");
        page.removeJavascriptInterface("WortheftOfflineSpeech");
        page.removeJavascriptInterface("WortheftLogs");
        offlineSpeech.close();
        online.close();
        page.destroy();
        super.onDestroy();
    }
}





