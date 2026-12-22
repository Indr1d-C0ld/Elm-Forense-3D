**Elm Forense 3D: the bullet that turned too soon**

Version 0.8.1 of [Elm Forense 3D](/elm-forense-3d/en/), the Dealey Plaza reconstruction room, fixes a flaw we had pointed out ourselves: in the model, the Carcano bullet ended up sideways after 38 centimeters of gelatin. In the tests that Larry Sturdivan described to the House inquiry in 1978, it goes through them almost straight.

**The rotation.** The bullet now turns slowly while it is straight, and faster and faster once it starts to turn; in the air, between one body and the next, it wobbles. After 38 centimeters it is at 10 degrees, no longer at 96.

**One fix uncovers another.** With the right rotation, Governor Connally's chest slowed the bullet too little: 169 feet per second, against the roughly 400 estimated by the Army experts. The fifth rib, which the bullet fractured, was missing. We added it and calibrated it on the 1964 goat test, from 1929 to 1664 feet per second.

**What fits.** In the test the bullet left the goat sideways, and in the model it does the same, although that fact was not used for the calibration. In the Governor's chest it now loses 388 feet per second, and it reaches the wrist still in one piece.

**What remains uncertain.** No source says how thick the goat's chest was. We deduced it from the estimate for the Governor, so the 388 comes close to it partly by construction: it is not a confirmation.

**What does not fit.** The bullet reaches the Governor's thigh at about 1000 feet per second, seven times too fast for the small wound the doctors described.

The scores do not change: 85 out of 100 for the three shots of the Warren Commission, 78 for the shot from the picket fence. They tell how well a reconstruction fits measurements and evidence, not how likely it is to be true.

The code is on GitHub: [Elm-Forense-3D](https://github.com/Indr1d-C0ld/Elm-Forense-3D).
