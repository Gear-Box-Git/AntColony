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

**The long war**
- **A mode of its own.** The 60-day year is finished and balanced, so the war starts from the title screen and keeps its own save.
- **The same brush as the year.** The first version only joined squares together, and the queen's scent seemed to be missing. Now ants walk the exact line you draw, a line can stay inside one square, and it can run from the grass down into an anthill. Scent drains while you paint and runs dry.
- **The ground above an anthill is the real square.** Other anthills, ants, food and trails stand on it where they are on the map. Tap another anthill to look inside.
- **Still only scent.** Nobody is ordered about, by you or by a rival. Rivals decide with what a player could see.
- **Two anthills to a square.** The classic ant games put two colonies on one patch, after the same food. Here the stronger side above ground owns the square, and the weaker anthill gets no food, so sharing never lasts.
- **You start with a small blue neighbour.** It makes the first invasion short and close to home, before the big colonies arrive.
- **A princess can land beside an enemy** if four of your guards cover her. That is the bold way to open a front.
- **Idle foragers scout and leave a mild trail** that grows with use. A painted trail is always served first.
  The numbers are the ones the year uses (`MILD_LAY`).
- **A hurt queen does not heal while enemies are in her tunnels.** A first attack that falls short still counts for the second.
- **Wars must end.** From 6 minutes on, rivals take worse and worse odds. After 18 minutes they found no new anthills and stop ganging up on the leader.
- **All colonies meet the mower, the vacuum and the rain.** They are the only thing that treats everybody the same.
