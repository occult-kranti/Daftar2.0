# Phase 1 · Blueprint floor

The drawing and the player share one coordinate system. The sheet spans 1,200 × 780 units and its exterior walls span 1,080 × 648. One metre is 40 units. Dimension strings use millimetres. Notes live inside the same world transform. Pan is unbounded, while walking stays on the floor.

## Five passes

1. **Layout.** Rendered six bays around the main hall with the actual department roster and game sprites. The first 1,020 × 705 Chromium render exposed overlapping door arcs, lower room labels and desk edges under nameplates.
2. **Construction drawing.** Shifted the entrances and employee positions, redrew the glazing, columns and section lines, added ten furniture types including server racks and two conference tables, and dimensioned the shell. Rechecked the six titles and labels in the same viewport.
3. **Camera and walking.** Added pointer capture, wheel anchoring, pinch, staff and note picking, a player-follow margin, WASD and arrow movement. Walks route between stations on a six-unit grid. A test from Operations to Engineering found that sampled shortcuts could shave an obstacle corner. Segment intersection now checks the full shortcut against expanded bounds.
4. **Legibility and feedback.** Added wall hatching, a darker circulation spine, hall arrows, path previews and distinct nameplate symbols for idle, working, blocked and done. Compared the overview with a 390 × 695 viewport. Narrow screens start near the central hall because the complete sheet makes names too small.
5. **Input and access.** Added keyboard activation, focus reveal for offscreen employees, a dark outline behind the walking label, two typing frames and reduced-motion handling. Kept user note text outside the floor's text-fill rule. Tested pointer and keyboard selection, simulated two-finger touch and resize.

## Checks

- `node --test play/atlas/plan-geometry.test.js` passed both tests. All 42 directed pairs of manager start plus six staff stations were checked for valid path segments. The second test checks wall ends, doorways and every fixture centre.
- Isolated React bundle in a local Chromium harness with representative states from the existing directory. At 1,020 × 705 the fitted scale was 0.85. A wheel gesture produced 1.4155 and a two-touch spread doubled 0.85 to 1.70. A 150 × −50 pointer drag translated the fitted camera to (150, −29). A centre note reported x = 600. A leftward key walk followed by a click inside Operations finished at (618.82, 283.53).
- Mouse, touch and Enter selected Daisy, Henry and Nora respectively. Checked focus, fit and home, and inspected the 390 × 695 mobile render. Chromium reported zero CSS animations under reduced motion.

## Limits

The hall and six departments are one fixed floor. Door arcs indicate swing clearance, not solid obstructions. The character's position uses a 12-unit clearance, so its larger decorative selection ring can overlap furniture. Fit on small screens is an overview. Pinch, focus or home restores detail. Browser checks used Chromium emulation, not physical devices. Host panels, real account data and persistence are outside the isolated test.
