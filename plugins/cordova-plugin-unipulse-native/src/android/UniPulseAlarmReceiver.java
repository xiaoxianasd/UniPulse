package org.ynu.unipulse.nativeplugin;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.VibrationEffect;
import android.os.Vibrator;

import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;

/**
 * Scheduled alarm BroadcastReceiver for UniPulse offline DDL and exam reminders.
 */
public class UniPulseAlarmReceiver extends BroadcastReceiver {

    private static final String CHANNEL_URGENT = "unipulse_urgent";
    private static final String CHANNEL_SOCIAL = "unipulse_social";

    @Override
    public void onReceive(Context ctx, Intent intent) {
        if (ctx == null || intent == null) {
            return;
        }
        String title = intent.getStringExtra("title");
        String body = intent.getStringExtra("body");
        String channelType = intent.getStringExtra("channelType");
        int notifId = intent.getIntExtra("notifId", (int) (System.currentTimeMillis() % 100000));

        if (title == null || title.trim().isEmpty()) {
            title = "课伴 UniPulse 提醒";
        }
        if (body == null) {
            body = "";
        }

        if (Build.VERSION.SDK_INT >= 33) {
            if (ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS)
                    != PackageManager.PERMISSION_GRANTED) {
                return;
            }
        }

        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) {
            return;
        }

        boolean isUrgent = !"social".equalsIgnoreCase(channelType);
        String channelId = isUrgent ? CHANNEL_URGENT : CHANNEL_SOCIAL;

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel urgentCh = new NotificationChannel(
                CHANNEL_URGENT,
                "DDL与考试紧急提醒",
                NotificationManager.IMPORTANCE_HIGH
            );
            urgentCh.setDescription("同课 DDL 催办与临近考试原生提醒");
            nm.createNotificationChannel(urgentCh);

            NotificationChannel socialCh = new NotificationChannel(
                CHANNEL_SOCIAL,
                "学习组与频道动态",
                NotificationManager.IMPORTANCE_DEFAULT
            );
            socialCh.setDescription("共享学习区大纲与生活频道回复通知");
            nm.createNotificationChannel(socialCh);
        }

        Intent launchIntent = ctx.getPackageManager().getLaunchIntentForPackage(ctx.getPackageName());
        PendingIntent pendingIntent = null;
        if (launchIntent != null) {
            launchIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            int flags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                flags |= PendingIntent.FLAG_IMMUTABLE;
            }
            pendingIntent = PendingIntent.getActivity(ctx, notifId, launchIntent, flags);
        }

        int smallIcon = ctx.getApplicationInfo().icon;
        if (smallIcon == 0) {
            smallIcon = android.R.drawable.ic_dialog_info;
        }

        NotificationCompat.Builder builder = new NotificationCompat.Builder(ctx, channelId)
            .setSmallIcon(smallIcon)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(isUrgent ? NotificationCompat.PRIORITY_HIGH : NotificationCompat.PRIORITY_DEFAULT)
            .setAutoCancel(true);

        if (pendingIntent != null) {
            builder.setContentIntent(pendingIntent);
        }

        nm.notify(notifId, builder.build());

        try {
            Vibrator vibrator = (Vibrator) ctx.getSystemService(Context.VIBRATOR_SERVICE);
            if (vibrator != null && vibrator.hasVibrator()) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    vibrator.vibrate(VibrationEffect.createOneShot(isUrgent ? 140 : 70, VibrationEffect.DEFAULT_AMPLITUDE));
                } else {
                    vibrator.vibrate(isUrgent ? 140 : 70);
                }
            }
        } catch (Exception ignored) {
        }
    }
}
