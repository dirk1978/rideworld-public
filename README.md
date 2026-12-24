<div align="center">

# 🚴 RideWorld

**Indoor cycling on real roads, on your own server, in your browser.**

Connect a smart trainer, pick a real place, and ride it. Your watts move you, the hills push back,<br>
and the whole thing runs on a computer you own.

[![Licence: AGPL v3](https://img.shields.io/badge/licence-AGPL--3.0-ff8a1f)](LICENSE)
![Node 20+](https://img.shields.io/badge/node-20%2B-3c873a)
![npm dependencies: 0](https://img.shields.io/badge/npm%20dependencies-0-2d7fd3)
![Bluetooth and ANT+](https://img.shields.io/badge/trainers-Bluetooth%20%C2%B7%20ANT%2B-7a4fd3)
![Docker ready](https://img.shields.io/badge/docker-ready-1d63ed)

[**Quick start**](#-quick-start) · [**The worlds**](#-the-open-worlds) · [**Everything it does**](#-everything-it-does) · [**How it works**](#%EF%B8%8F-how-it-works) · [**Guides**](#-guides)

![Riding through London](docs/img/hero.jpg)

</div>

RideWorld is a complete indoor cycling platform: 3D worlds, trainer control, structured workouts, group rides, a coach,
a phone remote, a video studio and Strava uploads. There is no subscription and no central service. You run it at home,
make accounts for the people you ride with, and your rides stay on your own disk.

- 🗺 **Three open worlds, built from maps and laser surveys.** 2,270 km of real roads across central London, Bromsgrove
  and Stratford-upon-Avon. Turn wherever you like at every junction. **No API keys needed.**
- 🏔 **Or any road on Earth.** Drop in a GPX file, or draw a route on the map, and ride it through Google's
  photorealistic 3D (with your own Google key).
- ⚡ **Real physics, real resistance.** Speed comes from your power, weight, drafting and the gradient. The trainer follows
  the road.
- 📦 **Two commands to run it.** Node and nothing else: not a single npm package.

---

## 🌍 The open worlds

Each world is a real place, rebuilt from [OpenStreetMap](https://www.openstreetmap.org) and the Environment Agency's
1-metre laser survey of England. Roads have their true gradients, buildings stand where they really stand, and the hills
are the hills.

| | **Central London** | **Bromsgrove, Clent and Lickey** | **Stratford-upon-Avon and Alcester** |
|---|:-:|:-:|:-:|
| | ![London](public/img/worlds/london-central.jpg) | ![Bromsgrove](public/img/worlds/bromsgrove-open.jpg) | ![Stratford](public/img/worlds/stratford-alcester.jpg) |
| **Roads and paths** | 1,094 km | 442 km | 734 km |
| **Area** | 60 km² | 177 km² | 312 km² |
| **Buildings** | 81,000+ | 31,000+ | 25,000+ |
| **Trees** (found by laser) | 95,000+ | 199,000+ | 236,000+ |
| **Ready-made rides** | 14 | 15 | 13 |
| **Come for** | the landmarks, seven Thames bridges, the traffic lights | short, steep hills and the Tardebigge lock flight | river valleys, aqueducts, long quiet lanes |

### London

![Central London](docs/img/london.jpg)

- Building shapes from the laser survey, with brick, stucco and Portland stone fronts, real roofs, and shops on the
  ground floor.
- Tower Bridge, the Palace of Westminster, St Paul's, the London Eye, the Shard, Buckingham Palace, Battersea Power Station
  and more, modelled by hand-written Blender scripts.
- Streets at their measured widths, with pavements, crossings, plane trees and 6,500 mapped traffic signals.
- Moving traffic: cars, black cabs and red buses that stop at the lights, queue, and give way to you. People walk the
  pavements.

### Worcestershire and Warwickshire

![Lanes, canals and lock flights](docs/img/country.jpg)

- Hedged lanes, woods, fords, village pubs and canals that sit at their real water levels, with modelled lock
  flights, narrowboats and humpback bridges.
- Hills worth training on: the Lickeys, the Clents, Tardebigge and the Welcombe Hills.

### Riding an open world

- **Junction cards** show a small map of what's coming. Press ← or → to choose a road, or U to turn round.
- **Satnav**: search for a street, village or pub, or click the map, and it plans a route along quiet roads. Or jump
  straight there.
- **Ready-made rides** from a short town loop to *The London 100*, followed exactly, with turn cards.
- **Live map editor** for admins: block a road, draw a path, make a street two-way, add a hedge, then rebuild the world
  from the browser.
- **Build your own town**: the whole toolchain is here. See [Building an open world](docs/BUILDING-WORLDS.md).

---

## ✨ Everything it does

![The riding screen](docs/img/hud.jpg)

### 🛣 Routes on any real road

- Import **GPX, TCX, FIT or KML**, or plan a route by clicking on the map.
- **Photoreal** mode rides through Google's 3D Tiles. Google's 3D has melted cars and lumps where roads should be, so
  RideWorld cuts the road out and lays a clean one, coloured to match its surroundings.
- **Routes** mode draws its own fields, houses, hedges and trees along the road from map data (needs a free Cesium ion
  token).
- A background worker checks every new route: it corrects the heights, finds the bridges and tunnels, and marks the
  climbs. Tunnels get walls, lamps and portals. Bridges carry you over, not through.
- **Route editor** and **Route Studio** fix what's left: nudge the line, level a dip, straighten a street, mark a segment.
- Cobbled roads are drawn as cobbles.

### 🔌 Trainers and sensors

| | Bluetooth | ANT+ USB stick |
|---|:-:|:-:|
| Smart trainer: simulated gradient | ✅ FTMS | ✅ FE-C |
| Smart trainer: ERG (holds a target power) | ✅ | ✅ |
| Power meter | ✅ | - |
| Heart-rate strap | ✅ | ✅ |
| Cadence, from the trainer or a cadence sensor | ✅ | ✅ |

- Works straight from Chrome or Edge, using Web Bluetooth and WebUSB. Sensors are remembered and reconnect by themselves.
- **24 virtual gears** for single-cog setups, and a **trainer difficulty** setting that softens how steep the
  climbs feel. Your speed still comes from your watts.
- **No trainer yet?** Press **Simulator** and explore with the arrow keys.

### 👥 Riding together

- See whoever else is on the same RideWorld route, or set up a **group ride** with a shared countdown.
- **Banding** keeps mixed abilities together: firm, soft, or off for a race.
- **Drafting** cuts your air resistance by about a third on a wheel, and the trainer eases to match.
- **Pacers** at any power you choose, and **ghosts** of your own earlier rides.
- **Segments** with leaderboards and a live gap to your best. Tip your hat to a good effort with a **chapeau** 🎩.
- In load tests one CPU core handled 1,600 simulated riders in the same world.

### 📈 Training

- **19 built-in workouts** (sweet spot, VO2 max, over-unders, threshold, sprints, FTP and ramp tests, heart-rate zone 2...),
  **Zwift `.zwo` import**, and a workout builder.
- **Training plans**: get going (4 weeks), FTP builder (6) and sportive prep (8), on the days you choose.
- **A virtual coach** working from published methods: fitness, fatigue and form, critical power and W′, estimated VO2 max,
  a power profile, heart-rate recovery, threshold heart rate, weekly capacity, and a suggestion for today.
- **Ride analysis** with zoomable charts, time in zones, detected intervals and best efforts.

### 🎬 Video studio

- Every ride is recorded as a replay in the browser. Afterwards, drag out any stretch and **render it frame by frame at
  1080p, 30 or 60 fps**, waiting for each frame's scenery to load, so the video is smooth even if your computer isn't.
- **Highlights** picks the best moments for you and cuts them into one video.
- Choose the camera afterwards: chase, drone, orbit, sweep, fly-by or as you rode it. Add slow motion or a stats strip.
- **2560 × 1440 photos** of any moment, automatic ride photos, and a share page for each ride.

### 📱 Phone remote

Scan the QR code on the setup screen and your phone becomes the handlebar controls: start, pause, junction choices, cameras,
photos, gears, workout intensity, music, and your live numbers.

### 🎽 Rider, bike and kit

![The setup screen](docs/img/setup.jpg)

- Five bikes: road, classic steel, compact, gravel and mountain.
- 17 jersey designs in any colours, with grand tour leaders' and national champions' colours ready to pick. Skin tone, hair
  and facial hair too.
- Dials, maps, graph and panels can each be shown or hidden, separately on each device. Kilometres or miles.

### 🗂 Your rides, your data

- Every ride is kept as a **FIT file** on your server, with **.fit, .tcx and .gpx** downloads.
- **One-click Strava upload**, using a Strava API app of your own.
- Problem reports with a screenshot and exact position (press R), and a status page for whoever runs the server.

---

## 🚀 Quick start

You need a computer to be the server (Linux, macOS, Windows with WSL, or a NAS with Docker) and **Chrome or Edge** to ride
in. They can be the same computer.

### With Docker

```sh
git clone <this repository> rideworld && cd rideworld
cp .env.example .env            # optional: change the port, or set HOST_IP to this computer's LAN address
docker compose up -d
docker compose logs rideworld   # shows the admin account's password
```

### Without Docker

[Node.js](https://nodejs.org) 20 or newer, and nothing else:

```sh
git clone <this repository> rideworld && cd rideworld
./setup.sh                      # certificate, data folder, admin account
./start.sh                      # or ./setup.sh --service to keep it running on Linux
```

### Add a world and ride

```sh
tools/get-world.sh london-central      # or bromsgrove-open, stratford-alcester
```

1. Open **https://&lt;the server's address&gt;:8443**. The server makes its own certificate, so your browser warns you once:
   choose *Advanced*, then continue. (Install [mkcert](https://github.com/FiloSottile/mkcert) before `./setup.sh` to avoid
   that.)
2. Sign in as the admin and choose **Open world**.
3. Press **Simulator** to look around (↑ and ↓ change your power), or add your trainer under **Sensors** and **Go ride**.

> [!TIP]
> On Windows, an ANT+ stick needs the WinUSB driver before a browser can see it. [Zadig](https://zadig.akeo.ie) installs it,
> and there's a short how-to video in the app. Bluetooth needs no set-up.

### Do I need any API keys?

| To ride... | You need |
|---|---|
| 🗺 **Open worlds** | **Nothing** |
| 〰 **Routes**, with RideWorld's drawn scenery | A free [Cesium ion](https://ion.cesium.com) token for the terrain |
| 📷 **Photoreal**, in Google's 3D | A [Google Maps Platform key](https://developers.google.com/maps/documentation/tile/get-api-key) with the *Map Tiles API*. It needs a billing account: check Google's current prices and free allowance, and restrict the key to your server's address |
| Strava uploads, registration emails | Your own Strava API app; a Brevo account. Both optional |

Paste keys in the app under **🔑 Keys**. They stay on your server and are given only to people signed in to it.

---

## 💻 What you can ride on

| Device | Works? |
|---|---|
| Windows, macOS, Linux, ChromeOS | ✅ Chrome or Edge |
| Android phones and tablets | ✅ Chrome, with a touch layout of its own |
| iPhone, iPad | ⚠️ Apple's browsers have no Web Bluetooth, so they can't reach a trainer. They work as the phone remote |
| Firefox, Safari | ⚠️ No Bluetooth or USB: simulator only |

**Graphics:** RideWorld measures your frame rate and adjusts detail and resolution by itself, from laptop graphics to a
gaming PC. London is the heaviest world, so start with Bromsgrove on an older machine.

**Apps, optional:** a Windows app (Electron) and an Android app (native Bluetooth) are in [`apps/`](apps). You build them
yourself, pointed at your own server.

---

## ⚙️ How it works

```mermaid
flowchart LR
  subgraph Browser["🖥 Your browser"]
    S["Trainer and sensors<br/>Web Bluetooth · WebUSB"] --> P["Physics<br/>watts → speed"]
    P --> W["3D world<br/>CesiumJS"]
    W -- gradient --> S
    W --> V["Video studio<br/>WebCodecs"]
  end
  subgraph Server["🏠 Your server (Node, no packages)"]
    A["Accounts · rides · coach"]
    M["Live riders<br/>WebSocket"]
    O["Open worlds<br/>roads, buildings, ground"]
    R["Route worker<br/>heights, bridges, climbs"]
  end
  Browser <--> Server
  Phone["📱 Phone remote"] <--> M
  G["Google 3D Tiles / Cesium ion<br/>optional, your keys"] -.-> W
```

**Physics.** Your power goes through a standard cycling model (gravity, rolling resistance, air resistance, inertia), many
times a second. The trainer's own speed reading is ignored. The gradient under your wheels goes back to the trainer.

**Building a world.** The build starts from raw map data and laser heights, and the browser draws the result in small
squares around you as you ride:

```mermaid
flowchart LR
  OSM["OpenStreetMap"] --> B["Build<br/>roads, junctions,<br/>land, water"]
  L["Laser survey<br/>ground + surface, 1 m"] --> H["Settle heights<br/>across the whole<br/>road network"]
  B --> H --> C["Buildings, roofs,<br/>trees, street widths"] --> D["Landmarks<br/>Blender scripts"] --> E["One world file<br/>+ ground grid"]
```

A road in a laser survey isn't simply the ground beneath it. Bridges are missing, underpasses are roofed over, and parked
lorries look like hills. The build works out every road's height as one connected network, so junctions meet, bridges
clear what's below them, and the gradient sent to your trainer is one you'd feel outside.

**Clean roads through photorealistic 3D.** While you ride, the browser measures Google's surface ahead of you, throws out
treetops and bridge decks, cuts the road out of the 3D, and lays a new surface with banks, walls, tunnels and viaducts
where they're needed.

### What's in the box

| Folder | What's there |
|---|---|
| `server.js`, `lib/` | The server: accounts, routes, rides, multiplayer, coach, Strava, world data |
| `public/js/` | The app, as plain JavaScript modules with no build step. `ble.js` and `ant.js` talk to sensors, `physics.js` moves you, `app/` holds the ride |
| `public/models/` | 121 3D models: landmarks, bikes, boats, bridges, locks, traffic, people |
| `tools/openworld/` | The world builder, and tools that check its results |
| `tools/kit/`, `tools/rider/` | Blender scripts that make the models |
| `tools/routes/`, `tools/pipeline/` | Route heights, analysis and the background worker |
| `apps/` | Windows and Android apps |
| `tests/` | 219 unit checks, and 80 end-to-end checks that ride in a real browser |

About 30,000 lines of JavaScript. Run the unit tests with `node tests/unit.mjs`: they take a few seconds and need nothing
installed.

---

## 📚 Guides

| Guide | For |
|---|---|
| **[Riders' guide](docs/RIDER-GUIDE.md)** | Anyone riding: kit, connecting it, the three ways to ride, views, the coach, every key |
| **[Admin guide](docs/ADMIN-GUIDE.md)** | Whoever runs the server: keys, accounts, email, routes, worlds, backups, updates, troubleshooting |
| **[Building an open world](docs/BUILDING-WORLDS.md)** | Making your own town from map data and laser heights |

### Handy keys

| Key | Does | Key | Does |
|:-:|---|:-:|---|
| **C** | Next camera | **P** | Take a photo |
| **← →** | Choose a road (open worlds) | **B** | Make a video |
| **U** | Turn round (open worlds) | **V** | Mark this moment for a video |
| **/** | Satnav (open worlds) | **H** | Chapeau to the nearest rider |
| **F** | Film mode: hide everything | **R** | Report a problem here |

---

## ❓ Questions

<details>
<summary><b>Can friends ride with me over the internet?</b></summary>

Yes. Put the server behind a reverse proxy with a proper certificate (Caddy, Nginx Proxy Manager or Traefik), set
`PUBLIC_URL` in `.env`, and give each friend an account. The [admin guide](docs/ADMIN-GUIDE.md) walks through it.
</details>

<details>
<summary><b>Which trainers work?</b></summary>

Any that speak the standard protocols, Bluetooth FTMS or ANT+ FE-C, which covers most modern smart trainers. It has been
ridden mainly on a Wahoo KICKR CORE. Only one app can control a trainer at a time, so close the others first.
</details>

<details>
<summary><b>Can I ride my own local roads as an open world?</b></summary>

Yes. In England the free laser survey gives you the same quality as the worlds here. Elsewhere you can build from
OpenStreetMap alone, with flatter, less exact ground, or adapt the tools to your country's survey.
</details>

<details>
<summary><b>What leaves my server?</b></summary>

Riders' browsers load CesiumJS and map images from public services, plus Google or Cesium scenery if you add a key. The
server looks up places, bridges and tunnels in OpenStreetMap services. Rides are only sent anywhere if you press the Strava
button. Section 20 of the [admin guide](docs/ADMIN-GUIDE.md) lists every outside service.
</details>

<details>
<summary><b>What are the rough edges?</b></summary>

- Group rides and seeing other riders work on routes, not yet in the open worlds.
- London asks a lot of older graphics cards.
- Buildings are stylised: their size and position are real, but most fronts are drawn to suit the area, not copied from
  photographs.
- Google's 3D is thin in some rural areas, and some mountain roads in it need help from the route editor.
</details>

---

## 🙏 Data, licences and thanks

- **Maps** © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), under the ODbL. The world packs are
  built from them and are shared under the same licence.
- **Heights** from the Environment Agency's LIDAR, © Environment Agency copyright and/or database right, Open Government
  Licence v3.0.
- **3D engine** [CesiumJS](https://cesium.com/platform/cesiumjs/) (Apache 2.0). Google Photorealistic 3D Tiles are used under
  Google's terms, with your own key.
- **Also** Leaflet, flag-icons, Barlow and Inter, and a rider built from MakeHuman's CC0 assets. The full list is in
  [NOTICE.md](NOTICE.md).

RideWorld is free software under the [GNU Affero General Public License v3.0 or later](LICENSE). Use it, change it and run
it for others. If you run a changed version as a service, share your changes under the same licence.

<sub>An independent project, not affiliated with or endorsed by Zwift, Wahoo, Garmin, Strava, Google or Cesium. Their names
are used only to say what works with what.</sub>
