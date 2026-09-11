package net.redsystems.redzone

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context

open class RedzoneWidgetProvider : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) = WidgetData.updateAll(context)
    override fun onEnabled(context: Context) = WidgetData.updateAll(context)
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
