package com.mihrab.salah

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.media.MediaPlayer
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat

/**
 * Plays the full bundled adhan outside the notification-sound path so OEMs
 * cannot truncate it, other alerts cannot stop it, and volume keys only
 * change STREAM_ALARM loudness. Stops on natural completion or an explicit
 * stop intent (adhan notification tap).
 */
class AdhanPlayerService : Service(), AudioManager.OnAudioFocusChangeListener {
  private var player: MediaPlayer? = null
  private var focusRequest: AudioFocusRequest? = null
  private var wakeLock: PowerManager.WakeLock? = null
  private var titleText: String = "الأذان"
  private var bodyText: String = "حي على الصلاة"

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    when (intent?.action) {
      ACTION_STOP -> {
        finishPlayback(dismissShade = true)
        return START_NOT_STICKY
      }
      else -> {
        titleText = intent?.getStringExtra(EXTRA_TITLE)?.takeIf { it.isNotBlank() } ?: titleText
        bodyText = intent?.getStringExtra(EXTRA_BODY)?.takeIf { it.isNotBlank() } ?: bodyText
        startForegroundPlayback()
        startOrRestartPlayer()
      }
    }
    return START_STICKY
  }

  override fun onDestroy() {
    releasePlayer()
    abandonFocus()
    releaseWakeLock()
    super.onDestroy()
  }

  override fun onAudioFocusChange(focusChange: Int) {
    // Intentionally ignore transient and permanent focus loss so dhikr / other
    // notifications cannot interrupt an in-progress adhan. Volume keys never
    // arrive here; they adjust STREAM_ALARM through the system UI only.
  }

  private fun startForegroundPlayback() {
    ensurePlaybackChannel()
    val notification = buildNotification()
    if (Build.VERSION.SDK_INT >= 29) {
      ServiceCompat.startForeground(
        this,
        NOTIFICATION_ID,
        notification,
        ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK,
      )
    } else {
      @Suppress("DEPRECATION")
      startForeground(NOTIFICATION_ID, notification)
    }
    acquireWakeLock()
  }

  private fun startOrRestartPlayer() {
    releasePlayer()
    requestFocus()
    val media = MediaPlayer()
    try {
      val attributes = AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_ALARM)
        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
        .setLegacyStreamType(AudioManager.STREAM_ALARM)
        .build()
      media.setAudioAttributes(attributes)
      media.setWakeMode(applicationContext, PowerManager.PARTIAL_WAKE_LOCK)
      val afd = resources.openRawResourceFd(R.raw.mihrab_adhan)
      media.setDataSource(afd.fileDescriptor, afd.startOffset, afd.length)
      afd.close()
      media.isLooping = false
      media.setOnCompletionListener { finishPlayback(dismissShade = true) }
      media.setOnErrorListener { _, _, _ ->
        finishPlayback(dismissShade = true)
        true
      }
      media.prepare()
      media.start()
      player = media
      // Re-post so the shade entry stays tied to the live playback controls.
      notificationManager().notify(NOTIFICATION_ID, buildNotification())
    } catch (_: Exception) {
      media.release()
      finishPlayback(dismissShade = true)
    }
  }

  private fun finishPlayback(dismissShade: Boolean) {
    releasePlayer()
    abandonFocus()
    releaseWakeLock()
    if (dismissShade) {
      notificationManager().cancel(NOTIFICATION_ID)
    }
    stopForeground(STOP_FOREGROUND_REMOVE)
    stopSelf()
  }

  private fun releasePlayer() {
    try {
      player?.run {
        setOnCompletionListener(null)
        setOnErrorListener(null)
        if (isPlaying) stop()
        reset()
        release()
      }
    } catch (_: Exception) {
      // Best-effort teardown while the service is stopping.
    }
    player = null
  }

  private fun requestFocus() {
    val am = audioManager()
    if (Build.VERSION.SDK_INT >= 26) {
      val request = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
        .setAudioAttributes(
          AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_ALARM)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build(),
        )
        .setOnAudioFocusChangeListener(this)
        .setAcceptsDelayedFocusGain(false)
        .setWillPauseWhenDucked(false)
        .build()
      focusRequest = request
      am.requestAudioFocus(request)
    } else {
      @Suppress("DEPRECATION")
      am.requestAudioFocus(this, AudioManager.STREAM_ALARM, AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
    }
  }

  private fun abandonFocus() {
    val am = audioManager()
    if (Build.VERSION.SDK_INT >= 26) {
      focusRequest?.let { am.abandonAudioFocusRequest(it) }
      focusRequest = null
    } else {
      @Suppress("DEPRECATION")
      am.abandonAudioFocus(this)
    }
  }

  private fun acquireWakeLock() {
    if (wakeLock?.isHeld == true) return
    val lock = (getSystemService(Context.POWER_SERVICE) as PowerManager)
      .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "mihrab:adhan")
    lock.setReferenceCounted(false)
    lock.acquire(4 * 60 * 1000L)
    wakeLock = lock
  }

  private fun releaseWakeLock() {
    try {
      wakeLock?.takeIf { it.isHeld }?.release()
    } catch (_: Exception) {
    }
    wakeLock = null
  }

  private fun buildNotification(): Notification {
    val stopIntent = Intent(this, AdhanPlayerService::class.java).setAction(ACTION_STOP)
    val stopPending = PendingIntent.getService(
      this,
      0,
      stopIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
    val openApp = packageManager.getLaunchIntentForPackage(packageName)?.let { launch ->
      PendingIntent.getActivity(
        this,
        1,
        launch,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
      )
    }
    return NotificationCompat.Builder(this, PLAYBACK_CHANNEL)
      .setSmallIcon(R.mipmap.ic_launcher)
      .setContentTitle(titleText)
      .setContentText("$bodyText · اضغط للإيقاف")
      .setStyle(NotificationCompat.BigTextStyle().bigText("$bodyText\nاضغط على هذا الإشعار لإيقاف الأذان."))
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setCategory(NotificationCompat.CATEGORY_ALARM)
      .setPriority(NotificationCompat.PRIORITY_MAX)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setContentIntent(stopPending)
      .setDeleteIntent(stopPending)
      .setSilent(true)
      .addAction(0, "إيقاف الأذان", stopPending)
      .apply { if (openApp != null) setFullScreenIntent(openApp, false) }
      .build()
  }

  private fun ensurePlaybackChannel() {
    if (Build.VERSION.SDK_INT < 26) return
    val manager = notificationManager()
    if (manager.getNotificationChannel(PLAYBACK_CHANNEL) != null) return
    val channel = NotificationChannel(
      PLAYBACK_CHANNEL,
      "تشغيل الأذان",
      NotificationManager.IMPORTANCE_HIGH,
    ).apply {
      description = "إشعار مستمر أثناء تشغيل الأذان — اضغط عليه للإيقاف"
      setSound(null, null)
      enableVibration(false)
      setBypassDnd(true)
      lockscreenVisibility = Notification.VISIBILITY_PUBLIC
    }
    manager.createNotificationChannel(channel)
  }

  private fun audioManager() = getSystemService(Context.AUDIO_SERVICE) as AudioManager
  private fun notificationManager() = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

  companion object {
    const val ACTION_START = "com.mihrab.salah.action.START_ADHAN"
    const val ACTION_STOP = "com.mihrab.salah.action.STOP_ADHAN"
    const val EXTRA_TITLE = "title"
    const val EXTRA_BODY = "body"
    private const val PLAYBACK_CHANNEL = "worship-adhan-playback-v1"
    private const val NOTIFICATION_ID = 74101

    fun start(context: Context, title: String?, body: String?) {
      val intent = Intent(context, AdhanPlayerService::class.java)
        .setAction(ACTION_START)
        .putExtra(EXTRA_TITLE, title)
        .putExtra(EXTRA_BODY, body)
      if (Build.VERSION.SDK_INT >= 26) {
        context.startForegroundService(intent)
      } else {
        context.startService(intent)
      }
    }

    fun stop(context: Context) {
      context.startService(
        Intent(context, AdhanPlayerService::class.java).setAction(ACTION_STOP),
      )
    }
  }
}
