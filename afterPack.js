// Endurece el ejecutable de Electron (fuses) al empaquetar. Si falla, avisa pero no rompe la compilación.
const path = require('path');
exports.default = async function (ctx) {
  try {
    const { flipFuses, FuseVersion, FuseV1Options } = require('@electron/fuses');
    const mac = ctx.electronPlatformName === 'darwin';
    const name = ctx.packager.appInfo.productFilename;
    const target = path.join(ctx.appOutDir, name + (mac ? '.app' : '.exe'));
    await flipFuses(target, {
      version: FuseVersion.V1,
      ...(mac ? { resetAdHocDarwinSignature: true } : {}),
      [FuseV1Options.RunAsNode]: false,                       // impide usar el .exe como intérprete de Node (ELECTRON_RUN_AS_NODE)
      [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false, // ignora NODE_OPTIONS
      [FuseV1Options.EnableNodeCliInspectArguments]: false    // impide adjuntar depuradores con --inspect
    });
    console.log('  • fuses de Electron endurecidos');
  } catch (e) { console.warn('  • AVISO: no se pudieron aplicar los fuses:', e.message); }
};
