package net.redsystems.redzone

import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.widget.RemoteViews
import androidx.core.content.ContextCompat
import androidx.core.app.NotificationCompat
import org.json.JSONArray
import org.json.JSONObject

object NativeNotifications {
    private val channels=listOf("routine" to "Rotina", "training" to "Treinos", "study" to "Estudos", "food" to "Alimentação", "finance" to "Finanças", "social" to "Mensagens e Batalha", "system" to "REDZONE")
    fun createChannels(context:Context){
        if(Build.VERSION.SDK_INT<26)return
        val m=context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        channels.forEach{(id,name)->
            val channel=NotificationChannel("redzone_${id}_v2",name,NotificationManager.IMPORTANCE_HIGH).apply{
                description="Avisos personalizados do REDZONE"
                enableLights(true)
                lightColor=Color.rgb(255,59,72)
                enableVibration(true)
                vibrationPattern=longArrayOf(0,120,70,180)
            }
            m.createNotificationChannel(channel)
        }
    }
    fun canPost(context:Context):Boolean = Build.VERSION.SDK_INT < 33 || ContextCompat.checkSelfPermission(context,android.Manifest.permission.POST_NOTIFICATIONS)==android.content.pm.PackageManager.PERMISSION_GRANTED
    fun show(context:Context,raw:String):Boolean{val d=runCatching{JSONObject(raw)}.getOrNull()?:return false;return show(context,d)}
    fun show(context:Context,d:JSONObject):Boolean{
        if(!canPost(context))return false
        createChannels(context)
        val category=d.optString("category","system").takeIf{c->channels.any{it.first==c}}?:"system"
        val tag=d.optString("tag","redzone-${System.currentTimeMillis()}")
        val url=d.optString("url",MainActivity.APP_URL);val content=PendingIntent.getActivity(context,tag.hashCode(),Intent(context,MainActivity::class.java).setData(Uri.parse(if(url.startsWith("http"))url else "https://redzone.sytes.net$url")).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP),PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val accent=runCatching{Color.parseColor(d.optString("accent","#ff3b48"))}.getOrDefault(Color.RED)
        val custom=RemoteViews(context.packageName,R.layout.notification_redzone);custom.setTextViewText(R.id.notification_category,d.optString("label","REDZONE").uppercase());custom.setTextViewText(R.id.notification_title,d.optString("title","REDZONE"));custom.setTextViewText(R.id.notification_body,d.optString("body","Você tem uma nova missão."));custom.setTextViewText(R.id.notification_action,d.optString("action","ABRIR MISSÃO")+"  ›");custom.setInt(R.id.notification_rail,"setBackgroundColor",accent);custom.setTextColor(R.id.notification_category,accent);custom.setTextColor(R.id.notification_action,accent);custom.setOnClickPendingIntent(R.id.notification_action,content)
        val builder=NotificationCompat.Builder(context,"redzone_${category}_v2").setSmallIcon(R.mipmap.ic_launcher).setContentTitle(d.optString("title","REDZONE")).setContentText(d.optString("body")).setSubText("REDZONE").setCustomContentView(custom).setCustomBigContentView(custom).setStyle(NotificationCompat.DecoratedCustomViewStyle()).setContentIntent(content).setAutoCancel(true).setOnlyAlertOnce(false).setPriority(NotificationCompat.PRIORITY_MAX).setVisibility(NotificationCompat.VISIBILITY_PRIVATE).setCategory(NotificationCompat.CATEGORY_MESSAGE).setGroup("redzone_missoes").setColorized(true).setColor(accent)
        if(category=="social"&&url.contains("#dm=")){
            val replyUrl=if(url.contains("reply=1"))url else "$url&reply=1"
            val replyIntent=PendingIntent.getActivity(context,(tag+"-reply").hashCode(),Intent(context,MainActivity::class.java).setData(Uri.parse(if(replyUrl.startsWith("http"))replyUrl else "https://redzone.sytes.net$replyUrl")).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP),PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
            builder.addAction(R.mipmap.ic_launcher,"Responder",replyIntent)
        }
        val n=builder.build()
        val manager=context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        manager.notify(tag,tag.hashCode(),n)
        return true
    }
}

object NativeReminderScheduler {
    private const val PREFS="redzone_reminders";private const val DATA="items"
    fun sync(context:Context,raw:String){val arr=runCatching{JSONArray(raw)}.getOrNull()?:return;cancelAll(context);context.getSharedPreferences(PREFS,Context.MODE_PRIVATE).edit().putString(DATA,raw).apply();schedule(context,arr)}
    fun rescheduleAll(context:Context){val raw=context.getSharedPreferences(PREFS,Context.MODE_PRIVATE).getString(DATA,"[]")?:"[]";runCatching{JSONArray(raw)}.getOrNull()?.let{schedule(context,it)}}
    private fun schedule(context:Context,arr:JSONArray){val m=context.getSystemService(Context.ALARM_SERVICE) as AlarmManager;for(i in 0 until arr.length()){val d=arr.optJSONObject(i)?:continue;val at=d.optLong("at");if(at<=System.currentTimeMillis())continue;val p=pending(context,d);if(Build.VERSION.SDK_INT>=31&&m.canScheduleExactAlarms())m.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,at,p)else m.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,at,p)}}
    private fun pending(context:Context,d:JSONObject)=PendingIntent.getBroadcast(context,d.optString("id").hashCode(),Intent(context,ReminderReceiver::class.java).putExtra("notification",d.toString()),PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    private fun cancelAll(context:Context){val m=context.getSystemService(Context.ALARM_SERVICE) as AlarmManager;val raw=context.getSharedPreferences(PREFS,Context.MODE_PRIVATE).getString(DATA,"[]")?:"[]";val arr=runCatching{JSONArray(raw)}.getOrNull()?:return;for(i in 0 until arr.length())arr.optJSONObject(i)?.let{m.cancel(pending(context,it))}}
}
class ReminderReceiver:BroadcastReceiver(){override fun onReceive(context:Context,intent:Intent){intent.getStringExtra("notification")?.let{NativeNotifications.show(context,it)}}}
