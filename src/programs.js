// The programs on the library shelves. They are written in the city's own small language (see language.js).
// A program has 8 pockets (r0 to r7), 256 numbers of memory and a screen of 32 x 32 lights.
// Colors: 0 dark, 1 red, 2 green, 3 yellow, 4 blue, 5 pink, 6 sky blue, 7 white.
(function (root) {
  const snake = `
; SNAKE
; memory 0 to 127 remembers every turn, so the tail can follow the head
first = 128
last = 129
tailx = 130
taily = 131
grow = 132
foodx = 133
foody = 134
score = 135
alone = 136     ; 1 when nobody is playing and the city plays by itself
want = 137

start:  set r1, 0           ; clear the screen and draw the wall
rows:   send y, r1
        set r0, 0
cols:   send x, r0
        set r4, 4
        compare r0, 0
        jump dot if same
        compare r0, 31
        jump dot if same
        compare r1, 0
        jump dot if same
        compare r1, 31
        jump dot if same
        set r4, 0
dot:    send color, r4
        add r0, 1
        compare r0, 32
        jump cols if less
        add r1, 1
        compare r1, 32
        jump rows if less

        set r0, 3           ; a new snake, three steps long
        save [first], r0
        set r3, 0
        save [last], r3
        save [grow], r0
        save [score], r3
        set r2, 1
trail:  sub r0, 1
        save [r0], r2
        compare r0, 0
        jump trail if different
        save [want], r2
        save [alone], r2
        set r0, 5
        save [tailx], r0
        set r1, 16
        save [taily], r1
        send y, r1
        set r4, 2
body:   send x, r0
        send color, r4
        add r0, 1
        compare r0, 9
        jump body if less
        sub r0, 1           ; r0, r1 is the head, r2 its direction: 0 up, 1 right, 2 down, 3 left
        call newfood

step:   set r7, 6           ; wait for six bells, and listen to the keys
        set r4, 0
wait:   read r4, keys
        and r4, 15
        jump quiet if same
        set r3, 0
which:  half r4
        jump found if notless
        add r3, 1
        jump which
found:  set r4, 0
        save [alone], r4
        xor r5, r3, r2      ; never turn straight back
        compare r5, 2
        jump quiet if same
        save [want], r3
quiet:  read r4, bell
        and r4, 1
        jump wait if same
        send bell, r4
        set r4, 0
        send horn, r4
        sub r7, 1
        jump wait if different

        load r4, [alone]
        and r4, 1
        jump move if same

        load r5, [foodx]    ; nobody plays: walk to the food, and try another way if something is there
        load r6, [foody]
        set r3, 1
        compare r0, r5
        jump try if less
        set r3, 3
        jump try if different
        set r3, 2
        compare r1, r6
        jump try if less
        set r3, 0
try:    set r7, 4
again:  set r5, r0
        set r6, r1
        call walk
        compare r4, 2
        jump good if less
        add r3, 1
        and r3, 3
        sub r7, 1
        jump again if different
good:   save [want], r3

move:   load r2, [want]
        load r5, [first]    ; remember this turn for the tail
        save [r5], r2
        add r5, 1
        and r5, 127
        save [first], r5
        send x, r0
        send y, r1
        set r4, 2
        send color, r4
        set r3, r2
        set r5, r0
        set r6, r1
        call walk
        set r0, r5
        set r1, r6
        set r7, r4
        set r4, 3
        send color, r4
        compare r7, 1
        jump eat if same
        compare r7, 0
        jump crash if different

        load r7, [grow]
        compare r7, 0
        jump tail if same
        sub r7, 1
        save [grow], r7
        jump step
tail:   load r5, [tailx]
        load r6, [taily]
        send x, r5
        send y, r6
        set r4, 0
        send color, r4
        load r7, [last]
        load r3, [r7]
        add r7, 1
        and r7, 127
        save [last], r7
        call walk
        save [tailx], r5
        save [taily], r6
        jump step

eat:    set r4, 24
        send horn, r4
        load r7, [score]
        add r7, 1
        save [score], r7
        load r5, [first]    ; do not grow longer than the memory
        load r6, [last]
        sub r5, r5, r6
        and r5, 127
        compare r5, 120
        jump full if notless
        set r7, 3
        save [grow], r7
full:   call newfood
        jump step

crash:  set r4, 1
        send color, r4
        set r4, 3
        send horn, r4
        set r7, 90
rest:   read r4, bell
        and r4, 1
        jump rest if same
        send bell, r4
        compare r7, 75
        jump loud if notless
        set r4, 0
        send horn, r4
loud:   sub r7, 1
        jump rest if different
        jump start

walk:   compare r3, 1       ; one step from r5, r6 in direction r3, then look what is there
        jump east if same
        jump north if less
        compare r3, 2
        jump south if same
        sub r5, 1
        jump look
east:   add r5, 1
        jump look
north:  sub r6, 1
        jump look
south:  add r6, 1
look:   send x, r5
        send y, r6
        read r4, pixel
        return

newfood: read r5, dice      ; throw the dice until the place is empty
        read r6, dice
        and r5, 31
        and r6, 31
        send x, r5
        send y, r6
        read r4, pixel
        compare r4, 0
        jump newfood if different
        set r4, 1
        send color, r4
        save [foodx], r5
        save [foody], r6
        return
`;

  const bricks = `
; BRICKS
paddle = 128
idle = 129      ; how long nobody touched the keys
left = 130      ; bricks left
score = 131
tick = 132
colors = 140

start:  set r4, 0
        save [score], r4
        set r4, 255
        save [idle], r4
level:  set r4, 48
        save [left], r4
        set r1, 0           ; draw everything: bricks on top, dark below
rows:   send y, r1
        set r5, r1
        sub r5, 3
        set r0, 0
cols:   send x, r0
        set r4, 0
        compare r5, 6
        jump dot if notless
        set r6, r0
        and r6, 3
        compare r6, 3
        jump dot if same
        set r6, colors
        add r6, r5
        load r4, [r6]
dot:    send color, r4
        add r0, 1
        compare r0, 32
        jump cols if less
        add r1, 1
        compare r1, 32
        jump rows if less
        set r0, 13
        save [paddle], r0
        set r1, 30
        send y, r1
        set r4, 7
board:  send x, r0
        send color, r4
        add r0, 1
        compare r0, 19
        jump board if less

serve:  read r0, dice       ; r0, r1 is the ball, r2 and r3 its direction
        and r0, 15
        add r0, 8
        set r1, 14
        set r2, 1
        set r3, 1
        read r4, dice
        and r4, 1
        jump loop if same
        set r2, 255

loop:   read r4, bell
        and r4, 1
        jump loop if same
        send bell, r4
        set r4, 0
        send horn, r4
        load r7, [tick]
        add r7, 1
        save [tick], r7
        and r7, 1
        jump ball if different

        read r4, keys       ; move the board
        load r5, [idle]
        set r6, r4
        and r6, 10
        jump nokey if same
        set r5, 0
        save [idle], r5
        half r4
        half r4
        jump goright if notless
        jump goleft
nokey:  compare r5, 255
        jump self if same
        add r5, 1
        save [idle], r5
        jump ball
self:   load r5, [paddle]   ; nobody plays: follow the ball
        add r5, 2
        compare r5, r0
        jump goright if less
        sub r5, 1
        compare r0, r5
        jump goleft if less
        jump ball
goright: load r5, [paddle]
        compare r5, 26
        jump ball if notless
        set r6, 30
        send y, r6
        send x, r5
        set r4, 0
        send color, r4
        add r5, 1
        save [paddle], r5
        add r5, 5
        send x, r5
        set r4, 7
        send color, r4
        jump ball
goleft: load r5, [paddle]
        compare r5, 0
        jump ball if same
        set r6, 30
        send y, r6
        sub r5, 1
        save [paddle], r5
        send x, r5
        set r4, 7
        send color, r4
        add r5, 6
        send x, r5
        set r4, 0
        send color, r4

ball:   load r7, [tick]     ; the ball moves on two bells of four
        and r7, 3
        compare r7, 2
        jump loop if notless
        send x, r0
        send y, r1
        set r4, 0
        send color, r4
        add r5, r0, r2      ; r5, r6 is the next place
        compare r5, 32
        jump side if less
        set r4, 0
        sub r2, r4, r2
        add r5, r0, r2
side:   add r6, r1, r3
        compare r6, 255
        jump roof if different
        set r3, 1
        set r6, 1
roof:   compare r6, 31
        jump lost if same
        send x, r5
        send y, r6
        read r4, pixel
        compare r4, 0
        jump free if same
        compare r6, 30
        jump hit if different

        set r3, 255         ; back up from the board. The side it hits decides the way
        set r6, 29
        set r4, 12
        send horn, r4
        load r7, [paddle]
        add r7, 3
        set r2, 255
        compare r5, r7
        jump free if less
        set r2, 1
        jump free

hit:    set r4, 19          ; a brick: take its three lights away
        add r4, r4, r6
        send horn, r4
        set r7, r5
        and r7, 252
        set r4, 0
        send x, r7
        send color, r4
        add r7, 1
        send x, r7
        send color, r4
        add r7, 1
        send x, r7
        send color, r4
        sub r3, r4, r3
        set r5, r0
        set r6, r1
        load r7, [score]
        add r7, 1
        save [score], r7
        load r7, [left]
        sub r7, 1
        save [left], r7
        jump level if same

free:   set r0, r5
        set r1, r6
        send x, r0
        send y, r1
        set r4, 3
        send color, r4
        jump loop

lost:   set r4, 3
        send horn, r4
        set r7, 40
sad:    read r4, bell
        and r4, 1
        jump sad if same
        send bell, r4
        sub r7, 1
        jump sad if different
        jump serve
`;

  const life = `
; LIFE
; Every light looks at its 8 neighbours. Alone or crowded it goes out. Beside exactly three, a new one is born.
; green is alive now. While the city counts, red marks what will be alive next.
rounds = 128

start:  set r1, 0
rows:   send y, r1
        set r0, 0
cols:   send x, r0
        read r4, dice
        and r4, 3
        set r4, 0
        jump empty if different
        set r4, 2
empty:  send color, r4
        add r0, 1
        compare r0, 32
        jump cols if less
        add r1, 1
        compare r1, 32
        jump rows if less
        set r7, 0
        save [rounds], r7

next:   read r4, keys       ; any key: a new beginning
        and r4, 31
        jump start if different
        load r7, [rounds]
        add r7, 1
        save [rounds], r7
        compare r7, 90
        jump start if same
        set r1, 0
line:   set r0, 31          ; r4, r5, r6: how many are alive in the column to the left, here, and to the right
        call column
        set r4, r6
        set r0, 0
        call column
        set r5, r6
cell:   add r0, 1
        call column
        sub r0, 1
        add r7, r4, r5
        add r7, r7, r6
        send x, r0
        send y, r1
        read r2, pixel
        compare r7, 3       ; three with itself: alive. Four: stays as it is
        jump lives if same
        compare r7, 4
        jump moved if different
        set r3, r2
        and r3, 2
        jump moved if same
lives:  set r3, 1
        or r2, r2, r3
        send color, r2
moved:  set r4, r5
        set r5, r6
        add r0, 1
        compare r0, 32
        jump cell if less
        add r1, 1
        compare r1, 32
        jump line if less

        set r1, 0           ; now everybody changes together
rows2:  send y, r1
        set r0, 0
cols2:  send x, r0
        read r4, pixel
        and r4, 1
        double r4
        send color, r4
        add r0, 1
        compare r0, 32
        jump cols2 if less
        add r1, 1
        compare r1, 32
        jump rows2 if less
        jump next

column: send x, r0
        set r6, 0
        sub r1, 1
        send y, r1
        read r3, pixel
        and r3, 2
        add r6, r6, r3
        add r1, 1
        send y, r1
        read r3, pixel
        and r3, 2
        add r6, r6, r3
        add r1, 1
        send y, r1
        read r3, pixel
        and r3, 2
        add r6, r6, r3
        half r6
        sub r1, 1
        return
`;

  const fractal = `
; INFINITY
; For every light: take a number, multiply it by itself, add where you are, and repeat.
; The color says how many times it went round before it flew away.
px = 0
py = 1
turns = 2
chi = 3
clo = 4
dhi = 5
dlo = 6
picture = 7
zx = 8
zy = 9
colors = 16     ; 24 colors
places = 64     ; pairs of numbers, one pair for each picture

start:  set r7, 0
        save [picture], r7
paint:  set r7, 0
        save [py], r7
rows:   set r7, 0
        save [px], r7
cols:   load r0, [px]       ; where is this light?
        send x, r0
        load r1, [py]
        send y, r1
        set r4, 5
        load r7, [picture]
        compare r7, 0
        jump first if same
        set r4, 7
        mul r0, r0, r4
        add r0, 148
        set r4, 5
        mul r1, r1, r4
        add r1, 178
        set r6, places      ; the later pictures start from the light and always add the same number
        add r6, r6, r7
        add r6, r6, r7
        load r2, [r6]
        add r6, 1
        load r3, [r6]
        jump begin
first:  mul r0, r0, r4
        add r0, 128
        mul r1, r1, r4
        add r1, 179
        set r2, r0
        set r3, r1

begin:  save [zx], r0
        save [zy], r1
        set r4, 64          ; split the number to add into a big and a small part
        set r5, 0
        add r6, r2, r4
        add r6, r6, r4
        mul r5, r6, r4
        save [clo], r5
        mulh r5, r6, r4
        sub r5, 32
        save [chi], r5
        add r6, r3, r4
        add r6, r6, r4
        mul r5, r6, r4
        save [dlo], r5
        mulh r5, r6, r4
        sub r5, 32
        save [dhi], r5
        set r7, 0
        save [turns], r7

round:  load r0, [zx]
        load r1, [zy]
        set r7, r0          ; r7 remembers if the answer will be minus
        xor r7, r7, r1
        add r0, 0
        jump plus1 if plus
        set r2, 0
        sub r0, r2, r0
plus1:  add r1, 0
        jump plus2 if plus
        set r2, 0
        sub r1, r2, r1
plus2:  mul r2, r0, r0      ; x times x
        mulh r3, r0, r0
        mul r4, r1, r1      ; y times y
        mulh r5, r1, r1
        add r6, r2, r4
        addc r6, r3, r5
        compare r6, 64
        jump away if notless
        sub r2, r2, r4
        subc r3, r3, r5
        load r4, [clo]
        load r5, [chi]
        add r2, r2, r4
        addc r3, r3, r5
        mul r4, r0, r1      ; two times x times y
        mulh r5, r0, r1
        add r4, r4, r4
        addc r5, r5, r5
        add r7, 0
        jump plus3 if plus
        set r6, 0
        sub r4, r6, r4
        subc r5, r6, r5
plus3:  load r6, [dlo]
        add r4, r4, r6
        load r6, [dhi]
        addc r5, r5, r6
        set r6, 32          ; round to the nearest
        add r2, r2, r6
        set r6, 0
        addc r3, r3, r6
        set r6, 32
        add r4, r4, r6
        set r6, 0
        addc r5, r5, r6
        set r6, r3          ; too far away?
        add r6, 32
        compare r6, 64
        jump away if notless
        set r6, r5
        add r6, 32
        compare r6, 64
        jump away if notless
        add r2, r2, r2
        addc r3, r3, r3
        add r2, r2, r2
        addc r3, r3, r3
        save [zx], r3
        add r4, r4, r4
        addc r5, r5, r5
        add r4, r4, r4
        addc r5, r5, r5
        save [zy], r5
        load r7, [turns]
        add r7, 1
        save [turns], r7
        compare r7, 24
        jump round if less
        set r4, 0
        jump dot
away:   load r7, [turns]
        add r7, colors
        load r4, [r7]
dot:    send color, r4
        load r7, [px]
        add r7, 1
        save [px], r7
        compare r7, 32
        jump cols if less
        load r7, [py]
        add r7, 1
        save [py], r7
        compare r7, 32
        jump rows if less

        set r7, 200         ; let people look at it
look:   read r4, bell
        and r4, 1
        jump look if same
        send bell, r4
        read r4, keys
        and r4, 31
        jump change if different
        sub r7, 1
        jump look if different
change: load r7, [picture]
        add r7, 1
        and r7, 7
        save [picture], r7
        jump paint
`;

  const sum = `
; A SUM
; memory 0 to 97 holds the shapes of the signs 0 to 9, plus, minus, times and equals
a = 100
b = 101
sign = 102      ; 0 plus, 1 minus, 2 times
powers = 104    ; 1000, 100, 10 and 1, as big and small parts
text = 112
ink = 128
place = 129
below = 130     ; 1 when the answer is less than nothing
answer = 131
answerhi = 132

        load r4, [a]        ; write the first number
        set r5, 0
        set r6, text
        call digits
        load r7, [sign]
        add r7, 10
        save [r6], r7
        add r6, 1
        load r4, [b]        ; and the second
        set r5, 0
        call digits
        load r1, [a]
        load r2, [b]
        load r7, [sign]
        compare r7, 1
        jump plus if less
        jump minus if same
        mul r4, r1, r2
        mulh r5, r1, r2
        jump done
minus:  sub r4, r1, r2
        set r5, 0
        jump done if notless
        sub r4, r2, r1      ; less than nothing: turn it round and write a minus
        set r5, 1
        save [below], r5
        set r5, 0
        jump done
plus:   add r4, r1, r2      ; the sum itself is only this one line
        set r5, 0
        addc r5, r5, r5
done:   save [answer], r4
        save [answerhi], r5
        set r7, 13
        save [r6], r7
        add r6, 1
        load r7, [below]
        compare r7, 0
        jump write if same
        set r7, 11
        save [r6], r7
        add r6, 1
write:  call digits
        set r7, 255
        save [r6], r7

        set r6, text        ; paint the signs one by one
        set r0, 1
        set r1, 6
        set r5, 7
paint:  load r2, [r6]
        compare r2, 255
        jump end if same
        compare r2, 13
        jump next if different
        set r0, 1           ; the answer goes on a new line, in yellow
        set r1, 19
        set r5, 3
next:  save [ink], r5
        save [place], r6
        call glyph
        load r6, [place]
        load r5, [ink]
        add r6, 1
        jump paint
end:    jump end

glyph:  set r3, r2          ; seven lines of five lights each
        double r3
        add r3, r3, r2
        double r3
        add r3, r3, r2
        set r7, 7
line:   load r4, [r3]
        send y, r1
        set r6, 5
light:  half r4
        jump dark if less
        send x, r0
        send color, r5
dark:   add r0, 1
        sub r6, 1
        jump light if different
        sub r0, 5
        add r1, 1
        add r3, 1
        sub r7, 1
        jump line if different
        sub r1, 7
        add r0, 6
        return

digits: set r7, powers      ; take away thousands, then hundreds, then tens, then ones
        set r0, 0           ; 0 while only zeros came
size:   load r1, [r7]
        add r7, 1
        load r2, [r7]
        add r7, 1
        set r3, 0
take:   sub r4, r4, r1
        subc r5, r5, r2
        jump back if less
        add r3, 1
        jump take
back:   add r4, r4, r1      ; that was one time too many
        addc r5, r5, r2
        or r0, r0, r3
        compare r7, text    ; the last one is always written
        jump put if same
        compare r0, 0
        jump size if same
put:    save [r6], r3
        add r6, 1
        compare r7, text
        jump size if less
        return
`;

  const words = (dir) => `
; YOUR WORDS
; memory holds the picture of the words: 128 columns, 16 lights high
        set r3, 0           ; the first column to show
frame:  set r0, 0
column: add r2, r3, r0      ; which column of the picture stands here?
        and r2, 127
        half r5, r2         ; its color
        half r5
        half r5
        and r5, 7
        jump ink if different
        set r5, 7
ink:    double r2
        send x, r0
        set r1, 8
        load r4, [r2]
        call eight
        add r2, 1
        load r4, [r2]
        call eight
        add r0, 1
        compare r0, 32
        jump column if less
        add r3, ${dir}
        jump frame

eight:  set r7, 8
light:  send y, r1
        half r4
        jump on if notless
        set r6, 0
        send color, r6
        jump down
on:     send color, r5
down:   add r1, 1
        sub r7, 1
        jump light if different
        return
`;

  const own = `
; YOUR OWN PROGRAM
; Change it and press Run. This one paints a carpet.
        set r1, 0
again:  add r3, 1
rows:   send y, r1
        set r0, 0
cols:   send x, r0
        xor r4, r0, r1      ; mix column and line
        add r4, r4, r3
        half r4
        half r4
        send color, r4
        add r0, 1
        compare r0, 32
        jump cols if less
        add r1, 1
        compare r1, 32
        jump rows if less
        jump again
`;

  // the shapes of 0 to 9 and of + - x =, seven lines of five lights
  const FONT = ['01110100011001110101110011000101110', '00100011000010000100001000010001110', '01110100010000100010001000100011111', '11111000100010000010000011000101110', '00010001100101010010111110001000010', '11111100001111000001000011000101110', '00110010001000011110100011000101110', '11111000010001000100010000100001000', '01110100011000101110100011000101110', '01110100011000101111000010001001100',
    '00000001000010011111001000010000000', '00000000000000011111000000000000000', '00000100010101000100010101000100000', '00000000001111100000111110000000000'];
  const font = FONT.flatMap((s) => s.match(/.{5}/g).map((r) => [...r].reduce((v, c, k) => v | (c === '1') << k, 0)));

  const sumData = ({ a = 27, b = 15, sign = 0 }) => {
    const d = new Uint8Array(256);
    d.set(font); d[100] = a; d[101] = b; d[102] = sign;
    [1000, 100, 10, 1].forEach((p, k) => { d[104 + k * 2] = p & 255; d[105 + k * 2] = p >> 8; });
    return d;
  };
  const q = (v) => Math.round(v * 64) & 255;
  const fractalData = () => {
    const d = new Uint8Array(256);
    d.set([4, 4, 4, 6, 6, 2, 2, 3, 3, 3, 1, 1, 1, 1, 5, 5, 5, 5, 5, 7, 7, 7, 7, 7], 16);
    [[0, 0], [-0.8, 0.156], [-0.4, 0.6], [-0.123, 0.745], [0.285, 0.01], [-0.75, 0.11], [0, 0.8], [-0.7, -0.35]].forEach(([x, y], k) => { d[64 + k * 2] = q(x); d[65 + k * 2] = q(y); });
    return d;
  };
  const brickData = () => { const d = new Uint8Array(256); d.set([1, 5, 3, 2, 6, 4], 140); return d; };

  const T = (s) => s.replace(/^\n/, '');
  root.TC = root.TC || {};
  // beats: how fast the heart beats at full speed, in heartbeats per second
  root.TC.programs = {
    snake: { make: () => ({ source: T(snake), data: null }), beats: 60000, keys: 'cross', score: 135 },
    bricks: { make: () => ({ source: T(bricks), data: brickData() }), beats: 60000, keys: 'sides', score: 131 },
    fractal: { make: () => ({ source: T(fractal), data: fractalData() }), beats: 60000 },
    life: { make: () => ({ source: T(life), data: null }), beats: 60000, keys: 'one' },
    words: { make: (o) => ({ source: T(words(o.rtl ? 255 : 1)), data: o.picture || null }), beats: 70000 },
    sum: { make: (o) => ({ source: T(sum), data: sumData(o) }), beats: 60000 },
    own: { make: (o) => ({ source: o.source || T(own), data: null }), beats: 70000, keys: 'cross' },
  };
})(typeof self !== 'undefined' ? self : globalThis);
