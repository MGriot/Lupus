package app.lupus;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Insets;
import android.media.AudioManager;
import android.net.Uri;
import android.net.wifi.SoftApConfiguration;
import android.net.wifi.WifiConfiguration;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.math.BigInteger;
import java.security.SecureRandom;
import java.util.HashSet;
import java.util.Locale;
import java.util.MissingResourceException;
import java.util.Set;

/** Shows the game page and runs the server the other devices connect to. */
public class MainActivity extends Activity {
    private static final int ASK_HOTSPOT = 1;
    private LanServer server;
    private WebView web;
    private FrameLayout root;
    private TextToSpeech voice;
    private volatile boolean voiceReady, voiceFailed;
    private volatile Runnable waiting; // asked before the voice engine had started
    private volatile Runnable plain; // says the current text again with the usual voice, if the chosen one fails
    private volatile int said;
    private WifiManager.LocalOnlyHotspotReservation hotspot;
    private String home;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        String key = String.format(Locale.ROOT, "%032x", new BigInteger(128, new SecureRandom()));
        server = new LanServer(this::asset, key);
        try { server.start(8321); } catch (IOException e) { throw new IllegalStateException("No free port", e); }
        home = "http://127.0.0.1:" + server.port + "/";
        setVolumeControlStream(AudioManager.STREAM_MUSIC); // the volume keys act on the game even while it is quiet
        voice = new TextToSpeech(this, status -> {
            voiceReady = status == TextToSpeech.SUCCESS;
            voiceFailed = !voiceReady;
            Runnable late = waiting;
            waiting = null;
            if (!voiceReady) return;
            voice.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                @Override public void onStart(String id) { }
                @Override public void onDone(String id) { }
                @SuppressWarnings("deprecation")
                @Override
                public void onError(String id) { // e.g. an online voice without Internet
                    Runnable again = plain;
                    if (again != null && id.equals("story" + said)) again.run();
                }
            });
            if (late != null) late.run();
            if (web != null) try { tell(new JSONObject().put("t", "voices")); } catch (JSONException e) { throw new IllegalStateException(e); }
        });

        root = new FrameLayout(this);
        root.setBackgroundColor(getColor(R.color.night));
        if (Build.VERSION.SDK_INT >= 30) {
            root.setOnApplyWindowInsetsListener((v, all) -> {
                Insets i = all.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(i.left, i.top, i.right, i.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        setContentView(root);
        openPage(home + "?host=" + key);
    }

    private void openPage(String url) {
        web = new WebView(this);
        web.setBackgroundColor(Color.TRANSPARENT);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        web.addJavascriptInterface(new Bridge(), "LupusNative");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                return !r.getUrl().toString().startsWith(home); // nothing else may load next to the bridge
            }
            @Override
            public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
                root.removeAllViews();
                v.destroy();
                openPage(url); // the page offers to resume the saved game
                return true;
            }
        });
        root.addView(web, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        web.loadUrl(url);
    }

    private byte[] asset(String name) {
        try (InputStream in = getAssets().open(name)) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] b = new byte[16384];
            for (int n; (n = in.read(b)) > 0; ) out.write(b, 0, n);
            return out.toByteArray();
        } catch (IOException e) { return null; }
    }

    private void tell(JSONObject m) { runOnUiThread(() -> web.evaluateJavascript("window.onNative(" + m + ")", null)); }

    // Opted out of the newer back callback in the manifest: the page decides what "back" means.
    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() {
        try { tell(new JSONObject().put("t", "back")); } catch (JSONException e) { throw new IllegalStateException(e); }
    }

    @Override
    protected void onDestroy() {
        if (hotspot != null) hotspot.close();
        voice.shutdown();
        server.stop();
        web.destroy();
        super.onDestroy();
    }

    // ---------- hotspot ----------
    private void hotspotResult(String ssid, String pass) {
        try { tell(new JSONObject().put("t", "hotspot").put("ok", ssid != null).put("ssid", ssid).put("pass", pass == null ? "" : pass)); } catch (JSONException e) { throw new IllegalStateException(e); }
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] names, int[] results) {
        if (code != ASK_HOTSPOT) return;
        if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) startHotspot(); else hotspotResult(null, null);
    }

    private void askHotspot() {
        String need = Build.VERSION.SDK_INT >= 33 ? Manifest.permission.NEARBY_WIFI_DEVICES : Manifest.permission.ACCESS_FINE_LOCATION;
        if (checkSelfPermission(need) == PackageManager.PERMISSION_GRANTED) { startHotspot(); return; }
        requestPermissions(Build.VERSION.SDK_INT >= 33 ? new String[]{need} : new String[]{need, Manifest.permission.ACCESS_COARSE_LOCATION}, ASK_HOTSPOT);
    }

    @SuppressWarnings("deprecation")
    private void startHotspot() {
        if (hotspot != null) { hotspot.close(); hotspot = null; }
        WifiManager wifi = (WifiManager) getApplicationContext().getSystemService(WIFI_SERVICE);
        try {
            wifi.startLocalOnlyHotspot(new WifiManager.LocalOnlyHotspotCallback() {
                @Override
                public void onStarted(WifiManager.LocalOnlyHotspotReservation r) {
                    hotspot = r;
                    if (Build.VERSION.SDK_INT >= 30) {
                        SoftApConfiguration c = r.getSoftApConfiguration();
                        hotspotResult(c.getSsid(), c.getPassphrase());
                    } else {
                        WifiConfiguration c = r.getWifiConfiguration();
                        hotspotResult(c == null ? null : c.SSID, c == null ? null : c.preSharedKey);
                    }
                }
                @Override public void onStopped() { hotspot = null; hotspotResult(null, null); }
                @Override public void onFailed(int reason) { hotspotResult(null, null); }
            }, new Handler(Looper.getMainLooper()));
        } catch (RuntimeException e) { hotspotResult(null, null); } // missing permission, location off, or already running
    }

    private void open(Intent... choices) {
        for (Intent i : choices) {
            try { startActivity(i); return; } catch (ActivityNotFoundException | SecurityException ignored) { /* try the next one */ }
        }
    }

    /** What the page may ask of the phone. */
    private final class Bridge {
        /** Returns what the settings show: "ok", "none" (no voice for this language), "failed", or "idle" while starting. */
        @JavascriptInterface
        public String speak(String text, String lang, float volume, String name) {
            if (voiceFailed) return "none";
            if (!voiceReady) { waiting = () -> speak(text, lang, volume, name); return "idle"; }
            if (voice.setLanguage(Locale.forLanguageTag(lang)) < TextToSpeech.LANG_AVAILABLE) return "none";
            Voice chosen = null;
            for (Voice v : installed()) if (v.getName().equals(name)) chosen = v;
            plain = chosen != null && voice.setVoice(chosen) == TextToSpeech.SUCCESS ? () -> speak(text, lang, volume, "") : null;
            Bundle how = new Bundle();
            how.putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, volume);
            return voice.speak(text, TextToSpeech.QUEUE_FLUSH, how, "story" + ++said) == TextToSpeech.SUCCESS ? "ok" : "failed";
        }
        /** The voices for a language, as a JSON list; empty while the engine is starting. */
        @JavascriptInterface
        public String voices(String lang) {
            JSONArray out = new JSONArray();
            Locale mine = Locale.forLanguageTag(lang);
            for (Voice v : installed()) {
                try {
                    Locale at = v.getLocale();
                    if (!at.getISO3Language().equals(mine.getISO3Language())) continue; // some engines say "ita", others "it"
                    out.put(new JSONObject().put("name", v.getName()).put("place", at.getDisplayCountry(mine)).put("home", at.getDisplayCountry(mine).equals(mine.getDisplayCountry(mine))).put("localService", !v.isNetworkConnectionRequired()));
                } catch (JSONException | MissingResourceException ignored) { /* a voice without a proper language */ }
            }
            return out.toString();
        }
        private Set<Voice> installed() {
            Set<Voice> out = new HashSet<>();
            if (!voiceReady) return out;
            try {
                Set<Voice> all = voice.getVoices();
                if (all != null) for (Voice v : all) if (v.getFeatures() == null || !v.getFeatures().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)) out.add(v);
            } catch (RuntimeException ignored) { /* some engines fail here: the usual voice still works */ }
            return out;
        }
        @JavascriptInterface public void stop() { waiting = plain = null; if (voiceReady) voice.stop(); }
        @JavascriptInterface public void startHotspot() { runOnUiThread(MainActivity.this::askHotspot); }
        @JavascriptInterface public void exit() { runOnUiThread(MainActivity.this::finish); }

        @JavascriptInterface
        public void openSettings(String what) {
            Intent any = new Intent(Settings.ACTION_WIRELESS_SETTINGS);
            open(what.equals("hotspot") ? new Intent("android.settings.TETHER_SETTINGS") : what.equals("bluetooth") ? new Intent(Settings.ACTION_BLUETOOTH_SETTINGS) : new Intent(Settings.ACTION_WIFI_SETTINGS), any);
        }

        /** Another device's game opens in the browser, never next to this bridge. */
        @JavascriptInterface
        public void openUrl(String url) {
            if (url.matches("http://(\\d{1,3}\\.){3}\\d{1,3}:\\d{2,5}/")) open(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
        }

        @JavascriptInterface
        public void theme(boolean day) {
            runOnUiThread(() -> {
                root.setBackgroundColor(day ? Color.parseColor("#F3EFE4") : getColor(R.color.night));
                if (Build.VERSION.SDK_INT >= 30) {
                    int bars = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                    getWindow().getInsetsController().setSystemBarsAppearance(day ? bars : 0, bars);
                }
            });
        }
    }
}
