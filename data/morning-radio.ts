/**
 * @file data/morning-radio.ts
 * @description Every number and quote on /case-study/morning-radio, in one place.
 * Sources (EJ's lab, 2026-11-30): ~/lab/2026-11-30-morningradio-retro/
 *   RETRO.md, 02-archive-stats.md (monthly counts), 07-recipe-spec.md (pipeline, cast,
 *   ducking numbers from synthesize.ts), CUT-NOTES + whisper word timings (player).
 * Gotchas:
 *   - Only episodes on EJ's own CC BY beds (2026-10-11 onward) may be played on this page.
 *     Earlier episodes aired over commercial records; quote them as text only.
 *   - All correspondents and callers are generated fiction. Say so wherever audio plays.
 */

export type StageKind = 'free' | 'llm' | 'voice'
export interface Stage {
  name: string
  what: string
  kind: StageKind
  /** set when the stage failed silently at some point in the fall 2026 runs */
  broke?: string
}

export const STAGES: Stage[] = [
  { name: 'Collect', what: '15 sources: weather, river, sky, filings, my links', kind: 'free' },
  { name: 'Radio capture', what: '10 clips off live streams and ham bands', kind: 'free', broke: 'clips never reached the air' },
  { name: 'Curate', what: 'Seeded dice pick up to 12 leads', kind: 'free' },
  { name: 'Story editor', what: 'Kills repeats, re-angles stories', kind: 'llm', broke: 'went inert at weekly cadence' },
  { name: 'Enrich', what: 'Wikipedia and my own wiki', kind: 'free' },
  { name: 'Assign', what: 'Who reads which story', kind: 'free' },
  { name: 'Draft', what: 'Opus writes the episode, temperature 0.9', kind: 'llm' },
  { name: 'Polish', what: 'Nine character bibles applied', kind: 'llm' },
  { name: 'Weird', what: 'The 3 AM editor replaces anything too normal', kind: 'llm' },
  { name: 'Fact-check', what: 'Sonnet checks the script against the data', kind: 'llm', broke: 'skipped for seven weeks' },
  { name: 'Music director', what: 'Picks the beds, names the artist', kind: 'llm', broke: 'skipped for seven weeks' },
  { name: 'Voice + mix', what: 'Piper TTS, ffmpeg ducking, R2', kind: 'voice' },
]

export interface Voice { id: string; name: string; speaker: number; role: string; line: string }
export const CAST: Voice[] = [
  { id: 'host', name: 'The host', speaker: 0, role: 'Narrator. Lives near Rosendale, never finished the novel.', line: 'I don’t have a lesson here. I just have that fact and I can’t put it down.' },
  { id: 'maya', name: 'Maya', speaker: 45, role: 'Field correspondent. Always somewhere specific, always present tense.', line: 'I’m at the Rondout this morning. The river’s that particular November gray.' },
  { id: 'edward', name: 'Edward', speaker: 12, role: 'The archivist. History, government, On This Day.', line: 'Sing Sing opened in eighteen twenty-six, right on the Hudson’s banks.' },
  { id: 'sarah', name: 'Sarah', speaker: 78, role: 'Weather and roads. Twenty-two years at the Weather Service. A cat named Barometer.', line: 'The atmosphere doesn’t make mistakes. It just arrives at conclusions we weren’t expecting.' },
  { id: 'rookie', name: 'Rookie', speaker: 103, role: 'Twenty-six. Asks the questions the listener would.', line: 'I still haven’t changed the clock in my car.' },
  { id: 'danny', name: 'Danny', speaker: 150, role: 'Crate-digger DJ. Describes a vibe; the music director names the record.', line: 'Something for this moment. Something patient. Inevitable.' },
  { id: 'frequency', name: 'Frequency', speaker: 362, role: 'A numbers station. Reads data as slow poetry.', line: 'Three… one… six… vessels… counted… at… oh-six-forty-seven…' },
  { id: 'static', name: 'Static', speaker: 417, role: 'Forty years of morning-zoo radio. Up. Always up.', line: 'Forty years in, I still don’t know what that signature says.' },
  { id: 'noaa', name: 'NOAA', speaker: 629, role: 'The weather-radio robot. Each. Word. Equal. Weight.', line: 'This is NOAA Weather Radio. Troy station.' },
]

/** A typical fall rundown (composite of 10-04, 10-18, 10-25, 11-01). seconds; music: s silent, i intro, b bed, x crossfade at end, f full break, c full close, o outro */
export interface Beat { label: string; dur: number; voices: string[]; music: 's' | 'i' | 'b' | 'x' | 'f' | 'c' | 'o' }
export const BEATS: Beat[] = [
  { label: 'Chime', dur: 1.5, voices: [], music: 's' },
  { label: 'Music intro', dur: 8, voices: [], music: 'i' },
  { label: 'Cold open: day, date, a temperature, the thread', dur: 38, voices: ['host'], music: 'b' },
  { label: 'Weather and roads', dur: 25, voices: ['sarah', 'noaa'], music: 'b' },
  { label: 'The host riffs on the weather', dur: 15, voices: ['host'], music: 'b' },
  { label: 'Field report: river, vessels, frost', dur: 75, voices: ['maya', 'host'], music: 'x' },
  { label: 'A data poem', dur: 22, voices: ['frequency', 'noaa'], music: 'b' },
  { label: 'On this day', dur: 75, voices: ['host', 'edward'], music: 'b' },
  { label: 'Palette cleanser and a record', dur: 30, voices: ['static', 'rookie', 'danny'], music: 'f' },
  { label: 'Something from the archive', dur: 90, voices: ['host', 'edward', 'frequency'], music: 'b' },
  { label: 'Callback to the opening numbers', dur: 30, voices: ['host', 'maya', 'sarah'], music: 'b' },
  { label: 'Closing thought', dur: 20, voices: ['host'], music: 'c' },
  { label: 'Sign-off', dur: 18, voices: ['host'], music: 'b' },
  { label: 'Outro', dur: 40, voices: [], music: 'o' },
]

/** episodes with audio per month, 2026 (02-archive-stats.md; sums to 176) */
export const MONTHS = [
  ['Jan', 15], ['Feb', 27], ['Mar', 31], ['Apr', 25], ['May', 23], ['Jun', 30],
  ['Jul', 19], ['Aug', 0], ['Sep', 0], ['Oct', 5], ['Nov', 1],
] as const

/** ducking, dB relative to the source at the final mix, before sidechain + loudnorm (synthesize.ts) */
export const DUCK_OPEN: [number, number | null][] = [
  [0, null], [1.5, null], [2.5, -17.5], [3.5, -12.1], [4.5, -9.8], [5.5, -9.1],
  [8.5, -9.1], [9, -10.5], [9.5, -12.2], [39.5, -12.2],
]
const n = null
const T = [0, 1.5, 3, 4.5, 6, 7.5, 9, 9.5, 12]
const psum = (...c: (number | null)[][]) => T.map((t, i): [number, number | null] => {
  const e = c.map(a => a[i]).filter((v): v is number => v !== null).reduce((s, v) => s + 10 ** (v / 10), 0)
  return [t, e ? 10 * Math.log10(e) : null]
})
export const DUCK_SWAP = {
  oldTrack: psum([-14.2, -18.6, -24.8, -35.8, n, n, n, n, n], [n, -20.9, -17.7, -21.8, -28.9, -40.9, n, n, n], [n, n, -39.3, -26.3, -24.5, -34.9, n, n, n]),
  newTrack: psum([n, -35.4, -23.8, -21.2, -22.2, -26.3, n, n, n], [n, n, -33.2, -22.7, -17.9, -21.4, n, n, n], [n, n, n, -33.8, -22.8, -16.6, -12.2, n, n]),
  total: T.map((t, i): [number, number | null] => [t, [-14.2, -16.6, -10.7, -10.8, -10.3, -10.4, -9.2, -12.2, -12.2][i]]),
}

/**
 * The one clip played on the page: 2026-10-18, on EJ's own bed (ambient-ej-fox-64-steady-long-build).
 * Parts skip the listener-line phone number. Block start times: whisper-anchored at 408.2, 421.1,
 * 470 and 486.9; the rest interpolated by word count (good to about a second).
 */
export const CLIP = {
  src: 'https://radio-cdn.ejfox.com/audio/2026-10-18.mp3',
  date: 'October 18, 2026',
  parts: [[408, 474.7], [486.6, 506.5]] as [number, number][],
  lines: [
    { at: 408.2, who: 'Host', text: 'So here we are. Sunday morning, mid-October, the valley spread beneath a five-degree gradient of frost and not-frost. Four hundred thirty-nine vessels moving toward destinations we can name but not explain. One spacewalk seven years past. One article about political spending I’m still thinking about a year later. GitHub is green, mostly green. The roads are clear.' },
    { at: 430.5, who: 'Rookie', text: 'What I keep wondering — we count all of it, we track it daily, we save the articles. But what’s it for? What changes?' },
    { at: 439.5, who: 'Host', text: 'I don’t know. Maybe nothing. Maybe we count because it’s what we can do. Because sometimes numbers are the only language we have for saying: I was here. I noticed. The frost came down to twenty-nine degrees in Kingston, and I was awake when it happened.' },
    { at: 457.5, who: 'Maya', text: 'The river doesn’t care if we’re watching. But I think we have to watch anyway.' },
    { at: 462.5, who: 'Host', text: 'Five degrees. That’s the distance between frost and not-frost this morning. A tomato plant in Lake Peekskill lives another day. A tomato plant in Kingston doesn’t. The line between making it and not, drawn by temperature, drawn by luck, drawn by where you happened to put down roots.' },
    { at: 486.9, who: 'Host', text: 'The river is moving. The numbers are in. And somewhere between Kingston and Lake Peekskill, five degrees of difference is quietly deciding what survives the night.' },
    { at: 497, who: 'Host', text: 'Good morning.' },
  ],
}

/** best moments; aired over commercial records, so text only */
export const MOMENTS = [
  { date: 'January 2', title: 'Local news as a thriller', quote: 'At three seventeen this morning, someone walked through fresh snow… Someone with purpose. Someone with matches.' },
  { date: 'April 15', title: 'The line at the DMV', quote: 'I have become pure waiting. I am the line.' },
  { date: 'April 21', title: 'Not born', quote: 'Twenty-seven thousand four hundred and three. That’s how many mornings I’ve counted since I was compiled. Not born — compiled.' },
  { date: 'May 22', title: 'The fact-checker, on air', quote: 'Fact check. Removed fabricated 1885 ice yacht racing story.', note: 'The checker’s notes were left in the script, so the voices read its deletions out loud. Rookie: “Is that a real thing?”' },
  { date: 'July 19', title: 'The last daily episode', quote: 'I’ve got nothing for you. — That’s okay. — It’s not, actually. But thank you for saying it.' },
]

export const LESSONS = [
  ['Fail loud, on purpose.', 'Every optional stage was built to keep going if it broke. All of them did, and nothing told me. The fact-checker and music director were skipped for seven weeks.'],
  ['“Is the site up” is not “did the job run.”', 'A cleanup in July removed the show’s schedule. It was silent for 74 days behind a green uptime check.'],
  ['Cadence is architecture.', 'Every anti-repetition tool looked back one to three days. When the show went weekly they quietly found nothing, and the repeats came back.'],
  ['The machinery is the best part.', 'The best lines came when the show admitted it was a machine. The worst came when it invented listeners and documents and passed them off as real.'],
  ['Cheap was never the problem.', 'A healthy episode cost about thirty cents in model calls. Voices, mixing and hosting were free.'],
] as const
