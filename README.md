# The Other Wire

[**Open the notebook**](https://w3ziqv.github.io/the-other-wire/)

The bulb is already on. Why does it need the other wire?

Erase a piece of wire to find out. Then compare two ammeters, track down a faulty switch, and try to light the bulb with a single wire.

![The notebook opens on a glowing bulb connected to a battery. A pencil points to the wire you can erase.](docs/thumbnail.png)

## Try it

Open `index.html` in a browser. The notebook runs offline without a build step. You can also serve the repository locally with `python3 -m http.server 3000 --bind 127.0.0.1` and open [localhost](http://127.0.0.1:3000/).

The page number opens the contents. Switch between English, Polish and Spanish at any time. Use touch, a mouse, or Tab and Enter. Space activates buttons, the arrow keys adjust voltage, and Escape closes the contents. The notebook follows your reduced motion preference.

## Five experiments

1. **The other wire.** Break each connection in turn, then redraw it.
2. **Two meters.** Predict the current on the other side of the bulb. Change the voltage and compare the readings.
3. **Three bulbs.** Solve six switch puzzles. Select a bulb to trace one complete path. In the last puzzle a switch looks closed but never conducts.
4. **One wire.** Try direct contact, air, paper and foil between the battery and the bulb.
5. **Make a puzzle.** Choose starting positions, lock switches and set a target. Give a friend the five-character code. Try `01027` to see how it works.

## Inside the model

[`circuit.js`](circuit.js) uses a breadth-first search to find a return path for each bulb. The puzzle solver checks all 32 switch settings and counts how many positions differ from the start. The fault detector rules out failures that would have produced different readings.

The meters use a fixed resistance of 10 Ω and ideal wires. A real filament changes resistance with temperature. The brightness is illustrative. The three-bulb circuit shows connectivity, not the current in each branch.

[`experiment.js`](experiment.js) handles input and page state. [`words.js`](words.js) holds the three translations. Icons and fonts are bundled locally. Only the language preference is saved between visits.

## Test and package

Run the model tests with Node.js. Python 3 builds the offline HTML and ZIP files in the parent directory. The browser test needs Playwright for Python and Chromium.

```sh
node tests/circuit.test.js
python3 build.py
python3 tests/browser.py
```

The browser tests load the packaged site and the standalone HTML. They cover keyboard navigation, touch emulation, language changes, puzzle sharing and the separate reader test form. The form keeps answers in memory until the facilitator downloads them or closes the tab.

## Publishing updates

GitHub Pages serves the root of the `gh-pages` branch. Changes on `main` do not go live automatically. After testing, unpack `The-Other-Wire-site.zip` at the root of a clean checkout of `gh-pages`. Keep `.nojekyll` and `docs/thumbnail.png`, check for obsolete assets, then commit and push that branch. Check the [deployment status](https://github.com/w3ziqv/the-other-wire/actions) before sharing the link.

## Credits

I came up with the question and the idea for an interactive physics notebook. I used AI for coding, translation and testing.

The [OpenMoji](https://openmoji.org/) icons and their display variations are licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). See [individual credits](art/CREDITS.txt). The thumbnail is a browser screenshot of the notebook. [Kalam](fonts/kalam-LICENSE.txt) and [Source Sans 3](fonts/source-sans-3-LICENSE.txt) are distributed under the SIL Open Font License.
