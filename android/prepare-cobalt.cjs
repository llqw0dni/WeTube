#!/usr/bin/env node
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

const release = '9809b5aae6d820c852bc6cf7095304fb1c92f31a';
const checkout = process.argv[2];
if (!checkout) throw new Error('Usage: node android/prepare-cobalt.cjs <Cobalt checkout>');
const git = (...args) => execFileSync('git', ['-C', checkout, ...args], { encoding: 'utf8' });
if (git('rev-parse', 'HEAD').trim() !== release) throw new Error(`Expected Cobalt commit ${release}`);

const bundle = fs.readFileSync(path.join(__dirname, '../dist/userScript.js'), 'utf8');
const delimiter = 'WeTubeJS';
if (bundle.includes(`)${delimiter}"`)) throw new Error('Bundle contains the C++ raw string terminator');

const document = 'third_party/blink/renderer/core/dom/document.cc';
const build = 'cobalt/android/BUILD.gn';
const dial = 'cobalt/android/apk/app/src/main/java/dev/cobalt/dial/DIALServer.java';
const resources = 'cobalt/shell/android/BUILD.gn';
const manifest = 'cobalt/shell/android/shell_apk/AndroidManifest.xml.jinja2';
const resourceRoot = 'cobalt/shell/android/';
const icon = 'java/res/mipmap-xxxhdpi/ic_wetube.png';
const iconMdpi = 'java/res/mipmap-mdpi/ic_wetube.png';
const banner = 'java/res/drawable-nodpi/wetube_banner.png';
const translations = ['de', 'es', 'fr', 'it', 'pl', 'pl-rSP', 'szl'];
const version = require('./version.json');
if (!/^\d+\.\d+\.\d+$/.test(version.name) || !Number.isSafeInteger(version.code) || version.code < 1) {
  throw new Error('Invalid WeTube Android version');
}
const original = file => git('show', `HEAD:${file}`);
const replace = (source, before, after) => {
  const index = source.indexOf(before);
  if (index < 0 || source.indexOf(before, index + before.length) !== -1) {
    throw new Error(`Expected one occurrence of ${before}`);
  }
  return source.slice(0, index) + after + source.slice(index + before.length);
};

const docSource = original(document);
const start = docSource.indexOf('  // TizenTube userscript injection.');
const end = docSource.indexOf('  // We have to clear the parser', start);
if (start < 0 || end < 0) throw new Error('Could not locate the Cobalt userscript loader');
const nativeLoader = `  // WeTube embeds its userscript at build time.
  if (domWindow() && IsInMainFrame() && Url().ProtocolIs("https") &&
      Url().Host() == "www.youtube.com" && Url().GetPath() == "/tv") {
    static constexpr char kWeTubeBundle[] =
#include "third_party/blink/renderer/core/dom/wetube_bundle.inc"
        ;
    // The minified script can contain a literal NUL inside a JavaScript string.
    const std::string_view bundle(kWeTubeBundle, sizeof(kWeTubeBundle) - 1);
    ClassicScript::CreateUnspecifiedScript(String::FromUTF8(bundle))
        ->RunScript(domWindow());
  }

`;
const scriptInclude = '#include "third_party/blink/renderer/bindings/core/v8/script_controller.h"';
const architecture = 'third_party/blink/renderer/modules/cobalt/h5vcc_tizen_tube/h_5_vcc_tizen_tube.cc';
const changes = new Map([
  [document, replace(docSource.slice(0, start) + nativeLoader + docSource.slice(end),
    scriptInclude, scriptInclude + '\n#include "third_party/blink/renderer/core/script/classic_script.h"')],
  [build, replace(replace(replace(original(build),
    'manifest_package=io.gh.reisxd.tizentube.cobalt', 'manifest_package=io.github.llqw0dni.wetube'),
    'version_code = "202"', `version_code = "${version.code}"`),
    'version_name = "2.0.2"', `version_name = "${version.name}"`)],
  [dial, replace(replace(original(dial), 'return "TizenTube";', 'return "WeTube";'),
    'return "TizenTube ("', 'return "WeTube ("')],
  [manifest, replace(replace(replace(replace(replace(replace(original(manifest),
    'application_label %}TizenTube', 'application_label %}WeTube'),
    'android:icon="@mipmap/ic_app"', 'android:icon="@mipmap/ic_wetube" android:roundIcon="@mipmap/ic_wetube"'), '@drawable/app_banner', '@drawable/wetube_banner'),
    '<activity android:name="dev.cobalt.app.MainActivity"',
    '<activity android:name="dev.cobalt.app.MainActivity" android:icon="@mipmap/ic_wetube"'),
    'android:debuggable="true"', 'android:debuggable="false"'),
    '<profileable android:shell="true" android:enabled="true" />', '')],
  [resources, replace(original(resources), '    "java/res/mipmap-hdpi/ic_app.png",',
    [icon, iconMdpi, banner, ...translations.map(locale => `java/res/values-${locale}/strings.xml`),
      'java/res/mipmap-hdpi/ic_app.png'].map(file => `    "${file}",`).join('\n'))],
  [path.posix.join(path.posix.dirname(document), 'wetube_bundle.inc'),
    `R"${delimiter}(${bundle})${delimiter}"\n`]
]);

for (const [file, contents] of changes) {
  const target = path.join(checkout, file);
  if (file.endsWith('.inc') || fs.existsSync(target)) continue;
  throw new Error(`Missing checkout file ${target}\nCheck out the full Cobalt source before preparing it.`);
}
for (const [file, contents] of changes) {
  const target = path.join(checkout, file);
  if (!fs.existsSync(target) || fs.readFileSync(target, 'utf8') !== contents) {
    fs.writeFileSync(target, contents);
  }
}
for (const [source, target] of [['wetube-icon.png', icon], ['wetube-icon-mdpi.png', iconMdpi], ['wetube-banner.png', banner]]) {
  const destination = path.join(checkout, resourceRoot, target);
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  const contents = fs.readFileSync(path.join(__dirname, source));
  if (!fs.existsSync(destination) || !fs.readFileSync(destination).equals(contents)) {
    fs.writeFileSync(destination, contents);
  }
}

// Earlier WeTube builds generated vectors with these resource names.
for (const previousResource of [
  'java/res/mipmap-anydpi/ic_wetube.xml',
  'java/res/drawable-nodpi/wetube_banner.xml'
]) {
  const previous = path.join(checkout, resourceRoot, previousResource);
  if (fs.existsSync(previous)) fs.unlinkSync(previous);
}

const pickerPatch = path.join(__dirname, 'settings-document-picker.patch');
const patchedFiles = git('apply', '--numstat', pickerPatch).trim().split('\n')
  .map(line => line.split('\t')[2]);
const patchTree = fs.mkdtempSync(path.join(os.tmpdir(), 'wetube-cobalt-patch-'));
try {
  for (const file of patchedFiles) {
    const target = path.join(patchTree, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, original(file));
  }
  execFileSync('git', ['apply', pickerPatch], { cwd: patchTree });
  for (const file of patchedFiles) {
    let contents = fs.readFileSync(path.join(patchTree, file), 'utf8');
    if (file.endsWith('/BaseStarboardBridge.java')) {
      const start = contents.indexOf('  @CalledByNative\n  protected boolean installAppFromURL(String url) {');
      const end = contents.indexOf('  @CalledByNative\n  protected String getVersion()', start);
      if (start < 0 || end < 0) throw new Error('Could not locate the native updater');
      contents = contents.slice(0, start)
        + fs.readFileSync(path.join(__dirname, 'updater-native.java.inc'), 'utf8')
        + '\n' + contents.slice(end);
    } else if (file === architecture) {
      contents = replace(contents, `  auto* env = base::android::AttachCurrentThread();
  starboard::StarboardBridge* bridge = starboard::StarboardBridge::GetInstance();
  std::string architecture =
      bridge->GetArchitecture(env);
  return String::FromUTF8(architecture.c_str());`, `#if defined(__aarch64__)
  return "arm64-v8a";
#elif defined(__arm__)
  return "armeabi-v7a";
#else
  return "Unknown";
#endif`);
      contents = replace(contents, `  bridge->InstallAppFromURL(env, url.Utf8().data());
  return true;`, `  auto* window = DynamicTo<LocalDOMWindow>(GetExecutionContext());
  if (!window || !window->GetFrame() || !window->GetFrame()->IsMainFrame())
    return false;
  const auto& origin = window->Url();
  if (!origin.ProtocolIs("https") || origin.Host() != "www.youtube.com" ||
      origin.Port() != 0 || origin.GetPath() != "/tv" || url.length() > 512)
    return false;
  return bridge->InstallAppFromURL(env, url.Utf8().data());`);
    }
    contents = Buffer.from(contents);
    const target = path.join(checkout, file);
    if (!fs.readFileSync(target).equals(contents)) fs.writeFileSync(target, contents);
  }
} finally {
  fs.rmSync(patchTree, { recursive: true });
}
