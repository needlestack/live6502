# live6502

Watch 6502 instructions cascade through the real die, one at a time, in slow motion: pick an instruction, and
the wires it changes light up in flowing electricity, half a clock at a time.

**Try it: [needlestack.github.io/live6502](https://needlestack.github.io/live6502/)**

[![live6502: LDA $10FF,X partway through, its wires lit on the die, with the cycle notes beside it](docs/screenshot.png)](https://needlestack.github.io/live6502/)

## What you can do

- Pick any of the 151 documented instructions, set its operand, the registers, and RAM, and
  watch it run at a clock of 0.01 to 2 Hz.
- Click any part of the diagram to learn what it is and what it's doing.
- Listen to atmospheric chimes (♪) as the clock drives power through chip, the buses, and the registers as they change.
- Share exactly what you're looking at: the link holds the instruction, its inputs, the view, and the selection.

## How it works

In 2009 the [Visual 6502](http://www.visual6502.org) team photographed a 6502's die and traced
every shape into polygons, then built a transistor-level simulator from them. live6502 runs that
simulator in the page, records which wires each half-clock changes and what changed them, and
plays the changes back as waves flowing along the real wiring. It's a toy for the curious:
the timing of the flow is bent to be watchable, but every wire that lights is a real wire,
switching when it really would.

It's a static page with no build step. To run it locally: `python3 tools/serve.py`, then open
http://127.0.0.1:8650/. `docs/DESIGN.md` has the design and the build log.

## Credits

- **Chip layout and simulator:** Greg James, Brian Silverman, and Barry Silverman, with Ed
  Spittles, Achim Breidenbach, and Segher Boessenkool,
  [visual6502.org](http://www.visual6502.org).
- **Photos:** John McMaster, Evan-Amos, and Marcin Wichary, via Wikimedia Commons.
- **This page:** Jonathan Field, built with Claude Code.

## License

The code is MIT. The Visual 6502 chip data is CC BY-NC-SA 3.0, so the site as a whole is
non-commercial. See [LICENSE](LICENSE).
