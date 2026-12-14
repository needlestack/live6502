# live6502

Watch one 6502 instruction cascade through the real die, in slow motion: pick an instruction, and
the wires it changes light up over a greyed-out chip, half a clock at a time.

**Try it: [needlestack.github.io/live6502](https://needlestack.github.io/live6502/)**

![live6502: LDA $10FF,X partway through, its wires lit on the die, with the cycle notes beside it](docs/screenshot.png)

Built on the visual6502.org simulator and chip data (see `docs/DESIGN.md` for the plan and the
licenses).
