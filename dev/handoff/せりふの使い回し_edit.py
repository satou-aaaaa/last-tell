import re,sys
SEP=r'[\s,\[\]]*'
CH=[
 ('BANTER_ASK',['タロウ','……はい。帰ります'],'ミサキ','えらい','えらいえらい。気をつけて帰りなよ'),
 ('BANTER_ASK',[],'ミサキ','えらい','言わなかったね。えらいよ、タロウ', 'ゲン','つまんねえなあ'),
 ('BANTER_ANY',['ケンジ','統計は今いいって'],'ヨシオ','……知らんけど','……まあ、統計も知らんけど'),
 ('BANTER_REACT',['ロク','ヨシオ'],'ヨシオ','……知らんけど','……黙ります。知らんけど'),
 ('BANTER_REACT',[],'ミナ','セキさんが！？','え、今のセキさんが？','セキ','……紳士も、たまには羽目を外すのさ',
     '……たまには、紳士の顔も休ませないとね'),
 ('BANTER_REACT',['カイ','くそ、待たれた'],'ソウゲン','……若いのう','……待つのも腕のうちじゃよ'),
 ('BANTER_REACT',[],'ミナ','ステージ、戻らなきゃ','そろそろ、ステージの時間','セキ','いい歌を頼むよ'),
 ('BANTER_REACT',['ケンジ','おいおい、タロウに負けてるぞ'],'ゲン','負けてねえ！今のは、譲ってやったんだ！','うるせえ！タロウに花を持たせてやったんだよ！'),
 ('BANTER_REACT',['ミヤコ','……取られたね'],'メイ','（英語で）書いておきます','（英語で）今の一手、覚えておきます'),
]
def pat(ctx,who,old,js,after=None):
  parts=[q(s,js) for s in ctx]+[q(who,js),'('+q(old,js)+')']
  if after: parts+= [q(after[0],js)]
  return SEP.join(parts)
def q(s,js): return (r"['\"]"+re.escape(s)+r"['\"]") if js else ('"'+re.escape(s)+'"')
def apply(path,js,exact):
  s=open(path).read(); n0=0
  for c in CH:
    f,ctx,who,old,new=c[:5]
    if not js and not path.endswith(f+'.json'): continue
    if len(c)==6+1 or len(c)==8:  # special forms
      pass
    if len(c)==7: after=(c[5],c[6])
    else: after=None
    if len(c)==8:  # two-line pair: who old, who2 old2 -> new, new2
      who2,old2,new2=c[5],c[6],c[7]
      rx=re.compile(q(who,js)+SEP+'('+q(old,js)+')'+SEP+q(who2,js)+SEP+'('+q(old2,js)+')')
      ms=list(rx.finditer(s))
      if exact and len(ms)<2: sys.exit(f'{path}: {c} found {len(ms)}')
      ms=ms[-1:] if exact else ms[1:]   # godot: last of the 2 copies; web: all but the first
      for m in reversed(ms):
        qt=s[m.start(1)]
        s=s[:m.start(2)]+qt+new2+qt+s[m.end(2):]
        s=s[:m.start(1)]+qt+new+qt+s[m.end(1):]
      n0+=len(ms); continue
    if after:
      rx=re.compile(q(who,js)+SEP+'('+q(old,js)+')'+SEP+r"(?=\]?"+SEP+q(after[0],js)+SEP+q(after[1],js)+')')
    else:
      rx=re.compile(SEP.join([q(x,js) for x in ctx]+[q(who,js),'('+q(old,js)+')']))
    ms=list(rx.finditer(s))
    if exact and len(ms)!=1: sys.exit(f'{path}: {c[:5]} found {len(ms)}')
    for m in reversed(ms):
      qt=s[m.start(1)]
      s=s[:m.start(1)]+qt+new+qt+s[m.end(1):]
    n0+=len(ms)
  open(path,'w').write(s); print(path,n0)
if sys.argv[1]=='godot':
  for f in ['BANTER_ASK','BANTER_ANY','BANTER_REACT']: apply(f'game/data/{f}.json',False,True)
else:
  apply('web/src/js/07_talk_banter.js',True,False)
