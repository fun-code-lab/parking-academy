# Parking Academy — User manual

Parking Academy is a browser game that teaches you to park a car. You practise
perpendicular, parallel and angled parking, learn when to turn the wheel and
when to go forward or backward, and get an explanation of your mistakes.

It runs offline. It is played with the keyboard on a computer, or with an
on-screen pad on a phone or tablet.

## 1. Getting started

You need [Node.js](https://nodejs.org/) 24 and a recent desktop version of
Chrome, Edge or Firefox.

```powershell
npm ci
npm run dev
```

Open the local address printed in the terminal.

The game starts in Spanish. To switch to English, choose **Ajustes** in the main
menu and set **Idioma** to **English**.

Your first session:

1. Choose **Start**.
2. Pick a scenario, for example _Reverse perpendicular parking on the right_.
3. Select **Watch the manoeuvre** first if you have never done it.
4. Open the scenario again and choose **Guided** mode.
5. Follow the hints until the car is parked.

## 2. Controls

| Key        | Action                                  |
| ---------- | --------------------------------------- |
| ↑          | Drive forward (gear D)                  |
| ↓          | Reverse (gear R)                        |
| ← / →      | Turn the steering wheel left / right    |
| Space      | Brake                                   |
| C          | Centre the wheel (Guided mode only)     |
| V          | Switch between top-down and driver view |
| Page Up    | Raise the side mirrors (driver view)    |
| Page Down  | Lower the side mirrors (driver view)    |
| Home       | Reset the mirror tilt (driver view)     |
| R          | Restart the attempt                     |
| Esc        | Pause / resume, or go back in menus     |
| Tab, Enter | Move between buttons and activate them  |

Keys can be combined: ↓ and ← together reverse while turning the wheel left.

### How the car behaves

- **The wheel stays where you leave it.** Releasing ← or → does not centre it.
  To straighten, steer the other way (or use C in Guided mode). Going from one
  full lock to the other takes 1.5 seconds.
- **You can turn the wheel while stopped.** Hold Space and steer.
- **Releasing the arrow does not stop the car at once.** It coasts to a halt.
  Use Space to stop where you want.
- **Changing direction:** pressing the opposite arrow brakes first. Once the car
  has stopped, it changes gear and starts moving the other way. Pressing ↑ and ↓
  together only brakes.
- **Speed** is limited to 6 km/h forward and 4 km/h in reverse.
- **The car follows its wheels.** It never slides sideways, the front end swings
  wider than the rear, and steering has the opposite effect on your heading when
  you reverse.

The car is 4.2 m long and 1.8 m wide.

### Phones and tablets

While driving, a pad appears in the bottom-left corner:

- ▲ and ▼ drive forward and reverse, ◀ and ▶ turn the steering wheel;
- press between two arrows to drive and steer at once;
- ■ in the middle brakes.

Hold the device sideways. Pause, Restart and the view button are in the top bar.

The minimap of the driver view can be hidden in **Settings** (**Map in the
driver view**), on any device.

## 3. The screen

While driving, the top bar shows:

- the scenario and mode;
- speed, gear (D or R), elapsed time and number of collisions;
- the steering position, as text, as a wheel icon and as a bar that grows from
  the centre towards the side you are steering;
- **Pause**, **Restart** and **Finish** buttons, and a view button that reads
  **Driver view** or **Top-down view**, whichever it switches to.

**Finish** gives up the current attempt and shows the results.

The space you must park in is highlighted with a dashed outline and stripes.
Your car is blue, and the light band across it marks the front end. Parked cars are green, walls are orange with a light
top edge, and kerbs are white. In the driver view, other cars have pale headlights at the front and red lights at the back.

## 4. Game modes

|                              | Guided | Practice | Exam      | Challenge |
| ---------------------------- | ------ | -------- | --------- | --------- |
| Step-by-step hints           | Yes    | No       | No        | No        |
| Reference path and ghost car | Yes    | No       | No        | No        |
| C centres the wheel          | Yes    | No       | No        | No        |
| Collision warning            | Yes    | Yes      | Yes       | Yes       |
| Next-space invasion warning  | Yes    | Yes      | No        | Yes       |
| Minimap in driver view       | Yes    | Yes      | No        | Yes       |
| Parking sensors              | Yes    | Yes      | No        | Yes       |
| Time limit                   | None   | None     | 5 minutes | None      |

**Challenge** plays by the Practice rules with much less room: a narrower aisle,
closed on the far side by a wall or parked cars. The target space is the same
size. Get comfortable in Practice first. Start from the same technique, but:

- in forward perpendicular parking one turn is not enough: go in with full lock,
  reverse with the opposite lock, then drive in;
- in reverse perpendicular and angled parking, turn a little less than full
  lock, or the front of the car reaches the far side.

**Watch the manoeuvre** shows the challenge version when Challenge was the last
mode you played.

### Following the guidance

- The **ghost car** (dashed outline) shows where you should be at the next key
  moment. The faint line is the recommended path of the rear axle.
- At a turning point, stop level with the ghost car. The game tells you if you
  stopped short or went past it; adjust before continuing.
- React to a hint straight away. The margin for turning and straightening is
  small, as in a real car.
- If the car ends up crooked, pull out a little and drive back in.

## 5. Scenarios

There are ten: each manoeuvre below on the right and on the left. The left
versions are the mirror image of the right ones, so swap "right" and "left" in
the steps.

Always start by looking at where the target space is.

### Perpendicular parking, reverse

1. Drive forward past the space, parallel to the row.
2. Stop at the braking marker, beyond the space.
3. Select reverse.
4. Holding the brake, turn the wheel fully towards the space.
5. Reverse slowly.
6. As the car lines up with the space, straighten the wheel.
7. Keep reversing and stop with the whole car inside.

### Perpendicular parking, forward

1. Approach from the wide side of the aisle, so the front corner has room to
   swing.
2. When the front bumper reaches the near line, turn fully towards the space.
3. As the car lines up, straighten the wheel.
4. Move in and stop.

### Parallel parking

1. Start beside the front car, with both rear bumpers level and a small gap.
2. Select reverse and back up straight to the turning marker.
3. Holding the brake, turn fully towards the kerb.
4. Reverse until the car is at about 45 degrees.
5. Stop, straighten the wheel and reverse a little further.
6. Once your front corner can clear the car ahead, turn fully away from the
   kerb and keep reversing.
7. Straighten the wheel when the car is parallel to the kerb.
8. Move forward slightly to centre the car.

A kerb runs behind the angled spaces: going too far in counts as a collision.

### Angled parking, forward

1. Drive along the aisle to the turning marker.
2. Turn towards the space and drive into the 45-degree bay.
3. Straighten the wheel as the car lines up, then stop inside.

### Angled parking, reverse

1. Drive past the space and stop.
2. Select reverse.
3. Holding the brake, turn fully towards the space.
4. Reverse slowly, straighten as the car lines up, and stop inside.

## 6. When is the car parked?

All of these must be true:

- the whole car is inside the target space;
- it is aligned with the space to within 5 degrees;
- the nose points the right way: out towards the aisle if you reversed in,
  inwards if you drove in forward;
- it is not touching anything;
- it has been completely stopped for 1 second;
- in parallel parking, it is no more than 30 cm from the kerb.

The attempt then ends by itself.

### Collisions

If you hit a parked car, a wall or a kerb, your car stops and the collision is
counted, and you hear a soft thud. You can drive away again.

### Parking sensors

In Guided, Practice and Challenge modes the car has four sensors at the front and four at
the back. Each lights the area of the bumper facing the nearest obstacle (a car,
wall, kerb or post):

| Colour | Distance from the car |
| ------ | --------------------- |
| Yellow | 0.7 to 1.5 m          |
| Orange | 0.3 to 0.7 m          |
| Red    | 0.3 m or less         |

The outer sensors also cover the corners and a little of each side, where the
car swings when you turn. In the top-down view the coloured bands appear around
the car; in the driver view a small panel at the bottom right shows them.

The beep gets faster as you get closer and becomes a steady tone in the red
zone. It follows the direction you are driving: the front sensors in D, the rear
ones in R.

Sensors do not see painted lines, so they will not tell you that you are leaving
the space. Watch the invasion warning for that.

## 7. Results

| Outcome               | Meaning                                                                                     |
| --------------------- | ------------------------------------------------------------------------------------------- |
| Correct               | Parked, no collisions, and no more than two direction changes above the reference manoeuvre |
| Completed with errors | Parked, but with collisions or too many direction changes                                   |
| Not completed         | You pressed Finish, or the exam time ran out                                                |

The screen compares your attempt with the reference: collisions, direction
changes, time, distance from the centre of the space and alignment error.

### Score

A parked car starts at 100 points:

| Penalty                                            | Points           |
| -------------------------------------------------- | ---------------- |
| Each collision                                     | −25              |
| Each direction change above the reference plus one | −5 (at most −20) |
| Alignment error, from 0° to 5°                     | 0 to −10         |
| Distance from the centre of the space, 0 to 0.5 m  | 0 to −10         |
| Exam only: taking more than 3 minutes              | −10              |

An attempt that is not completed scores 0. Correcting your position a couple of
times costs little: the aim is to learn, not to race.

### Advice

Up to three tips explain what went wrong, for example:

- you turned or straightened too early or too late, and by how many metres;
- you did not turn the wheel enough;
- you never counter-steered or never straightened;
- what you hit, and whether you were going forward or reversing;
- the car finished off-centre or crooked.

## 8. Demo and replay

**Watch the manoeuvre** (in the scenario list) plays the reference manoeuvre.
Two traces show the paths of the front and rear axles, with a caption at each
key moment.

**Watch replay** (on the results screen) plays your attempt next to the
reference path and ghost car, with markers where things happened.

Both let you pause, restart, play at 0.5×, 1× or 2×, and drag the position bar.

## 9. Driver view

Press **V** to drive from the driver's seat. Press it again to return.

- In small windows the minimap and the sensor panel shrink, so the mirrors stay
  visible.
- The steering wheel turns with your input.
- The interior mirror and both side mirrors are live.
- The **rear camera** appears large in the middle of the screen when you select R, even while
  stopped, and disappears in D.
- The rear camera lines show distances behind the bumper, and the path the rear
  corners will follow if you keep the wheel as it is. Turn the wheel and watch
  the path change before you move.
- In Guided, Practice and Challenge modes a small top-down map helps you relate what you
  see to where the car is.

Learn each manoeuvre from above first, then repeat it from the driver's seat.

## 10. Progress and settings

Your best result for each scenario and mode appears in the scenario list. The
language, last mode and best results are saved in your browser only; nothing is
sent anywhere.

In **Settings** you can change the language, turn the parking sensors, their
sound or the collision sound on and off, or **Reset progress** (the language,
sensor and sound settings are kept).

## 11. Troubleshooting

| Problem                    | What to do                                                               |
| -------------------------- | ------------------------------------------------------------------------ |
| The keys do nothing        | Click inside the game window. Check that it is not paused.               |
| The driver view is missing | It needs WebGL. Enable hardware acceleration or use the top-down view.   |
| The driver view is slow    | Add `?fps=1` to the address to see the frame rate, and close other tabs. |
| The C key does nothing     | It only works in Guided mode.                                            |
| No parking sensors or beep | They are off in the exam. Check both switches in Settings.               |
| My results disappeared     | They are stored per browser and are lost if you clear its data.          |

Parking Academy is a learning aid. It does not replace driving lessons, and a
real car will differ in size, steering and visibility.
