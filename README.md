# Skeletons to Stars

Stand in front of your camera and your body becomes a constellation. Every joint is a star, weighed by three sources of evidence, and **the sky only draws what it is sure of.**

It brings together three threads of my work:

- **From Signals to Skeletons** (IEEE InterSys 2026). Monocular pose estimation for gait analysis. A live gait panel reads cadence, knee range of motion and left/right symmetry.
- **Knowing When Not to Decide.** Dempster-Shafer evidence fusion and abstention. Each joint is decided, pending, or abstained, using the routing thresholds from the paper.
- ***Simply Universe*.** The sky itself, with each star named after one of the nakshatras of Indian astronomy.

Everything runs in the browser. No frame leaves the page.

## Run it

```
python serve.py
```

Then open http://127.0.0.1:8737 in Chrome or Edge and press **Begin with camera**. Browsers only allow the camera on `localhost` or HTTPS, which is why you need a server rather than double-clicking the file.

No camera? The demo performer walks, turns, raises its arms, claps and dances. It runs on the same pipeline, with realistic dips in visibility when limbs pass behind the body. You can also drop in any video file.

## Things to try

| Do this | What happens |
| --- | --- |
| Clap at chest height | Supernova: a particle burst and a shockwave that pushes the background stars |
| Move, then hold any pose still for 2.5 s | The sky names the pose (The Herald, The Wings, The Archer, The Walker…) and keeps it as a small constellation. Saved between visits |
| Walk sideways past the camera | Cadence, knee range L/R and symmetry index appear in the gait panel |
| Sit close to the camera | Your legs leave the frame, and the sky refuses to draw them |
| Press **P** | Saves a 1200×1500 poster of your current constellation |

Keys: `C` camera · `V` video · `D` demo · `I` inscribe · `P` poster · `N` star names · `M` sound · `G` ghost video · `Esc` close.

## How the sky decides

1. **Signals → skeleton.** MediaPipe Pose Landmarker (lite, WASM/GPU) returns 33 landmarks per person, for up to two people. Fifteen become stars. A One Euro filter smooths each coordinate.
2. **Skeleton → belief.** Each joint gets three basic probability assignments over {here, not here}:
   - detector visibility (ignorance floor 0.20)
   - temporal coherence: raw vs. filtered distance, relative to torso length (ignorance 0.50)
   - anatomical plausibility: bone length vs. its own running reference (ignorance 0.55)

   Dempster's rule combines them into Bel, Pl and the cumulative conflict K.
3. **Belief → stars.** Bel ≥ 0.75 with K < 0.30 means **decided** (solid line, bright core, diffraction spikes). Pl ≥ 0.55 means **pending** (dashed line, blue ignorance halo). Anything less is **abstained** (no line, and the dust drifts away). Conflict shows as a rose flicker.

`window.__s2s.step(seconds)` advances the scene deterministically, which is useful for testing and screenshots.

## Files

```
index.html       markup, intro, About panel
style.css        layout and HUD
serve.py         no-cache local server
js/config.js     landmark ids, bones, nakshatra names, routing thresholds
js/belief.js     One Euro filter, Dempster's rule, routing
js/tracker.js    per-person evidence and state
js/demo.js       synthetic performer (forward kinematics, occlusion model)
js/gait.js       cadence, knee ROM, symmetry, gestures, pose names
js/sky.js        starfield, nebula, inscribed constellations
js/render.js     stars, lines, dust, sparks, shockwaves
js/sound.js      optional drone, supernova and chime
js/main.js       sources, loop, HUD, poster
```

## Deploy

It is a static site with no build step. Push the folder to GitHub and import it into Vercel or Netlify, or turn on GitHub Pages. The pose model and WASM load from jsDelivr and Google Storage at runtime (about 10 MB, fetched once).
