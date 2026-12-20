const { copyFileSync, mkdirSync } = require("node:fs");
const { join } = require("node:path");
const { AndroidConfig, withAndroidManifest, withDangerousMod } = require("expo/config-plugins");

const KOTLIN_FILES = ["AdhanPlayerService.kt", "MihrabNotificationsService.kt"];

function withMihrabKotlinServices(config) {
  return withDangerousMod(config, [
    "android",
    async (modConfig) => {
      const targetDir = join(
        modConfig.modRequest.platformProjectRoot,
        "app",
        "src",
        "main",
        "java",
        "com",
        "mihrab",
        "salah",
      );
      mkdirSync(targetDir, { recursive: true });
      const sourceDir = join(modConfig.modRequest.projectRoot, "plugins", "android");
      for (const file of KOTLIN_FILES) {
        copyFileSync(join(sourceDir, file), join(targetDir, file));
      }
      return modConfig;
    },
  ]);
}

function withMihrabManifest(config) {
  return withAndroidManifest(config, (modConfig) => {
    const manifest = modConfig.modResults;
    manifest.manifest.$["xmlns:tools"] =
      manifest.manifest.$["xmlns:tools"] ?? "http://schemas.android.com/tools";

    manifest.manifest.queries = manifest.manifest.queries ?? [{}];
    const queryBlock = manifest.manifest.queries[0];
    queryBlock.intent = queryBlock.intent ?? [];
    const hasTtsQuery = queryBlock.intent.some(
      (item) =>
        item.action?.some((a) => a.$?.["android:name"] === "android.intent.action.TTS_SERVICE"),
    );
    if (!hasTtsQuery) {
      queryBlock.intent.push({
        action: [{ $: { "android:name": "android.intent.action.TTS_SERVICE" } }],
      });
    }

    const application = AndroidConfig.Manifest.getMainApplicationOrThrow(manifest);
    application.receiver = application.receiver ?? [];
    application.service = application.service ?? [];

    const hasRemove = application.receiver.some(
      (r) => r.$?.["android:name"] === "expo.modules.notifications.service.NotificationsService",
    );
    if (!hasRemove) {
      application.receiver.push({
        $: {
          "android:name": "expo.modules.notifications.service.NotificationsService",
          "tools:node": "remove",
        },
      });
    }

    const hasMihrabReceiver = application.receiver.some(
      (r) => r.$?.["android:name"] === ".MihrabNotificationsService",
    );
    if (!hasMihrabReceiver) {
      application.receiver.push({
        $: {
          "android:name": ".MihrabNotificationsService",
          "android:exported": "false",
        },
        "intent-filter": [
          {
            $: { "android:priority": "-1" },
            action: [
              { $: { "android:name": "expo.modules.notifications.NOTIFICATION_EVENT" } },
              { $: { "android:name": "android.intent.action.BOOT_COMPLETED" } },
              { $: { "android:name": "android.intent.action.REBOOT" } },
              { $: { "android:name": "android.intent.action.QUICKBOOT_POWERON" } },
              { $: { "android:name": "com.htc.intent.action.QUICKBOOT_POWERON" } },
              { $: { "android:name": "android.intent.action.MY_PACKAGE_REPLACED" } },
            ],
          },
        ],
      });
    }

    const hasAdhanService = application.service.some(
      (s) => s.$?.["android:name"] === ".AdhanPlayerService",
    );
    if (!hasAdhanService) {
      application.service.push({
        $: {
          "android:name": ".AdhanPlayerService",
          "android:exported": "false",
          "android:foregroundServiceType": "mediaPlayback",
          "android:stopWithTask": "false",
        },
      });
    }

    return modConfig;
  });
}

module.exports = function withMihrabAndroid(config) {
  return withMihrabManifest(withMihrabKotlinServices(config));
};
