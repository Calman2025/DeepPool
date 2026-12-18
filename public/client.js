import { stickDirection } from './jump.js';
import { exitFade, exitPose, DOOR } from './exit.js';
import { LINE, Greetings } from './greeting.js';
import { RecordingEditor, isHost } from './recording.js';
import { PALETTE, AVATARS, lookOf } from './looks.js';
import { navigation } from './channel.js';
import { LEVELS, loadCampaign, pad, clamp } from './levels.js';
import { Soundscape } from './audio.js';
const $ = (id) => document.getElementById(id);
const touch = matchMedia('(pointer:coarse)').matches || navigator.maxTouchPoints > 1;
let renderMod, portraitMod;
function loadRender() {
  return (renderMod ??= import('./render.js').catch((err) => {
    renderMod = null;
    throw err;
  }));
}
function loadPortrait() {
  return (portraitMod ??= import('./portrait.js').catch((err) => {
    portraitMod = null;
    throw err;
  }));
}
const icons = {
  camera:
    'M3 6h4l2-3h6l2 3h4q1 0 1 1v12q0 1-1 1H3q-1 0-1-1V7q0-1 1-1ZM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  chat: 'M20 4H4q-2 0-2 2v10q0 2 2 2h3v4l6-4h7q2 0 2-2V6q0-2-2-2ZM7 10h10M7 14h6',
  crew: 'M15 20v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2M9 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M16 4q6 3 0 6M18 14q4 1 3 6',
  person: 'M12 12a4.4 4.4 0 1 0 0-8.8 4.4 4.4 0 0 0 0 8.8M4.5 21v-1q0-5 7.5-5t7.5 5v1',
  lock: 'M5 10h14q1 0 1 1v9q0 1-1 1H5q-1 0-1-1v-9q0-1 1-1M7.5 10V7a4.5 4.5 0 0 1 9 0v3M12 14v3',
  eye: 'M1.5 12Q12 -3 22.5 12Q12 27 1.5 12ZM15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0',
  hide: 'M3 3l18 18M4.5 7.5L1.5 12q6 9 14 6M8 5.8Q16 3 22.5 12l-3 4M9 9q-2 7 6 6',
  door: 'M4 20V4h15v16h2M4 4l10-2v20L4 20M10.5 12v1M2 20h2',
  phones: 'M3 15v-3a9 9 0 0 1 18 0v3M3 13h4v8H5q-2 0-2-2zM21 13h-4v8h2q2 0 2-2z',
  expand: 'M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6',
  shrink: 'M9 3v6H3M21 9h-6V3M15 21v-6h6M3 15h6v6',
  muted: 'M3 9h4l5-5v16l-5-5H3zM17 10l5 5M22 10l-5 5',
  sound: 'M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8M19 5q6 7 0 14',
  book: 'M12 6Q7 2 2 5v14q5-3 10 1 5-4 10-1V5q-5-3-10 1v14',
  menu: 'M3 6h18M3 12h18M3 18h18',
  chevron: 'M5 9l7 7 7-7',
  close: 'M5 5l14 14M5 19 19 5',
  leap: 'M6 10l6-6 6 6M12 4v12M4 20h16',
};
function icon(el, key) {
  el.innerHTML =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' +
    icons[key] +
    '"/></svg>';
}
document.querySelectorAll('[data-icon]').forEach((el) => icon(el, el.dataset.icon));
const moteCount = touch ? 12 : 26;
for (let i = 0; i < moteCount; i++) {
  const el = document.createElement('i');
  el.style.cssText =
    'top:' +
    Math.random() * 100 +
    '%;left:' +
    Math.random() * 96 +
    '%;animation-delay:-' +
    Math.random() * 16 +
    's;animation-duration:' +
    (10 + Math.random() * 8) +
    's';
  $('motes').append(el);
}
let mode = 'login',
  ws,
  playing = false,
  loading = false,
  frame,
  me,
  received = 0,
  view,
  raf,
  last = 0,
  stamp = 0,
  tipTime = 0;
let yaw = 0,
  pitch = -0.265,
  jump = false,
  titleTimer,
  fadeStart = -Infinity,
  stickX = 0,
  stickY = 0,
  stickId,
  dragId,
  px,
  py;
let timer,
  messageTimer,
  lastRoster = '',
  previousHint = '',
  modal = '',
  pendingInvite = 0,
  rev = 0,
  muted = localStorage.poolMuted === '1';
const keys = new Set(),
  audio = new Soundscape();
const greetings = new Greetings(audio);
$('lineExample').textContent = LINE;
const recorder = new RecordingEditor(() => {
  if (!playing) audio.reloadVoice();
  dialog('');
  toast('豆包配音已保存，靠近她就能听到。');
});
$('guideVoice').hidden = $('editVoice').hidden = !isHost();
$('guideVoice').onclick = $('editVoice').onclick = () => {
  dialog('voicePanel');
  recorder.start();
};
let selected = lookOf({}),
  draft,
  preview;
const recent = new Map();
let chatting = false,
  lastSent = -1000;
const description = (choice) =>
  choice.avatar === 'diver' && !choice.color ? ['原色', 0x50727b] : PALETTE[choice.color];
const hex = (n) => '#' + n.toString(16).padStart(6, '0');

let previewTicket = 0;
function paintChoice() {
  const [tone] = description(draft);
  $('tintName').textContent = tone;
  for (const el of $('types').children)
    el.setAttribute('aria-pressed', String(el.dataset.model === draft.avatar));
  Array.from($('swatches').children).forEach((el, i) => {
    const [name, shade] = description({ ...draft, color: i });
    el.title = name;
    el.setAttribute('aria-label', name);
    el.setAttribute('aria-pressed', String(draft.color === i));
    el.style.setProperty('--swatch', hex(shade));
  });
  const ticket = ++previewTicket;
  const targetDraft = { ...draft };
  loadPortrait()
    .then(({ Portrait }) => {
      if (ticket !== previewTicket || modal !== 'appearance') return;
      if (!preview) preview = new Portrait($('portrait'));
      preview.show(targetDraft);
    })
    .catch(() => {
      $('spinTip').textContent = '请开启 WebGL 2 查看角色动作';
    });
}
for (const el of $('types').children)
  el.onclick = () => {
    draft.avatar = el.dataset.model;
    if (preview) preview.angle = 0;
    paintChoice();
  };
PALETTE.forEach((item, i) => {
  const el = document.createElement('button');
  el.onclick = () => {
    draft.color = i;
    paintChoice();
  };
  $('swatches').append(el);
});
$('pickNew').onclick = $('editLook').onclick = () => {
  if (loading) return;
  draft = lookOf(playing ? me : selected);
  dialog('appearance');
  $('applyLook').textContent = playing ? '保存形象' : '使用此形象';
  if (preview) preview.angle = 0;
  paintChoice();
};
$('applyLook').onclick = () => {
  if (playing) send({ type: 'appearance', ...draft });
  else {
    selected = lookOf(draft);
    const [tone, shade] = description(selected);
    $('newLook').textContent = AVATARS[selected.avatar] + ' · ' + tone;
    $('pickNew').firstElementChild.style.background = hex(shade);
  }
  closePanel();
};
function setCamera(third) {
  view.third = third;
  localStorage.poolCamera = third ? 'third' : 'first';
  const label = third ? '切换第一人称' : '切换第三人称';
  $('switchView').textContent = label;
  $('cameraKey').title = label + ' (V)';
  $('cameraKey').setAttribute('aria-pressed', String(third));
  $('play').classList.toggle('third', third);
}
function switchCamera() {
  if (!playing) return;
  setCamera(!view.third);
  if (modal) closePanel();
  else lock();
}
$('cameraKey').onclick = $('switchView').onclick = switchCamera;

function countChat() {
  const letters = Array.from($('chatInput').value);
  if (letters.length > 80) $('chatInput').value = letters.slice(0, 80).join('');
  $('chatCount').textContent = Math.min(letters.length, 80) + ' / 80';
}
function chat(open, refocus = false) {
  if (open && (!playing || modal)) return;
  chatting = open;
  $('talk').classList.toggle('open', open);
  $('composer').hidden = !open;
  $('chatKey').setAttribute('aria-pressed', String(open));
  if (open) {
    unlock();
    resetInput();
    fitChat();
    $('chatInput').focus({ preventScroll: true });
    $('chatLog').scrollTop = $('chatLog').scrollHeight;
  } else {
    $('chatInput').blur();
    if (refocus) {
      $('scene').focus({ preventScroll: true });
      lock();
    }
  }
}
function receiveChat(msg) {
  recent.set(msg.id, msg);
  const line = document.createElement('p'),
    name = document.createElement('b');
  name.textContent = pad(msg.n) + ' · ' + msg.name;
  if (frame && msg.id === frame.id) name.className = 'mine';
  line.append(name, document.createTextNode(msg.text));
  const log = $('chatLog');
  const scroll = !chatting || log.scrollTop + log.clientHeight >= log.scrollHeight - 12;
  log.append(line);
  if (log.childElementCount > 45) log.firstElementChild.remove();
  if (scroll) log.scrollTop = log.scrollHeight;
  setTimeout(() => line.classList.add('old'), 7200);
}
$('chatKey').onclick = () => chat(!chatting, chatting);
$('closeChat').onclick = () => chat(false, true);
$('chatInput').oninput = (e) => {
  if (!e.isComposing) countChat();
};
$('chatInput').oncompositionend = countChat;
$('composer').onsubmit = (e) => {
  e.preventDefault();
  const text = $('chatInput').value.trim();
  if (!chatting) return;
  if (text && performance.now() - lastSent < 610) {
    toast('稍等一下再发');
    return;
  }
  if (text) {
    send({ type: 'chat', text });
    lastSent = performance.now();
  }
  $('chatInput').value = '';
  countChat();
  chat(false, true);
};
for (const emoji of ['👋', '🥰', '😂', '😭', '😱', '🥺', '😎', '👍', '❤️', '🐭', '🐲', '🆘']) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.textContent = emoji;
  btn.setAttribute('aria-label', '添加表情 ' + emoji);
  btn.onpointerdown = (e) => e.preventDefault();
  btn.onclick = () => {
    const field = $('chatInput');
    field.setRangeText(emoji, field.selectionStart, field.selectionEnd, 'end');
    countChat();
    field.focus({ preventScroll: true });
  };
  $('emojis').append(btn);
}
function fitChat() {
  const vv = window.visualViewport;
  const raised =
    vv && !rotated && chatting ? Math.max(0, innerHeight - vv.height - vv.offsetTop) : 0;
  $('talk').style.setProperty('--raised', raised + 'px');
}
window.visualViewport?.addEventListener('resize', fitChat);
window.visualViewport?.addEventListener('scroll', fitChat);

function toast(text) {
  clearTimeout(timer);
  $('toast').textContent = text;
  $('toast').hidden = false;
  timer = setTimeout(() => ($('toast').hidden = true), 3000);
}
function sound(on) {
  muted = !on;
  localStorage.poolMuted = muted ? '1' : '0';
  audio.enable(on);
  icon($('sound'), on ? 'sound' : 'muted');
  $('sound').title = on ? '静音' : '开启声音';
}
$('sound').onclick = () => sound(!audio.on);
$('volume').value = audio.volume;
$('volume').oninput = (e) => {
  audio.setVolume(e.target.value);
  sound(+e.target.value > 0);
};
$('sensitivity').value = localStorage.poolSense || 87;
$('sensitivity').oninput = (e) => (localStorage.poolSense = e.target.value);
$('quality').value = localStorage.poolQuality || 'auto';
$('quality').onchange = (e) => {
  localStorage.poolQuality = e.target.value;
  if (view) {
    view.quality = e.target.value;
    view.low = false;
    view.strain = 0;
    view.resize();
  }
};
async function status() {
  if (playing) return;
  try {
    const res = await fetch('/health', { cache: 'no-store' });
    const { online, bamboo } = await res.json();
    $('account').classList.toggle('bamboo', !!bamboo);
    $('guestText').textContent = bamboo ? '竹林试玩 · 游客进入' : '游客体验';
    $('network').classList.add('live');
    $('online').textContent = '服务器在线';
    $('population').textContent = online + ' 人在线';
  } catch {
    $('network').classList.remove('live');
    $('online').textContent = '连接失败';
    $('population').textContent = '— 人在线';
  }
}
status();
setInterval(status, 8000);
function tab(m) {
  mode = m;
  const enter = m === 'login';
  $('pickNew').hidden = enter;
  $('entry').classList.toggle('registering', !enter);
  $('login').classList.toggle('chosen', enter);
  $('register').classList.toggle('chosen', !enter);
  $('enterText').textContent = enter ? '进入深池' : '注册并进入';
  $('password').placeholder = enter ? '密码' : '设置密码（至少 6 位）';
  $('password').autocomplete = enter ? 'current-password' : 'new-password';
  $('username').placeholder = enter ? '玩家昵称' : '玩家昵称（2–12 个字）';
  $('error').textContent = '';
}
$('login').onclick = () => tab('login');
$('register').onclick = () => tab('register');
$('show').onclick = () => {
  const show = $('password').type === 'password';
  $('password').type = show ? 'text' : 'password';
  $('show').ariaLabel = show ? '隐藏密码' : '显示密码';
  icon($('show'), show ? 'hide' : 'eye');
};
function send(m) {
  if (ws?.readyState === 1) ws.send(JSON.stringify(m));
}
function busy(state) {
  loading = state;
  for (const id of ['enter', 'guest', 'login', 'register']) $(id).disabled = state;
  $('enterText').textContent = state ? '正在连接…' : mode === 'login' ? '进入深池' : '注册并进入';
}
function leave(reason = '') {
  if (ws) {
    ws.onclose = null;
    ws.close();
    ws = null;
  }
  cancelAnimationFrame(raf);
  playing = false;
  greetings.reset();
  recorder.close();
  $('doubaoLine').hidden = true;
  hideTitle();
  fadeStart = -Infinity;
  $('blackout').style.opacity = 0;
  $('play').classList.remove('descending');
  preview?.stop();
  chat(false);
  recent.clear();
  $('chatLog').replaceChildren();
  $('chatInput').value = '';
  countChat();
  lastSent = -1000;
  frame = me = null;
  rev = 0;
  pendingInvite = 0;
  lastRoster = '';
  last = 0;
  modal = '';
  resetInput();
  document.exitPointerLock?.();
  audio.silence();
  audio.score(null);
  $('play').hidden = true;
  $('gate').hidden = false;
  $('menu').hidden = $('popup').hidden = $('toast').hidden = true;
  $('tools').classList.remove('ingame');
  $('sos').textContent = '';
  $('labels').replaceChildren();
  busy(false);
  $('error').textContent = reason;
  status();
}
async function join(type) {
  if (loading || playing) return;
  $('error').textContent = '';
  if (!muted) sound(true);
  busy(true);
  let PoolView;
  try {
    ({ PoolView } = await loadRender());
  } catch (e) {
    console.error(e);
    leave('游戏资源加载失败，请刷新或重试。');
    return;
  }
  if (!loading || playing) return;
  try {
    if (!view) view = new PoolView($('scene'), { mobile: touch });
    const secure = location.protocol === 'https:';
    const host = location.port === '3800' && !secure ? location.hostname + ':3801' : location.host;
    ws = new WebSocket((secure ? 'wss://' : 'ws://') + host + '/link');
  } catch (e) {
    console.error(e);
    leave('请使用支持 WebGL 2 的浏览器并开启硬件加速。');
    return;
  }
  const current = ws;
  const timeout = setTimeout(() => {
    if (ws === current && loading) leave('连接超时，请检查服务器和网络。');
  }, 12000);
  ws.onopen = () =>
    send({
      type: 'auth',
      mode: type,
      ...(type === 'register' ? selected : {}),
      name: $('username').value.trim(),
      password: type === 'guest' ? '' : $('password').value,
    });
  ws.onclose = () => {
    clearTimeout(timeout);
    if (ws === current) leave('与游戏服务器的连接已断开，请重新进入。');
  };
  ws.onmessage = (e) => {
    if (current !== ws) return;
    const msg = JSON.parse(e.data);
    if (msg.type === 'error') {
      clearTimeout(timeout);
      leave(msg.message);
    }
    if (msg.type === 'ready') {
      loadCampaign(msg.seed);
      $('stageCount').textContent = '/ ' + LEVELS.length;
      clearTimeout(timeout);
      if (audio.ctx && audio.samples.doubao) audio.reloadVoice();
      playing = true;
      busy(false);
      $('password').value = '';
      $('gate').hidden = true;
      $('play').hidden = false;
      $('menu').hidden = false;
      $('tools').classList.add('ingame');
      setCamera(localStorage.poolCamera === 'third');
      view.resize();
      $('scene').focus();
      view.rev = 0;
    }
    if (msg.type === 'voiceChanged') audio.reloadVoice().then(() => greetings.reset());
    if (msg.type === 'frame') snapshot(msg);
    if (msg.type === 'chat') receiveChat(msg);
    if (msg.type === 'appearance') {
      if (me) Object.assign(me, lookOf(msg));
      toast(msg.guest ? '游客形象仅本次有效' : '已保存角色形象');
    }
    if (msg.type === 'note') toast(msg.text);
    if (msg.type === 'sos') {
      audio.fx('help');
      toast('第 ' + pad(msg.n) + ' 关 · ' + msg.name + '　快来救救我！');
    }
    if (msg.type === 'fx') {
      audio.fx(msg.fx);
      view?.hit(msg.fx);
    }
  };
}
$('account').onsubmit = (e) => {
  e.preventDefault();
  join(mode);
};
$('guest').onclick = () => join('guest');
if (window.__pendingAuth) {
  const pending = window.__pendingAuth;
  window.__pendingAuth = null;
  if (pending === 'guest') join('guest');
  else if ($('username').value.trim() && $('password').value) join(mode);
  else $('enterText').textContent = mode === 'login' ? '进入深池' : '注册并进入';
}
// Quietly warm up Three.js and renderer modules after the login UI is already interactive.
const warmRender = () => {
  if (!playing) loadRender().catch(() => {});
};
if ('requestIdleCallback' in window) requestIdleCallback(warmRender, { timeout: 1800 });
else setTimeout(warmRender, 450);
function unlock() {
  if (document.pointerLockElement) document.exitPointerLock();
}
let firstLockedMotion = false;
document.addEventListener('pointerlockchange', () => {
  firstLockedMotion = !!document.pointerLockElement;
  dragId = null;
});
function lock() {
  if (document.pointerLockElement) return;
  if (!touch && playing && !chatting && !modal && !me?.down && !me?.exit && !frame?.invite) {
    try {
      firstLockedMotion = true;
      $('scene')
        .requestPointerLock?.()
        ?.catch(() => {});
    } catch {}
  }
}
function dialog(id) {
  if (modal === 'appearance') preview?.stop();
  if (modal === 'voicePanel') recorder.close();
  if (id && chatting) chat(false);
  $('popup').classList.toggle('dressing', id === 'appearance');
  $('popup').querySelector('.dialog').scrollTop = 0;
  if (id) {
    unlock();
    resetInput();
  }
  modal = id;
  $('popup').hidden = !id;
  if (!id) return;
  $('dialogTitle').textContent = {
    voicePanel: '豆包配音',
    appearance: '选择形象',
    manual: '操作指南',
    options: '游戏菜单',
    win: '成功逃离',
  }[id];
  for (const panel of ['manual', 'options', 'win', 'appearance', 'voicePanel'])
    $(panel).hidden = id !== panel;
  $('close').hidden = id === 'win';
}
function closePanel() {
  if (modal !== 'win') {
    dialog('');
    if (playing) lock();
  }
}
$('guide').onclick = $('instructions').onclick = () => dialog('manual');
$('menu').onclick = () => dialog('options');
$('close').onclick = $('got').onclick = $('resume').onclick = closePanel;
$('leave').onclick = $('exit').onclick = () => leave();
$('again').onclick = () => {
  send({ type: 'replay' });
  dialog('');
};
$('retry').onclick = $('restart').onclick = () => {
  send({ type: 'restart' });
  dialog('');
};
$('help').onclick = () => send({ type: 'help' });
function waitHelp(compact) {
  $('death').classList.toggle('compact', compact);
  $('waitHelp').textContent = compact ? '展开救援操作' : '等待救援';
}
$('waitHelp').onclick = () => waitHelp(!$('death').classList.contains('compact'));
$('accept').onclick = () => send({ type: 'answer', yes: true });
$('decline').onclick = () => send({ type: 'answer', yes: false });
$('fold').onclick = () => $('team').classList.toggle('folded');
$('look').onclick = lock;
$('popup').onclick = (e) => {
  if (e.target === $('popup')) closePanel();
};
const portrait = () => innerHeight > innerWidth;
const isFull = () => document.fullscreenElement || document.webkitFullscreenElement;
let landscape = false,
  rotated = false,
  nativeFull = false;
function screenIcon() {
  rotated = touch && landscape && portrait();
  const state = !!isFull() || landscape;
  document.body.classList.toggle('sideways', rotated);
  icon($('full').firstElementChild, state ? 'shrink' : 'expand');
  $('full').lastElementChild.textContent = state ? '退出全屏' : '横屏全屏';
  $('full').ariaLabel = state ? '退出全屏' : '横屏全屏';
  view?.resize();
}
function fullChange() {
  if (!isFull() && nativeFull) landscape = false;
  nativeFull = !!isFull();
  screenIcon();
}
$('full').onclick = async () => {
  const el = document.documentElement;
  if (landscape || isFull()) {
    landscape = false;
    try {
      screen.orientation?.unlock?.();
    } catch {}
    if (isFull())
      try {
        await (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      } catch {}
    screenIcon();
    return;
  }
  landscape = touch;
  try {
    const enter = el.requestFullscreen || el.webkitRequestFullscreen;
    if (enter) await enter.call(el, { navigationUI: 'hide' });
    if (touch && screen.orientation?.lock) await screen.orientation.lock('landscape');
  } catch {
    /* CSS landscape remains available when the native orientation API is unavailable. */
  }
  screenIcon();
  if (!isFull()) toast(touch ? '已切换横屏。浏览器可能保留地址栏。' : '该浏览器未允许全屏。');
};
document.addEventListener('fullscreenchange', fullChange);
document.addEventListener('webkitfullscreenchange', fullChange);
window.addEventListener('resize', screenIcon);
function pointer(e) {
  return rotated
    ? { x: e.clientY, y: (document.documentElement.clientWidth || innerWidth) - e.clientX }
    : { x: e.clientX, y: e.clientY };
}
function resetInput() {
  keys.clear();
  stickX = stickY = 0;
  jump = false;
  stickId = dragId = null;
  dragMoved = false;
  stick.style.transform = knob.style.transform = '';
  stickAim.style.opacity = '0';
  stickAim.style.transform = '';
  stick.classList.remove('moving', 'active');
  if (playing) input();
}
function direction() {
  let x = +keys.has('KeyD') - +keys.has('KeyA'),
    z = +keys.has('KeyW') - +keys.has('KeyS');
  if (x || z) {
    const value = 1 / Math.hypot(x, z);
    x *= value;
    z *= value;
  } else {
    x = stickX;
    z = stickY;
  }
  const s = Math.sin(yaw),
    c = Math.cos(yaw);
  return { x: x * c + z * s, z: z * c - x * s };
}
function input() {
  if (me?.exit) return;
  send({ type: 'input', ...direction(), yaw, jump });
  jump = false;
  stamp = performance.now();
}
window.addEventListener('keydown', (e) => {
  if (e.isComposing || e.keyCode === 229) return;
  if (chatting) {
    if (e.code === 'Escape') {
      e.preventDefault();
      chat(false, true);
    } else if ((e.code === 'Enter' || e.code === 'NumpadEnter') && e.target === $('chatInput')) {
      e.preventDefault();
      if (!e.repeat) $('composer').requestSubmit();
    }
    return;
  }
  if (me?.exit) return;
  if (e.code === 'Escape') {
    if (!$('stageTitle').hidden && !modal) {
      hideTitle();
      return;
    }
    if (modal) closePanel();
    else if (playing) dialog('options');
    return;
  }
  if (!playing || modal) return;
  if (e.code === 'KeyV' || e.code === 'Enter' || e.code === 'NumpadEnter') {
    e.preventDefault();
    if (!e.repeat) {
      if (e.code === 'KeyV') switchCamera();
      else chat(true);
    }
    return;
  }
  if (e.code === 'Tab') {
    e.preventDefault();
    unlock();
    return;
  }
  if (
    ![
      'KeyA',
      'KeyD',
      'KeyW',
      'KeyS',
      'Space',
      'ArrowUp',
      'ArrowDown',
      'ArrowLeft',
      'ArrowRight',
    ].includes(e.code)
  )
    return;
  e.preventDefault();
  if (e.repeat) return;
  keys.add(e.code);
  if (e.code === 'Space') jump = true;
  input();
});
window.addEventListener('keyup', (e) => {
  if (!keys.has(e.code)) return;
  keys.delete(e.code);
  if (playing) input();
});
window.addEventListener('blur', resetInput);
function turn(dx, dy, isTouch) {
  const speed = +$('sensitivity').value * (isTouch ? 0.000055 : 0.000027);
  yaw += dx * speed;
  pitch = clamp(pitch - dy * speed, -1.32, 1.12);
}
document.addEventListener('mousemove', (e) => {
  if (document.pointerLockElement !== $('scene') || modal || chatting || me?.exit) return;
  // Some browsers dispatch a synthetic jump to the cursor origin on capture.
  if (firstLockedMotion) {
    firstLockedMotion = false;
    if (Math.hypot(e.movementX, e.movementY) > 90) return;
  }
  turn(e.movementX, e.movementY, false);
});
let dragMoved = false;
$('scene').onpointerdown = (e) => {
  if (!playing || modal || me?.exit) return;
  if (chatting) {
    chat(false, true);
    return;
  }
  if (e.pointerType === 'mouse') {
    hideTitle();
    lock();
  }
  if (dragId != null && dragId !== e.pointerId) return;
  const pt = pointer(e);
  px = pt.x;
  py = pt.y;
  dragId = e.pointerId;
  dragMoved = e.pointerType === 'mouse';
  if (e.pointerType !== 'mouse' && !document.pointerLockElement)
    $('scene').setPointerCapture(e.pointerId);
};
$('scene').onpointermove = (e) => {
  if (dragId !== e.pointerId || document.pointerLockElement || modal || me?.exit) return;
  if (e.pointerType === 'mouse' && !(e.buttons & 1)) return;
  const pt = pointer(e);
  const dx = pt.x - px,
    dy = pt.y - py;
  if (!dragMoved) {
    if (Math.hypot(dx, dy) < 3.5) return;
    dragMoved = true;
    px = pt.x;
    py = pt.y;
    return;
  }
  turn(dx, dy, e.pointerType !== 'mouse');
  px = pt.x;
  py = pt.y;
};
function endLook(e) {
  if (e.pointerId === dragId) {
    dragId = null;
    dragMoved = false;
  }
}
window.addEventListener('pointerup', endLook);
window.addEventListener('pointercancel', endLook);
const stick = $('stick'),
  knob = $('knob'),
  stickAim = $('stickAim'),
  zone = $('stickArea');
let cx = 0,
  cy = 0,
  rad = 74,
  stickMax = 52;
function shapeTouchDirection(dx, dy, radius, prevX, prevY) {
  const raw = stickDirection(dx, -dy, radius, prevX, prevY);
  if (!raw.x && !raw.z) return raw;
  const angle = Math.atan2(raw.x, raw.z);
  const absA = Math.abs(angle);
  let adjusted = angle;
  // Soft forward stabilization compensates for natural left-thumb arc on phones
  // while keeping smooth 360-degree analog steering outside the small center cone.
  if (absA < 0.384) {
    const cone = 0.175;
    if (absA <= cone) adjusted = 0;
    else {
      const t = (absA - cone) / (0.384 - cone);
      adjusted = Math.sign(angle) * t * t * (3 - 2 * t) * absA;
    }
  } else {
    for (const axis of [Math.PI / 2, -Math.PI / 2, Math.PI, -Math.PI]) {
      const diff = Math.atan2(Math.sin(angle - axis), Math.cos(angle - axis));
      const absD = Math.abs(diff);
      if (absD < 0.24) {
        const cone = 0.105;
        if (absD <= cone) adjusted = axis;
        else {
          const t = (absD - cone) / (0.24 - cone);
          adjusted = axis + Math.sign(diff) * t * t * (3 - 2 * t) * absD;
        }
        break;
      }
    }
  }
  return { x: Math.sin(adjusted), z: Math.cos(adjusted) };
}
function stickMove(e) {
  if (e.pointerId !== stickId) return;
  const pt = pointer(e),
    dx = pt.x - cx,
    dy = pt.y - cy,
    dist = Math.hypot(dx, dy),
    move = shapeTouchDirection(dx, dy, rad, stickX, stickY);
  const started = !!(stickX || stickY) !== !!(move.x || move.z);
  stickX = move.x;
  stickY = move.z;
  const moving = !!(stickX || stickY);
  const travel = Math.min(dist, stickMax);
  if (moving) {
    knob.style.transform =
      'translate(' + (stickX * travel).toFixed(1) + 'px,' + (-stickY * travel).toFixed(1) + 'px)';
    const deg = (Math.atan2(stickX, stickY) * 180) / Math.PI;
    stickAim.style.opacity = '1';
    stickAim.style.transform = 'rotate(' + deg.toFixed(1) + 'deg)';
  } else {
    const micro = dist ? Math.min(dist, stickMax * 0.2) / dist : 0;
    knob.style.transform =
      'translate(' + (dx * micro).toFixed(1) + 'px,' + (dy * micro).toFixed(1) + 'px)';
    stickAim.style.opacity = '0';
  }
  stick.classList.toggle('moving', moving);
  if (started || performance.now() - stamp > 15) input();
}
zone.onpointerdown = (e) => {
  if (stickId != null || chatting || modal || me?.exit) return;
  e.preventDefault();
  e.stopPropagation();
  stick.style.transform = '';
  const b = stick.getBoundingClientRect(),
    pt = pointer(e);
  const size = Math.max(b.width, b.height) || 140;
  const baseCenter = pointer({ clientX: b.left + b.width / 2, clientY: b.top + b.height / 2 });
  // Always anchor neutral origin at exact touchdown point so pushing straight up is always pure forward.
  cx = pt.x;
  cy = pt.y;
  rad = size * 0.5;
  stickMax = size * 0.36;
  stick.style.transform =
    'translate(' + (cx - baseCenter.x).toFixed(1) + 'px,' + (cy - baseCenter.y).toFixed(1) + 'px)';
  knob.style.transform = '';
  stickAim.style.opacity = '0';
  stickX = stickY = 0;
  stick.classList.add('active');
  stick.classList.remove('moving');
  stickId = e.pointerId;
  zone.setPointerCapture(stickId);
};
zone.onpointermove = stickMove;
zone.onlostpointercapture =
  zone.onpointercancel =
  zone.onpointerup =
    (e) => {
      if (e.pointerId === stickId) {
        stickId = null;
        stickX = stickY = 0;
        stick.style.transform = knob.style.transform = '';
        stickAim.style.opacity = '0';
        stickAim.style.transform = '';
        stick.classList.remove('moving', 'active');
        input();
      }
    };
$('leap').onpointerdown = (e) => {
  if (chatting || modal || me?.exit) return;
  e.preventDefault();
  e.stopPropagation();
  jump = true;
  input();
};
function hideTitle() {
  clearTimeout(titleTimer);
  $('stageTitle').hidden = true;
}
function chineseNumber(n) {
  return (n >= 10 ? '十' : '') + ('一二三四五六七八九'[(n % 10) - 1] || '');
}
function showTitle(level) {
  hideTitle();
  unlock();
  $('stageNumber').textContent = '第' + chineseNumber(level.n) + '关';
  $('stageName').textContent = level.name;
  $('stageTitle').hidden = false;
  titleTimer = setTimeout(hideTitle, 3000);
}
$('skipTitle').onclick = () => {
  hideTitle();
  $('scene').focus({ preventScroll: true });
};

function roster() {
  const key = JSON.stringify([
    frame.uses,
    frame.roster.map((p) => [
      p.id,
      p.n,
      p.down,
      p.done,
      p.help,
      !!LEVELS[p.n - 1].boards[p.floor]?.solo,
    ]),
  ]);
  if (key === lastRoster) return;
  lastRoster = key;
  $('people').replaceChildren();
  $('labels').replaceChildren();
  $('count').textContent = '队伍 ' + frame.roster.length;
  $('charges').textContent = '召唤 ' + frame.uses + '/3';
  const help = [];
  for (const q of frame.roster) {
    const own = q.id === me.id,
      el = document.createElement('div');
    el.className = 'mate' + (own ? ' self' : '') + (q.down ? ' red' : '');
    const a = document.createElement('span'),
      b = document.createElement('span');
    a.textContent = q.name + (own ? '（我）' : '');
    b.textContent = (q.down ? '倒地 · ' : q.done ? '通关 · ' : '') + pad(q.n) + ' 关';
    el.append(a, b);
    if (!own && q.n < me.n && frame.uses > 0 && !me.done) {
      const btn = document.createElement('button');
      btn.textContent = '召唤';
      btn.onclick = () => send({ type: 'invite', id: q.id });
      el.append(btn);
    }
    $('people').append(el);
    if (q.help) help.push(q.name + ' · ' + pad(q.n) + ' 关　快来救救我！');
    if (q.n === me.n) {
      const label = document.createElement('div');
      label.id = 'label' + q.id;
      label.textContent =
        q.name +
        (q.help
          ? '　快来救救我！'
          : q.down
            ? '　待救援'
            : LEVELS[q.n - 1].boards[q.floor]?.solo
              ? '　单人板已占用'
              : '');
      const bubble = document.createElement('span');
      bubble.className = 'speech';
      bubble.hidden = true;
      label.prepend(bubble);
      if (own) label.classList.add('self');
      if (q.down) label.classList.add('distress');
      $('labels').append(label);
    }
  }
  $('sos').textContent = help.join('　 /　 ');
}
function snapshot(data) {
  const initial = !frame,
    wasDown = !!me?.down;
  const prev = frame?.critters,
    wasExiting = !!me?.exit;
  const previousLevel = me?.n;
  frame = data;
  me = frame.roster.find((q) => q.id === data.id);
  received = performance.now();
  if (me.exit && !wasExiting) {
    hideTitle();
    if (chatting) chat(false);
    if (modal) dialog('');
    resetInput();
    view.exitPitch = pitch;
  }
  $('play').classList.toggle('descending', !!me.exit);
  if (wasExiting && !me.exit) fadeStart = received;
  if (rev === frame.revision && prev) audio.companions(frame.critters, prev, me, yaw);
  if (rev !== frame.revision) {
    rev = frame.revision;
    yaw = 0;
    pitch = -0.265;
    tipTime = received + 6200;
    resetInput();
    $('level').textContent = pad(me.n);
    $('location').textContent = LEVELS[me.n - 1].name;
    if (initial || me.n !== previousLevel || me.floor === -1) showTitle(LEVELS[me.n - 1]);
  }
  if (!wasDown && me.down) {
    if (chatting) chat(false);
    unlock();
    dialog('');
    waitHelp(false);
  }
  if (me.done && modal !== 'win') dialog('win');
  else if (!me.done && modal === 'win') dialog('');
  if (frame.invite?.id && pendingInvite !== frame.invite.id) {
    unlock();
    audio.fx('help');
  }
  pendingInvite = frame.invite?.id;
  $('invite').hidden = !pendingInvite;
  if (pendingInvite) {
    const q = frame.roster.find((o) => o.id === pendingInvite);
    if (q)
      $('invite').firstElementChild.textContent =
        q.name +
        ' 召唤你前往第 ' +
        q.n +
        ' 关（' +
        Math.ceil(frame.invite.until - frame.t) +
        ' 秒）';
  }
  $('death').hidden = !me.down;
  $('play').classList.toggle('down', !!me.down);
  $('play').classList.toggle('wet', me.wet && !me.down);
  if (me.down) {
    $('seconds').textContent = Math.max(0, Math.ceil(120 - frame.t + me.down));
    $('help').disabled = me.help;
    $('help').textContent = me.help ? '已发出求救' : '发起求救';
  }
  if (!me.wet || me.down) audio.silence();
  roster();
  const p = me.saving ? frame.roster.find((q) => q.id === me.saving) : me.by ? me : null;
  $('progress').hidden = !p;
  if (p) {
    $('progress').querySelector('strong').textContent =
      (p === me ? '队友正在救援' : '正在救援 ' + p.name) +
      ' · ' +
      Math.max(0, 3 - p.progress).toFixed(1) +
      ' 秒';
    $('progress').querySelector('i').style.width = (100 * p.progress) / 3 + '%';
  }
  if (initial) raf = requestAnimationFrame(tick);
}
function hud(now, t) {
  const l = LEVELS[me.n - 1],
    { left, dx, dz } = navigation(l, me, DOOR);
  const metersText = '出口 ' + Math.ceil(left) + ' m';
  if ($('meters').textContent !== metersText) $('meters').textContent = metersText;
  const heading = Math.atan2(dx, dz) - yaw;
  const off = Math.atan2(Math.sin(heading), Math.cos(heading));
  const dirLeft = (48 + clamp(off / 1.22, -1, 1) * 45).toFixed(2) + '%';
  if ($('direction').style.left !== dirLeft) $('direction').style.left = dirLeft;
  $('look').hidden =
    touch ||
    chatting ||
    !!document.pointerLockElement ||
    !!me.down ||
    !!modal ||
    now < tipTime ||
    !!frame.invite;
  $('keys').hidden = chatting || !!me.down || !$('look').hidden || now > tipTime + 4000;
  const crack = frame.cracks.find((a) => a[0] === me.floor);
  let warning = '',
    hint = '';
  if (!me.down) {
    if (me.wet) {
      warning = '落水 · ' + l.hunterName + '正在靠近';
      hint = '靠近木板，起跳脱险';
      if (l.hunterKind === 'bride') {
        warning =
          {
            rise: '唢呐响起 · 红轿浮出水面',
            chase: '红轿正在追你',
            open: '轿帘开了 · 快跳！',
            strike: '新娘出轿！',
          }[frame.hunter.mode] || warning;
        hint = '跳回木板或岸上就能脱险';
      }
    } else if (crack) warning = '木板断裂，快跳！';
    else if (frame.slow > t) warning = '淤泥减速 · ' + (frame.slow - t).toFixed(1) + ' 秒';
    if (me.floor === -2) hint = '走到中央的发光门前，沿楼梯下行';
    if (l.boards[me.floor]?.solo) hint = '单人板 · 仅容一人站立';
    if (!hint && now < tipTime) hint = l.hint;
  }
  if (previousHint !== hint) {
    $('hint').textContent = hint;
    previousHint = hint;
  }
  if ($('alert').textContent !== warning) $('alert').textContent = warning;
  for (const [id, m] of recent) if (t - m.t > 5.5) recent.delete(id);
  for (const q of frame.roster) {
    if (q.n !== me.n) continue;
    const label = $('label' + q.id);
    if (!label) continue;
    if ((q.id === me.id && !view.third) || q.done || (q.exit && q.z > l.end + DOOR)) {
      label.hidden = true;
      continue;
    }
    const body = view.players?.get(q.id);
    const top = q.avatar === 'peach' ? 1.48 : 2.08;
    const p = view.project(
      body?.position.x ?? q.x,
      q.down ? 1.0 : (body?.position.y ?? q.y) + top,
      body ? -body.position.z : q.z,
    );
    const bubble = label.firstElementChild,
      entry = recent.get(q.id);
    bubble.hidden = !entry || entry.n !== me.n;
    if (!bubble.hidden && bubble.textContent !== entry.text) bubble.textContent = entry.text;
    label.hidden = !p || Math.hypot(q.x - me.x, q.z - me.z) > l.range;
    if (!label.hidden) {
      label.style.left = p[0] + 'px';
      label.style.top = p[1] + 'px';
    }
  }
}
function tick(now) {
  if (!playing || !frame) return;
  raf = requestAnimationFrame(tick);
  const dt = last ? Math.min(0.12, (now - last) / 1000) : 0.016;
  last = now;
  const t = frame.t + clamp((now - received) * 0.001, 0, 0.125);
  yaw += dt * 1.98 * (keys.has('ArrowRight') - keys.has('ArrowLeft'));
  pitch = clamp(pitch + dt * 1.55 * (keys.has('ArrowUp') - keys.has('ArrowDown')), -1.32, 1.12);
  if (now - stamp > 24) input();
  // Render between 20 Hz snapshots without extending movement during a stalled link.
  const lead = clamp(t - frame.t, 0, 0.051);
  const eye = { ...me, x: me.x + me.vx * lead, z: me.z + me.vz * lead, y: me.y + me.vy * lead };
  if (me.exit) {
    const age = t - me.exit.start;
    Object.assign(eye, exitPose(me.exit, LEVELS[me.n - 1], t));
    yaw = eye.yaw;
    const f = clamp(age / 0.92, 0, 1);
    pitch = view.exitPitch + (-0.48 - view.exitPitch) * f * f * (3 - 2 * f);
    $('blackout').style.opacity = exitFade(age);
  } else {
    $('blackout').style.opacity = clamp(1 - (now - fadeStart) / 720, 0, 1);
  }
  view.greeting = greetings.update(frame, eye, t, yaw);
  view.draw(frame, eye, dt, t, yaw, pitch);
  const quote = $('doubaoLine');
  quote.hidden = !view.greeting;
  if (view.greeting) {
    const { name, line, kind } = view.greeting;
    if (quote.dataset.kind !== kind) {
      quote.dataset.kind = kind;
      quote.querySelector('strong').textContent = name;
      $('words').textContent = line;
    }
    const speaker = view.critters?.get(view.greeting.id);
    const pt =
      speaker && view.project(speaker.position.x, speaker.position.y + 0.92, -speaker.position.z);
    const margin = quote.offsetWidth / 2 + 9;
    const inControls =
      touch &&
      pt &&
      pt[1] > view.height * 0.46 &&
      (pt[0] - margin < view.width * 0.32 || pt[0] + margin > view.width * 0.72);
    const fits =
      pt &&
      !inControls &&
      pt[0] > margin &&
      pt[0] < view.width - margin &&
      pt[1] > 0.24 * view.height &&
      pt[1] < (view.height > view.width ? 0.69 : 0.8) * view.height;
    quote.classList.toggle('fixedLine', !fits);
    quote.style.left = fits ? pt[0] + 'px' : '50%';
    quote.style.top = fits ? pt[1] + 'px' : view.height > view.width ? '70%' : '76%';
  }
  hud(now, t);
  if (audio.on && audio.stage !== LEVELS[me.n - 1]) audio.score(LEVELS[me.n - 1]);
  audio.update(me, frame.hunter, now, yaw);
}
