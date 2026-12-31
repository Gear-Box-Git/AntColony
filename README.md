# Ant Colony

A colony game about painting scent trails. You never order an ant about: you paint a trail, and the ants decide to follow it.
Gatherers with nothing to do search by themselves and leave a mild scent, but your trails always come first.
Raise one queen and a few workers through a 60-day year, then send your princesses off to found new nests.

![The back lawn on day 25](docs/shots/lawn.jpg)

| Old oak | Greenhouse |
|---|---|
| ![Old oak](docs/shots/oak.jpg) | ![Greenhouse](docs/shots/greenhouse.jpg) |
| **The house** | **The princess flight** |
| ![The house](docs/shots/house.jpg) | ![The flight](docs/shots/flight.jpg) |

### The long war

Four ant colours fight over a house and its backyard, 25 squares in all. Every square has room for two anthills. Lead guards into an enemy anthill,
fight room by room and take the queen. You paint your queen's scent by hand, as in the year, and ants walk the line you drew. Choose **The long war** on the title screen. It takes about half an hour and is saved apart from your year.

| The house and yard | The neighbour's anthill above ground | Inside an enemy anthill |
|---|---|---|
| ![The war map](docs/shots/war.jpg) | ![A blue anthill on the grass beside yours](docs/shots/war-shared.jpg) | ![A raid](docs/shots/war-anthill.jpg) |

All pictures are from the running game. Every mesh, texture, sound and tune is made in code. The two fonts are open source.

## Play it on Windows

Finished versions are on the [Releases page](https://github.com/Gear-Box-Git/AntColony/releases).

- **AntColony-1.0.0.exe**: double-click it. Nothing is installed.
- **AntColony-1.0.0-windows.zip**: extract it all, then open `Ant Colony.exe`.

The files are not signed, so Windows may show "Windows protected your PC". Click **More info**, then **Run anyway**.
The game works offline and saves by itself. A year takes about 40 minutes at normal speed, less at 2x and 4x.

## Controls

| | |
|---|---|
| Paint a trail | left mouse button, drag |
| Rub out a trail | Shift and drag |
| Move the view | right mouse button and drag, or arrow keys |
| Zoom | mouse wheel, or + and - |
| Pick a scent | 1 Gather, 2 Guard, 3 Dig, 4 Keep out |
| Pause, back to the door, full screen, menu | Space, F, F11, Esc |
| Gamepad | A paints, bumpers change scent, X pauses |
| Touch | one finger paints, two fingers move and zoom |

## Build it yourself

Needs Node 22 or newer.

    npm install
    npm run dev       # in a browser, at the address it prints
    npm test          # rules, saving, threats and a full year on every garden
    npm run balance   # plays many years and prints a table (add a garden name to do one)
    node tools/war-balance.js   # plays whole long wars and prints who won (add: normal 14 player)
    npm run app       # the desktop version
    npm run dist      # the Windows .exe and .zip, in release/ (on Linux too)

## Windows builds on GitHub

GitHub tests the game, builds the .exe and .zip and checks that both open, for every pull request and every change to `main`.
The files are at the bottom of each run on the [Actions page](https://github.com/Gear-Box-Git/AntColony/actions/workflows/windows.yml).

To publish a release, set the new `version` in `package.json` on `main`. Then open the Actions page, choose **Run workflow**, tick **Publish a release** and run it.

## More

- [Progress log](PROGRESS.md)
- [Design decisions, and why](docs/DECISIONS.md)
- [Balance](docs/BALANCE.md)
- [Architecture](docs/ARCHITECTURE.md)
