# Machine transcription of narration WAVs with Whisper base.en (offline, sherpa-onnx), compared word by word with the script.
import sys, json, re, difflib, numpy as np, soundfile as sf, sherpa_onnx
D='/home/claude/video/asr/sherpa-onnx-whisper-base.en/'
rec=sherpa_onnx.OfflineRecognizer.from_whisper(encoder=D+'base.en-encoder.int8.onnx', decoder=D+'base.en-decoder.int8.onnx', tokens=D+'base.en-tokens.txt', language='en', task='transcribe', num_threads=2)
norm=lambda t: re.sub(r"[^a-z0-9 ]"," ",t.lower().replace('£','').replace('&',' and ')).split()
def tr(path):
    a,sr=sf.read(path,dtype='float32');
    if a.ndim>1: a=a.mean(1)
    if sr!=16000:
        import scipy.signal as ss; a=ss.resample_poly(a,16000,sr).astype('float32')
    out=[]; step=16000*25
    for i in range(0,len(a),step):
        s=rec.create_stream(); s.accept_waveform(16000,a[i:i+step]); rec.decode_stream(s); out.append(s.result.text.strip())
    return ' '.join(out)
proj=sys.argv[1]; narr=json.load(open(proj+'/narration.json')); bad=0
for seg in narr:
    got=tr(f"{proj}/audio/{seg['id']}.wav"); ref=seg['caption']
    a,b=norm(ref),norm(got); sm=difflib.SequenceMatcher(None,a,b); ratio=sm.ratio()
    diffs=[(' '.join(a[i1:i2]),' '.join(b[j1:j2])) for op,i1,i2,j1,j2 in sm.get_opcodes() if op!='equal']
    print(f"{seg['id']:<11} match {ratio:.2f}  differences: {diffs[:8]}")
    print(f"            heard: {got[:300]}")
