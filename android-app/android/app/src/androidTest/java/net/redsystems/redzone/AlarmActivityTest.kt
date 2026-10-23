package net.redsystems.redzone

import android.content.Context
import android.content.Intent
import android.view.ViewGroup
import android.widget.Button
import androidx.test.core.app.ActivityScenario
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.core.content.ContextCompat
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class AlarmActivityTest {
    private fun awaitAlarmState(active: Boolean, timeoutMs: Long = 5_000) {
        val deadline = android.os.SystemClock.elapsedRealtime() + timeoutMs
        while (AlarmRuntimeState.active != active && android.os.SystemClock.elapsedRealtime() < deadline) {
            android.os.SystemClock.sleep(50)
        }
        assertEquals("Alarm service state did not become active=$active", active, AlarmRuntimeState.active)
    }

    private fun buttonTexts(tryHard: Boolean, snoozes: Int): List<String> {
        val context=ApplicationProvider.getApplicationContext<Context>()
        val alarm="""{"id":"audit","hora":"10:10","nome":"Teste REDZONE","tryHard":$tryHard,"tema":"ouro"}"""
        val intent=Intent(context,AlarmActivity::class.java).putExtra("alarm",alarm).putExtra("snoozes",snoozes).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        var texts=emptyList<String>()
        ActivityScenario.launch<AlarmActivity>(intent).use { scenario ->
            scenario.moveToState(androidx.lifecycle.Lifecycle.State.RESUMED)
            scenario.onActivity { activity ->
            val root=activity.findViewById<ViewGroup>(android.R.id.content)
            fun collect(group:ViewGroup):List<String> = (0 until group.childCount).flatMap { i -> when(val child=group.getChildAt(i)){is Button->listOf(child.text.toString());is ViewGroup->collect(child);else->emptyList()} }
            texts=collect(root)
            }
        }
        return texts
    }

    @Test fun normalAlarmOffersSnoozeAndStop() {
        val texts=buttonTexts(false,0)
        assertTrue(texts.any { it.startsWith("ADIAR 5 MINUTOS") })
        assertTrue(texts.contains("DESLIGAR ALARME"))
    }

    @Test fun thirdSnoozeAndTryHardCannotSnooze() {
        assertFalse(buttonTexts(false,3).any { it.startsWith("ADIAR") })
        assertFalse(buttonTexts(true,0).any { it.startsWith("ADIAR") })
    }

    @Test fun notificationStopActionAlwaysStopsAlarmService() {
        val context=ApplicationProvider.getApplicationContext<Context>()
        val alarm="""{"id":"stop-audit","hora":"10:10","nome":"Teste de parada","tryHard":false,"tema":"red"}"""
        ContextCompat.startForegroundService(context,Intent(context,AlarmService::class.java).putExtra("alarm",alarm))
        Thread.sleep(1_000)
        assertTrue(AlarmRuntimeState.active)
        context.sendBroadcast(Intent(context,AlarmControlReceiver::class.java).setAction(AlarmService.ACTION_STOP))
        Thread.sleep(500)
        assertFalse(AlarmRuntimeState.active)
    }

    @Test fun screenStopButtonInterruptsCustomAudioPreparation() {
        val context=ApplicationProvider.getApplicationContext<Context>()
        val alarm="""{"id":"screen-stop","hora":"10:10","nome":"Parada imediata","som":"custom","customUrl":"https://redsystems.ddns.net/rotina/nonexistent-audit.mp3","tryHard":false,"tema":"red"}"""
        ContextCompat.startForegroundService(context,Intent(context,AlarmService::class.java).putExtra("alarm",alarm))
        awaitAlarmState(true)
        Thread.sleep(250)
        val intent=Intent(context,AlarmActivity::class.java).putExtra("alarm",alarm).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        ActivityScenario.launch<AlarmActivity>(intent).use { scenario ->
            Thread.sleep(500)
            scenario.onActivity { activity ->
            val root=activity.findViewById<ViewGroup>(android.R.id.content)
            fun find(group:ViewGroup):Button?=(0 until group.childCount).firstNotNullOfOrNull { i -> when(val child=group.getChildAt(i)){is Button->child.takeIf{it.text=="DESLIGAR ALARME"};is ViewGroup->find(child);else->null} }
            assertTrue(find(root)?.performClick()==true)
            }
        }
        awaitAlarmState(false)
    }
}
