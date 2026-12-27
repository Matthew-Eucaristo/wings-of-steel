// Three recreates its WebGL state on a restored context. CPU-backed meshes
// and textures upload again lazily. A GPU-only PMREM must be baked again.
function notice(title, message, retry = true) {
  document.getElementById('error-title').textContent = title;
  document.getElementById('error-message').textContent = message;
  document.getElementById('retry-load').classList.toggle('hidden', !retry);
  const dialog = document.getElementById('render-error');
  if (!dialog.open) dialog.showModal();
}

// WebGL objects cannot be deleted from a different context. Release the old
// renderer listeners while it is still lost. Three will allocate new backing
// storage for these same JS objects the first time it renders them again.
function releaseStorage(game) {
  const { post, world } = game;
  post.temporal.release();
  const ao = post.air.gtao;
  const targets = [
    post.air.field,
    post.composer.renderTarget1,
    post.composer.renderTarget2,
    post.smaa.edgesRT,
    post.smaa.weightsRT,
    ...post.bloomTargets(),
    ao?.gtaoRenderTarget,
    ao?.pdRenderTarget,
    ao?.normalRenderTarget,
    world.envRT,
  ];
  for (const target of targets) target?.dispose();
  world.sunfield.release();
  world.sun.shadow.dispose();
  world.sun.shadow.map = world.sun.shadow.mapPass = null;
  const geometries = new Set(),
    materials = new Set(),
    textures = new Set();
  game.rigs?.collectSurfaces(geometries);
  // Program uniforms are not always material properties (ground,
  // indirect light and weather). Release these listeners before re-upload.
  for (const tex of [
    world.prefilteredSky,
    world.textures.compass,
    world.mtnDetail,
    world.textures.cobble.map,
    world.textures.cobble.normalMap,
    world.shelter.texture,
    world.shelter.probes.texture,
    world.loadingLight.texture,
    world.sky.material.uniforms.cloudMap?.value,
    world.lanterns.halo.material.uniforms.uHalo.value,
  ])
    if (tex?.isTexture) textures.add(tex);
  const include = (m) => {
    if (m) materials.add(m);
  };
  for (const scene of [game.scene, post.arms.scene, game.drill.scene, game.wardrobe?.scene]) {
    scene?.traverse((object) => {
      if (object.geometry) geometries.add(object.geometry);
      include(object.customDepthMaterial);
      if (Array.isArray(object.material)) object.material.forEach(include);
      else include(object.material);
      if (object.isInstancedMesh) {
        // r170 also drops the CPU copy of the instance morph table. Keep the
        // weights so shattered facades can be rendered immediately on resume.
        const weights = object.morphTexture;
        object.dispose();
        if (weights) {
          object.morphTexture = weights;
          weights.needsUpdate = true;
        }
      }
      if (object.skeleton?.boneTexture) textures.add(object.skeleton.boneTexture);
    });
  }
  for (const geometry of geometries) geometry.dispose();
  for (const material of materials) {
    for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
    material.dispose();
  }
  for (const texture of textures) texture.dispose();
}

export async function launch(Game) {
  const canvas = document.getElementById('c');
  document.getElementById('retry-load').onclick = () => location.reload();
  const loading = document.getElementById('loading');
  let game, timer;
  try {
    game = new Game();
    await game.prepare();
    window.game = game;
  } catch (err) {
    game?.loader?.stop();
    game?.departure?.cancel();
    canvas.inert = true;
    document.getElementById('title').inert = true;
    loading.textContent = '';
    const reason = /webgl|context/i.test(String(err))
      ? 'This game needs WebGL 2. Enable graphics acceleration in your desktop browser, restart it and try again.'
      : 'The game could not finish loading. Reload the page to try again. Your saved progress is kept on this device.';
    notice('Could not start', reason);
    console.error(err);
    return;
  }
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    game.contextLost = true;
    game.gpuTimer.lost();
    game.primer.dispose();
    game.departure?.cancel();
    game.replay?.close(false);
    game.unlock();
    if (game.drill.session) game.drill.exit();
    game.audio.ctx?.suspend().catch(() => {});
    notice('Graphics interrupted', 'Reconnecting to the graphics device. The game is paused.', false);
    releaseStorage(game);
    clearTimeout(timer);
    timer = setTimeout(() => {
      notice(
        'Connection interrupted',
        'The graphics device is still unavailable. Reload to restart the game. This ends the current session.',
      );
    }, 8000);
  });
  canvas.addEventListener('webglcontextrestored', () => {
    clearTimeout(timer);
    try {
      game.gpuTimer.restore();
      game.world.bakeEnvironment();
      game.post.air.uniforms.tSun.value = null;
      game.post.air.uniforms.tAmbient.value = null;
      const map = game.scene.environment;
      game.post.arms.scene.environment = map;
      if (game.drill.scene) game.drill.scene.environment = map;
      if (game.wardrobe) game.wardrobe.scene.environment = map;
      game.updateScale(true);
      game.cam.resize();
      game.clock.getDelta();
      game.contextLost = false;
      game.audio.ctx?.resume().catch(() => {});
      document.getElementById('render-error').close();
    } catch (e) {
      console.error(e);
      notice(
        'Restart required',
        'Unable to restore graphics. Reload the game to continue from your last saved progress.',
      );
    }
  });
}
