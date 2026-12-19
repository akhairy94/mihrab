package com.mihrab.salah

import android.content.Context
import expo.modules.notifications.notifications.model.Notification
import expo.modules.notifications.notifications.model.NotificationContent
import expo.modules.notifications.notifications.model.NotificationRequest
import expo.modules.notifications.notifications.model.NotificationResponse
import expo.modules.notifications.service.NotificationsService
import expo.modules.notifications.service.interfaces.HandlingDelegate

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
    private val rotationLock = Any()
  }
}
