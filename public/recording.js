// Browser-side selection. A screen recording never leaves this device. Only the
// selected sound, in uncompressed PCM at its original speed, goes to the game host.
const $ = (id) => document.getElementById(id);
export const isHost = () => ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
export function sliceWave(input, from, to) {
  const sr = input.sampleRate;
  const start = Math.max(0, Math.round(from * sr)),
    stop = Math.min(input.length, Math.round(to * sr));
  const n = stop - start;
  if (!Number.isFinite(n) || n < sr * 0.4 || n > sr * 10) throw Error('请选取 0.4 至 10 秒的原声。');
  const bytes = new ArrayBuffer(44 + n * 2),
    wav = new DataView(bytes);
  function ascii(start, str) {
    for (let i = 0; i < str.length; i++) wav.setUint8(start + i, str.charCodeAt(i));
  }
  ascii(0, 'RIFF');
  wav.setUint32(4, n * 2 + 36, true);
  ascii(8, 'WAVEfmt ');
  wav.setUint32(16, 16, true);
  wav.setUint16(20, 1, true);
  wav.setUint16(22, 1, true);
  wav.setUint32(24, sr, true);
  wav.setUint32(28, 2 * sr, true);
  wav.setUint16(32, 2, true);
  wav.setUint16(34, 16, true);
  ascii(36, 'data');
  wav.setUint32(40, n * 2, true);
  const channels = Array.from({ length: input.numberOfChannels }, (_, i) => input.getChannelData(i));
  let peak = 0;
  for (let i = 0; i < n; i++) {
    let v = 0;
    for (const ch of channels) v += ch[start + i] / channels.length;
    peak = Math.max(peak, Math.abs(v));
    wav.setInt16(44 + 2 * i, Math.round(Math.max(-1, Math.min(1, v)) * 32767), true);
  }
  if (peak < 0.0003) throw Error('所选片段没有可听到的声音，请调整起止时间。');
  return bytes;
}
export class RecordingEditor {
  constructor(done) {
    const picker = $('voiceFile'),
      audio = $('listen');
    this.serial = 0;
    $('chooseClip').onclick = () => {
      this.silence();
      picker.click();
    };
    $('currentVoice').onclick = () => {
      if (!audio.paused) {
        this.silence();
        return;
      }
      this.silence();
      audio.src = '/doubao-voice';
      audio
        .play()
        .then(() => ($('currentVoice').textContent = '停止试听'))
        .catch(() => {
          $('voiceStatus').textContent = '无法试听，请检查音频文件。';
        });
    };
    picker.onchange = async () => {
      const file = picker.files[0];
      if (!file) return;
      const mark = ++this.serial;
      this.clear();
      const status = $('voiceStatus');
      status.textContent = '正在本机读取音轨…';
      try {
        if (file.size > 100 * 1024 * 1024) throw Error('请先将文件裁到 100 MB 以内。');
        const offline = new OfflineAudioContext(1, 1, 44100);
        const decoded = await offline.decodeAudioData(await file.arrayBuffer());
        if (mark !== this.serial) return;
        this.buffer = decoded;
        const duration = Math.floor(decoded.duration * 100) / 100;
        for (const id of ['clipStart', 'clipEnd']) $(id).max = duration;
        $('clipStart').value = 0;
        $('clipEnd').value = Math.min(10, duration);
        $('trim').hidden = false;
        this.waveform();
        this.update();
      } catch (e) {
        if (mark === this.serial)
          status.textContent = e.message?.startsWith('请先')
            ? e.message
            : '未能读取音轨。请尝试 MP3、WAV 或带声音的短录屏。';
      }
    };
    for (const id of ['clipStart', 'clipEnd']) {
      $(id).oninput = () => this.update();
    }
    $('tryVoice').onclick = () => {
      if (!this.bytes) return;
      if (!audio.paused) {
        this.silence();
        return;
      }
      if (!this.url) this.url = URL.createObjectURL(new Blob([this.bytes], { type: 'audio/wav' }));
      audio.src = this.url;
      audio
        .play()
        .then(() => ($('tryVoice').textContent = '停止试听'))
        .catch(() => {
          $('voiceStatus').textContent = '试听失败，请重新选择片段。';
        });
    };
    audio.onended = () => this.silence();
    $('useVoice').onclick = async () => {
      if (!this.bytes) return;
      const mark = this.serial;
      this.silence();
      for (const id of ['useVoice', 'voiceFile', 'clipStart', 'clipEnd']) $(id).disabled = true;
      try {
        const response = await fetch('/doubao-voice', {
          method: 'POST',
          headers: { 'Content-Type': 'audio/wav' },
          body: this.bytes,
        });
        if (!response.ok) throw Error();
        if (mark === this.serial) done();
      } catch {
        if (mark === this.serial)
          $('voiceStatus').textContent =
            '保存失败，请在开服电脑上通过 localhost 打开游戏并确认目录可写。';
      } finally {
        for (const id of ['useVoice', 'voiceFile', 'clipStart', 'clipEnd']) $(id).disabled = false;
      }
    };
  }
  async start() {
    const mark = ++this.serial;
    $('voiceStatus').textContent = '正在检查原声…';
    try {
      const res = await fetch('/doubao-voice', { method: 'HEAD', cache: 'no-store' });
      if (mark === this.serial)
        $('voiceStatus').textContent =
          res.status === 200
            ? res.headers.get('X-Voice-Source') === 'import'
              ? '正在使用已导入的录音。'
              : '正在使用内置普通话女声。'
            : '找不到录音，靠近时显示字幕。';
    } catch {
      if (mark === this.serial) $('voiceStatus').textContent = '等待连接开服电脑。';
    }
  }
  waveform() {
    const el = $('waveform'),
      ctx = el.getContext('2d'),
      w = el.width,
      h = el.height;
    const data = this.buffer.getChannelData(0),
      size = data.length / w;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#99d5ca';
    for (let i = 0; i < w; i++) {
      let peak = 0.005;
      for (let j = Math.floor(i * size); j < (i + 1) * size; j += Math.max(1, Math.floor(size / 460)))
        peak = Math.max(peak, Math.abs(data[j] || 0));
      const f = Math.min(1, Math.sqrt(peak) * 1.13);
      ctx.fillRect(i, (h * (1 - f)) / 2, 1, h * f);
    }
  }
  update() {
    const from = +$('clipStart').value,
      to = +$('clipEnd').value;
    this.silence();
    $('fromTime').textContent = from.toFixed(2) + ' 秒';
    $('toTime').textContent = to.toFixed(2) + ' 秒';
    const mark = $('highlight');
    mark.style.left = (100 * from) / this.buffer.duration + '%';
    mark.style.width = (100 * Math.max(0, to - from)) / this.buffer.duration + '%';
    try {
      this.bytes = sliceWave(this.buffer, from, to);
      $('voiceStatus').textContent = '已选 ' + (to - from).toFixed(2) + ' 秒，请试听并确认台词。';
    } catch (e) {
      this.bytes = null;
      $('voiceStatus').textContent = e.message;
    }
    $('useVoice').disabled = $('tryVoice').disabled = !this.bytes;
  }
  silence() {
    if ($('listen').hasAttribute('src')) {
      $('listen').pause();
      $('listen').removeAttribute('src');
    }
    if (this.url) {
      URL.revokeObjectURL(this.url);
      this.url = null;
    }
    $('currentVoice').textContent = '试听当前配音';
    $('tryVoice').textContent = '试听片段';
  }
  clear() {
    this.silence();
    this.buffer = this.bytes = null;
    $('trim').hidden = true;
  }
  close() {
    this.serial++;
    this.clear();
    $('voiceFile').value = '';
  }
}
