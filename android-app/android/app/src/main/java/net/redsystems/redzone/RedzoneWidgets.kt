package net.redsystems.redzone

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.app.AlarmManager
import android.app.PendingIntent

open class RedzoneWidgetProvider : AppWidgetProvider() {
    companion object { const val ACTION_REFRESH = "net.redsystems.redzone.WIDGET_REFRESH" }
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) { WidgetData.updateAll(context); scheduleRefresh(context) }
    override fun onEnabled(context: Context) { WidgetData.updateAll(context); scheduleRefresh(context) }
    override fun onReceive(context: Context, intent: Intent) { super.onReceive(context, intent); if(intent.action==ACTION_REFRESH) WidgetData.updateAll(context) }
    private fun scheduleRefresh(context: Context) {
        val alarm=context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        val intent=Intent(context, MissionWidget::class.java).setAction(ACTION_REFRESH)
        val pending=PendingIntent.getBroadcast(context,991,intent,PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        alarm.setInexactRepeating(AlarmManager.RTC,System.currentTimeMillis()+60_000,15*60_000L,pending)
    }
}
class MissionWidget : RedzoneWidgetProvider()
class QuickActionsWidget : RedzoneWidgetProvider()
class WaterWidget : RedzoneWidgetProvider()
class ChecklistWidget : RedzoneWidgetProvider()
class RankWidget : RedzoneWidgetProvider()
class RoutineWidget : RedzoneWidgetProvider()
class TrainingWidget : RedzoneWidgetProvider()
class StudyWidget : RedzoneWidgetProvider()
class AgendaWidget : RedzoneWidgetProvider()
class FinanceWidget : RedzoneWidgetProvider()
