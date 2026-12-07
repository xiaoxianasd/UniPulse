package org.ynu.unipulse.nativeplugin;

import android.Manifest;
import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Build;
import android.os.StatFs;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.util.Base64;

import androidx.core.app.ActivityCompat;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;
import androidx.exifinterface.media.ExifInterface;

import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.Text;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.chinese.ChineseTextRecognizerOptions;

import org.apache.cordova.CallbackContext;
import org.apache.cordova.CordovaPlugin;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * 课伴 UniPulse 自定义原生插件：
 * 1. recognizeText: 基于 Google ML Kit 的端侧离线中文 OCR 文字提取
 * 2. processImage: 等比压缩 + 课程归档/胶片生活双模式原生水印合成
 * 3. sendNotification: 双渠道原生系统状态栏通知与震动反馈
 * 4. getDeviceDiagnostics: 存储与运行环境诊断
 */
public class UniPulseNative extends CordovaPlugin {

    private static final String CHANNEL_URGENT = "unipulse_urgent";
    private static final String CHANNEL_SOCIAL = "unipulse_social";
    private static final int MAX_DIMENSION = 1280;
    private static final int REQ_POST_NOTIF = 9101;

    private TextRecognizer textRecognizer;

    private synchronized TextRecognizer getRecognizer() {
        if (textRecognizer == null) {
            textRecognizer = TextRecognition.getClient(new ChineseTextRecognizerOptions.Builder().build());
        }
        return textRecognizer;
    }

    @Override
    public boolean execute(String action, JSONArray args, CallbackContext callbackContext) throws JSONException {
        switch (action) {
            case "recognizeText": {
                final String imageInput = args.optString(0, "");
                cordova.getThreadPool().execute(() -> handleRecognizeText(imageInput, callbackContext));
                return true;
            }
            case "processImage": {
                final String imageInput = args.optString(0, "");
                final String mode = args.optString(1, "course");
                final String label = args.optString(2, "UniPulse");
                cordova.getThreadPool().execute(() -> handleProcessImage(imageInput, mode, label, callbackContext));
                return true;
            }
            case "sendNotification": {
                final String title = args.optString(0, "课伴 UniPulse");
                final String body = args.optString(1, "");
                final String channelType = args.optString(2, "urgent");
                cordova.getThreadPool().execute(() -> handleSendNotification(title, body, channelType, callbackContext));
                return true;
            }
            case "scheduleNotification": {
                final String reminderId = args.optString(0, "");
                final String title = args.optString(1, "课伴 UniPulse 提醒");
                final String body = args.optString(2, "");
                final long triggerAtMs = args.optLong(3, 0L);
                final String channelType = args.optString(4, "urgent");
                cordova.getThreadPool().execute(() -> handleScheduleNotification(reminderId, title, body, triggerAtMs, channelType, callbackContext));
                return true;
            }
            case "cancelNotification": {
                final String reminderId = args.optString(0, "");
                cordova.getThreadPool().execute(() -> handleCancelNotification(reminderId, callbackContext));
                return true;
            }
            case "clearMediaCache": {
                cordova.getThreadPool().execute(() -> handleClearMediaCache(callbackContext));
                return true;
            }
            case "getDeviceDiagnostics": {
                cordova.getThreadPool().execute(() -> handleDiagnostics(callbackContext));
                return true;
            }
            default:
                return false;
        }
    }

    private void handleRecognizeText(String imageInput, CallbackContext callbackContext) {
        long start = System.currentTimeMillis();
        try {
            if (imageInput == null || imageInput.trim().isEmpty()) {
                callbackContext.error("imageInput is empty");
                return;
            }
            Bitmap bitmap = decodeBitmapFromInput(imageInput);
            if (bitmap == null) {
                callbackContext.error("Failed to decode bitmap for OCR");
                return;
            }

            InputImage image = InputImage.fromBitmap(bitmap, 0);
            getRecognizer().process(image)
                .addOnSuccessListener(result -> {
                    try {
                        long elapsed = System.currentTimeMillis() - start;
                        JSONArray blocksArr = new JSONArray();
                        StringBuilder fullText = new StringBuilder();
                        for (Text.TextBlock block : result.getTextBlocks()) {
                            String blockText = block.getText().trim();
                            if (!blockText.isEmpty()) {
                                if (fullText.length() > 0) fullText.append("\n");
                                fullText.append(blockText);
                                blocksArr.put(blockText);
                            }
                        }
                        JSONObject res = new JSONObject();
                        res.put("text", fullText.toString());
                        res.put("blocks", blocksArr);
                        res.put("blockCount", blocksArr.length());
                        res.put("engine", "mlkit-chinese-offline");
                        res.put("elapsedMs", elapsed);
                        callbackContext.success(res);
                    } catch (JSONException e) {
                        callbackContext.error("JSON error: " + e.getMessage());
                    } finally {
                        if (!bitmap.isRecycled()) bitmap.recycle();
                    }
                })
                .addOnFailureListener(e -> {
                    if (!bitmap.isRecycled()) bitmap.recycle();
                    callbackContext.error("ML Kit OCR failed: " + e.getMessage());
                });
        } catch (Exception e) {
            callbackContext.error("OCR exception: " + e.getMessage());
        }
    }

    private void handleProcessImage(String imageInput, String mode, String label, CallbackContext callbackContext) {
        try {
            if (imageInput == null || imageInput.trim().isEmpty()) {
                callbackContext.error("imageInput is empty");
                return;
            }
            Bitmap source = decodeBitmapFromInput(imageInput);
            if (source == null) {
                callbackContext.error("Unable to decode image");
                return;
            }

            Bitmap scaled = scaleDownBitmap(source, MAX_DIMENSION);
            if (scaled != source && !source.isRecycled()) {
                source.recycle();
            }

            Bitmap mutable = scaled.copy(Bitmap.Config.ARGB_8888, true);
            if (!scaled.isRecycled()) {
                scaled.recycle();
            }

            drawWatermark(mutable, mode, label);

            Context ctx = cordova.getContext();
            File mediaDir = new File(ctx.getFilesDir(), "unipulse_media");
            if (!mediaDir.exists()) {
                mediaDir.mkdirs();
            }

            String fileName = mode + "_" + System.currentTimeMillis() + ".jpg";
            File outFile = new File(mediaDir, fileName);

            ByteArrayOutputStream baos = new ByteArrayOutputStream();
            mutable.compress(Bitmap.CompressFormat.JPEG, 86, baos);
            byte[] jpegBytes = baos.toByteArray();

            try (FileOutputStream fos = new FileOutputStream(outFile)) {
                fos.write(jpegBytes);
            }

            String dataUrl = "data:image/jpeg;base64," + Base64.encodeToString(jpegBytes, Base64.NO_WRAP);
            int width = mutable.getWidth();
            int height = mutable.getHeight();
            mutable.recycle();

            JSONObject res = new JSONObject();
            res.put("filePath", outFile.getAbsolutePath());
            res.put("dataUrl", dataUrl);
            res.put("width", width);
            res.put("height", height);
            res.put("sizeKB", Math.max(1, jpegBytes.length / 1024));
            res.put("mode", mode);
            callbackContext.success(res);
        } catch (Exception e) {
            callbackContext.error("processImage failed: " + e.getMessage());
        }
    }

    private void drawWatermark(Bitmap bmp, String mode, String label) {
        if (mode == null || "raw".equalsIgnoreCase(mode)) {
            return;
        }
        Canvas canvas = new Canvas(bmp);
        int w = bmp.getWidth();
        int h = bmp.getHeight();
        float unit = Math.max(14f, Math.min(w, h) * 0.026f);

        String dateStr = new SimpleDateFormat("yyyy.MM.dd HH:mm", Locale.getDefault()).format(new Date());
        String cleanLabel = (label == null || label.trim().isEmpty()) ? "UniPulse" : label.trim();

        Paint textPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        textPaint.setTypeface(Typeface.create(Typeface.MONOSPACE, Typeface.BOLD));
        textPaint.setTextSize(unit);

        if ("life".equalsIgnoreCase(mode)) {
            // 复古胶片橙青右下角时间戳水印
            String stamp = dateStr + "  //  " + cleanLabel;
            textPaint.setColor(Color.argb(235, 255, 166, 72));
            textPaint.setShadowLayer(4f, 1.5f, 1.5f, Color.argb(180, 15, 20, 26));
            float textW = textPaint.measureText(stamp);
            float pad = unit * 1.1f;
            canvas.drawText(stamp, Math.max(pad, w - textW - pad), h - pad, textPaint);
        } else {
            // 课堂模式：左下/右下高对比胶囊角标（课程名 · 日期）
            String badge = " " + cleanLabel + "  |  " + dateStr.substring(0, 10) + " ";
            textPaint.setColor(Color.WHITE);
            float textW = textPaint.measureText(badge);
            float padX = unit * 0.7f;
            float padY = unit * 0.45f;
            float margin = unit * 0.9f;
            RectF rect = new RectF(
                Math.max(margin, w - textW - padX * 2 - margin),
                h - unit - padY * 2 - margin,
                w - margin,
                h - margin
            );
            Paint bgPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
            bgPaint.setColor(Color.argb(190, 24, 32, 42));
            canvas.drawRoundRect(rect, unit * 0.45f, unit * 0.45f, bgPaint);

            Paint accentPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
            accentPaint.setColor(Color.rgb(37, 199, 193));
            canvas.drawCircle(rect.left + padX * 0.55f, rect.centerY(), unit * 0.18f, accentPaint);

            Paint.FontMetrics fm = textPaint.getFontMetrics();
            float textY = rect.centerY() - (fm.ascent + fm.descent) / 2f;
            canvas.drawText(badge, rect.left + padX, textY, textPaint);
        }
    }

    private Bitmap decodeBitmapFromInput(String input) throws IOException {
        String trimmed = input.trim();
        byte[] rawBytes = null;
        int orientation = ExifInterface.ORIENTATION_NORMAL;

        if (trimmed.startsWith("data:")) {
            int commaIdx = trimmed.indexOf(',');
            if (commaIdx > 0) {
                String b64 = trimmed.substring(commaIdx + 1);
                rawBytes = Base64.decode(b64, Base64.DEFAULT);
            }
        } else if (trimmed.startsWith("content://")) {
            Uri uri = Uri.parse(trimmed);
            try (InputStream is = cordova.getContext().getContentResolver().openInputStream(uri)) {
                rawBytes = readAllBytes(is);
            }
        } else if (trimmed.startsWith("file://")) {
            String path = Uri.parse(trimmed).getPath();
            if (path != null) {
                try (InputStream is = new FileInputStream(new File(path))) {
                    rawBytes = readAllBytes(is);
                }
            }
        } else {
            File directFile = new File(trimmed);
            if (directFile.exists() && directFile.isFile()) {
                try (InputStream is = new FileInputStream(directFile)) {
                    rawBytes = readAllBytes(is);
                }
            } else {
                // 支持传入打包在 assets/www/ 下的相对路径（例如 covers/cover-os-board.png）
                String assetPath = trimmed.startsWith("/") ? "www" + trimmed : "www/" + trimmed;
                try (InputStream is = cordova.getContext().getAssets().open(assetPath)) {
                    rawBytes = readAllBytes(is);
                }
            }
        }

        if (rawBytes == null || rawBytes.length == 0) {
            return null;
        }

        try {
            ExifInterface exif = new ExifInterface(new ByteArrayInputStream(rawBytes));
            orientation = exif.getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL);
        } catch (Exception ignored) {
        }

        Bitmap bmp = BitmapFactory.decodeByteArray(rawBytes, 0, rawBytes.length);
        if (bmp == null) return null;
        return applyExifOrientation(bmp, orientation);
    }

    private Bitmap applyExifOrientation(Bitmap bmp, int orientation) {
        Matrix matrix = new Matrix();
        switch (orientation) {
            case ExifInterface.ORIENTATION_ROTATE_90:
                matrix.postRotate(90);
                break;
            case ExifInterface.ORIENTATION_ROTATE_180:
                matrix.postRotate(180);
                break;
            case ExifInterface.ORIENTATION_ROTATE_270:
                matrix.postRotate(270);
                break;
            default:
                return bmp;
        }
        Bitmap rotated = Bitmap.createBitmap(bmp, 0, 0, bmp.getWidth(), bmp.getHeight(), matrix, true);
        if (rotated != bmp && !bmp.isRecycled()) {
            bmp.recycle();
        }
        return rotated;
    }

    private Bitmap scaleDownBitmap(Bitmap bmp, int maxDim) {
        int w = bmp.getWidth();
        int h = bmp.getHeight();
        int longest = Math.max(w, h);
        if (longest <= maxDim) {
            return bmp;
        }
        float ratio = (float) maxDim / longest;
        int nw = Math.max(1, Math.round(w * ratio));
        int nh = Math.max(1, Math.round(h * ratio));
        return Bitmap.createScaledBitmap(bmp, nw, nh, true);
    }

    private byte[] readAllBytes(InputStream is) throws IOException {
        if (is == null) return null;
        ByteArrayOutputStream buffer = new ByteArrayOutputStream();
        byte[] chunk = new byte[8192];
        int n;
        while ((n = is.read(chunk)) != -1) {
            buffer.write(chunk, 0, n);
        }
        return buffer.toByteArray();
    }

    private void handleSendNotification(String title, String body, String channelType, CallbackContext callbackContext) {
        try {
            Context ctx = cordova.getContext();
            if (Build.VERSION.SDK_INT >= 33) {
                if (ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS)
                        != PackageManager.PERMISSION_GRANTED && cordova.getActivity() != null) {
                    ActivityCompat.requestPermissions(
                        cordova.getActivity(),
                        new String[]{Manifest.permission.POST_NOTIFICATIONS},
                        REQ_POST_NOTIF
                    );
                }
            }

            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            boolean isUrgent = !"social".equalsIgnoreCase(channelType);
            String channelId = isUrgent ? CHANNEL_URGENT : CHANNEL_SOCIAL;

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && nm != null) {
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
                pendingIntent = PendingIntent.getActivity(ctx, 0, launchIntent, flags);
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

            int notifId = (int) (System.currentTimeMillis() % 100000);
            if (nm != null) {
                nm.notify(notifId, builder.build());
            }

            // 触发轻量短震动反馈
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

            JSONObject res = new JSONObject();
            res.put("ok", true);
            res.put("notificationId", notifId);
            res.put("channelId", channelId);
            callbackContext.success(res);
        } catch (Exception e) {
            callbackContext.error("sendNotification failed: " + e.getMessage());
        }
    }

    private void handleDiagnostics(CallbackContext callbackContext) {
        try {
            Context ctx = cordova.getContext();
            File mediaDir = new File(ctx.getFilesDir(), "unipulse_media");
            long totalBytes = 0;
            int fileCount = 0;
            if (mediaDir.exists() && mediaDir.isDirectory()) {
                File[] files = mediaDir.listFiles();
                if (files != null) {
                    fileCount = files.length;
                    for (File f : files) {
                        totalBytes += f.length();
                    }
                }
            }
            StatFs statFs = new StatFs(ctx.getFilesDir().getAbsolutePath());
            long availMB = (statFs.getAvailableBlocksLong() * statFs.getBlockSizeLong()) / (1024 * 1024);

            JSONObject res = new JSONObject();
            res.put("deviceModel", Build.MANUFACTURER + " " + Build.MODEL);
            res.put("androidVersion", Build.VERSION.RELEASE + " (API " + Build.VERSION.SDK_INT + ")");
            res.put("ocrEngine", "Google ML Kit Chinese Text Recognition (Offline)");
            res.put("mediaCount", fileCount);
            res.put("mediaSizeKB", totalBytes / 1024);
            res.put("availableStorageMB", availMB);
            res.put("pluginVersion", "1.1.0");
            callbackContext.success(res);
        } catch (Exception e) {
            callbackContext.error("diagnostics failed: " + e.getMessage());
        }
    }

    private PendingIntent buildAlarmPendingIntent(Context ctx, String reminderId, String title, String body, String channelType) {
        int reqCode = (reminderId == null || reminderId.isEmpty())
            ? 9001
            : Math.abs(reminderId.hashCode());
        Intent intent = new Intent(ctx, UniPulseAlarmReceiver.class);
        intent.setAction("org.ynu.unipulse.ALARM_" + reqCode);
        intent.putExtra("title", title);
        intent.putExtra("body", body);
        intent.putExtra("channelType", channelType);
        intent.putExtra("notifId", reqCode);

        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        return PendingIntent.getBroadcast(ctx, reqCode, intent, flags);
    }

    private void handleScheduleNotification(String reminderId, String title, String body, long triggerAtMs, String channelType, CallbackContext callbackContext) {
        try {
            if (triggerAtMs <= System.currentTimeMillis()) {
                JSONObject skipped = new JSONObject();
                skipped.put("ok", false);
                skipped.put("reason", "past_timestamp");
                callbackContext.success(skipped);
                return;
            }
            Context ctx = cordova.getContext();
            if (Build.VERSION.SDK_INT >= 33) {
                if (ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS)
                        != PackageManager.PERMISSION_GRANTED && cordova.getActivity() != null) {
                    ActivityCompat.requestPermissions(
                        cordova.getActivity(),
                        new String[]{Manifest.permission.POST_NOTIFICATIONS},
                        REQ_POST_NOTIF
                    );
                }
            }

            AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
            PendingIntent pi = buildAlarmPendingIntent(ctx, reminderId, title, body, channelType);
            if (am != null && pi != null) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
                } else {
                    am.set(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
                }
            }

            JSONObject res = new JSONObject();
            res.put("ok", true);
            res.put("id", reminderId);
            res.put("triggerAtMs", triggerAtMs);
            callbackContext.success(res);
        } catch (Exception e) {
            callbackContext.error("scheduleNotification failed: " + e.getMessage());
        }
    }

    private void handleCancelNotification(String reminderId, CallbackContext callbackContext) {
        try {
            Context ctx = cordova.getContext();
            AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
            PendingIntent pi = buildAlarmPendingIntent(ctx, reminderId, "", "", "urgent");
            if (am != null && pi != null) {
                am.cancel(pi);
                pi.cancel();
            }
            JSONObject res = new JSONObject();
            res.put("ok", true);
            res.put("id", reminderId);
            callbackContext.success(res);
        } catch (Exception e) {
            callbackContext.error("cancelNotification failed: " + e.getMessage());
        }
    }

    private void handleClearMediaCache(CallbackContext callbackContext) {
        try {
            Context ctx = cordova.getContext();
            File mediaDir = new File(ctx.getFilesDir(), "unipulse_media");
            int deletedCount = 0;
            long freedBytes = 0;
            if (mediaDir.exists() && mediaDir.isDirectory()) {
                File[] files = mediaDir.listFiles();
                if (files != null) {
                    for (File f : files) {
                        long len = f.length();
                        if (f.delete()) {
                            deletedCount++;
                            freedBytes += len;
                        }
                    }
                }
            }
            JSONObject res = new JSONObject();
            res.put("ok", true);
            res.put("deletedCount", deletedCount);
            res.put("freedKB", freedBytes / 1024);
            callbackContext.success(res);
        } catch (Exception e) {
            callbackContext.error("clearMediaCache failed: " + e.getMessage());
        }
    }
}
