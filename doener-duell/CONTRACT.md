# DÖNER-DUELL – shared contract
2-minute vertical (1080x1920, 30 fps) blocky-toy-figure 3D animation in the "In this town ..." short format, German.
Three.js 0.160 (vendored in vendor/three), software WebGL (SwiftShader, 4 CPUs) -> effects must be cheap. No GPU.
Everything original: own characters, names, designs, music. No existing characters, songs, samples, logos, catchphrases.

## Story
In this town there is exactly ONE döner per day, and whoever wants it has to fight for it.
- BEN: narrator, ordinary hungry guy. Mustard-yellow hoodie, brown hair, green backpack. Dry, slightly whiny humour.
- MIRA MONSUN: storm fighter. Teal raincoat with hood, short black bob, yellow rubber boots, yellow umbrella = her weapon. Cool, cheeky. Colour: teal #19d3c5 / white / yellow #ffd23c.
- BARON GLUT: magma smith. Huge, charcoal body, leather apron, iron welding mask with glowing slit, giant hammer. Booming, pompous. Colour: ember #ff5a1f / gold #ffb13c / charcoal.
- OMA ERNA: tiny granny with rollator, lilac cardigan, grey bun. The strongest person in town.
- DÖNERMANN KEMAL: shop owner, white apron, moustache.
Specials: Mira "AUGE DES STURMS" (world turns into a night hurricane; rain freezes in mid-air; lightning barrage).
Glut "SONNENSCHMIEDE" (world turns into a sky of floating lava rock under a giant forge-sun; giant glowing anvils rain down).

## Space
Metres. y up, ground y=0. Figures ~1.9 m tall (Glut 2.6). Plaza centred at origin, radius ~14. Döner shop at z=-13 facing +z.
Fights happen within ~10 m of origin, in the air up to y=12. Camera typically 4-14 m away, fov 35-75, portrait.

## Time
EVERY visual is a pure function of time: no Math.random at draw time, no accumulated state, frames render out of order in 4 processes. Seeded hash only.
