// Cuts the daily-goal fanfare's sounds from public-domain recordings on Wikimedia Commons (DECISIONS #159).
// Dev only, needs ffmpeg with libmp3lame on PATH:  npm run sounds
// Sources are cached in node_modules/.cache/teleo-sounds (git-ignored); the MP3s in public/sounds are committed.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const CACHE = 'node_modules/.cache/teleo-sounds'
const OUT = 'public/sounds'
const USER_AGENT = 'TeleoSoundBuilder/1.0 (offline prayer app; one-off download of public-domain audio)'
/** Rumble and hiss of the 1916 acoustic recording. */
const OLD_RECORD = 'highpass=f=90,lowpass=f=6500,afftdn=nr=14:nf=-35'

/** Every source is public domain: nothing to attribute, safe for a site hosted in the US. */
const SOURCES = {
  hallelujah1916: {
    url: 'https://upload.wikimedia.org/wikipedia/commons/9/90/Messiah_Hallelujah_Chorus_1916.ogg',
    file: 'hallelujah-1916.ogg',
    licence: 'public domain: published 1916 (Edison Diamond Disc 4433)',
  },
  gospelTrain: {
    url: 'https://upload.wikimedia.org/wikipedia/commons/9/92/Gospel_Train.mp3',
    file: 'gospel-train.mp3',
    licence: 'public domain: US Navy Band Sea Chanters, a work of the US federal government',
  },
  glissC: {
    url: 'https://upload.wikimedia.org/wikipedia/commons/7/7f/Gliss.ogg',
    file: 'harp-gliss-c.ogg',
    licence: 'public domain: released by its author',
  },
  glissAb: {
    url: 'https://upload.wikimedia.org/wikipedia/commons/1/1e/AsGliss.ogg',
    file: 'harp-gliss-ab.ogg',
    licence: 'public domain: released by its author',
  },
}

/** Cut points were found with word timestamps and the loudness envelope; see DECISIONS #159. */
const CLIPS = [
  { name: 'hallelujah-opening', source: 'hallelujah1916', from: 6.8, to: 17.5, fadeOut: 1.5, lufs: -16, filters: OLD_RECORD, channels: 1, bitrate: '64k' },
  { name: 'hallelujah-finale', source: 'hallelujah1916', from: 205.5, to: 220.2, fadeOut: 1.2, lufs: -16, filters: OLD_RECORD, channels: 1, bitrate: '64k' },
  { name: 'gospel-get-on-board', source: 'gospelTrain', from: 50.8, to: 59.6, fadeOut: 1.4, lufs: -16, channels: 2, bitrate: '96k' },
  { name: 'gospel-finale', source: 'gospelTrain', from: 92.0, to: 100.7, fadeOut: 0.9, lufs: -16, channels: 2, bitrate: '96k' },
  { name: 'harp-gliss-c', source: 'glissC', from: 0, to: 3.2, fadeOut: 1.2, lufs: -20, channels: 2, bitrate: '80k' },
  { name: 'harp-gliss-ab', source: 'glissAb', from: 0, to: 3.0, fadeOut: 1.2, lufs: -20, channels: 2, bitrate: '80k' },
]

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/** Downloads once, politely: a descriptive User-Agent, a pause after each file, backing off on 429/5xx. */
async function download(source) {
  const path = join(CACHE, source.file)
  if (existsSync(path)) return path
  for (let attempt = 1; attempt <= 4; attempt++) {
    const response = await fetch(source.url, { headers: { 'User-Agent': USER_AGENT } })
    if (response.ok) {
      writeFileSync(path, Buffer.from(await response.arrayBuffer()))
      console.log(`downloaded ${source.file} (${source.licence})`)
      await sleep(2000)
      return path
    }
    if (response.status !== 429 && response.status < 500) throw new Error(`${source.url}: HTTP ${response.status}`)
    await sleep(5000 * attempt)
  }
  throw new Error(`${source.url}: still refused after 4 attempts`)
}

function cut(clip, input) {
  const length = clip.to - clip.from
  const chain = [
    clip.filters,
    'afade=t=in:d=0.04',
    `afade=t=out:st=${(length - clip.fadeOut).toFixed(2)}:d=${clip.fadeOut}`,
    `loudnorm=I=${clip.lufs}:TP=-1.5:LRA=11`,
  ]
    .filter(Boolean)
    .join(',')
  const output = join(OUT, `${clip.name}.mp3`)
  execFileSync(
    'ffmpeg',
    ['-v', 'error', '-y', '-ss', String(clip.from), '-to', String(clip.to), '-i', input, '-af', chain, '-ar', '44100', '-ac', String(clip.channels), '-c:a', 'libmp3lame', '-b:a', clip.bitrate, '-map_metadata', '-1', output],
    { stdio: 'inherit' },
  )
  console.log(`${clip.name.padEnd(22)} ${length.toFixed(1)} s  ${Math.round(statSync(output).size / 1024)} KB`)
}

mkdirSync(CACHE, { recursive: true })
mkdirSync(OUT, { recursive: true })
for (const clip of CLIPS) cut(clip, await download(SOURCES[clip.source]))
