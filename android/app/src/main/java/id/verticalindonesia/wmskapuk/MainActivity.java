package id.verticalindonesia.wmskapuk;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.webkit.JavascriptInterface;
import java.util.Locale;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

/**
 * WMS KAPUK – VERTICAL WMS KAPUK (PT. Vertical Solusi Nusantara)
 * Aplikasi Android ringan: membuka web WMS KAPUK (GitHub Pages + Supabase) di layar penuh,
 * dengan izin kamera untuk scan barcode. Tampilan & fitur diperbarui dari web, jadi APK
 * hanya perlu dipasang ulang bila bagian Android ini berubah.
 */
public class MainActivity extends Activity {

    private static final String HOME = "https://rikiherdiansyah714-web.github.io/wms-scanner/app/";
    private static final String HOST = "rikiherdiansyah714-web.github.io";
    private static final int REQ_CAM = 11;
    private static final int REQ_FILE = 12;

    private WebView web;
    private PermissionRequest pendingPerm;
    private ValueCallback<Uri[]> fileCb;
    private TextToSpeech tts;
    private boolean ttsOk = false;

    /** Suara ucapan untuk web (window.WmsTTS): "sesuai", "salah, scan lokasi", dst. */
    public class TtsBridge {
        @JavascriptInterface public boolean ready() { return ttsOk; }
        @JavascriptInterface public void speak(String text) {
            if (!ttsOk || text == null) return;
            tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "wms" + System.currentTimeMillis());
        }
        @JavascriptInterface public void stop() { if (tts != null) tts.stop(); }
    }

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        web = new WebView(this);
        web.setBackgroundColor(0xFF0B1324);
        setContentView(web);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        s.setUserAgentString(s.getUserAgentString() + " WMSKAPUK-APK/1");
        CookieManager.getInstance().setAcceptCookie(true);

        tts = new TextToSpeech(this, st -> {
            if (st != TextToSpeech.SUCCESS) return;
            int r = tts.setLanguage(new Locale("id", "ID"));
            if (r == TextToSpeech.LANG_MISSING_DATA || r == TextToSpeech.LANG_NOT_SUPPORTED) tts.setLanguage(Locale.getDefault());
            tts.setSpeechRate(1.25f);
            ttsOk = true;
        });
        web.addJavascriptInterface(new TtsBridge(), "WmsTTS");

        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (HOST.equals(u.getHost())) return false;          // halaman WMS KAPUK tetap di aplikasi
                openOutside(u);                                        // web lama (Google), WhatsApp, dll → aplikasi lain
                return true;
            }

            @Override
            public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                if (r.isForMainFrame()) {
                    v.loadData("<html><body style='background:#0b1324;color:#e2e8f0;font-family:sans-serif;padding:40px 24px;text-align:center'>"
                            + "<h2>Tidak ada sinyal</h2><p>WMS KAPUK belum bisa dibuka. Pastikan internet aktif, lalu coba lagi.</p>"
                            + "<a href='" + HOME + "' style='display:inline-block;margin-top:16px;background:#2563eb;color:#fff;padding:12px 22px;border-radius:12px;text-decoration:none;font-weight:bold'>Coba lagi</a></body></html>",
                            "text/html", "utf-8");
                }
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(final PermissionRequest req) {
                runOnUiThread(() -> {
                    if (!HOST.equals(req.getOrigin().getHost())) { req.deny(); return; }
                    if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                        req.grant(req.getResources());
                    } else {
                        pendingPerm = req;
                        requestPermissions(new String[]{Manifest.permission.CAMERA}, REQ_CAM);
                    }
                });
            }

            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (fileCb != null) fileCb.onReceiveValue(null);
                fileCb = cb;
                try {
                    startActivityForResult(p.createIntent(), REQ_FILE);
                } catch (Exception e) {
                    fileCb = null;
                    Toast.makeText(MainActivity.this, "Tidak bisa membuka pilihan file", Toast.LENGTH_SHORT).show();
                    return false;
                }
                return true;
            }
        });

        web.setDownloadListener((url, ua, cd, mime, len) -> openOutside(Uri.parse(url)));

        if (state != null) web.restoreState(state);
        else web.loadUrl(HOME);
    }

    private void openOutside(Uri u) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, u));
        } catch (Exception e) {
            Toast.makeText(this, "Tidak ada aplikasi untuk membuka link ini", Toast.LENGTH_SHORT).show();
        }
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] res) {
        super.onRequestPermissionsResult(code, perms, res);
        if (code == REQ_CAM && pendingPerm != null) {
            if (res.length > 0 && res[0] == PackageManager.PERMISSION_GRANTED) pendingPerm.grant(pendingPerm.getResources());
            else {
                pendingPerm.deny();
                Toast.makeText(this, "Izin kamera ditolak – scan barcode tidak bisa dipakai", Toast.LENGTH_LONG).show();
            }
            pendingPerm = null;
        }
    }

    @Override
    protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        if (code == REQ_FILE && fileCb != null) {
            fileCb.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
            fileCb = null;
        }
    }

    @Override
    public void onBackPressed() {
        if (web != null && web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        if (web != null) web.saveState(out);
    }

    @Override
    protected void onDestroy() {
        if (tts != null) { tts.stop(); tts.shutdown(); }
        super.onDestroy();
    }

    @Override
    protected void onPause() {
        super.onPause();
        CookieManager.getInstance().flush();
    }
}
