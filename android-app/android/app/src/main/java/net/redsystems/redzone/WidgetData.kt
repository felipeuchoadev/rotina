package net.redsystems.redzone

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.widget.RemoteViews
import org.json.JSONObject

object WidgetData {
    private const val PREFS = "redzone_widget"
    private const val DATA = "dashboard"

    fun sync(context: Context, raw: String) {
        runCatching { JSONObject(raw) }.getOrNull() ?: return
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(DATA, raw).apply()
        updateAll(context)
    }

    fun updateAll(context: Context) {
        val manager = AppWidgetManager.getInstance(context)
        manager.updateAppWidget(ComponentName(context, MissionWidget::class.java), mission(context))
        manager.updateAppWidget(ComponentName(context, QuickActionsWidget::class.java), actions(context))
        manager.updateAppWidget(ComponentName(context, WaterWidget::class.java), water(context))
        manager.updateAppWidget(ComponentName(context, ChecklistWidget::class.java), checklist(context))
        manager.updateAppWidget(ComponentName(context, RankWidget::class.java), rank(context))
    }

    private fun data(context: Context) = runCatching {
        JSONObject(context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(DATA, "{}") ?: "{}")
    }.getOrDefault(JSONObject())
    private fun color(d: JSONObject, key: String, fallback: String) = runCatching { Color.parseColor(d.optString(key, fallback)) }.getOrDefault(Color.parseColor(fallback))
    private fun open(context: Context, tab: String, code: Int) = PendingIntent.getActivity(
        context, code, Intent(context, MainActivity::class.java).setData(Uri.parse("${MainActivity.APP_URL}#tab=$tab")),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
    private fun style(v: RemoteViews, d: JSONObject, root: Int) {
        v.setInt(root, "setBackgroundColor", color(d, "bg", "#111319"))
    }

    private fun mission(context: Context): RemoteViews {
        val d=data(context); val v=RemoteViews(context.packageName,R.layout.widget_mission);style(v,d,R.id.widget_root)
        val name=d.optString("name","Soldado");v.setTextViewText(R.id.widget_title,"MISSÃO DE ${name.uppercase()}")
        v.setTextViewText(R.id.widget_rank,"${d.optString("rank","Recruta")} · ${d.optInt("xp",0)} XP")
        val feitos=d.optInt("routineDone")+d.optInt("trainingDone")+d.optInt("studyDone")
        val total=d.optInt("routineTotal")+d.optInt("trainingTotal")+d.optInt("studyTotal")
        v.setTextViewText(R.id.widget_summary,if(total>0)"$feitos de $total objetivos concluídos hoje" else "Abra o REDZONE e defina sua missão")
        v.setProgressBar(R.id.widget_progress,100,if(total>0)(feitos*100/total).coerceIn(0,100) else 0,false)
        v.setTextColor(R.id.widget_rank,color(d,"accent2","#ff515d"));v.setOnClickPendingIntent(R.id.widget_root,open(context,"inicio",100))
        return v
    }
    private fun actions(context: Context): RemoteViews {
        val d=data(context);val v=RemoteViews(context.packageName,R.layout.widget_actions);style(v,d,R.id.widget_root)
        v.setTextColor(R.id.widget_title,color(d,"accent2","#ff515d"));v.setOnClickPendingIntent(R.id.action_training,open(context,"treinos",201));v.setOnClickPendingIntent(R.id.action_study,open(context,"estudos",202));v.setOnClickPendingIntent(R.id.action_routine,open(context,"rotina",203));v.setOnClickPendingIntent(R.id.action_finance,open(context,"financas",204));return v
    }
    private fun water(context: Context): RemoteViews {
        val d=data(context);val v=RemoteViews(context.packageName,R.layout.widget_water);style(v,d,R.id.widget_root)
        val current=d.optInt("water")
        val goal=d.optInt("waterGoal",2500).coerceAtLeast(1)
        v.setTextViewText(R.id.widget_water_value,"$current / $goal ml");v.setProgressBar(R.id.widget_water_progress,100,(current*100/goal).coerceIn(0,100),false);v.setTextViewText(R.id.widget_xp,"${d.optString("rank","Recruta")} · ${d.optInt("xp",0)} XP");v.setTextColor(R.id.widget_xp,color(d,"accent2","#ff515d"));v.setOnClickPendingIntent(R.id.widget_root,open(context,"alimentacao",300));return v
    }
    private fun checklist(context: Context): RemoteViews {
        val d=data(context);val v=RemoteViews(context.packageName,R.layout.widget_checklist);style(v,d,R.id.widget_root)
        fun line(done:String,total:String,label:String)=if(d.optInt(total)>0)"${d.optInt(done)}/${d.optInt(total)} $label" else "— $label"
        v.setTextViewText(R.id.widget_routine,line("routineDone","routineTotal","Rotina"));v.setTextViewText(R.id.widget_training,line("trainingDone","trainingTotal","Treino"));v.setTextViewText(R.id.widget_study,line("studyDone","studyTotal","Estudos"));v.setTextViewText(R.id.widget_meals,line("mealDone","mealTotal","Refeições"));v.setTextColor(R.id.widget_title,color(d,"accent2","#ff515d"));v.setOnClickPendingIntent(R.id.widget_root,open(context,"inicio",400));return v
    }
    private fun rank(context: Context): RemoteViews {
        val d=data(context);val v=RemoteViews(context.packageName,R.layout.widget_rank);style(v,d,R.id.widget_root)
        v.setTextViewText(R.id.widget_rank_icon,d.optString("rankIcon","▲"));v.setTextViewText(R.id.widget_rank_name,d.optString("rank","Recruta").uppercase());v.setTextViewText(R.id.widget_rank_xp,"${d.optInt("xp",0)} XP");v.setTextColor(R.id.widget_rank_name,color(d,"accent2","#ff515d"));v.setOnClickPendingIntent(R.id.widget_root,open(context,"perfil",500));return v
    }
}
