package net.redsystems.redzone

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.view.View
import android.widget.RemoteViews
import org.json.JSONArray
import org.json.JSONObject
import java.text.NumberFormat
import java.util.Locale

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
        manager.updateAppWidget(ComponentName(context, RoutineWidget::class.java), list(context, "⏱", "ROTINA", "routineItems", "rotina", 610))
        manager.updateAppWidget(ComponentName(context, TrainingWidget::class.java), list(context, "🏋", "TREINOS", "trainingItems", "treinos", 620))
        manager.updateAppWidget(ComponentName(context, StudyWidget::class.java), list(context, "▣", "ESTUDOS", "studyItems", "estudos", 630))
        manager.updateAppWidget(ComponentName(context, AgendaWidget::class.java), list(context, "▦", "AGENDA", "agendaItems", "inicio", 640))
        manager.updateAppWidget(ComponentName(context, FinanceWidget::class.java), finance(context))
    }

    private fun data(context: Context) = runCatching {
        JSONObject(context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(DATA, "{}") ?: "{}")
    }.getOrDefault(JSONObject())
    private fun color(d: JSONObject, key: String, fallback: String) = runCatching { Color.parseColor(d.optString(key, fallback)) }.getOrDefault(Color.parseColor(fallback))
    private fun open(context: Context, tab: String, code: Int) = PendingIntent.getActivity(
        context, code, Intent(context, MainActivity::class.java).setData(Uri.parse("${MainActivity.APP_URL}#tab=$tab")),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
    private fun style(v: RemoteViews, root: Int) = v.setInt(root, "setBackgroundResource", R.drawable.widget_panel)

    private fun mission(context: Context): RemoteViews {
        val d=data(context); val v=RemoteViews(context.packageName,R.layout.widget_mission);style(v,R.id.widget_root)
        val name=d.optString("name","Soldado");v.setTextViewText(R.id.widget_title,"MISSÃO DE ${name.uppercase()}")
        v.setTextViewText(R.id.widget_rank,"${d.optString("rank","Recruta")} · ${d.optInt("xp",0)} XP")
        val feitos=d.optInt("routineDone")+d.optInt("trainingDone")+d.optInt("studyDone")+d.optInt("mealDone")
        val total=d.optInt("routineTotal")+d.optInt("trainingTotal")+d.optInt("studyTotal")+d.optInt("mealTotal")
        v.setTextViewText(R.id.widget_summary,if(total>0)"$feitos de $total objetivos concluídos hoje" else "Abra o REDZONE e defina sua missão")
        v.setProgressBar(R.id.widget_progress,100,if(total>0)(feitos*100/total).coerceIn(0,100) else 0,false)
        v.setTextColor(R.id.widget_rank,color(d,"accent2","#ff515d"));v.setOnClickPendingIntent(R.id.widget_root,open(context,"inicio",100));return v
    }
    private fun actions(context: Context): RemoteViews {
        val d=data(context);val v=RemoteViews(context.packageName,R.layout.widget_actions);style(v,R.id.widget_root)
        v.setTextColor(R.id.widget_title,color(d,"accent2","#ff515d"));v.setOnClickPendingIntent(R.id.action_training,open(context,"treinos",201));v.setOnClickPendingIntent(R.id.action_study,open(context,"estudos",202));v.setOnClickPendingIntent(R.id.action_routine,open(context,"rotina",203));v.setOnClickPendingIntent(R.id.action_finance,open(context,"financas",204));return v
    }
    private fun water(context: Context): RemoteViews {
        val d=data(context);val v=RemoteViews(context.packageName,R.layout.widget_water);style(v,R.id.widget_root);val current=d.optInt("water");val goal=d.optInt("waterGoal",2500).coerceAtLeast(1)
        v.setTextViewText(R.id.widget_water_value,"$current / $goal ml");v.setProgressBar(R.id.widget_water_progress,100,(current*100/goal).coerceIn(0,100),false);v.setTextViewText(R.id.widget_xp,"${d.optString("rank","Recruta")} · ${d.optInt("xp",0)} XP");v.setTextColor(R.id.widget_xp,color(d,"accent2","#ff515d"));v.setOnClickPendingIntent(R.id.widget_root,open(context,"alimentacao",300));return v
    }
    private fun checklist(context: Context): RemoteViews {
        val d=data(context);val v=RemoteViews(context.packageName,R.layout.widget_checklist);style(v,R.id.widget_root)
        fun line(done:String,total:String,label:String)=if(d.optInt(total)>0)"${d.optInt(done)}/${d.optInt(total)}  $label" else "—  $label"
        v.setTextViewText(R.id.widget_routine,line("routineDone","routineTotal","Rotina"));v.setTextViewText(R.id.widget_training,line("trainingDone","trainingTotal","Treino"));v.setTextViewText(R.id.widget_study,line("studyDone","studyTotal","Estudos"));v.setTextViewText(R.id.widget_meals,line("mealDone","mealTotal","Refeições"));v.setTextColor(R.id.widget_title,color(d,"accent2","#ff515d"));v.setOnClickPendingIntent(R.id.widget_root,open(context,"inicio",400));return v
    }
    private fun rank(context: Context): RemoteViews {
        val d=data(context);val v=RemoteViews(context.packageName,R.layout.widget_rank);style(v,R.id.widget_root);val bizonho=d.optString("rank").equals("Bizonho",true)
        v.setViewVisibility(R.id.widget_rank_image,if(bizonho)View.VISIBLE else View.GONE);v.setViewVisibility(R.id.widget_rank_icon,if(bizonho)View.GONE else View.VISIBLE);v.setTextViewText(R.id.widget_rank_icon,d.optString("rankIcon","▲"));v.setTextViewText(R.id.widget_rank_name,d.optString("rank","Recruta").uppercase());v.setTextViewText(R.id.widget_rank_xp,"${d.optInt("xp",0)} XP");v.setTextColor(R.id.widget_rank_name,color(d,"accent2","#ff515d"));v.setOnClickPendingIntent(R.id.widget_root,open(context,"perfil",500));return v
    }
    private fun strings(d: JSONObject, key: String): List<String> { val a=d.optJSONArray(key)?:JSONArray();return (0 until a.length()).mapNotNull { a.optString(it).takeIf(String::isNotBlank) } }
    private fun list(context: Context, icon:String, title:String, key:String, tab:String, code:Int): RemoteViews {
        val d=data(context);val v=RemoteViews(context.packageName,R.layout.widget_list);style(v,R.id.widget_root);val items=strings(d,key);v.setTextViewText(R.id.widget_list_icon,icon);v.setTextViewText(R.id.widget_list_title,title);v.setTextViewText(R.id.widget_list_subtitle,if(items.isEmpty())"Nada planejado" else "${items.size} item(ns) de hoje")
        val ids=intArrayOf(R.id.widget_line1,R.id.widget_line2,R.id.widget_line3,R.id.widget_line4,R.id.widget_line5);ids.forEachIndexed { i,id -> v.setViewVisibility(id,if(i<items.size)View.VISIBLE else View.GONE);if(i<items.size)v.setTextViewText(id,items[i]) }
        v.setTextColor(R.id.widget_list_icon,color(d,"accent2","#ff515d"));v.setOnClickPendingIntent(R.id.widget_root,open(context,tab,code));return v
    }
    private fun finance(context: Context): RemoteViews {
        val d=data(context);val v=RemoteViews(context.packageName,R.layout.widget_finance);style(v,R.id.widget_root);val income=d.optDouble("financeIncome",0.0);val spent=d.optDouble("financeSpent",0.0);val balance=d.optDouble("financeBalance",income-spent);val money=NumberFormat.getCurrencyInstance(Locale("pt","BR"))
        v.setTextViewText(R.id.widget_finance_balance,money.format(balance));v.setTextViewText(R.id.widget_finance_income,"Renda\n${money.format(income)}");v.setTextViewText(R.id.widget_finance_spent,"Despesas\n${money.format(spent)}");v.setTextViewText(R.id.widget_finance_pending,"${d.optInt("financePending")} pendência(s)");v.setProgressBar(R.id.widget_finance_progress,100,if(income>0)(spent*100/income).toInt().coerceIn(0,100) else 0,false);v.setTextColor(R.id.widget_finance_balance,if(balance>=0)Color.rgb(105,224,153) else color(d,"accent2","#ff515d"));v.setOnClickPendingIntent(R.id.widget_root,open(context,"financas",700));return v
    }
}
