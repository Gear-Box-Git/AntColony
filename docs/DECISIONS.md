# Design decisions

Where the concept left something open, this is what was chosen and why.

**Tools**
- **three.js in Electron, not a game engine.** The game is all generated shapes and one custom soil shader, so an engine's asset tools would not help. One command builds the Windows files, and the same game runs in a browser for testing.
- **The rules never touch the drawing.** `src/sim` runs without a screen, so whole years can be played in seconds to test balance.
- **Everything is made in code.** That keeps it original, small and free of licences to track.

**Time**
- **A day is 40 seconds, a year 40 minutes.** Long enough to plan a trail and see it pay off within the same day, short enough to finish in one sitting. 2x and 4x are there for quiet days.
- **Big warnings stop the clock the first time.** A new player should be able to read about a beetle before it reaches anyone.

**Trails**
- **A trail asks for ants, it does not command them.** Each trail calls for a number of ants that grows with its strength, and loaded ants strengthen it as they walk home. Good trails keep themselves alive and bad ones fade in about a minute.
- **A trail must join the door or another trail to work.** That makes a network something you build, and the line you draw is always the line they walk.
- **Idle gatherers search and leave a mild scent.** It starts faint, builds up as ants use it and never gets as strong as paint. Painted trails always go first: ants out searching or on a mild trail turn to a painted one that calls for more. The mild scent keeps a little food coming, but painting is what makes a colony grow.
- **Scent is a bar that refills.** It limits how much you can paint at once, so choosing where to paint matters.
- **Guards skip calls they cannot walk to.** A trail inside a tunnel that has since been sealed is left alone.

**Nest**
- **Digging is planned in rooms and tunnels.** Diggers carry the soil out bite by bite, so a dig takes real ants away from other work.
- **The oak and house nests go up, not down.** It makes those gardens look and play differently while the controls stay the same.

**Difficulty**
- **The normal year is forgiving.** Someone who keeps digging and answers most warnings will reach the flight. Care shows in how many ants and princesses there are. Doing nothing loses the year on three of the four gardens.
- **Gentle, normal and wild.** Wild mostly costs princesses instead of ending the year early.
- **Every threat has one clear answer,** made from the same four scents and the door. The tests play each scene with and without the answer.

**The ending**
- **Gardens open by landing a princess there.** One good year on the lawn can open all of them.
- **The new queen remembers one thing.** She keeps one skill for good, so a second year feels different.
- **You can also stay** for a second year in the same nest. Winter food then decides who wakes.

**Known limits**
- The way out is one shaft, so it gets crowded at 200 ants.
- The Windows files are not signed.
