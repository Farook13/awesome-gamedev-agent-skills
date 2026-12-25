// Applies the Android tweaks Capacitor doesn't do for a landscape action game:
//   • sensorLandscape + configChanges (no activity restart on rotate/locale)
//   • hardware acceleration + cleartext traffic (needed for ws:// co-op on LAN)
//   • fullscreen, no title bar, dark background
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const manifestPath = path.join(root, 'android/app/src/main/AndroidManifest.xml');
const stylesPath = path.join(root, 'android/app/src/main/res/values/styles.xml');
const stringsPath = path.join(root, 'android/app/src/main/res/values/strings.xml');

let manifest = fs.readFileSync(manifestPath, 'utf8');
manifest = manifest.replace('<application', '<application\n        android:hardwareAccelerated="true"\n        android:usesCleartextTraffic="true"\n        android:largeHeap="true"');
if (!manifest.includes('android:screenOrientation')) {
  manifest = manifest.replace('<activity', '<activity\n            android:screenOrientation="sensorLandscape"');
}
if (!manifest.includes('android:configChanges')) {
  manifest = manifest.replace('<activity', '<activity\n            android:configChanges="orientation|keyboardHidden|keyboard|screenSize|smallestScreenSize|locale|layoutDirection|fontScale|screenLayout|density|uiMode"');
}
fs.writeFileSync(manifestPath, manifest);

if (fs.existsSync(stylesPath)) {
  let styles = fs.readFileSync(stylesPath, 'utf8');
  if (!styles.includes('windowFullscreen')) {
    styles = styles.replace('</style>', '        <item name="android:windowFullscreen">true</item>\n        <item name="android:windowLayoutInDisplayCutoutMode">shortEdges</item>\n    </style>');
  }
  fs.writeFileSync(stylesPath, styles);
}

if (fs.existsSync(stringsPath)) {
  let strings = fs.readFileSync(stringsPath, 'utf8');
  strings = strings.replace(/<string name="app_name">.*?<\/string>/, '<string name="app_name">Wild Frontier</string>');
  strings = strings.replace(/<string name="title_activity_main">.*?<\/string>/, '<string name="title_activity_main">Wild Frontier</string>');
  fs.writeFileSync(stringsPath, strings);
}

// custom launcher icons, if provided
const iconSrc = path.join(root, 'resources/android');
const resDir = path.join(root, 'android/app/src/main/res');
if (fs.existsSync(iconSrc)) {
  for (const folder of fs.readdirSync(iconSrc)) {
    const from = path.join(iconSrc, folder);
    const to = path.join(resDir, folder);
    if (fs.statSync(from).isDirectory() && fs.existsSync(to)) {
      for (const file of fs.readdirSync(from)) {
        fs.copyFileSync(path.join(from, file), path.join(to, file));
        console.log('icon →', folder + '/' + file);
      }
    }
  }
}

// adaptive-icon background matches the artwork
if (fs.existsSync(iconSrc)) {
  fs.writeFileSync(
    path.join(resDir, 'values/ic_launcher_background.xml'),
    '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#0D0D12</color>\n</resources>\n'
  );
  console.log('icon → values/ic_launcher_background.xml');
}

console.log('Android project patched: landscape, fullscreen, cleartext, icons');
