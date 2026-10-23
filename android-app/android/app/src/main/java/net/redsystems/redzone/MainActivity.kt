package net.redsystems.redzone

import android.Manifest
import android.app.AlarmManager
import android.app.DownloadManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.ConnectivityManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.provider.Settings
import android.view.View
import android.webkit.CookieManager
import android.webkit.GeolocationPermissions
import android.webkit.JavascriptInterface
import android.webkit.PermissionRequest
import android.webkit.URLUtil
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.util.Log
import android.widget.FrameLayout
import android.widget.TextView
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import androidx.core.graphics.Insets
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat

class MainActivity : ComponentActivity() {
    private lateinit var webView: WebView
    private lateinit var offline: TextView
    private var pendingFiles: ValueCallback<Array<Uri>>? = null
    private var pendingWebPermission: PermissionRequest? = null

    private val filePicker = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        pendingFiles?.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result.resultCode, result.data)); pendingFiles = null
    }
    private val permissions = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { grants ->
        val request = pendingWebPermission; pendingWebPermission = null
        if (request != null && grants.values.all { it }) request.grant(request.resources) else request?.deny()
    }
    private val initialPermissions = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { grants ->
        val payload = grants.entries.joinToString(",") { "\"${it.key.substringAfterLast('.')}\":${it.value}" }
        webView.post { webView.evaluateJavascript("window.redzoneNativePermissionsResult?.({$payload})", null) }
    }

    private val notificationPermission = registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        webView.post { webView.evaluateJavascript("window.redzoneNativePermissionsResult?.({notifications:$granted,POST_NOTIFICATIONS:$granted})", null) }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.statusBarColor = Color.rgb(9, 10, 14); window.navigationBarColor = Color.rgb(16, 17, 22)
        NativeNotifications.createChannels(this)
        createContent(); configureWebView(); loadRequestedUrl(intent)
        UpdateManager.check(this)
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() { if (webView.canGoBack()) webView.goBack() else finish() }
        })
    }

    private fun createContent() {
        val root = FrameLayout(this)
        webView = WebView(this).apply { setBackgroundColor(Color.rgb(9, 10, 14)) }
        offline = TextView(this).apply {
            text = "Sem conexão\n\nToque para tentar novamente"; textSize = 18f; gravity = android.view.Gravity.CENTER
            setTextColor(Color.WHITE); setBackgroundColor(Color.rgb(9, 10, 14)); visibility = View.GONE
            setOnClickListener { loadRequestedUrl(intent) }
        }
        root.addView(webView, FrameLayout.LayoutParams(-1, -1)); root.addView(offline, FrameLayout.LayoutParams(-1, -1)); setContentView(root)
        ViewCompat.setOnApplyWindowInsetsListener(root) { _, insets ->
            val bars: Insets = insets.getInsets(WindowInsetsCompat.Type.statusBars())
            val breathingRoom=(8*resources.displayMetrics.density).toInt()
            webView.setPadding(0, bars.top+breathingRoom, 0, 0)
            offline.setPadding(0, bars.top+breathingRoom, 0, 0)
            insets
        }
    }

    @Suppress("SetJavaScriptEnabled")
    private fun configureWebView() {
        CookieManager.getInstance().apply { setAcceptCookie(true); setAcceptThirdPartyCookies(webView, false) }
        webView.settings.apply {
            javaScriptEnabled = true; domStorageEnabled = true; databaseEnabled = true; allowFileAccess = false; allowContentAccess = true
            mediaPlaybackRequiresUserGesture = true; setGeolocationEnabled(true)
            mixedContentMode = android.webkit.WebSettings.MIXED_CONTENT_NEVER_ALLOW
            userAgentString = "$userAgentString REDZONE-Android/${BuildConfig.VERSION_NAME}"
        }
        webView.addJavascriptInterface(NativeBridge(), "RedzoneNative")
        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val uri = request.url
                if (uri.scheme == "https" && uri.host.equals(APP_HOST, true)) return false
                runCatching { startActivity(Intent(Intent.ACTION_VIEW, uri)) }; return true
            }
            override fun onPageFinished(view: WebView, url: String) {
                offline.visibility = View.GONE
                view.evaluateJavascript("document.documentElement.classList.add('android-app');window.dispatchEvent(new Event('redzone-native-ready'))") {}
            }
            override fun onReceivedError(view: WebView, request: WebResourceRequest, error: android.webkit.WebResourceError) {
                if (request.isForMainFrame) {
                    Log.e("REDZONE-WebView", "Falha ao carregar ${request.url}: ${error.errorCode} ${error.description}")
                    offline.text = "Não foi possível abrir o REDZONE\\n\\n${error.description}\\n\\nToque para tentar novamente"
                    offline.visibility = View.VISIBLE
                }
            }
            override fun onReceivedSslError(view: WebView, handler: android.webkit.SslErrorHandler, error: android.net.http.SslError) {
                Log.e("REDZONE-WebView", "Falha SSL ao carregar ${error.url}: ${error.primaryError}")
                handler.cancel()
                offline.text = "Conexão segura indisponível\\n\\nVerifique a data e a internet do aparelho.\\n\\nToque para tentar novamente"
                offline.visibility = View.VISIBLE
            }
            override fun onReceivedHttpError(view: WebView, request: WebResourceRequest, response: WebResourceResponse) {
                if (request.isForMainFrame && response.statusCode >= 400) {
                    Log.e("REDZONE-WebView", "HTTP ${response.statusCode} ao carregar ${request.url}")
                    offline.text = "Servidor REDZONE respondeu ${response.statusCode}\\n\\nToque para tentar novamente"
                    offline.visibility = View.VISIBLE
                }
            }
        }
        webView.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(view: WebView, callback: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
                pendingFiles?.onReceiveValue(null); pendingFiles = callback
                return runCatching { filePicker.launch(params.createIntent().apply { putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true) }); true }
                    .getOrElse { pendingFiles = null; callback.onReceiveValue(null); false }
            }
            override fun onPermissionRequest(request: PermissionRequest) {
                if (!request.origin.host.equals(APP_HOST, true)) { request.deny(); return }
                val wanted = mutableListOf<String>()
                if (PermissionRequest.RESOURCE_VIDEO_CAPTURE in request.resources) wanted += Manifest.permission.CAMERA
                if (PermissionRequest.RESOURCE_AUDIO_CAPTURE in request.resources) wanted += Manifest.permission.RECORD_AUDIO
                if (wanted.isEmpty()) request.grant(request.resources) else { pendingWebPermission = request; permissions.launch(wanted.toTypedArray()) }
            }
            override fun onGeolocationPermissionsShowPrompt(origin: String, callback: GeolocationPermissions.Callback) {
                callback.invoke(origin, Uri.parse(origin).host.equals(APP_HOST, true), false)
            }
        }
        webView.setDownloadListener { url, userAgent, disposition, mime, _ ->
            val filename = URLUtil.guessFileName(url, disposition, mime)
            val request = DownloadManager.Request(Uri.parse(url)).apply {
                setMimeType(mime); addRequestHeader("User-Agent", userAgent); CookieManager.getInstance().getCookie(url)?.let { addRequestHeader("Cookie", it) }
                setTitle(filename); setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, filename)
            }
            (getSystemService(DOWNLOAD_SERVICE) as DownloadManager).enqueue(request); Toast.makeText(this, "Download iniciado", Toast.LENGTH_SHORT).show()
        }
    }

    private fun loadRequestedUrl(source: Intent) {
        if ((getSystemService(CONNECTIVITY_SERVICE) as ConnectivityManager).activeNetwork == null) { offline.visibility = View.VISIBLE; return }
        val deep = source.data; val url = if (deep?.scheme == "https" && deep.host.equals(APP_HOST, true)) deep.toString() else APP_URL
        webView.loadUrl(url)
    }
    override fun onNewIntent(intent: Intent) { super.onNewIntent(intent); setIntent(intent); loadRequestedUrl(intent) }
    override fun onResume() { super.onResume(); if (::webView.isInitialized) UpdateManager.check(this) }
    override fun onDestroy() { pendingFiles?.onReceiveValue(null); webView.destroy(); super.onDestroy() }
    inner class NativeBridge {
        @JavascriptInterface fun requestInitialPermissions() {
            runOnUiThread {
                val wanted = mutableListOf(Manifest.permission.CAMERA, Manifest.permission.RECORD_AUDIO)
                val missing = wanted.filter { ContextCompat.checkSelfPermission(this@MainActivity, it) != PackageManager.PERMISSION_GRANTED }
                if (missing.isEmpty()) webView.evaluateJavascript("window.redzoneNativePermissionsResult?.({camera:true,microphone:true})", null)
                else initialPermissions.launch(missing.toTypedArray())
            }
        }
        @JavascriptInterface fun requestNotificationPermission() {
            runOnUiThread {
                if (Build.VERSION.SDK_INT < 33 || ContextCompat.checkSelfPermission(this@MainActivity, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) {
                    webView.evaluateJavascript("window.redzoneNativePermissionsResult?.({notifications:true,POST_NOTIFICATIONS:true})", null)
                } else notificationPermission.launch(Manifest.permission.POST_NOTIFICATIONS)
            }
        }
        @JavascriptInterface fun syncAlarms(json: String) { runCatching { AlarmScheduler.sync(this@MainActivity, json) } }
        @JavascriptInterface fun syncDashboard(json: String) { runCatching { WidgetData.sync(this@MainActivity, json) } }
        @JavascriptInterface fun syncReminders(json: String) { runCatching { NativeReminderScheduler.sync(this@MainActivity, json) } }
        @JavascriptInterface fun showNotification(json: String): Boolean = runCatching { NativeNotifications.show(this@MainActivity, json) }.getOrDefault(false)
        @JavascriptInterface fun pinWidget(type: String) {
            runOnUiThread {
                if (Build.VERSION.SDK_INT < 26) { Toast.makeText(this@MainActivity, "Pressione a tela inicial e abra Widgets > REDZONE", Toast.LENGTH_LONG).show(); return@runOnUiThread }
                val provider = when(type) { "actions" -> QuickActionsWidget::class.java; "water" -> WaterWidget::class.java; "checklist" -> ChecklistWidget::class.java; "rank" -> RankWidget::class.java; "routine" -> RoutineWidget::class.java; "training" -> TrainingWidget::class.java; "study" -> StudyWidget::class.java; "agenda" -> AgendaWidget::class.java; "finance" -> FinanceWidget::class.java; else -> MissionWidget::class.java }
                val manager=getSystemService(APPWIDGET_SERVICE) as AppWidgetManager
                val component=ComponentName(this@MainActivity,provider)
                if(!manager.isRequestPinAppWidgetSupported){Toast.makeText(this@MainActivity,"Seu iniciador usa o menu Widgets. Procure por REDZONE.",Toast.LENGTH_LONG).show();return@runOnUiThread}
                val callback=PendingIntent.getActivity(this@MainActivity,type.hashCode(),Intent(this@MainActivity,MainActivity::class.java),PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
                manager.requestPinAppWidget(component,null,callback)
            }
        }
        @JavascriptInterface fun requestExactAlarmPermission() {
            if (Build.VERSION.SDK_INT >= 31 && !(getSystemService(ALARM_SERVICE) as AlarmManager).canScheduleExactAlarms())
                runOnUiThread { runCatching { startActivity(Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:$packageName"))) } }
        }
        @JavascriptInterface fun share(text: String) { runOnUiThread { startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).apply { type="text/plain"; putExtra(Intent.EXTRA_TEXT, text) }, "Compartilhar")) } }
        @JavascriptInterface fun version(): String = BuildConfig.VERSION_NAME
    }
    companion object { const val APP_HOST = "redzone.sytes.net"; const val APP_URL = "https://redzone.sytes.net/?android=1" }
}
