**Elm Forense 3D: measuring the plaza, and who could see what**

Version 0.8.0 of [Elm Forense 3D](/elm-forense-3d/en/), the Dealey Plaza reconstruction room, adds a measuring tool. It opens with the “Measure” button: pick two points, from a list (window, picket fence, people in the car, camera operators, witnesses) or by touching the scene, and the panel tells you:

- how far apart they are, the height difference, the angles and the direction;
- whether the line of sight is clear, passes through the leaves of the oak, or what blocks it;
- how certain the two points are: documented, estimated or schematic.

With a third point you also get the angle between the two lines, and a button moves the camera to one point, looking toward the other. The measurement goes into the link you share and into the PDF report.

**An example.** At frame 217 Zapruder is 138.6 feet (42 meters) from the President, but cannot see him: the line stops after 75 feet at the “Stemmons Freeway” sign.

**A test.** From the sixth-floor window to the President, the tool gives 137.0 feet at frame 161 and 174.1 at 207. The FBI, in its 1964 survey, found 137.4 and 174.9.

**Two mistakes of ours, now fixed:**

- the sign was too wide and hid the car for longer than it should; it now covers the President from frame 210 to 225, as in the film;
- in the “Ballistics” tab, with the scope as it was in the FBI tests, the circles of the shots moved left instead of right.

The line of sight ignores bystanders, lamp posts, other trees and other vehicles, and a measurement is only as good as the position of its two points.

The code is on GitHub: [Elm-Forense-3D](https://github.com/Indr1d-C0ld/Elm-Forense-3D).
