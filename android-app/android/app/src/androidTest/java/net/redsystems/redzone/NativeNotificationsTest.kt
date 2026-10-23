package net.redsystems.redzone

import android.Manifest
import android.content.Context
import android.os.Build
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import android.content.pm.PackageManager
import org.json.JSONObject
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class NativeNotificationsTest {
    @Test fun deliveryRespectsAndroidNotificationPermission() {
        assumeTrue("Runtime notification permission applies on Android 13+", Build.VERSION.SDK_INT >= 33)
        val context = ApplicationProvider.getApplicationContext<Context>()
        val payload = JSONObject().put("title", "REDZONE audit").put("body", "permission check")
        if (context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            assertFalse(NativeNotifications.show(context, payload))
        } else {
            assertTrue(NativeNotifications.show(context, payload))
        }
    }
}
