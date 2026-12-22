**Elm Forense 3D: a ballistics study, and the English version**

Version 0.7.0 of [Elm Forense 3D](/elm-forense-3d/en/), the Dealey Plaza reconstruction room, brings two new things: a tab devoted to ballistics, and the whole application in English, including the guided tour and the PDF report.

**The “Ballistics” tab** takes one shot at a time and shows:

- speed, energy, drop, wind drift and time of flight, with charts and a firing table;
- the same shot redone with six weapons: Carcano, Mauser 7.65, M1 Garand, Winchester 94, AR-15 and Remington XP-100;
- the probability of hitting, using the error of the expert riflemen who tested the weapon in 1964: two circles on the target, also in the 3D scene, hold half and nine tenths of the shots;
- how uncertain the result is, over 200 variants.

Three things we found:

- at these distances the drop changes by a few inches from one weapon to another: the geometry of the shot is not enough to tell them apart; the recovered bullets do that;
- the speeds measured in 1964 disagree with each other, and no calculation explains them all;
- in one table of the hearings a value, 0.74, seems to have been transcribed with its digits swapped: the calculation gives 0.47.

At the end of the tab the bench is compared with the tests of the time, and it also says where it is wrong: in gelatin the simulated bullet turns much earlier than the real one. Some of the data for the other weapons comes from catalogs, and assumed values are marked.

The probability of hitting holds for a shooter like those of 1964: it does not say who fired.

The code is on GitHub: [Elm-Forense-3D](https://github.com/Indr1d-C0ld/Elm-Forense-3D).
