# Lumen Grove

A 30-second 3D film: dawn over a lake valley, fractal trees growing on the
shore, light shafts through the canopy and a crystal island that ignites at the
end. The scene is plain [Three.js](https://threejs.org) and draws every frame
from time alone, so the same code renders in both
[Remotion](https://www.remotion.dev) and [Hyperframes](https://hyperframes.heygen.com).

| Technique | Where |
| --- | --- |
| Displacement mapping | `src/scene/terrain.ts`: a 420² plane displaced on the GPU by a baked fBm height map (shadows inherit it) |
| Procedural textures | `src/scene/textures.ts`: terrain albedo/normal/roughness, bark, leaves, flow map, all generated at load |
| Fractal trees | `src/scene/trees.ts`: recursive branching, one instanced tapered cylinder per branch, grown and swayed from time |
| Alpha masking | Leaf cards cut out with `alphaTest` (shadows too); captions revealed with CSS alpha-mask wipes |
| Soft shadows (PCSS) | `src/scene/pcss.ts`: blocker search + variable-radius PCF patched into three's shadow chunk |
| Ambient occlusion (GTAO) | `src/scene/pipeline.ts`: horizon-based GTAO from the depth buffer, bilateral denoise |
| Planar reflection | `src/scene/water.ts`: mirrored-camera `Reflector` with ripple distortion, Fresnel, glint and foam |
| Flow-map particle system | `src/scene/particles.ts`: 7,000 GPU particles integrated through a curl-noise flow map in the vertex shader |
| Volumetric lighting | `src/scene/pipeline.ts`: raymarched height fog sampling the sun's shadow map for light shafts |
| Emissive + bloom | `src/scene/crystals.ts` with an `UnrealBloomPass` threshold bloom |

## Run it

```bash
npm install
npx remotion browser ensure      # headless Chrome for Remotion and the stills script

npm run studio                   # Remotion Studio preview
npm run render:remotion          # out/lumen-grove-remotion.mp4 (1080p30)
npm run render:hyperframes       # out/lumen-grove-hyperframes.mp4 (1080p30)
npm run stills -- --t 10 --t 21 --w 1920 --h 1080   # PNG stills in out/stills
```

`--debug 1` on the stills script shows the GTAO buffer and `--debug 2` the
volumetric scattering buffer.

Without a GPU, Chrome falls back to SwiftShader (`remotion.config.ts` selects
`swangle`); a 1080p frame takes about 5–6 s on 4 CPU cores, so a full render
takes well over an hour.

## Layout

- `src/scene/`: the shared scene; `createGrove(canvas, { width, height })` returns `renderAt(seconds)`
- `src/scene/timeline.ts`: duration and chapter captions used by both renderers
- `remotion/`: Remotion compositions (`LumenGrove` 1080p, `LumenGroveDraft` 540p) with React captions
- `hyperframes/`: Hyperframes composition; the scene draws on `hf-seek`, captions run on a GSAP timeline
- `preview/`, `scripts/still.mjs`: still-frame harness for reviewing shots

## The Jar of Gold

A second, 78-second film tells a short parable: two honest men, a jar of gold
found in an olive grove, and an elder's ruling that joins their families. It
is a stylised Three.js story (poseable figures, six sets, painted canvas
textures, soft shadows, bloom on the gold and lanterns) with the script set as
serif captions in Remotion.

```bash
npm run render:jar         # out/jar-of-gold.mp4 (1080p30)
npm run stills -- --page preview-jar --t 25 --t 66   # stills of any moment
```

- `src/jar/story.ts`: shot list and the script's captions, line by line
- `src/jar/index.ts`: the director that stages and poses every beat from time
- `src/jar/figure.ts`, `props.ts`, `sets.ts`: characters, props and sets
- `remotion/jar/`: the `JarOfGold` composition and its captions

## You First

A 131-second vertical story film: a couple who each swear not to speak until the
other does, and the scholar who spots the way out. Toy-like Three.js characters
with expressive faces act out about forty shots across a courtyard, a market
street, two studies and a sunset roof, with word-by-word captions in Remotion.

```bash
npm run render:oath                                              # silent, 720x1280 at 30 fps
npm run render:oath -- --props='{"soundtrack":"narration.m4a"}'  # with a narration file placed in public/
npm run build:oath && npm run stills -- --page preview-oath/film.html --t 33 --t 77 --w 720 --h 1280
```

- `src/oath/shots.ts`: every shot, staged and filmed from the time alone
- `src/oath/stage.ts`: cast, props, light moods and the camera
- `src/oath/actor.ts`: the poseable characters; `props.ts` and `sets.ts` hold everything around them
- `src/oath/words.ts`, `captions.ts`: narration timings and which words land large
- `remotion/oath/`: the `YouFirst` composition, captions and end card

The narration itself is not in the repository; captions are timed to it.

## Hidden Gold

A 90-second vertical film in the style of You First: a buyer digs up a jar of gold
in his new olive grove and insists on giving it back. It reuses that film's
characters, sets and captions, and adds the grove, a cutaway of the buried jar and
a lantern-lit wedding.

```bash
npm run render:gold                                              # with sound, 720x1280 at 30 fps
npm run build:gold && npm run stills -- --page preview-gold/film.html --t 17 --t 77 --w 720 --h 1280
```

- `src/gold/shots.ts`: every shot, staged and filmed from the time alone
- `src/gold/stage.ts`, `sets.ts`, `props.ts`: the new cast, places and props
- `src/gold/words.ts`, `captions.ts`: narration timings and which words land large
- `scripts/hidden-gold/`: `narrate.py` speaks the script with the Kokoro voice model, `mix.py` adds ambience and effects
