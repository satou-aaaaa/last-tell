# 使い方: last-tell-godot の一番上で python3 <この file>（#274 マージ後の main に当てる）
import re
p='tools/prepush.sh'; s=open(p).read()
if 'pick_python.sh 2>/dev/null) || PY=python3' not in s:
    s=s.replace('cd "$R" || exit 0\n','cd "$R" || exit 0\n# Windows の Git Bash では python3 が Store の空の入口（終わりの値 49）のことがある → 動く Python を選ぶ（2026-12-22 PC の push で JSON・py が全部 ❌ になった）\nPY=$(sh tools/pick_python.sh 2>/dev/null) || PY=python3\n',1)
head,rest=s.split('PY=python3\n',1)
rest='\n'.join(l if l.lstrip().startswith('#') else re.sub(r'(?<![\w"$-])python3 ', '"$PY" ', l) for l in rest.split('\n'))
open(p,'w').write(head+'PY=python3\n'+rest)
p='tools/check_ci_lanes.sh'; s=open(p).read()
a='# 6. 列の詰まりを見張る'
if 'python3 を直に呼んでいる' not in s:
    add='''# prepush.sh（Windows の git フックでも動く）は python3 を直に呼ばず pick_python.sh の "$PY"（2026-12-22 PC の push で Store の空の入口に当たり JSON・py が全部 ❌）
grep -vE '^ *#' "$R/tools/prepush.sh" 2>/dev/null | grep -qE '(^|[^A-Za-z_"$-])python3 ' && bad="$bad prepush.sh（python3 を直に呼んでいる。pick_python.sh の \\$PY に）"
'''
    s=s.replace(a,add+a,1); open(p,'w').write(s)
p='tools/voice/regen.sh'; s=open(p).read()
a='  "$exe" --host 127.0.0.1 --port "$port" >"$VH/$2.log" 2>&1 &\n'
if '殻が残る' not in s:
    s=s.replace(a,'  # エンジンは次の回・ほかの作業でも使うので、終わっても止めない。Git Bash では裏に回した exe ごとに\n  # 「sh.exe tools/voice/regen.sh」の名前の殻が残るが、中身は待ち受けのエンジン（2026-12-22：残った regen.sh 2 本と見えて調べた）\n'+a,1)
    a2='echo "✅ 声の作り直し：声の無い行 0'
    s=s.replace(a2,'echo "（VOICEVOX のエンジン 2 つは次の回のために動いたまま。処理の一覧では sh.exe tools/voice/regen.sh の名前で見える）"\n'+a2,1)
    open(p,'w').write(s)
p='tools/voice/README.md'; s=open(p).read()
a='CI（PC の自前ランナー）が動いている間に回すと'
if '包む殻' not in s:
    s=s.replace(a,'regen.sh が起こしたエンジン（VOICEVOX・Nemo）は、次の回のために終わっても動いたまま。Git Bash では、そのエンジンを包む殻が「sh.exe tools/voice/regen.sh」の名前で処理の一覧に残る（CPU 0。止めるとエンジンも落ちる）。regen.sh そのものは「✅ 声の作り直し」を出して終わっている（2026-12-22）。\n'+a,1)
    open(p,'w').write(s)
print('ok')
