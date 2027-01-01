package app.norwich

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.Gravity
import android.view.View
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.view.WindowInsets
import android.webkit.*
import android.widget.*

const val HOME = "https://mattjgamedev.github.io/norwich-roundup/"

/** Shows the Norwich Round-Up web app. Anything that isn't part of it opens in the phone's own apps. */
class MainActivity : Activity() {
    lateinit var web: WebView
    lateinit var problem: View
    private lateinit var page: LinearLayout
    private lateinit var topBar: View
    private lateinit var bottomBar: View
    private var video: View? = null
    private var closeVideo: WebChromeClient.CustomViewCallback? = null
    private var failed = false

    override fun onCreate(saved: Bundle?) {
        super.onCreate(saved)
        web = WebView(this).apply {
            setBackgroundColor(getColor(R.color.bg))
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true // viewed results and the chosen club
            settings.mediaPlaybackRequiresUserGesture = false // highlights start as soon as Play is tapped
            settings.allowFileAccess = false
            settings.allowContentAccess = false
            webViewClient = Pages()
            webChromeClient = Videos()
        }
        problem = message()
        // Strips behind the status and navigation bars, in the page's own colours.
        topBar = View(this).apply { setBackgroundColor(getColor(R.color.band)) }
        bottomBar = View(this).apply { setBackgroundColor(getColor(R.color.bg)) }
        page = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            addView(topBar, LinearLayout.LayoutParams(MATCH_PARENT, 0))
            addView(FrameLayout(context).apply { addView(web); addView(problem) }, LinearLayout.LayoutParams(MATCH_PARENT, 0, 1f))
            addView(bottomBar, LinearLayout.LayoutParams(MATCH_PARENT, 0))
            setOnApplyWindowInsetsListener { v, insets ->
                val b = bars(insets); v.setPadding(b[0], 0, b[2], 0); height(topBar, b[1]); height(bottomBar, b[3])
                if (Build.VERSION.SDK_INT >= 30) WindowInsets.CONSUMED else insets.consumeSystemWindowInsets()
            }
        }
        if (Build.VERSION.SDK_INT >= 30) window.setDecorFitsSystemWindows(false)
        else @Suppress("DEPRECATION") { page.systemUiVisibility = View.SYSTEM_UI_FLAG_LAYOUT_STABLE or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION }
        @Suppress("DEPRECATION") if (Build.VERSION.SDK_INT < 35) { window.statusBarColor = Color.TRANSPARENT; window.navigationBarColor = Color.TRANSPARENT }
        setContentView(page)
        if (Build.VERSION.SDK_INT >= 33) onBackInvokedDispatcher.registerOnBackInvokedCallback(0) { back() }
        if (saved == null || web.restoreState(saved) == null) web.loadUrl(HOME)
    }

    @Suppress("DEPRECATION")
    private fun bars(i: WindowInsets) = if (Build.VERSION.SDK_INT >= 30) i.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout()).run { listOf(left, top, right, bottom) }
        else listOf(i.systemWindowInsetLeft, i.systemWindowInsetTop, i.systemWindowInsetRight, i.systemWindowInsetBottom)

    private fun height(v: View, px: Int) { if (v.layoutParams.height != px) v.layoutParams = v.layoutParams.apply { height = px } }

    private fun message() = LinearLayout(this).apply {
        orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER; setBackgroundColor(getColor(R.color.bg)); visibility = View.GONE
        val d = resources.displayMetrics.density.toInt().coerceAtLeast(1); setPadding(24 * d, 0, 24 * d, 0)
        addView(TextView(context).apply { text = "Can't connect right now. Check your signal and try again."; textSize = 18f; setTextColor(Color.WHITE); gravity = Gravity.CENTER })
        addView(Button(context).apply { text = "Try again"; isAllCaps = false; setOnClickListener { web.loadUrl(HOME) } }, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT).apply { topMargin = 16 * d })
    }

    private inner class Pages : WebViewClient() {
        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
            val url = request.url
            if (!request.isForMainFrame || url.toString().startsWith(HOME)) return false
            if (url.scheme == "https") openOutside(url)
            return true
        }
        override fun onPageStarted(view: WebView, url: String?, favicon: android.graphics.Bitmap?) { failed = false }
        override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
            if (request.isForMainFrame) noSignal()
        }
        override fun onPageFinished(view: WebView, url: String?) {
            if (failed) return
            problem.visibility = View.GONE
            colour("--band", topBar); colour("--card", bottomBar)
        }
        // Android can close a page to free memory. Start it again rather than letting the app crash.
        override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean { recreate(); return true }
    }

    fun noSignal() { failed = true; problem.visibility = View.VISIBLE }

    private fun colour(name: String, strip: View) = web.evaluateJavascript("getComputedStyle(document.documentElement).getPropertyValue('$name').trim()") { v ->
        runCatching { strip.setBackgroundColor(Color.parseColor(v.trim('"'))) }
    }

    private fun openOutside(url: Uri) {
        try { startActivity(Intent(Intent.ACTION_VIEW, url).addCategory(Intent.CATEGORY_BROWSABLE)) }
        catch (e: ActivityNotFoundException) { Toast.makeText(this, "No app can open this link", Toast.LENGTH_SHORT).show() }
    }

    /** Full-screen highlights. */
    private inner class Videos : WebChromeClient() {
        override fun onShowCustomView(view: View, callback: CustomViewCallback) {
            if (video != null) { callback.onCustomViewHidden(); return }
            video = view; closeVideo = callback
            view.setBackgroundColor(Color.BLACK); addContentView(view, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT)); page.visibility = View.GONE; fullScreen(true)
        }
        override fun onHideCustomView() {
            (video?.parent as? android.view.ViewGroup)?.removeView(video); video = null; closeVideo = null; page.visibility = View.VISIBLE; fullScreen(false)
        }
    }

    private fun fullScreen(on: Boolean) {
        if (on) window.addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) else window.clearFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        if (Build.VERSION.SDK_INT < 30) return
        window.insetsController?.run {
            systemBarsBehavior = android.view.WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            if (on) hide(WindowInsets.Type.systemBars()) else show(WindowInsets.Type.systemBars())
        }
    }

    fun back() { val v = closeVideo; if (v != null) v.onCustomViewHidden() else if (web.canGoBack()) web.goBack() else finish() }
    @Deprecated("Used before Android 13") override fun onBackPressed() = back()

    override fun onSaveInstanceState(out: Bundle) { super.onSaveInstanceState(out); web.saveState(out) }
    override fun onPause() { web.onPause(); super.onPause() } // stops live checks and any video
    override fun onResume() { super.onResume(); web.onResume() }
    override fun onDestroy() { (web.parent as? android.view.ViewGroup)?.removeView(web); web.destroy(); super.onDestroy() }
}
