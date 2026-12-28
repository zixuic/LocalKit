import fs from 'node:fs'
import path from 'node:path'
import { runFfmpeg, spawnProcess } from '../../../server/process-util.mjs'

export async function run({ options, inDir, outDir, config, engineManager, signal, onProgress }) {
  const text = String(options?.text || '').trim()
  if (!text) throw new Error('Teks tidak boleh kosong.')
  if (text.length > 20000) throw new Error('Panjang teks maksimum 20.000 karakter.')

  const format = options?.format === 'mp3' ? 'mp3' : 'wav'
  const rate = Math.max(-10, Math.min(10, Number.parseInt(options?.rate || '0', 10)))
  const volume = Math.max(0, Math.min(100, Number.parseInt(options?.volume || '100', 10)))
  const voiceChoice = String(options?.voice || '').trim()
  let engine = String(options?.engine || 'auto')

  const caps = engineManager.capabilities || {}
  if (engine === 'auto') {
    if (caps.piper && engineManager.getPiperModels().length > 0) engine = 'piper'
    else if (caps.sapi) engine = 'sapi'
    else if (caps.espeak) engine = 'espeak'
    else throw new Error('Tidak ada engine TTS offline yang tersedia.')
  }

  const textFile = path.join(inDir, 'input.txt')
  fs.writeFileSync(textFile, text, 'utf8')
  const wavPath = path.join(outDir, 'tts.wav')

  onProgress?.(20, `Menyintesis suara (${engine})...`)

  if (engine === 'piper') {
    const models = engineManager.getPiperModels()
    const picked = models.find((m) => m.id === voiceChoice) || models[0]
    if (!picked) throw new Error('Model suara Piper (.onnx) belum tersedia di folder models/piper/.')
    const pyBin = engineManager.getPythonBin()
    const lengthScale = Math.max(0.5, Math.min(2.0, 1.0 - rate * 0.05)).toFixed(2)
    await spawnProcess(
      pyBin,
      [
        '-c',
        'import sys, subprocess; txt=open(sys.argv[1],encoding="utf-8").read(); subprocess.run([sys.executable,"-m","piper","--model",sys.argv[2],"--output_file",sys.argv[3],"--length_scale",sys.argv[4]], input=txt.encode("utf-8"), check=True)',
        textFile,
        picked.path,
        wavPath,
        lengthScale,
      ],
      { signal, env: { PYTHONUTF8: '1' } }
    )
  } else if (engine === 'sapi') {
    // Pass paths & text strictly via env vars / UTF-8 file — NEVER interpolate user input into PowerShell code
    const psScript = [
      'Add-Type -AssemblyName System.Speech',
      '$s = New-Object System.Speech.Synthesis.SpeechSynthesizer',
      'if ($env:LK_VOICE) { try { $s.SelectVoice($env:LK_VOICE) } catch {} }',
      '$s.Rate = [int]$env:LK_RATE',
      '$s.Volume = [int]$env:LK_VOLUME',
      '$txt = [System.IO.File]::ReadAllText($env:LK_TEXT_FILE, [System.Text.Encoding]::UTF8)',
      '$s.SetOutputToWaveFile($env:LK_OUT_WAV)',
      '$s.Speak($txt)',
      '$s.Dispose()',
    ].join('; ')
    await spawnProcess('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', psScript], {
      signal,
      env: {
        LK_TEXT_FILE: textFile,
        LK_OUT_WAV: wavPath,
        LK_VOICE: voiceChoice,
        LK_RATE: String(rate),
        LK_VOLUME: String(volume),
      },
    })
  } else if (engine === 'espeak') {
    const speedWpm = Math.max(80, Math.min(400, 175 + rate * 15))
    const args = ['-f', textFile, '-w', wavPath, '-s', String(speedWpm), '-a', String(Math.round(volume * 2))]
    if (voiceChoice) args.push('-v', voiceChoice)
    await spawnProcess('espeak-ng', args, { signal })
  } else {
    throw new Error(`Engine TTS "${engine}" tidak didukung.`)
  }

  if (!fs.existsSync(wavPath) || fs.statSync(wavPath).size === 0) {
    throw new Error('Gagal menghasilkan audio TTS.')
  }

  if (format === 'mp3' && caps.ffmpeg) {
    onProgress?.(80, 'Mengonversi WAV ke MP3...')
    const mp3Name = 'tts.mp3'
    const mp3Path = path.join(outDir, mp3Name)
    await runFfmpeg(['-protocol_whitelist', 'file', '-i', wavPath, '-c:a', 'libmp3lame', '-b:a', '128k', mp3Path], { signal })
    fs.rmSync(wavPath, { force: true })
    return { files: [{ name: mp3Name }], meta: { engine, format: 'mp3', chars: text.length } }
  }

  return { files: [{ name: 'tts.wav' }], meta: { engine, format: 'wav', chars: text.length } }
}
