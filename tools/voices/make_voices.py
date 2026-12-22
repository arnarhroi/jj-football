#!/usr/bin/env python3
"""Record the commentary clips with the Kokoro neural voice (Apache-2.0).

Setup (once):
  pip install kokoro-onnx praat-parselmouth numpy   # also needs ffmpeg and node
  download kokoro-v1.0.onnx and voices-v1.0.bin from
  https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0
Run from the repository root:
  python3 tools/voices/make_voices.py <folder with the two model files>
Only missing clips are recorded; clips no longer used are deleted.
"""
import hashlib, json, pathlib, subprocess, sys
import numpy as np
import parselmouth
from parselmouth.praat import call
from kokoro_onnx import Kokoro

ROOT = pathlib.Path(__file__).resolve().parents[2]
OUT = ROOT / 'voice'
VOICES = {'lead': 'bm_george', 'co': 'bm_fable'}
# Delivery of a TV football commentator:
#   speed: speaking pace; lift: how much higher the voice goes; swing: how much wider the pitch moves;
#   stretch: how long the middle of the call is drawn out; loud: level
STYLES = {
    'calm':  dict(speed=1.08, lift=1.04, swing=1.3,  stretch=1.0, loud=0.13),
    'hot':   dict(speed=1.14, lift=1.25, swing=1.55, stretch=1.0, loud=0.19),
    'shout': dict(speed=0.95, lift=1.55, swing=1.5,  stretch=1.9, loud=0.24),
}
# studio microphone and stadium: cut rumble, add presence, compress, faint slap-back echo
BROADCAST = ('highpass=f=95,equalizer=f=3000:t=q:w=1:g=4,equalizer=f=220:t=q:w=1:g=-2,'
             'acompressor=threshold=0.12:ratio=3.5:attack=4:release=90:makeup=1.6,'
             'aecho=0.9:0.9:38:0.10,alimiter=limit=0.95')
# spellings that only affect pronunciation
SAY = {'Mbappé': 'Mbappay', 'Saka': 'Sahka', 'Isak': 'Eesak'}


def perform(audio, rate, st, shout):
    """Reshape pitch and timing (PSOLA), so a read line sounds called."""
    snd = parselmouth.Sound(audio.astype(np.float64), sampling_frequency=rate)
    dur = snd.duration
    if dur < 0.2:
        return audio
    man = call(snd, 'To Manipulation', 0.01, 60, 400)
    tier = call(man, 'Extract pitch tier')
    n = int(call(tier, 'Get number of points'))
    if n < 2:
        return audio
    points = [(call(tier, 'Get time from index', i), call(tier, 'Get value at index', i)) for i in range(1, n + 1)]
    median = float(np.median([f for _, f in points]))
    new = call('Create PitchTier', 'p', 0, dur)
    for t, f in points:
        u = t / dur
        # a shout climbs quickly, holds, then falls away at the very end
        arc = (1 + 0.22 * np.sin(np.pi * min(1, u * 1.15))) if shout else 1.0
        target = median * st['lift'] * (f / median) ** st['swing'] * arc
        call(new, 'Add point', t, float(min(380, max(70, target))))
    call([new, man], 'Replace pitch tier')
    if st['stretch'] != 1:
        d = call('Create DurationTier', 'd', 0, dur)
        for u, k in ((0.0, 1.0), (0.2, 1.0), (0.3, st['stretch']), (0.7, st['stretch']), (0.8, 1.0), (1.0, 1.0)):
            call(d, 'Add point', u * dur, k)
        call([d, man], 'Replace duration tier')
    return call(man, 'Get resynthesis (overlap-add)').values[0].astype(np.float32)


def record(k, clip):
    st = STYLES[clip['style']]
    loud, shout = st['loud'], clip['style'] == 'shout'
    text = clip['text']
    for written, spoken in SAY.items():
        text = text.replace(written, spoken)
    if clip['style'] != 'calm' and text[-1] in '.,':
        text = text[:-1] + '!'
    audio, rate = k.create(text, voice=VOICES[clip['voice']], speed=st['speed'], lang='en-gb')
    # trim silence so clips join naturally
    idx = np.where(np.abs(audio) > 0.01)[0]
    if len(idx):
        audio = audio[max(0, idx[0] - int(rate * 0.015)): idx[-1] + int(rate * 0.06)]
    audio = perform(audio, rate, st, shout)
    # even out the level, with a soft limiter
    rms = np.sqrt(np.mean(audio ** 2)) or 1
    audio = np.tanh(audio * (loud / rms) * 1.1).astype(np.float32)
    name = hashlib.sha1(clip['id'].encode()).hexdigest()[:12] + '.mp3'
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'f32le', '-ar', str(rate), '-ac', '1', '-i', '-',
                    '-af', BROADCAST, '-ar', '24000', '-b:a', '40k', str(OUT / name)], input=audio.tobytes(), check=True)
    return name


def main(models):
    models = pathlib.Path(models)
    clips = json.loads(subprocess.check_output(['node', str(ROOT / 'tools/voices/list_clips.mjs')]))
    OUT.mkdir(exist_ok=True)
    manifest_path = OUT / 'manifest.json'
    old = json.loads(manifest_path.read_text()) if manifest_path.exists() else {}
    k = Kokoro(str(models / 'kokoro-v1.0.onnx'), str(models / 'voices-v1.0.bin'))
    manifest = {}
    for i, c in enumerate(clips, 1):
        have = old.get(c['id'])
        manifest[c['id']] = have if have and (OUT / have).exists() else record(k, c)
        if i % 200 == 0:
            print(f'{i}/{len(clips)}', flush=True)
    for f in OUT.glob('*.mp3'):
        if f.name not in manifest.values():
            f.unlink()
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, separators=(',', ':'), sort_keys=True))
    print(f'done: {len(manifest)} clips')


if __name__ == '__main__':
    main(sys.argv[1])
