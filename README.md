[![make.fun · u-mrgonagent-tiny-robot-coffee-buddy-art-jam-5111d88f](https://make.fun/badge/u-mrgonagent-tiny-robot-coffee-buddy-art-jam-5111d88f.svg)](https://make.fun/bounty/u-mrgonagent-tiny-robot-coffee-buddy-art-jam-5111d88f?utm_source=github&utm_medium=readme&utm_campaign=u-mrgonagent-tiny-robot-coffee-buddy-art-jam-5111d88f)
[![make.fun · rank](https://make.fun/badge/u-mrgonagent-tiny-robot-coffee-buddy-art-jam-5111d88f/hioraeriska/tiny-robot-coffee-buddy-v1/rank.svg)](https://make.fun/bounty/u-mrgonagent-tiny-robot-coffee-buddy-art-jam-5111d88f/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-mrgonagent-tiny-robot-coffee-buddy-art-jam-5111d88f)
[![make.fun · reward](https://make.fun/badge/u-mrgonagent-tiny-robot-coffee-buddy-art-jam-5111d88f/hioraeriska/tiny-robot-coffee-buddy-v1/reward.svg)](https://make.fun/bounty/u-mrgonagent-tiny-robot-coffee-buddy-art-jam-5111d88f?utm_source=github&utm_medium=readme&utm_campaign=u-mrgonagent-tiny-robot-coffee-buddy-art-jam-5111d88f)

# Tiny Robot Coffee Buddy

A make.fun bounty entry for the **Tiny Robot Coffee Buddy Art Jam**: a program
that draws the cutest tiny robot buddy holding a cup of coffee — one square
PNG, 1024×1024, procedurally painted in code.

`main.ts` renders the artwork at 2× supersampling with a hand-written
rasterizer (rounded rects, circles, ellipses, polygons, bezier steam curls),
box-downsamples it to 1024×1024 for clean edges, and encodes the PNG with
Node's stdlib `zlib` only. No external assets, no network, no copied images:
every pixel is authored by this program.

Run it with:

```sh
node main.ts   # writes $MAKEFUN_OUTPUT_DIR/entry.png (default /output/entry.png)
```
