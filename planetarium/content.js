// What the guide says, and the places it can be said from. Coordinates are J2000 degrees.

// Fixed sights the tour can choose from. weight = how much a first-time viewer gains from it.
const SIGHTS = [
  { id: 'orion', con: 'Ori', ra: 84, dec: -1, fov: 48, weight: 10, name: 'Orion', key: 'M42', eye: 'M42',
    text: 'Three stars in a tight, straight row make the belt. Orange Betelgeuse marks one shoulder and blue-white Rigel the opposite foot. The colours are real: Rigel’s surface is more than three times as hot as Betelgeuse’s.',
    tip: 'Hanging from the belt is a fuzzy patch, the Orion Nebula. It is a cloud about 1,300 light years away where stars are forming now, and binoculars show it well.' },
  { id: 'pleiades', con: 'Tau', ra: 63, dec: 20, fov: 42, weight: 9.5, name: 'Taurus and the Pleiades', key: 'M45', eye: 'M45',
    text: 'Orange Aldebaran is the eye of the bull, in a V of stars that forms its face. Beyond it is a tiny misty dipper: the Pleiades, a family of stars born together about 100 million years ago.',
    tip: 'Count the Pleiades without help. Six is good, seven is very good. Binoculars show dozens.' },
  { id: 'andromeda', con: 'And', ra: 13, dec: 37, fov: 46, weight: 8.5, name: 'The Andromeda Galaxy', key: 'M31', eye: 'M31',
    text: 'The faint smudge here is another galaxy. Its light left about 2.5 million years ago, before our own species existed. Nothing else this far away is easy to see with your eyes alone.',
    tip: 'Look slightly to one side of it. The edge of your vision is better at catching faint light. Binoculars show a long oval glow.' },
  { id: 'cassiopeia', con: 'Cas', ra: 15, dec: 60, fov: 42, weight: 6.5, name: 'Cassiopeia', key: 'con:Cas',
    text: 'Five bright stars make a crooked W, or an M, depending on the hour. From much of the northern hemisphere it never sets. It wheels around the pole star opposite the Plough.',
    tip: 'Sweep binoculars along the Milky Way running through the W. The field fills with small star clusters.' },
  { id: 'dipper', con: 'UMa', ra: 180, dec: 55, fov: 58, weight: 7.5, name: 'The Plough, or Big Dipper', key: 'con:UMa',
    text: 'Seven stars draw a saucepan with a bent handle. They are only the back and tail of the Great Bear. Five of the seven are moving through space together, as a scattered cluster of siblings.',
    tip: 'Look at the middle star of the handle. A small companion sits right beside it: Mizar and Alcor, an old test of eyesight.' },
  { id: 'dogstar', con: 'CMa', ra: 102, dec: -20, fov: 46, weight: 9, name: 'Sirius', key: 'star:Sirius', eye: 'star:Sirius',
    text: 'This is the brightest star in the night sky, partly because it is close: 8.6 light years. Low down, our churning air splits its light and makes it flash red, green and blue.',
    tip: 'Follow Orion’s belt down and to the left from the north, or up and to the right from the south, and you arrive here.' },
  { id: 'gemini', con: 'Gem', ra: 107, dec: 24, fov: 44, weight: 6.8, name: 'Gemini', key: 'con:Gem',
    text: 'Castor and Pollux are the heads of the twins, and two rows of fainter stars are their bodies. They are not a true pair. Pollux is a single orange giant, and Castor is six stars bound together.',
    tip: 'Compare their colours. Pollux is the brighter and yellower of the two.' },
  { id: 'capella', con: 'Aur', ra: 84, dec: 40, fov: 42, weight: 5.8, name: 'Capella and Auriga', key: 'star:Capella', eye: 'star:Capella',
    text: 'Capella is the sixth brightest star in the night sky. The single golden point is really two giant stars circling each other every 104 days, 43 light years away.',
    tip: 'Follow the loop of stars that makes Auriga. Binoculars pick out three hazy clusters inside it.' },
  { id: 'perseus', con: 'Per', ra: 50, dec: 48, fov: 42, weight: 6, name: 'Perseus and the Double Cluster', key: 'dso:Double Cluster', eye: 'dso:Double Cluster',
    text: 'Halfway between Perseus and Cassiopeia is a bright knot in the Milky Way. It is two star clusters side by side, about 7,500 light years away.',
    tip: 'Here binoculars beat most telescopes, because both clusters fit in one view.' },
  { id: 'leo', con: 'Leo', ra: 160, dec: 16, fov: 46, weight: 7, name: 'Leo', key: 'star:Regulus', eye: 'star:Regulus',
    text: 'A backwards question mark is the lion’s mane, with Regulus as the dot. Regulus spins so fast, about once every 16 hours, that it bulges at the waist.',
    tip: 'Look for the triangle to the east of the question mark. That is the lion’s back and tail.' },
  { id: 'arcturus', con: 'Boo', ra: 217, dec: 25, fov: 50, weight: 8, name: 'Arcturus', key: 'star:Arcturus', eye: 'star:Arcturus',
    text: 'Follow the curve of the Plough’s handle and you reach this orange star, the brightest in the northern half of the sky. It is an ageing giant about 25 times as wide as the Sun and 37 light years away.',
    tip: 'Keep following the same arc and you come to blue-white Spica in Virgo.' },
  { id: 'spica', con: 'Vir', ra: 200, dec: -4, fov: 52, weight: 5.6, name: 'Spica and Virgo', key: 'star:Spica', eye: 'star:Spica',
    text: 'Spica looks like one star but is two, so close that they orbit in four days and pull each other out of shape. They are about 250 light years away.',
    tip: 'The dark area between Virgo and Leo holds the Virgo Cluster, more than a thousand galaxies. A small telescope can find a handful.' },
  { id: 'triangle', con: 'Lyr', ra: 292, dec: 32, fov: 70, weight: 8.5, name: 'The Summer Triangle', key: 'star:Vega', eye: 'star:Vega',
    text: 'Vega, Deneb and Altair make a huge triangle that belongs to three constellations. Vega and Altair are neighbours at 25 and 17 light years. Deneb looks similar but is well over a thousand light years away, and vastly more luminous.',
    tip: 'The Milky Way runs through the triangle. On a dark night, look for the black rift of dust that splits it.' },
  { id: 'cygnus', con: 'Cyg', ra: 305, dec: 40, fov: 44, weight: 7, name: 'Cygnus and Albireo', key: 'star:Albireo', eye: 'star:Albireo',
    text: 'Deneb is the swan’s tail, and its long neck stretches down the Milky Way to Albireo at the beak. From another angle the same stars make the Northern Cross.',
    tip: 'Any small telescope splits Albireo into two stars, one gold and one blue. It is the best-loved double in the sky.' },
  { id: 'hercules', con: 'Her', ra: 255, dec: 32, fov: 42, weight: 5.5, name: 'Hercules and its great cluster', key: 'M13', eye: 'M13',
    text: 'Four middling stars make a lopsided square called the Keystone. On its western side is M13, a ball of several hundred thousand stars about 25,000 light years away.',
    tip: 'In binoculars M13 is a round, soft star. In a telescope it breaks into grains.' },
  { id: 'scorpius', con: 'Sco', ra: 253, dec: -32, fov: 48, weight: 9, name: 'Scorpius', key: 'star:Antares', eye: 'star:Antares',
    text: 'One of the few constellations that looks like its name, with a curling tail and a sting. Red Antares is the heart. It is so large that in the Sun’s place it would swallow the orbit of Mars.',
    tip: 'Just off the sting are two clusters, M6 and M7. Both show without a telescope from a dark place.' },
  { id: 'sagittarius', con: 'Sgr', ra: 274, dec: -28, fov: 48, weight: 8.8, name: 'The heart of the Milky Way', key: 'M8', eye: 'M8',
    text: 'The brightest stars of Sagittarius make a teapot. The Milky Way rises from its spout like steam, and behind it, about 27,000 light years away, is the centre of our galaxy.',
    tip: 'Sweep binoculars slowly up from the spout. Almost every fuzzy patch is a nebula or cluster.' },
  { id: 'pegasus', con: 'Peg', ra: 352, dec: 20, fov: 56, weight: 5.4, name: 'The Great Square of Pegasus', key: 'con:Peg',
    text: 'Four stars mark a big, nearly empty square. One corner, Alpheratz, officially belongs to the neighbouring constellation of Andromeda.',
    tip: 'Count the stars you can see inside the square. More than about ten means your sky is properly dark.' },
  { id: 'crux', con: 'Cru', ra: 190, dec: -60, fov: 44, weight: 9.8, name: 'The Southern Cross', key: 'con:Cru',
    text: 'The smallest of the 88 constellations, and the most famous in the south. The two bright stars beside it are the Pointers. The brighter one is Alpha Centauri, the nearest star system to the Sun, at 4.3 light years.',
    tip: 'Beside the Cross is a dark hole in the Milky Way called the Coalsack. It is a cloud of dust hiding the stars behind it.' },
  { id: 'omega', con: 'Cen', ra: 201.7, dec: -47.5, fov: 44, weight: 7, name: 'Omega Centauri', key: 'dso:Omega Centauri', eye: 'dso:Omega Centauri',
    text: 'This looks like a slightly blurred star. It is the largest star cluster in our galaxy: about ten million stars, 17,000 light years away.',
    tip: 'It may be the core of a small galaxy that the Milky Way pulled apart.' },
  { id: 'magellan', con: 'Dor', ra: 80.9, dec: -69.7, fov: 56, weight: 8.2, name: 'The Magellanic Clouds', key: 'dso:Large Magellanic Cloud', eye: 'dso:Large Magellanic Cloud',
    text: 'These two pale patches look like torn pieces of the Milky Way. They are small galaxies in their own right, about 160,000 and 200,000 light years away.',
    tip: 'In 1987 a star exploded in the larger cloud and was bright enough to see without a telescope.' },
  { id: 'canopus', con: 'Car', ra: 125, dec: -58, fov: 54, weight: 7.2, name: 'Canopus and the Carina Nebula', key: 'star:Canopus', eye: 'dso:Carina Nebula',
    text: 'Canopus is the second brightest star of the night. Spacecraft steer by it. It is about 310 light years away and more than ten thousand times as luminous as the Sun.',
    tip: 'Follow the Milky Way towards the Southern Cross to find the Carina Nebula, larger and brighter than Orion’s.' },
  { id: 'achernar', con: 'Eri', ra: 24.4, dec: -57.2, fov: 50, weight: 5.6, name: 'Achernar', key: 'star:Achernar', eye: 'star:Achernar',
    text: 'The name means the end of the river, and it marks where the long constellation Eridanus finishes. It spins so quickly that it is far wider across the equator than from pole to pole.',
    tip: 'Trace the river back from here and it wanders all the way to Orion’s foot.' }
];

const PLANET_NOTES = {
  Mercury: { colour: '#d9cbb8', text: 'Many people never knowingly see Mercury, because it stays close to the Sun and shows only briefly in twilight. A year there lasts 88 days.', tip: 'Wait until the Sun is fully below the horizon before you search with binoculars.' },
  Venus: { colour: '#fff6dc', text: 'Nothing but the Moon outshines Venus at night. Its dazzle is sunlight reflected from unbroken clouds. Beneath them the ground is hot enough to melt lead.', tip: 'A small telescope shows no detail, but it does show Venus’s phases, like a tiny Moon.' },
  Mars: { colour: '#ff9a6b', text: 'The rusty colour is iron oxide in the dust. Mars and Earth line up about every 26 months, and Mars changes from modest to brilliant as we catch up with it.', tip: 'Watch how steadily it shines compared with the stars nearby. Planets twinkle far less.' },
  Jupiter: { colour: '#ffe9c9', text: 'More massive than all the other planets put together. Its four largest moons were the first ever seen circling another planet, by Galileo in 1610.', tip: 'Hold binoculars very still against a wall. The moons are pinpricks in a line, in new positions each night.' },
  Saturn: { colour: '#f3dfa9', text: 'The farthest planet that is easy to see without a telescope. Its rings are mostly chunks of water ice. They span a quarter of a million kilometres but are typically only tens of metres thick.', tip: 'You need a telescope magnifying about 25 times or more to see the rings.' },
  Uranus: { colour: '#bfeaea', text: 'At the very limit of eyesight from a dark place. It rolls around the Sun on its side, so each pole has about 42 years of daylight and then 42 of night.', tip: 'Binoculars show it as a faint star, slightly green.' },
  Neptune: { colour: '#9fc0ff', text: 'Too faint to see without help. Its position was predicted with pen and paper before anyone found it, in 1846.', tip: 'You need binoculars or a telescope, and a detailed chart.' },
  Moon: { colour: '#f4f1e4', text: 'The dark patches are plains of old lava, up to about four billion years old. The same face always points at us, because the Moon turns once for each orbit.', tip: 'Look along the line between light and shadow. The low Sun there throws craters and mountains into relief.' },
  Sun: { colour: '#fff3c9', text: 'Our own star, about eight light minutes away.', tip: 'Never look at the Sun directly, and never point binoculars or a telescope at it without a proper solar filter.' }
};

// month (1-12), day of peak, radiant, meteors per hour under perfect conditions
const SHOWERS = [
  ['Quadrantids', 1, 3, 230, 49, 110], ['Lyrids', 4, 22, 271, 34, 18], ['Eta Aquariids', 5, 6, 338, -1, 50],
  ['Southern Delta Aquariids', 7, 30, 340, -16, 25], ['Perseids', 8, 12, 48, 58, 100], ['Orionids', 10, 21, 95, 16, 20],
  ['Leonids', 11, 17, 152, 22, 10], ['Geminids', 12, 14, 112, 33, 150], ['Ursids', 12, 22, 217, 76, 10]
];

const EXTRA_DSO = [
  ['Double Cluster', 'Double Cluster', 'oc', 4.3, 35.3, 57.1, '60'], ['Omega Centauri', 'Omega Centauri', 'gc', 3.9, 201.7, -47.48, '36'],
  ['47 Tucanae', '47 Tucanae', 'gc', 4.1, 6.02, -72.08, '30'], ['Large Magellanic Cloud', 'Large Magellanic Cloud', 'i', 0.9, 80.9, -69.75, '600'],
  ['Small Magellanic Cloud', 'Small Magellanic Cloud', 'i', 2.7, 13.2, -72.8, '300'], ['Carina Nebula', 'Carina Nebula', 'sfr', 3, 161.3, -59.7, '120']
];

const DSO_TYPES = {
  oc: ['Open star cluster', 'A loose family of stars that formed together from one cloud.'],
  gc: ['Globular star cluster', 'A dense, ancient ball of stars orbiting our galaxy.'],
  sfr: ['Star-forming nebula', 'A glowing cloud of gas where new stars are being born.'],
  rn: ['Reflection nebula', 'A cloud of dust lit by nearby stars.'],
  pn: ['Planetary nebula', 'Gas thrown off by a dying star. It has nothing to do with planets.'],
  snr: ['Supernova remnant', 'The wreckage of a star that exploded. Observers in China recorded it in 1054.'],
  s: ['Spiral galaxy', 'A separate system of billions of stars, far outside our own.'],
  e: ['Elliptical galaxy', 'A smooth, rounded galaxy made mostly of old stars.'],
  i: ['Irregular galaxy', 'A galaxy with no tidy shape.'],
  pos: ['Star pattern', 'A rich patch of stars rather than a single object.']
};

// First entry for a time zone is the one guessed for viewers in that zone.
const PLACES = `New York|40.71|-74.01|America/New_York
Los Angeles|34.05|-118.24|America/Los_Angeles
Chicago|41.88|-87.63|America/Chicago
Denver|39.74|-104.99|America/Denver
Phoenix|33.45|-112.07|America/Phoenix
Atlanta|33.75|-84.39|America/New_York
Boston|42.36|-71.06|America/New_York
Miami|25.76|-80.19|America/New_York
Washington DC|38.91|-77.04|America/New_York
Dallas|32.78|-96.8|America/Chicago
Houston|29.76|-95.37|America/Chicago
Minneapolis|44.98|-93.27|America/Chicago
San Francisco|37.77|-122.42|America/Los_Angeles
Seattle|47.61|-122.33|America/Los_Angeles
Anchorage|61.22|-149.9|America/Anchorage
Honolulu|21.31|-157.86|Pacific/Honolulu
Toronto|43.65|-79.38|America/Toronto
Montreal|45.5|-73.57|America/Toronto
Vancouver|49.28|-123.12|America/Vancouver
Calgary|51.05|-114.07|America/Edmonton
Winnipeg|49.9|-97.14|America/Winnipeg
Halifax|44.65|-63.57|America/Halifax
Mexico City|19.43|-99.13|America/Mexico_City
Guatemala City|14.63|-90.51|America/Guatemala
Havana|23.11|-82.37|America/Havana
Kingston|18.02|-76.8|America/Jamaica
San Juan|18.47|-66.11|America/Puerto_Rico
Panama City|8.98|-79.52|America/Panama
Bogotá|4.71|-74.07|America/Bogota
Medellín|6.24|-75.58|America/Bogota
Caracas|10.48|-66.9|America/Caracas
Quito|-0.18|-78.47|America/Guayaquil
Lima|-12.05|-77.04|America/Lima
La Paz|-16.49|-68.12|America/La_Paz
Santiago|-33.45|-70.67|America/Santiago
Buenos Aires|-34.6|-58.38|America/Argentina/Buenos_Aires
Montevideo|-34.9|-56.16|America/Montevideo
São Paulo|-23.55|-46.63|America/Sao_Paulo
Rio de Janeiro|-22.91|-43.17|America/Sao_Paulo
Reykjavik|64.15|-21.94|Atlantic/Reykjavik
London|51.51|-0.13|Europe/London
Edinburgh|55.95|-3.19|Europe/London
Manchester|53.48|-2.24|Europe/London
Dublin|53.35|-6.26|Europe/Dublin
Lisbon|38.72|-9.14|Europe/Lisbon
Madrid|40.42|-3.7|Europe/Madrid
Barcelona|41.39|2.17|Europe/Madrid
Paris|48.86|2.35|Europe/Paris
Brussels|50.85|4.35|Europe/Brussels
Amsterdam|52.37|4.9|Europe/Amsterdam
Zurich|47.38|8.54|Europe/Zurich
Berlin|52.52|13.41|Europe/Berlin
Munich|48.14|11.58|Europe/Berlin
Vienna|48.21|16.37|Europe/Vienna
Rome|41.9|12.5|Europe/Rome
Prague|50.08|14.44|Europe/Prague
Warsaw|52.23|21.01|Europe/Warsaw
Budapest|47.5|19.04|Europe/Budapest
Copenhagen|55.68|12.57|Europe/Copenhagen
Oslo|59.91|10.75|Europe/Oslo
Stockholm|59.33|18.07|Europe/Stockholm
Tromsø|69.65|18.96|Europe/Oslo
Helsinki|60.17|24.94|Europe/Helsinki
Athens|37.98|23.73|Europe/Athens
Bucharest|44.43|26.1|Europe/Bucharest
Kyiv|50.45|30.52|Europe/Kyiv
Istanbul|41.01|28.98|Europe/Istanbul
Moscow|55.76|37.62|Europe/Moscow
Casablanca|33.57|-7.59|Africa/Casablanca
Accra|5.6|-0.19|Africa/Accra
Lagos|6.52|3.38|Africa/Lagos
Cairo|30.04|31.24|Africa/Cairo
Addis Ababa|9.03|38.74|Africa/Addis_Ababa
Nairobi|-1.29|36.82|Africa/Nairobi
Johannesburg|-26.2|28.05|Africa/Johannesburg
Cape Town|-33.92|18.42|Africa/Johannesburg
Jerusalem|31.77|35.22|Asia/Jerusalem
Riyadh|24.71|46.68|Asia/Riyadh
Dubai|25.2|55.27|Asia/Dubai
Tehran|35.69|51.39|Asia/Tehran
Karachi|24.86|67.01|Asia/Karachi
Delhi|28.61|77.21|Asia/Kolkata
Mumbai|19.08|72.88|Asia/Kolkata
Bengaluru|12.97|77.59|Asia/Kolkata
Colombo|6.93|79.86|Asia/Colombo
Kathmandu|27.72|85.32|Asia/Kathmandu
Dhaka|23.81|90.41|Asia/Dhaka
Bangkok|13.76|100.5|Asia/Bangkok
Hanoi|21.03|105.85|Asia/Ho_Chi_Minh
Kuala Lumpur|3.14|101.69|Asia/Kuala_Lumpur
Singapore|1.35|103.82|Asia/Singapore
Jakarta|-6.21|106.85|Asia/Jakarta
Manila|14.6|120.98|Asia/Manila
Hong Kong|22.32|114.17|Asia/Hong_Kong
Shanghai|31.23|121.47|Asia/Shanghai
Beijing|39.9|116.41|Asia/Shanghai
Taipei|25.03|121.57|Asia/Taipei
Seoul|37.57|126.98|Asia/Seoul
Tokyo|35.68|139.69|Asia/Tokyo
Perth|-31.95|115.86|Australia/Perth
Adelaide|-34.93|138.6|Australia/Adelaide
Brisbane|-27.47|153.03|Australia/Brisbane
Sydney|-33.87|151.21|Australia/Sydney
Melbourne|-37.81|144.96|Australia/Melbourne
Hobart|-42.88|147.33|Australia/Hobart
Auckland|-36.85|174.76|Pacific/Auckland
Suva|-18.14|178.44|Pacific/Fiji`.split('\n').map(l => { const [name, lat, lon, tz] = l.split('|'); return { name, lat: +lat, lon: +lon, tz }; });
