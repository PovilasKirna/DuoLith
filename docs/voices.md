# Voices

Alice, George, Jessica and Will from ElevenLabs (model `eleven_v4`, language `lt`) speak the lines that the seven levels began with. Rima speaks the newer ones, because she is a native speaker. The clips of levels 1 to 3 are from ElevenLabs's free plan: for non-commercial use, with credit. Levels 4 to 7 and all of Rima's are from the paid Starter plan.

```
node tools/voice.js 4 0        # shows how many lines and credits level 4 needs, makes nothing
node tools/voice.js 4 3000     # makes them, using at most 3,000 credits
python3 tools/voice-check.py   # finds clips that are oddly short, long or quiet (needs ffmpeg)
node tools/recordings.js       # adds the new ones to course/recordings.yaml
```

Commit `voice/` and `course/recordings.yaml`. The next deployment uploads the new files to the [store](adr/0021-recordings-in-a-store.md), and the app plays them from there.

`tools/voice.js` holds no key. It expects the network to add the `xi-api-key` header for `api.elevenlabs.io`, as a Claude Code cloud environment does with a network secret. **Never commit a key.**

Single words sound wrong when they're generated alone, so the script reads them in lists of about six and cuts them apart at the pauses. That needs ffmpeg.

## Rima

`tools/voice.js` doesn't speak with Rima, but it skips a line that has a clip of hers. Those in `voice/rima/` were made in December 2026 through the ElevenLabs connector (MCP) in Claude, which took half the credits: one for every two letters. They have the same model, language and voice as the admin panel, so the two sound alike. Some are for topics that aren't in the course yet. A text only plays its clip once a lesson has it.

- Her single words were read in lists of about six and cut apart, as above.
- A list in a flow speaks up to 20 lines at once. Ask for one take, because the connector makes two otherwise and charges for both.
- She speaks more quietly than the other four, so all her clips here were made 6 dB louder. Those from the admin panel aren't.
- `voice/rima/index.json` says which file is which line. `node tools/recordings.js` adds them to the course's list.

## Words that still sound wrong

If a word still sounds wrong, add it to `voice/pairs.json` with a short lead-in and run `node tools/voice-pairs.js 100`. Alice says the lead-in and then the word, and only the separate word goes into the course:

- An adjective is usually enough: "Didelis autobusas. Autobusas."
- Words stressed on the ending (kava, mašina, arklys) need a whole sentence: "Čia yra kava. Kava."

A text keeps the recording it has, so these scripts are only for new lines. Choosing or making another one is for the admin panel.
