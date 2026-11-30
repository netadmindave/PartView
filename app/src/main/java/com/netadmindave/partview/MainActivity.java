package com.netadmindave.partview;

import android.app.Activity;
import android.content.ClipData;
import android.content.Intent;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.provider.OpenableColumns;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import androidx.core.content.FileProvider;
import androidx.webkit.WebViewAssetLoader;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.text.DateFormat;
import java.util.Date;
import java.util.HashMap;
import java.util.Map;

public class MainActivity extends Activity {
    private static final String ORIGIN = "https://appassets.androidplatform.net";
    private static final int REQ_OPEN = 41;
    private static final int MAX_RECENTS = 12;

    private WebView web;
    private WebViewAssetLoader assetLoader;
    private final Map<String, Uri> served = new HashMap<>();
    private int tokenSeq = 0;
    private volatile boolean jsReady = false;
    private volatile boolean panelOpen = false;
    private Uri pendingUri;
    private String pendingName;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().setStatusBarColor(Color.parseColor("#1c2027"));
        getWindow().setNavigationBarColor(Color.parseColor("#1c2027"));

        assetLoader = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();

        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#14171c"));
        WebSettings ws = web.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setDomStorageEnabled(true);
        ws.setAllowFileAccess(false);
        ws.setAllowContentAccess(false);
        ws.setMediaPlaybackRequiresUserGesture(true);
        web.addJavascriptInterface(new Bridge(), "Android");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
                Uri u = req.getUrl();
                String path = u.getPath() == null ? "" : u.getPath();
                if (!ORIGIN.equals(u.getScheme() + "://" + u.getHost())) {
                    // offline app: block anything that isn't ours
                    return new WebResourceResponse("text/plain", "utf-8", 403, "Blocked", null, null);
                }
                if (path.startsWith("/model/")) return serveModel(path.substring(7));
                if (path.endsWith(".wasm")) {
                    try {
                        InputStream in = getAssets().open(path.substring("/assets/".length()));
                        return new WebResourceResponse("application/wasm", null, 200, "OK", noCache(), in);
                    } catch (Exception e) { return null; }
                }
                return assetLoader.shouldInterceptRequest(u);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                return true; // never navigate away
            }
        });
        setContentView(web);
        web.loadUrl(ORIGIN + "/assets/viewer/index.html");
        handleIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleIntent(intent);
    }

    private void handleIntent(Intent intent) {
        if (intent == null) return;
        Uri uri = null;
        String action = intent.getAction();
        if (Intent.ACTION_VIEW.equals(action)) {
            uri = intent.getData();
        } else if (Intent.ACTION_SEND.equals(action)) {
            uri = intent.getParcelableExtra(Intent.EXTRA_STREAM);
            if (uri == null) {
                ClipData cd = intent.getClipData();
                if (cd != null && cd.getItemCount() > 0) uri = cd.getItemAt(0).getUri();
            }
        }
        if (uri != null) openUri(uri, false);
    }

    private void openUri(Uri uri, boolean remember) {
        String name = displayName(uri);
        if (remember) addRecent(uri, name);
        if (!jsReady) { pendingUri = uri; pendingName = name; return; }
        sendToJs(uri, name);
    }

    private void sendToJs(Uri uri, String name) {
        String token = "m" + (++tokenSeq);
        synchronized (served) { served.clear(); served.put(token, uri); }
        runOnUiThread(() -> web.evaluateJavascript(
                "PV.openFromApp(" + JSONObject.quote(token) + "," + JSONObject.quote(name) + ")", null));
    }

    private WebResourceResponse serveModel(String token) {
        Uri uri;
        synchronized (served) { uri = served.get(Uri.decode(token)); }
        if (uri == null) return new WebResourceResponse("text/plain", "utf-8", 404, "Not found", noCache(), null);
        try {
            InputStream in = getContentResolver().openInputStream(uri);
            if (in == null) throw new Exception("no stream");
            return new WebResourceResponse("application/octet-stream", null, 200, "OK", noCache(), in);
        } catch (Exception e) {
            return new WebResourceResponse("text/plain", "utf-8", 403, "Cannot read file", noCache(), null);
        }
    }

    private static Map<String, String> noCache() {
        Map<String, String> h = new HashMap<>();
        h.put("Cache-Control", "no-store");
        h.put("Access-Control-Allow-Origin", "*");
        return h;
    }

    private String displayName(Uri uri) {
        String name = null;
        if ("content".equals(uri.getScheme())) {
            try (Cursor c = getContentResolver().query(uri, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
                if (c != null && c.moveToFirst()) name = c.getString(0);
            } catch (Exception ignored) { }
        }
        if (name == null) {
            name = uri.getLastPathSegment();
            if (name != null && name.contains("/")) name = name.substring(name.lastIndexOf('/') + 1);
            if (name != null && name.contains(":")) name = name.substring(name.lastIndexOf(':') + 1);
        }
        return name == null ? "model" : name;
    }

    /* ----------------------------------------------------------- recents */
    private SharedPreferences prefs() { return getSharedPreferences("partview", MODE_PRIVATE); }

    private JSONArray recents() {
        try { return new JSONArray(prefs().getString("recents", "[]")); } catch (Exception e) { return new JSONArray(); }
    }

    private void saveRecents(JSONArray a) { prefs().edit().putString("recents", a.toString()).apply(); }

    private void addRecent(Uri uri, String name) {
        try {
            JSONArray old = recents(), out = new JSONArray();
            JSONObject o = new JSONObject();
            o.put("id", uri.toString());
            o.put("name", name);
            o.put("meta", DateFormat.getDateTimeInstance(DateFormat.MEDIUM, DateFormat.SHORT).format(new Date()));
            out.put(o);
            for (int i = 0; i < old.length() && out.length() < MAX_RECENTS; i++) {
                JSONObject r = old.getJSONObject(i);
                if (!r.getString("id").equals(uri.toString())) out.put(r);
            }
            saveRecents(out);
        } catch (Exception ignored) { }
    }

    private void removeRecentId(String id) {
        JSONArray old = recents(), out = new JSONArray();
        for (int i = 0; i < old.length(); i++) {
            JSONObject r = old.optJSONObject(i);
            if (r != null && !id.equals(r.optString("id"))) out.put(r);
        }
        saveRecents(out);
    }

    /* ------------------------------------------------------- activity io */
    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_OPEN && resultCode == RESULT_OK && data != null && data.getData() != null) {
            Uri uri = data.getData();
            try {
                getContentResolver().takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION);
            } catch (Exception ignored) { }
            openUri(uri, true);
        }
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (panelOpen) {
            web.evaluateJavascript("PV.back()", null);
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onDestroy() {
        if (web != null) { web.destroy(); web = null; }
        super.onDestroy();
    }

    /* ------------------------------------------------------------ bridge */
    private class Bridge {
        @JavascriptInterface
        public void ready() {
            jsReady = true;
            if (pendingUri != null) {
                Uri u = pendingUri; String n = pendingName;
                pendingUri = null; pendingName = null;
                sendToJs(u, n);
            }
        }

        @JavascriptInterface
        public void pickFile() {
            runOnUiThread(() -> {
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("*/*");
                i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
                try { startActivityForResult(i, REQ_OPEN); }
                catch (Exception e) { Toast.makeText(MainActivity.this, "No file picker available", Toast.LENGTH_SHORT).show(); }
            });
        }

        @JavascriptInterface
        public String getRecents() { return recents().toString(); }

        @JavascriptInterface
        public void openRecent(String id) {
            Uri uri = Uri.parse(id);
            try (InputStream in = getContentResolver().openInputStream(uri)) {
                if (in == null) throw new Exception();
            } catch (Exception e) {
                removeRecentId(id);
                runOnUiThread(() -> web.evaluateJavascript(
                        "PV.renderRecents();PV.toast('That file is no longer available')", null));
                return;
            }
            openUri(uri, true);
        }

        @JavascriptInterface
        public void removeRecent(String id) { removeRecentId(id); }

        @JavascriptInterface
        public void setPanelOpen(boolean open) { panelOpen = open; }

        @JavascriptInterface
        public void shareImage(String dataUrl, String name) {
            try {
                String b64 = dataUrl.substring(dataUrl.indexOf(',') + 1);
                byte[] png = Base64.decode(b64, Base64.DEFAULT);
                File dir = new File(getCacheDir(), "shots");
                dir.mkdirs();
                File[] old = dir.listFiles();
                if (old != null) for (File f : old) f.delete();
                String safe = name.replaceAll("[^A-Za-z0-9._ -]", "_");
                File f = new File(dir, safe.isEmpty() ? "model.png" : safe);
                try (FileOutputStream out = new FileOutputStream(f)) { out.write(png); }
                Uri uri = FileProvider.getUriForFile(MainActivity.this, getPackageName() + ".files", f);
                Intent send = new Intent(Intent.ACTION_SEND);
                send.setType("image/png");
                send.putExtra(Intent.EXTRA_STREAM, uri);
                send.setClipData(ClipData.newRawUri(safe, uri));
                send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                runOnUiThread(() -> startActivity(Intent.createChooser(send, "Share image")));
            } catch (Exception e) {
                runOnUiThread(() -> Toast.makeText(MainActivity.this, "Could not share image", Toast.LENGTH_SHORT).show());
            }
        }
    }
}
