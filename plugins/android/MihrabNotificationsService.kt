package com.mihrab.salah

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioManager
import android.os.Handler
import android.os.Looper
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.util.Log
import expo.modules.notifications.notifications.model.Notification
import expo.modules.notifications.notifications.model.NotificationContent
import expo.modules.notifications.notifications.model.NotificationRequest
import expo.modules.notifications.notifications.model.NotificationResponse
import expo.modules.notifications.service.NotificationsService
import expo.modules.notifications.service.interfaces.HandlingDelegate
import java.util.Locale

class MihrabNotificationsService : NotificationsService() {
  override fun getHandlingDelegate(context: Context): HandlingDelegate {
    val expo = super.getHandlingDelegate(context)
    return object : HandlingDelegate by expo {
      override fun handleNotification(notification: Notification) {
        val rotated = rotateDhikr(context, notification)
        if (isAdhan(rotated)) {
          // Dedicated player owns audio + the shade entry so OEM notification
          // sound limits and other alerts cannot cut the adhan short.
          val content = rotated.notificationRequest.content
          AdhanPlayerService.start(context, content.title, content.text)
          return
        }
        expo.handleNotification(rotated)
        maybeSpeakDhikr(context, rotated)
      }

      override fun handleNotificationResponse(notificationResponse: NotificationResponse) {
        if (isAdhan(notificationResponse.notification)) {
          AdhanPlayerService.stop(context)
        }
        expo.handleNotificationResponse(notificationResponse)
      }
    }
  }

  private fun isAdhan(notification: Notification): Boolean {
    val data = notification.notificationRequest.content.body ?: return false
    return data.optString("kind") == "adhan"
  }

  private fun maybeSpeakDhikr(context: Context, notification: Notification) {
    val content = notification.notificationRequest.content
    val data = content.body ?: return
    if (data.optString("kind") != "dhikr-reminder") return
    val shouldSpeak = data.optBoolean("speak", false) || data.optString("speak") == "true"
    if (!shouldSpeak) return
    val text = content.text?.trim().orEmpty()
    if (text.isEmpty()) return

    val audio = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager ?: return
    // Respect silent / vibrate ringer mode.
    if (audio.ringerMode != AudioManager.RINGER_MODE_NORMAL) {
      Log.d(TAG, "Skipped speaking dhikr because ringerMode=${audio.ringerMode}")
      return
    }

    // Speak the dhikr phrase (after the occasion header line when present).
    val spoken = text.substringAfter("\n", text).trim().ifEmpty { text }
    val useNotificationStream = audio.getStreamVolume(AudioManager.STREAM_NOTIFICATION) > 0
    DhikrSpeaker.speak(context.applicationContext, spoken, useNotificationStream)
  }

  private fun rotateDhikr(context: Context, notification: Notification): Notification {
    val request = notification.notificationRequest
    val content = request.content
    val data = content.body ?: return notification
    if (data.optString("kind") != "dhikr-reminder") return notification
    val mode = data.optString("rotation")
    if (mode != "scheduled" && mode != "test") return notification
    val entries = data.optJSONArray("phrases") ?: return notification
    val phrases = (0 until entries.length()).mapNotNull { entries.optString(it).takeIf(String::isNotBlank) }.distinct()
    if (phrases.size < 2) return notification

    // The device chooses the text at delivery time. A single recurring alarm
    // can then rotate indefinitely, including when React Native is not running.
    val preferences = context.getSharedPreferences("mihrab-dhikr", Context.MODE_PRIVATE)
    val phrase = synchronized(rotationLock) {
      val index = Math.floorMod(preferences.getInt(mode, 0), phrases.size)
      preferences.edit().putInt(mode, (index + 1) % phrases.size).apply()
      phrases[index]
    }
    val rotated = NotificationContent.Builder()
      .setTitle(content.title)
      .setText(phrase)
      .setBody(data)
      .setPriority(content.priority)
      .setAutoDismiss(content.isAutoDismiss)
      .build()
    return Notification(NotificationRequest(request.identifier, rotated, request.trigger), notification.originDate)
  }

  companion object {
    private const val TAG = "MihrabTTS"
    private val rotationLock = Any()
  }
}

private object DhikrSpeaker {
  private const val TAG = "MihrabTTS"
  private val handler = Handler(Looper.getMainLooper())
  private var tts: TextToSpeech? = null
  private var cleanup: Runnable? = null

  private val arabicLocales = listOf(
    Locale.forLanguageTag("ar"),
    Locale.forLanguageTag("ar-SA"),
    Locale.forLanguageTag("ar-EG"),
  )

  fun speak(appContext: Context, text: String, useNotificationStream: Boolean) {
    handler.post {
      cleanup?.let(handler::removeCallbacks)
      shutdownNow()

      var engine: TextToSpeech? = null
      engine = TextToSpeech(appContext) { status ->
        if (status != TextToSpeech.SUCCESS) {
          Log.w(TAG, "TextToSpeech init failed with status=$status")
          shutdownNow()
          return@TextToSpeech
        }
        val active = engine ?: return@TextToSpeech
        val attrs = AudioAttributes.Builder()
          .setUsage(
            if (useNotificationStream) AudioAttributes.USAGE_NOTIFICATION
            else AudioAttributes.USAGE_MEDIA,
          )
          .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
          .build()
        active.setAudioAttributes(attrs)
        active.setSpeechRate(0.92f)

        var selected = false
        for (locale in arabicLocales) {
          val result = active.setLanguage(locale)
          if (result != TextToSpeech.LANG_MISSING_DATA && result != TextToSpeech.LANG_NOT_SUPPORTED) {
            selected = true
            Log.d(TAG, "Selected TTS locale=$locale")
            break
          }
        }
        if (!selected) {
          val fallbackVoice = active.voices?.firstOrNull { it.locale?.language == "ar" }
          if (fallbackVoice != null) {
            active.voice = fallbackVoice
            selected = true
            Log.d(TAG, "Selected fallback Arabic voice=${fallbackVoice.name}")
          }
        }
        if (!selected) {
          Log.w(TAG, "No Arabic TTS voice available on device")
          shutdownNow()
          return@TextToSpeech
        }

        active.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
          override fun onStart(utteranceId: String?) {
            Log.d(TAG, "Speaking dhikr started")
          }

          override fun onDone(utteranceId: String?) {
            Log.d(TAG, "Speaking dhikr finished")
            handler.post { shutdownNow() }
          }

          @Deprecated("Deprecated in Java")
          override fun onError(utteranceId: String?) {
            Log.w(TAG, "Speaking dhikr failed")
            handler.post { shutdownNow() }
          }
        })

        val result = active.speak(text, TextToSpeech.QUEUE_FLUSH, null, "mihrab-dhikr-utterance")
        Log.d(TAG, "TTS speak result=$result useNotificationStream=$useNotificationStream")
      }
      tts = engine

      val stopper = Runnable { shutdownNow() }
      cleanup = stopper
      handler.postDelayed(stopper, 25_000L)
    }
  }

  private fun shutdownNow() {
    try {
      tts?.stop()
      tts?.shutdown()
    } catch (_: Exception) {
    }
    tts = null
  }
}
