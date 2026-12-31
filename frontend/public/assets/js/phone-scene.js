import * as THREE from '../vendor/three/three.module.min.js';
import { loadPhone, fitPhoneCamera } from './teardown-model.js?v=20';

const stage = document.querySelector('[data-phone-stage]');
if (stage) {
  const status = stage.querySelector('.scene-status');
  status.textContent = 'Loading the 3D model…';
  initPhone(stage).catch(error => {
    console.warn('3D preview unavailable', error);
    showPhoto(stage);
  });
}

function showPhoto(stage) {
  stage.querySelector('.scene-view').hidden = true;
  stage.querySelector('.scene-fallback').hidden = false;
  stage.querySelector('.scene-status').textContent = 'The 3D viewer couldn’t load. You can still open the repair photo.';
  document.querySelector('.part-picker').hidden = true;
  document.querySelector('[data-viewer-intro]').textContent = 'The battery sits next to the logic board, with the cameras tucked into the top corner.';
}

async function initPhone(stage) {
  const canvas = stage.querySelector('canvas');
  const renderer = new THREE.WebGLRenderer({canvas, antialias: true, alpha: true, powerPreference: 'low-power'});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = .86;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(33, 1, .1, 60);
  const environment = new THREE.Scene();
  environment.background = new THREE.Color('#24262a');
  for (const [position, scale, color, intensity] of [
    [[-5, 3, 3], [1, 8, 5], 0xffffff, 5],
    [[5, 1, 1], [1, 6, 5], 0xd8e3ff, 3],
    [[0, 7, -3], [8, 1, 5], 0xffffff, 6],
    [[0, -5, 3], [6, 1, 3], 0xffffff, 1]
  ]) {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(...scale), new THREE.MeshBasicMaterial({color}));
    panel.material.color.multiplyScalar(intensity);
    panel.position.set(...position);
    environment.add(panel);
  }
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(environment, .04).texture;
  environment.traverse(object => {
    object.geometry?.dispose();
    object.material?.dispose();
  });
  pmrem.dispose();
  const key = new THREE.DirectionalLight(0xf4f6ff, 1.65);
  key.position.set(3, 5, 8);
  const rim = new THREE.DirectionalLight(0x90aaf0, 1.2);
  rim.position.set(-4, 0, -4);
  scene.add(key, rim, new THREE.AmbientLight(0xffffff, .38));
  const phone = await loadPhone();
  scene.add(phone.root);
  const assembly = stage.querySelector('[data-assemble-phone] span');
  const insideButton = stage.querySelector('[data-inside-phone]');
  const pause = stage.querySelector('[data-pause-phone]');
  const state = stage.querySelector('.scene-state');
  const picker = document.querySelector('.part-picker');
  const marker = stage.querySelector('.part-marker');
  const note = document.querySelector('[data-part-note]');
  const quote = document.querySelector('[data-part-quote]');
  const parts = {
    Display: {
      text: 'The glass, touch sensor and OLED panel come off together. Tell me if you see lines, black spots or a crack.',
      repair: 'Screen repair'
    },
    Battery: {
      text: 'The battery takes up most of the space under the screen. If your phone shuts off early, tell me how long it lasts between charges.',
      repair: 'Battery replacement'
    },
    'Rear cameras': {
      text: 'Both rear cameras share one assembly. If your photos look blurry, tell me if it happens at 1×, 0.5× or both.',
      repair: 'Phone repair'
    }
  };
  const defaultNote = note.textContent;
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const bounds = new THREE.Box3();
  const anchor = new THREE.Vector3();
  const markerPoint = new THREE.Vector3();
  const front = -.65;
  let yaw = front, pitch = .14, amount = 1;
  let currentYaw = yaw, currentPitch = pitch, currentAmount = amount;
  let inside = false, selected = '', paused = motion.matches;
  let pointer = null, lastX = 0, lastY = 0;
  let frame = 0, lastTime = 0, phase = 0, visible = true;
  let width = 0, height = 0, lightX = 3, lightY = 5;

  function wake() {
    if (!frame && visible && !document.hidden) frame = requestAnimationFrame(render);
  }

  function resize() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    wake();
  }

  function render(time) {
    frame = 0;
    if (!visible || document.hidden) return;
    const dt = Math.min((time - lastTime) / 1000, .05);
    const settling = Math.abs(amount - currentAmount) + Math.abs(yaw - currentYaw) + Math.abs(pitch - currentPitch) > .001;
    // Let the gentle idle motion run at a lower frame rate than direct manipulation.
    if (!paused && !settling && pointer === null && dt < .032) {
      wake();
      return;
    }
    lastTime = time;
    if (!paused && pointer === null) phase += dt;
    const ease = !settling || motion.matches ? 1 : 1 - Math.exp(-dt * 10);
    currentYaw += (yaw - currentYaw) * ease;
    currentPitch += (pitch - currentPitch) * ease;
    currentAmount += (amount - currentAmount) * ease;
    phone.setDisassembly(currentAmount);
    phone.root.rotation.set(currentPitch + Math.sin(phase * .6) * .035, currentYaw + Math.sin(phase * .4) * .085, -.06);
    if (!paused) {
      key.position.x += (lightX - key.position.x) * .2;
      key.position.y += (lightY - key.position.y) * .2;
    }
    fitPhoneCamera(phone.root, camera, bounds);
    renderer.render(scene, camera);
    if (selected) {
      // The anchor is local to the selected assembly so rotation and resize keep it attached.
      const group = phone.parts[selected].group;
      markerPoint.copy(anchor).applyMatrix4(group.matrixWorld).project(camera);
      const x = (markerPoint.x + 1) * width / 2;
      const y = (1 - markerPoint.y) * height / 2;
      marker.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
    }
    if (!paused || (settling && ease < 1)) wake();
  }

  function updateView(part = '') {
    selected = part;
    phone.setInsideView(inside);
    insideButton.setAttribute('aria-pressed', String(inside));
    assembly.textContent = amount ? 'Assemble' : 'Disassemble';
    state.textContent = selected || (inside ? 'Inside view' : amount ? 'Exploded view' : 'Assembled');
    for (const button of picker.querySelectorAll('[data-part]')) {
      button.setAttribute('aria-pressed', String(button.dataset.part === selected));
    }
    marker.hidden = !selected;
    if (selected) {
      const group = phone.parts[selected].group;
      bounds.setFromObject(group).getCenter(anchor);
      group.worldToLocal(anchor);
    }
    const detail = parts[selected];
    note.textContent = detail?.text ?? defaultNote;
    const params = new URLSearchParams({repair: detail?.repair ?? 'Phone repair'});
    if (selected === 'Rear cameras') params.set('issue', selected);
    quote.href = `contact.html?${params}#repair-form`;
    wake();
  }

  // Return to the nearest matching angle after a long drag, without unwinding every turn.
  function face(target, tilt) {
    yaw = currentYaw + Math.atan2(Math.sin(target - currentYaw), Math.cos(target - currentYaw));
    pitch = tilt;
  }

  picker.addEventListener('click', event => {
    const button = event.target.closest('[data-part]');
    if (!button) return;
    const part = button.dataset.part === selected ? '' : button.dataset.part;
    inside = Boolean(part && part !== 'Display');
    amount = 1;
    face(inside ? -.26 : front, .14);
    updateView(part);
  });
  stage.querySelector('[data-assemble-phone]').addEventListener('click', () => {
    inside = false;
    amount = 1 - amount;
    updateView();
  });
  insideButton.addEventListener('click', () => {
    inside = !inside;
    amount = 1;
    face(inside ? -.35 : front, .12);
    updateView();
  });
  stage.querySelector('[data-turn-phone]').addEventListener('click', () => {
    yaw += Math.PI;
    pitch = .12;
    wake();
  });
  stage.querySelector('[data-reset-phone]').addEventListener('click', () => {
    inside = false;
    amount = 1;
    phase = 0;
    lightX = 3;
    lightY = 5;
    key.position.set(3, 5, 8);
    face(front, .14);
    updateView();
  });

  function setPaused(value) {
    paused = value;
    pause.querySelector('span').textContent = paused ? 'Resume motion' : 'Pause motion';
    pause.querySelector('path').setAttribute('d', paused ? 'M6 4l9 6-9 6z' : 'M7 4v12M13 4v12');
    wake();
  }
  pause.addEventListener('click', () => setPaused(!paused));
  motion.addEventListener('change', event => setPaused(event.matches));

  canvas.addEventListener('pointerdown', event => {
    if (event.button !== 0 || pointer !== null) return;
    pointer = event.pointerId;
    lastX = event.clientX;
    lastY = event.clientY;
    canvas.setPointerCapture(pointer);
    canvas.classList.add('is-dragging');
  });
  canvas.addEventListener('pointermove', event => {
    if (pointer === null && event.pointerType === 'mouse' && !paused && !motion.matches) {
      lightX = 1 + 4 * event.offsetX / width;
      lightY = 7 - 4 * event.offsetY / height;
      return;
    }
    if (event.pointerId !== pointer) return;
    yaw += (event.clientX - lastX) * .009;
    pitch = THREE.MathUtils.clamp(pitch + (event.clientY - lastY) * .005, -.65, .65);
    lastX = event.clientX;
    lastY = event.clientY;
    wake();
  });
  canvas.addEventListener('lostpointercapture', () => {
    pointer = null;
    canvas.classList.remove('is-dragging');
  });
  canvas.addEventListener('keydown', event => {
    switch (event.key) {
      case 'ArrowLeft': yaw -= .2; break;
      case 'ArrowRight': yaw += .2; break;
      case 'ArrowUp': pitch = Math.max(-.65, pitch - .15); break;
      case 'ArrowDown': pitch = Math.min(.65, pitch + .15); break;
      case 'Home': face(front, .14); break;
      default: return;
    }
    event.preventDefault();
    wake();
  });

  if (renderer.getContext().isContextLost()) throw new Error('WebGL context lost');
  stage.querySelector('.scene-view').hidden = false;
  stage.querySelector('.scene-fallback').hidden = true;
  stage.querySelector('.scene-status').textContent = '';
  document.querySelector('[data-viewer-intro]').textContent = 'Pick a part to find it inside the phone. Drag the model or use the arrow keys to turn it.';
  picker.hidden = false;
  resize();
  cancelAnimationFrame(frame);
  render(performance.now());
  setPaused(paused);
  const sizeObserver = new ResizeObserver(resize);
  sizeObserver.observe(canvas);
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) wake();
  });
  observer.observe(stage);
  document.addEventListener('visibilitychange', wake);
  canvas.addEventListener('webglcontextlost', () => {
    visible = false;
    observer.disconnect();
    sizeObserver.disconnect();
    cancelAnimationFrame(frame);
    updateView();
    showPhoto(stage);
  });
}
