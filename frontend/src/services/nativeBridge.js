// Cordova 官方插件与自研 Java 原生插件统一桥接层
export function waitForDeviceReady(timeoutMs = 2500) {
  return new Promise((resolve) => {
    if (window.__cordovaReady || window.sqlitePlugin || window.UniPulseNative) {
      window.__cordovaReady = true;
      resolve(true);
      return;
    }
    if (!window.cordova) {
      resolve(false);
      return;
    }
    let settled = false;
    const onReady = () => {
      if (settled) return;
      settled = true;
      window.__cordovaReady = true;
      resolve(true);
    };
    document.addEventListener('deviceready', onReady, { once: true });
    setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(Boolean(window.UniPulseNative || window.sqlitePlugin));
      }
    }, timeoutMs);
  });
}

export function isCordovaRuntime() {
  return Boolean(window.cordova);
}

export function hasNativePlugin() {
  return Boolean(window.UniPulseNative && typeof window.UniPulseNative.recognizeText === 'function');
}

export async function capturePhoto(source = 'camera') {
  if (window.cordova && navigator.camera) {
    const sourceType =
      source === 'library'
        ? window.Camera.PictureSourceType.PHOTOLIBRARY
        : window.Camera.PictureSourceType.CAMERA;
    return new Promise((resolve, reject) => {
      navigator.camera.getPicture(
        (imageDataOrUri) => {
          if (!imageDataOrUri) {
            reject(new Error('未获取到图片'));
            return;
          }
          const value = imageDataOrUri.startsWith('data:') || imageDataOrUri.startsWith('file:') || imageDataOrUri.startsWith('content:')
            ? imageDataOrUri
            : `data:image/jpeg;base64,${imageDataOrUri}`;
          resolve(value);
        },
        (err) => reject(new Error(typeof err === 'string' ? err : '取消拍照或权限未授予')),
        {
          quality: 88,
          destinationType: window.Camera.DestinationType.DATA_URL,
          sourceType,
          encodingType: window.Camera.EncodingType.JPEG,
          mediaType: window.Camera.MediaType.PICTURE,
          correctOrientation: true,
          targetWidth: 1440,
          targetHeight: 1440
        }
      );
    });
  }

  // H5 调试模式：使用隐藏 file input 选择或拍照
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    if (source === 'camera') {
      input.capture = 'environment';
    }
    input.onchange = () => {
      const file = input.files && input.files[0];
      if (!file) {
        reject(new Error('已取消选择'));
        return;
      }
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('读取图片失败'));
      reader.readAsDataURL(file);
    };
    input.click();
  });
}

export async function processImageWithWatermark(imageInput, mode = 'course', label = 'UniPulse') {
  if (hasNativePlugin()) {
    return window.UniPulseNative.processImage(imageInput, mode, label);
  }
  // H5 降级：Canvas 缩放并加水印
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const maxDim = 1280;
      let w = img.width;
      let h = img.height;
      if (Math.max(w, h) > maxDim) {
        const ratio = maxDim / Math.max(w, h);
        w = Math.round(w * ratio);
        h = Math.round(h * ratio);
      }
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, w, h);

      if (mode !== 'raw') {
        const unit = Math.max(14, Math.min(w, h) * 0.026);
        const now = new Date();
        const d = `${now.getFullYear()}.${String(now.getMonth() + 1).padStart(2, '0')}.${String(now.getDate()).padStart(2, '0')}`;
        ctx.font = `bold ${unit}px monospace`;
        if (mode === 'life') {
          const text = `${d} // ${label}`;
          ctx.fillStyle = 'rgba(255,166,72,0.92)';
          ctx.textAlign = 'right';
          ctx.fillText(text, w - unit, h - unit);
        } else {
          const badge = `${label} | ${d}`;
          const tw = ctx.measureText(badge).width;
          const padX = unit * 0.7;
          const boxW = tw + padX * 2;
          const boxH = unit * 1.8;
          const bx = Math.max(unit, w - boxW - unit);
          const by = h - boxH - unit;
          ctx.fillStyle = 'rgba(24,32,42,0.78)';
          ctx.beginPath();
          ctx.roundRect(bx, by, boxW, boxH, unit * 0.45);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.textBaseline = 'middle';
          ctx.fillText(badge, bx + padX, by + boxH / 2);
        }
      }

      const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
      resolve({
        filePath: '',
        dataUrl,
        width: w,
        height: h,
        sizeKB: Math.round((dataUrl.length * 3) / 4 / 1024),
        mode
      });
    };
    img.onerror = () => {
      resolve({ filePath: '', dataUrl: imageInput, width: 0, height: 0, sizeKB: 0, mode });
    };
    img.src = imageInput;
  });
}

export async function recognizeTextFromImage(imageInput, serverFallbackFn, hintName = '') {
  if (hasNativePlugin()) {
    try {
      const res = await window.UniPulseNative.recognizeText(imageInput);
      return res;
    } catch (err) {
      console.warn('Native ML Kit OCR failed, trying fallback:', err);
    }
  }
  if (typeof serverFallbackFn === 'function') {
    return serverFallbackFn(imageInput, hintName);
  }
  return { text: '', engine: 'unavailable', elapsedMs: 0 };
}

export async function sendNativeNotification(title, body, channelType = 'urgent') {
  if (hasNativePlugin()) {
    try {
      return await window.UniPulseNative.sendNotification(title, body, channelType);
    } catch (err) {
      console.warn('sendNotification error:', err);
    }
  }
  if ('Notification' in window && Notification.permission === 'granted') {
    new Notification(title, { body });
  }
  return { ok: true, fallback: true };
}

export async function getDeviceDiagnostics() {
  if (hasNativePlugin()) {
    return window.UniPulseNative.getDeviceDiagnostics();
  }
  return {
    deviceModel: 'Web Browser / H5 Preview',
    androidVersion: navigator.userAgent.slice(0, 48),
    ocrEngine: 'H5 Fallback (真机/模拟器 APK 启用 ML Kit 离线中文 OCR)',
    mediaCount: 0,
    mediaSizeKB: 0,
    availableStorageMB: '--',
    pluginVersion: 'web-shim'
  };
}

export async function scheduleNativeNotification(id, title, body, triggerAtMs, channelType = 'urgent') {
  if (window.UniPulseNative && typeof window.UniPulseNative.scheduleNotification === 'function') {
    try {
      return await window.UniPulseNative.scheduleNotification(String(id), title, body, Number(triggerAtMs), channelType);
    } catch (err) {
      console.warn('scheduleNativeNotification error:', err);
    }
  }
  return { ok: false, fallback: true };
}

export async function cancelNativeNotification(id) {
  if (window.UniPulseNative && typeof window.UniPulseNative.cancelNotification === 'function') {
    try {
      return await window.UniPulseNative.cancelNotification(String(id));
    } catch (err) {
      console.warn('cancelNativeNotification error:', err);
    }
  }
  return { ok: false, fallback: true };
}

export async function clearNativeMediaCache() {
  if (window.UniPulseNative && typeof window.UniPulseNative.clearMediaCache === 'function') {
    return window.UniPulseNative.clearMediaCache();
  }
  return { ok: true, deletedCount: 0, freedKB: 0 };
}

export function sanitizeFilename(name) {
  return String(name || 'UniPulse_Export.txt')
    .trim()
    .replace(/[\\/:*?"<>|\s]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '') || 'UniPulse_Export.txt';
}

export async function copyToClipboard(text) {
  const val = String(text ?? '');
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(val);
      return true;
    } catch {}
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = val;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export function pickJsonFile() {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.onchange = () => {
      const file = input.files && input.files[0];
      if (!file) {
        reject(new Error('已取消选择文件'));
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        try {
          resolve(JSON.parse(String(reader.result || '{}')));
        } catch {
          reject(new Error('备份文件格式不是有效的 JSON'));
        }
      };
      reader.onerror = () => reject(new Error('读取备份文件失败'));
      reader.readAsText(file, 'utf-8');
    };
    input.click();
  });
}

export async function exportTextFile(filename, content) {
  const safeName = sanitizeFilename(filename);
  if (window.cordova && window.resolveLocalFileSystemURL && window.cordova.file) {
    const dirUri = window.cordova.file.externalDataDirectory || window.cordova.file.dataDirectory;
    return new Promise((resolve, reject) => {
      window.resolveLocalFileSystemURL(
        dirUri,
        (dirEntry) => {
          dirEntry.getFile(
            safeName,
            { create: true, exclusive: false },
            (fileEntry) => {
              fileEntry.createWriter(
                (writer) => {
                  writer.onwriteend = () => resolve({ ok: true, path: fileEntry.nativeURL || `${dirUri}${safeName}` });
                  writer.onerror = (e) => reject(new Error(`写入失败: ${e?.toString()}`));
                  writer.write(new Blob([content], { type: 'text/plain;charset=utf-8' }));
                },
                (err) => reject(err)
              );
            },
            (err) => reject(err)
          );
        },
        (err) => reject(err)
      );
    });
  }

  // H5 浏览器触发下载
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return { ok: true, path: `浏览器下载/${safeName}` };
}

export function nativeConfirm(title, message) {
  if (window.cordova && navigator.notification && navigator.notification.confirm) {
    return new Promise((resolve) => {
      navigator.notification.confirm(
        message,
        (btnIndex) => resolve(btnIndex === 1),
        title,
        ['确定', '取消']
      );
    });
  }
  return Promise.resolve(window.confirm(`${title}\n${message}`));
}

export function getNetworkStatus() {
  if (window.cordova && navigator.connection) {
    const type = navigator.connection.type;
    const online = type !== window.Connection?.NONE && type !== 'none';
    return { online, type: String(type || 'unknown') };
  }
  return {
    online: navigator.onLine !== false,
    type: navigator.onLine ? 'wifi/browser' : 'none'
  };
}
