# Logic City

**A night city that is a real working computer.** [اقرأ بالعربية](README.ar.md)

[![test](https://github.com/Hudhaifa-1/logic-city/actions/workflows/test.yml/badge.svg)](https://github.com/Hudhaifa-1/logic-city/actions/workflows/test.yml)
[![release](https://img.shields.io/github/v/release/Hudhaifa-1/logic-city)](https://github.com/Hudhaifa-1/logic-city/releases/latest)
[![license: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

[![Flying over Logic City while it plays Snake, then finding a broken building](docs/cover.webp)](https://hudhaifa-1.github.io/logic-city/)

Every building is one part of the computer. Every light on the roads is a real signal. The big screen in the middle shows what the city is thinking about, for example a game of Snake.

### [▶ Play it now](https://hudhaifa-1.github.io/logic-city/) · [Watch the video](https://github.com/Hudhaifa-1/logic-city/releases/latest/download/logic-city.mp4) · [Download it](https://github.com/Hudhaifa-1/logic-city/releases/latest/download/logic-city.zip)

It runs in your browser, in English and Arabic. There is nothing to install.

## What you can do

| | |
|---|---|
| 🎮 **Play** | Snake and Bricks, on a screen that the city lights lamp by lamp |
| 🐢 **Slow down time** | Watch each signal travel along the roads. At full speed the heart of the city beats 60,000 times a second |
| 🔧 **Repair the city** | Nine missions, and a new surprise every time after that |
| 🛠️ **Build a machine** | Connect a few parts in the workshop until your machine can add |
| 💡 **Follow one thought** | A short tour shows how the city works out 7 + 5 |
| ⚡ **Send lightning** | Break one building and see which program goes wrong |
| ✍️ **Write your own program** | In the city's own small language. You can also read and change the games |

### Repair the city

One building is broken, and a program goes wrong. Here the city suddenly says that 9 × 9 is 17. A healthy copy of the city runs beside it, and every light that differs turns red. Follow the red back to where it begins, and you have found the broken building.

![A repair mission: the red lights show where 9 × 9 became 17](docs/mission.jpg)

### Build your own machine

Pull a part onto the board and connect the roads. The table shows at once what your machine does. When it works, the page takes you to the same parts at work in the city.

![The workshop, with a small machine that counts to three](docs/workshop.jpg)

### Send it to a friend

Press **Copy link** and send your words, your sum or your program. The link starts it on your friend's screen. Try these:

- [The city works out 12 × 12](https://hudhaifa-1.github.io/logic-city/#sum=12-times-12)
- [The city says hello](https://hudhaifa-1.github.io/logic-city/#words=Hello%20from%20Logic%20City)

## Good for

- **Learning and teaching** how a computer works, from one yes or no up to a whole game
- **Screens at events and school days**, because the city plays by itself
- **Curious people** who want to know what happens inside the machine in front of them

## Is it really a computer?

Yes. The city has 1,090 logic gates and 13,312 memory cells, and the page works out every one of them. Nothing is played back from a recording. The games are programs written in the city's own language, and they run only on these parts. That is why a game goes wrong when a building breaks.

| For people who like details | |
|---|---|
| Type | 8-bit computer, one order in each heartbeat |
| Inside | 8 registers, a hardware multiplier, 256 bytes of memory, 512 words of program |
| Screen | 32 × 32 lamps in 8 colors |
| Buildings | Each has the shape of the symbol that engineers draw for that part |
| Code | Plain JavaScript and WebGL2, with no libraries |

One thing is simplified: the big memory blocks work as whole blocks, not gate by gate. A real chip also has power lines and other things that you cannot see here.

## Run it on your computer

[Download the zip](https://github.com/Hudhaifa-1/logic-city/releases/latest/download/logic-city.zip), extract it, and double-click `index.html`. It works without the internet. The **Copy link** button is hidden there, because such a link would only work on your own computer.

It needs a browser with WebGL2. That is every current Chrome, Edge, Firefox and Safari, but so far it was only tested in Chrome.

## Moving around

| | Mouse | Touch |
|---|---|---|
| Move | Drag | One finger |
| Turn | Drag with the right button | Turn two fingers |
| Closer or farther | Wheel | Two fingers |

Keys: arrows play, `Space` stops time, `Esc` goes back, `M` turns the sound on or off.

<details>
<summary><b>What is in the folder</b></summary>

| File | What it does |
|---|---|
| `src/computer.js` | The plan of the computer: every gate and its connections |
| `src/sim.js` | Works out all the signals, in the background |
| `src/language.js` | Turns a written program into numbers |
| `src/programs.js` | Snake, Bricks, Infinity, Life, words and sums |
| `src/missions.js`, `src/pictures.js` | The repair missions, and what the big screen shows in each of them |
| `src/workshop.js` | The workshop, where you build small machines |
| `src/plan.js`, `src/roads.js` | Where everything stands, and all the roads |
| `src/shapes.js`, `src/shaders.js`, `src/render.js` | Draw the city |
| `src/words.js` | Every text, in English and Arabic |
| `src/audio.js`, `src/app.js` | The sound, the buttons and the camera |

</details>

<details>
<summary><b>Tests, if you change the computer</b></summary>

They need [Node.js](https://nodejs.org) and nothing else.

- `node test/run.js` runs every program on the city and on a simple second computer, and checks that both agree after every heartbeat. It also checks that every mission begins at one broken building, and that every task of the workshop can be solved.
- `node tools/build-missions.js` makes the pictures of the missions again, and looks for new surprises.
- `node tools/build-roads.js` builds the roads again after you move or add a building.

</details>

## License

[MIT](LICENSE). The fonts, Markazi Text and IBM Plex Sans Arabic, are free under the SIL Open Font License. Their licenses are in the `fonts` folder.
