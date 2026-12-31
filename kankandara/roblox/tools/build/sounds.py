"""첫째 밤과 로비에 쓰는 소리만 골라 OGG로 옮긴다. 비슷한 소리는 하나만 두고 재생 속도로 바꾼다.
이어지는 소리는 웹판의 반복 구간(loops.json)만 잘라 파일 전체가 이음매 없이 돌게 한다. 쓰는 법: python sounds.py"""
import json, os, subprocess, sys, tempfile, shutil
H = os.path.dirname(os.path.abspath(__file__)); A = H + '/../../../assets/snd/'; O = H + '/../../sounds/'; os.makedirs(O, exist_ok=True); W = tempfile.mkdtemp() + '/'; L = {k: v['l'] for k, v in json.load(open(A + 'loops.json')).items()}
# 웹판의 소리 스크립트를 그대로 돌리되, 출처를 낱개로 확인할 수 없는 녹음(g)만 synth.py의 합성으로 바꾸고 무손실로 받는다
src = open(H + '/../../../tools/snd.py').read(); G = "g=lambda n,r=1:rd(f'{SRC}/g_{n}.mp3',r); "; assert G in src and "'libmp3lame','-b:a',f'{br}k'" in src
src = src.replace(G, 'from synth import make as g; ').replace("'libmp3lame','-b:a',f'{br}k'", "'flac'").replace('.mp3\']', ".flac']").replace("{OUT}/{n}.mp3')//", "{OUT}/{n}.flac')//"); open(W + 'snd.py', 'w').write(src)
subprocess.run([sys.executable, W + 'snd.py', W, H + '/../../../../giil/snd', W + 'out'], check=True, env={**os.environ, 'PYTHONPATH': H}, stdout=subprocess.DEVNULL); A = H + '/../../../assets/snd/'
NEW = {'amb_night1', 'click', 'climb', 'grab', 'heart', 'lid', 'mbreath', 'pant', 'paper', 'scream', 'snag'}  # 녹음이 섞여 있어 다시 만든 것. 나머지는 tools/snd.py가 합성한 웹판 소리 그대로
LP = {'mbreath': 2600, 'pant': 3200, 'paper': 5000, 'snag': 6000, 'climb': 7000}
# 이름: (원본, 크기, 반복, 어디서, 재생 속도 범위, 대신하는 웹판 소리)
N = {
 'title': ('title', .62, 1, '로비 음악', None, []), 'amb_night1': ('amb_night1', .62, 1, '첫째 밤 숲, 로비 바탕(.30)', None, []), 'dread': ('dread', .20, 1, '첫째 밤: 방울이 멎은 뒤', None, []), 'tense': ('tense', .16, 1, '첫째 밤: 나무 뒤의 얼굴을 본 뒤', None, []), 'chase1': ('chase1', .58, 1, '첫째 밤 추격', None, []),
 'bell_s': ('bell_s0', 1, 0, '작은 방울: 줄, 상자 가장자리', [.92, 1.12], ['bell_s0', 'bell_s1', 'bell_s2']), 'bell_m': ('bell_m0', 1, 0, '가운데 방울: 단추, 줄, 울타리', [.9, 1.15], ['bell_m0', 'bell_m1', 'bell_m2']), 'bell_b': ('bell_b0', 1.6, 0, '큰 방울 기둥', [.93, 1.08], ['bell_b0', 'bell_b1']),
 'panic': ('panic', 2.0, 0, '울타리의 방울이 한꺼번에 운다', None, []), 'scream': ('scream', .8, 0, '추격이 시작될 때, 잡힐 때. 멀리서는 고음을 깎아 쓴다', [.94, 1.05], ['scream', 'scream_far']), 'mbreath': ('mbreath', 1.7, 0, '괴물 숨소리', [.92, 1.08], []), 'moan': ('moan', 1.2, 0, '괴물 신음', [.8, 1.05], ['moan', 'moan2']), 'grab': ('grab', .9, 0, '잡힘', None, []), 'low': ('low', .7, 0, '낮게 깔리는 울림: 장면이 바뀔 때', None, []), 'seen': ('seen', .7, 0, '얼굴과 눈이 마주쳤을 때(본인에게만)', None, []), 'rise': ('rise', .7, 0, '추격 직전에 차오르는 소리', None, []),
 'drag': ('drag0', 1.5, 0, '사당 쪽에서 무언가를 끄는 소리', [.92, 1.04], ['drag0', 'drag1']), 'tap': ('tap0', 1.3, 0, '여러 손이 나무를 짚는 소리', [.9, 1.12], ['tap0', 'tap1']), 'snap': ('snap0', 1, 0, '나뭇가지 부러지는 소리', [.85, 1.2], ['snap0', 'snap1', 'snap2', 'snap3']),
 'leaf': ('leaf0', .3, 0, '낙엽 발소리', [.82, 1.22], ['leaf0', 'leaf1', 'leaf2', 'leaf3', 'leaf4']), 'soil': ('soil0', .3, 0, '흙길 발소리', [.82, 1.22], ['soil0', 'soil1', 'soil2', 'soil3']), 'stick': ('stick0', .8, 0, '나무 막대', [.74, 1.1], ['stick0', 'stick1', 'stick2']),
 'lid': ('lid', .8, 0, '상자 뚜껑', None, []), 'set': ('set', .9, 0, '막대가 자리에 놓임, 잠금', None, []), 'drop': ('drop', .9, 0, '막대를 떨어뜨림', None, []), 'climb': ('climb', .9, 0, '울타리를 넘을 때', [.95, 1.1], []), 'snag': ('snag', 1, 0, '줄에 걸림', None, []), 'land': ('land', .7, 0, '뛰어내림', None, []), 'cloth': ('cloth', .7, 0, '옷자락, 업고 일으킴', None, []), 'strain': ('strain', .6, 0, '버티는 숨', None, []),
 'pant': ('pant', .42, 0, '숨이 찰 때', None, []), 'heart': ('heart', .9, 0, '괴물이 가까울 때(본인에게만)', None, []), 'paper': ('paper', .5, 0, '종이 부적', None, []), 'click': ('click', .35, 0, '손전등, 단추', None, []), 'ok': ('ok', .35, 0, '단추를 눌렀을 때', None, []), 'truck': ('truck', .8, 0, '아버지의 트럭', None, []),
}
SKIP = ['tock', 'latch']  # 게임이 쓰지 않는다
OLD = {n: v for n, v in json.load(open(O + 'sounds.json', encoding='utf8'))['sounds'].items() if n not in N}  # 이튿날부터 쓰는 소리는 later.html이 만든다. 목록만 그대로 둔다
for f in os.listdir(O):
    if f.endswith('.ogg'): os.remove(O + f)
out = {'sounds': {}, 'later': {n: '게임이 쓰지 않아 옮기지 않았다(assets/snd/%s.mp3)' % n for n in SKIP}}; tot = 0
for n, (src, vol, loop, use, rate, rep) in N.items():
    a = ['-af', f'atrim=start={L[src][0]}:end={L[src][1]},asetpts=PTS-STARTPTS'] if loop else ['-af', 'silenceremove=start_periods=1:start_threshold=-55dB:start_silence=0.004']
    if src in LP: a[1] += f',lowpass=f={LP[src]}'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', W + 'out/' + src + '.flac' if src in NEW else A + src + '.mp3', *a, '-ar', '44100', '-c:a', 'libvorbis', '-q:a', '5', '-map_metadata', '-1', O + n + '.ogg'], check=True); d, c = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration:stream=channels', '-of', 'csv=p=0', O + n + '.ogg'], capture_output=True, text=True).stdout.split()[::-1]; tot += os.path.getsize(O + n + '.ogg')
    out['sounds'][n] = {'file': n + '.ogg', 'use': use, 'volume': vol, 'looped': bool(loop), 'seconds': round(float(d), 2), 'channels': int(c), **({'rate': rate} if rate else {}), **({'replaces': rep} if rep else {}), 'source': 'tools/snd.py + roblox/tools/build/synth.py' if src in NEW else 'assets/snd/' + src + '.mp3'}
out['sounds'].update(OLD); json.dump(out, open(O + 'sounds.json', 'w'), ensure_ascii=False, indent=1)
q = lambda s: json.dumps(s, ensure_ascii=False); T = '--!nocheck\n-- 소리 목록. id는 노트북에서 올린 뒤 tools/setup이 채운다(Assets.luau). 자동으로 만든 파일이다(tools/build/sounds.py)\nreturn {\n' + ''.join(f'\t{n} = {{ volume = {v["volume"]}, looped = {str(v["looped"]).lower()}, rate = ' + ('{ %g, %g }' % tuple(v['rate']) if 'rate' in v else 'nil') + f', use = {q(v["use"])} }},\n' for n, v in out['sounds'].items()) + '}\n'
open(H + '/../../src/shared/kankandara/data/Sounds.luau', 'w').write(T); shutil.copytree(W + 'out', sys.argv[1], dirs_exist_ok=True) if len(sys.argv) > 1 else None; shutil.rmtree(W); print(len(N), '개', round(tot / 1e6, 2), 'MB')
