package app.norwich

import android.net.Uri
import android.view.View
import android.webkit.WebResourceRequest
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [28, 34])
class AppTest {
    private fun ask(url: String, main: Boolean = true) = object : WebResourceRequest {
        override fun getUrl() = Uri.parse(url); override fun isForMainFrame() = main; override fun isRedirect() = false
        override fun hasGesture() = true; override fun getMethod() = "GET"; override fun getRequestHeaders() = mapOf<String, String>()
    }

    @Test fun opensTheWebAppAndSendsOtherLinksOutside() {
        val a = Robolectric.buildActivity(MainActivity::class.java).setup().get(); val s = shadowOf(a.web); val client = s.webViewClient
        assertEquals(HOME, s.lastLoadedUrl); assertTrue(a.web.settings.domStorageEnabled)
        assertFalse(client.shouldOverrideUrlLoading(a.web, ask(HOME + "#table")))
        assertFalse(client.shouldOverrideUrlLoading(a.web, ask("https://www.youtube-nocookie.com/embed/x", false)))
        assertNull(shadowOf(a).nextStartedActivity)
        assertTrue(client.shouldOverrideUrlLoading(a.web, ask("https://www.bbc.co.uk/sport/1"))); assertEquals("https://www.bbc.co.uk/sport/1", shadowOf(a).nextStartedActivity.dataString)
        assertTrue(client.shouldOverrideUrlLoading(a.web, ask("intent://x"))); assertNull(shadowOf(a).nextStartedActivity)
    }

    @Test fun showsAMessageWithoutSignalAndRecovers() {
        val a = Robolectric.buildActivity(MainActivity::class.java).setup().get(); val c = shadowOf(a.web).webViewClient
        c.onPageStarted(a.web, HOME, null); a.noSignal(); c.onPageFinished(a.web, HOME); assertEquals(View.VISIBLE, a.problem.visibility)
        c.onPageStarted(a.web, HOME, null); c.onPageFinished(a.web, HOME); assertEquals(View.GONE, a.problem.visibility)
    }

    @Test fun backClosesWhenThereIsNowhereToGo() {
        val a = Robolectric.buildActivity(MainActivity::class.java).setup().get(); a.back(); assertTrue(a.isFinishing)
    }
}
