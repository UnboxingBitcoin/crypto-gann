package com.unboxingbitcoin.cryptogann;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.util.Log;
import android.view.HapticFeedbackConstants;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

/**
 * Crypto Gann as an Android app: a full-screen WebView that loads the live site,
 * so every site update shows up without a new APK.
 */
public class MainActivity extends Activity {

    static final String TAG = "CGApp";
    static final String HOME = "https://unboxingbitcoin.github.io/crypto-gann/";
    static final String HOST = "unboxingbitcoin.github.io";
    static final String PATH = "/crypto-gann";
    static final int BRAND = 0xFFCFE8B0;

    private FrameLayout root;
    private WebView web;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private boolean immersive = false;
    private boolean showingError = false;
    private int barColor = BRAND;
    private ConnectivityManager.NetworkCallback netCb;

    // Runs on every page load: routes navigator.vibrate to the phone's vibrator,
    // and tells the app the site's theme colour and when the chart is in full screen.
    private static final String BRIDGE_JS =
        "(function(){if(window.__cgApp)return;window.__cgApp=1;" +
        "try{var v=function(p){var ms=Array.isArray(p)?(p[0]||0):(+p||0);CGApp.vibrate(ms|0);return true};" +
        "Object.defineProperty(Navigator.prototype,'vibrate',{value:v,configurable:true,writable:true});" +
        "Object.defineProperty(navigator,'vibrate',{value:v,configurable:true,writable:true});}catch(e){}" +
        "function bar(){var m=document.querySelector('meta[name=theme-color]');CGApp.setBar(m?m.getAttribute('content')||'':'')}" +
        "function full(){CGApp.setFull(document.body.classList.contains('chart-full'))}" +
        "try{var m=document.querySelector('meta[name=theme-color]');if(m)new MutationObserver(bar).observe(m,{attributes:true});" +
        "new MutationObserver(full).observe(document.body,{attributes:true,attributeFilter:['class']});}catch(e){}" +
        "bar();full();})();";

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        boolean debuggable = (getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
        if (debuggable) WebView.setWebContentsDebuggingEnabled(true);

        root = new FrameLayout(this);
        root.setBackgroundColor(BRAND);
        web = new WebView(this);
        web.setBackgroundColor(BRAND);
        root.addView(web, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(root);

        // Android 15+ draws the app behind the status and navigation bars, so keep the page clear of them.
        if (Build.VERSION.SDK_INT >= 35) {
            root.setOnApplyWindowInsetsListener((v, insets) -> {
                Insets i = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                v.setPadding(i.left, i.top, i.right, i.bottom);
                Log.i(TAG, "insets " + i.left + " " + i.top + " " + i.right + " " + i.bottom);
                return WindowInsets.CONSUMED;
            });
        }

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);          // keeps chart settings, favourites and drawings
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setTextZoom(100);                    // the site sizes its own text
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        s.setUserAgentString(s.getUserAgentString() + " CryptoGannApp/" + BuildConfigVersion.NAME);

        web.addJavascriptInterface(new Bridge(), "CGApp");
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new Client());
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);

        applyBar(BRAND);

        // When the phone comes back online, leave the "No connection" page by itself.
        ConnectivityManager cm = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
        if (cm != null) {
            netCb = new ConnectivityManager.NetworkCallback() {
                @Override public void onAvailable(Network n) {
                    ui.postDelayed(() -> { if (showingError && web != null) web.loadUrl(HOME); }, 800);
                }
            };
            try { cm.registerDefaultNetworkCallback(netCb); } catch (RuntimeException e) { netCb = null; }
        }

        if (savedInstanceState != null) web.restoreState(savedInstanceState);
        if (web.getUrl() == null) web.loadUrl(HOME);
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        if (web != null) web.saveState(out);
    }

    @Override
    protected void onResume() { super.onResume(); if (web != null) web.onResume(); }

    @Override
    protected void onPause() { if (web != null) web.onPause(); super.onPause(); }

    @Override
    protected void onDestroy() {
        if (netCb != null) {
            try { ((ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE)).unregisterNetworkCallback(netCb); }
            catch (RuntimeException ignored) { }
        }
        if (web != null) { root.removeView(web); web.destroy(); web = null; }
        super.onDestroy();
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        if (keyCode == KeyEvent.KEYCODE_BACK && web != null) {
            if (showingError) return super.onKeyDown(keyCode, event);
            if (web.canGoBack()) { web.goBack(); return true; }   // also leaves chart full screen
        }
        return super.onKeyDown(keyCode, event);
    }

    // ---------- links ----------

    static boolean isSite(Uri u) {
        if (u == null) return false;
        String scheme = u.getScheme(), host = u.getHost(), path = u.getPath();
        return "https".equals(scheme) && HOST.equalsIgnoreCase(host)
                && path != null && (path.equals(PATH) || path.startsWith(PATH + "/"));
    }

    private void openOutside(Uri u) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, u).addCategory(Intent.CATEGORY_BROWSABLE));
        } catch (ActivityNotFoundException e) {
            Log.w(TAG, "no app for " + u);
        }
    }

    private class Client extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            if (isSite(u)) return false;
            String sc = u.getScheme();
            if ("https".equals(sc) || "http".equals(sc) || "mailto".equals(sc) || "tel".equals(sc)) openOutside(u);
            return true;
        }

        @Override
        public void onPageFinished(WebView v, String url) {
            if (url != null && isSite(Uri.parse(url))) {
                v.evaluateJavascript(BRIDGE_JS, null);
                if (showingError) { showingError = false; v.clearHistory(); }
            }
        }

        @Override
        public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
            if (!r.isForMainFrame()) return;
            Log.w(TAG, "load failed: " + e.getErrorCode() + " " + e.getDescription());
            showError();
        }
    }

    private void showError() {
        showingError = true;
        applyBar(BRAND);
        String html = "<!doctype html><meta name=viewport content='width=device-width,initial-scale=1'>"
            + "<body style='margin:0;font-family:sans-serif;background:#cfe8b0;color:#111;display:flex;"
            + "align-items:center;justify-content:center;height:100vh;text-align:center'>"
            + "<div style='padding:24px'><div style='font-size:22px;font-weight:700;margin-bottom:8px'>No connection</div>"
            + "<div style='font-size:15px;opacity:.75;margin-bottom:22px'>Crypto Gann needs the internet for live prices.</div>"
            + "<a href='" + HOME + "' style='display:inline-block;padding:12px 26px;border-radius:999px;"
            + "background:#111;color:#fff;text-decoration:none;font-weight:600'>Try again</a></div></body>";
        web.loadDataWithBaseURL(null, html, "text/html", "utf-8", null);
    }

    // ---------- bars, colours and full screen ----------

    private void applyBar(int color) {
        barColor = color;
        root.setBackgroundColor(color);
        Window w = getWindow();
        boolean light = luminance(color) > 0.5;
        if (Build.VERSION.SDK_INT < 35) {
            w.setStatusBarColor(color);
            w.setNavigationBarColor(color);
        }
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController c = w.getInsetsController();
            if (c != null) {
                int mask = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                        | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                c.setSystemBarsAppearance(light ? mask : 0, mask);
            }
        } else {
            View d = w.getDecorView();
            int f = d.getSystemUiVisibility();
            int lf = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
            if (Build.VERSION.SDK_INT >= 26) lf |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            d.setSystemUiVisibility(light ? (f | lf) : (f & ~lf));
        }
    }

    private void setChartFullScreen(boolean on) {
        if (on == immersive) return;
        immersive = on;
        Window w = getWindow();
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController c = w.getInsetsController();
            if (c == null) return;
            if (on) {
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                c.hide(WindowInsets.Type.systemBars());
            } else {
                c.show(WindowInsets.Type.systemBars());
            }
        } else {
            View d = w.getDecorView();
            int keep = d.getSystemUiVisibility()
                    & (View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | (Build.VERSION.SDK_INT >= 26 ? View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR : 0));
            d.setSystemUiVisibility(on
                    ? keep | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    : keep);
        }
        Log.i(TAG, "fullscreen " + on);
    }

    static double luminance(int c) {
        return (0.299 * Color.red(c) + 0.587 * Color.green(c) + 0.114 * Color.blue(c)) / 255.0;
    }

    private void vibrate(int ms) {
        if (ms <= 0) return;
        try {
            Vibrator vib;
            if (Build.VERSION.SDK_INT >= 31) {
                VibratorManager vm = (VibratorManager) getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
                vib = vm == null ? null : vm.getDefaultVibrator();
            } else {
                vib = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
            }
            boolean done = false;
            if (vib != null && vib.hasVibrator()) {
                if (Build.VERSION.SDK_INT >= 29 && ms <= 20) {
                    vib.vibrate(VibrationEffect.createPredefined(VibrationEffect.EFFECT_TICK));
                } else if (Build.VERSION.SDK_INT >= 26) {
                    vib.vibrate(VibrationEffect.createOneShot(Math.min(ms, 1000), VibrationEffect.DEFAULT_AMPLITUDE));
                } else {
                    vib.vibrate(Math.min(ms, 1000));
                }
                done = true;
            }
            if (!done && web != null) web.performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK);
            Log.i(TAG, "vibrate " + ms);
        } catch (Exception e) {
            Log.w(TAG, "vibrate failed", e);
        }
    }

    /** Only the Crypto Gann pages can call this (links elsewhere open in the browser). */
    private class Bridge {
        @JavascriptInterface
        public void vibrate(int ms) { ui.post(() -> MainActivity.this.vibrate(ms)); }

        @JavascriptInterface
        public void setBar(String css) {
            int c;
            try { c = css == null || css.isEmpty() ? BRAND : Color.parseColor(css.trim()); }
            catch (IllegalArgumentException e) { c = BRAND; }
            final int col = c | 0xFF000000;
            ui.post(() -> { if (col != barColor) applyBar(col); });
        }

        @JavascriptInterface
        public void setFull(boolean on) { ui.post(() -> setChartFullScreen(on)); }
    }
}
