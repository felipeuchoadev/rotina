package net.redsystems.redzone

import android.content.Intent
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import org.json.JSONObject

class RedzoneFirebaseMessagingService : FirebaseMessagingService() {
    override fun onNewToken(token: String) {
        getSharedPreferences("redzone", MODE_PRIVATE).edit().putString("fcm_token", token).apply()
        sendBroadcast(Intent("net.redsystems.redzone.FCM_TOKEN").putExtra("token", token))
    }

    override fun onMessageReceived(message: RemoteMessage) {
        val n = message.notification
        val d = JSONObject().apply {
            put("title", n?.title ?: message.data["title"] ?: "REDZONE")
            put("body", n?.body ?: message.data["body"] ?: "Nova atualização no REDZONE")
            put("category", message.data["category"] ?: "system")
            put("url", message.data["url"] ?: "/rotina/")
            put("tag", message.data["tag"] ?: "fcm-${System.currentTimeMillis()}")
        }
        NativeNotifications.show(this, d.toString())
    }
}
