# Dubai in KITT Trading Tower

**15 December 2026 · Local WebGL city simulation.** From the Desktop folder, open START_KITT.bat and choose Tower. The city is served locally. It uses no external map key. City animation never places orders, reads an API key or sends a model request.

## Explore

* The destination menu has 18 views. Try Burj Khalifa at golden hour, Boulevard at noon, Fountain walk, Palm Jumeirah and Dubai Marina at blue hour. Click the tower to enter a level. The Exterior shortcut returns to the Burj.
* Orbit with the mouse, use the wheel to zoom, drag with the right button to pan, or fly with WASD. E climbs, Q descends and Shift increases speed. R returns to the selected view.
* Walk nearby selects a nearby mapped footpath when detailed tiles are available. Drag to turn, use WASD or the touch pad, and select Fly up to return to the air. The two authored downtown walks have palms, benches, street lighting and animated pedestrians. Building collision is approximate. Roads, water, street furniture and vehicles are not solid barriers.
* Map lets you click an arbitrary point or search 524 retained names, including English and Arabic entries. The basemap runs north up. Some entries describe the same complex. Camera clearance is not guaranteed for arbitrary points. Select a preset to return.
* The expand icon enables cinema mode. Under Settings, Start Dubai tour runs a repeating tour of 14 views. Escape or Exit tour returns to manual control. Settings also has adaptive or fixed resolution, five detail budgets, traffic visibility, weather, local time, Dubai clock and a fast day cycle. Adaptive resolution reduces drawing load if the browser misses its frame budget. The browser stops drawing in the background.
* Solar position is an approximation using latitude, longitude, local day, declination and equation of time. Preset sunrise and sunset use a geometric horizon. Clouds, moon, rain, haze, water, traffic, trains, aircraft, boats, fountain shows, people and window occupancy are simulated. No live weather, air traffic or personal movement data is used.

## Geographic scope

The rectangular grid covers 81.92 × 65.536 km around metropolitan Dubai, including part of the Gulf, some adjacent communities and desert. It does not cover every part of the emirate or reconstruct every building. There are 242 populated 4,096 m tiles and a continuous category atlas. Coordinates use an approximate local projection around 55.27439 E and 25.19719 N. Each longitude degree maps to 100,800 m east and each latitude degree to 110,780 m north.

| Layer | Contents |
|---|---|
| Buildings | 310,299 selected closed footprints. 4,410 have height tags, 23,930 have usable floor counts and 281,959 use deterministic estimates. |
| Special structures | The separate 828 m tower model replaces the central footprint. Six map proxies are replaced with procedural approximations of Burj Al Arab, Ain Dubai, Museum of the Future, Dubai Frame, Atlantis and Cayan Tower. |
| Transport | 155,347 street segments, 46,916 pedestrian segments and 511 rail segments. 126,077 paths pass minimum length filters for motion. Road lane widths, bridge clearances, vehicle speeds and timings are estimates. Vehicles replay segments independently and can appear or disappear at endpoints. |
| Ground | The raster includes coastline, islands, mapped water polygons, greenery, beaches, land use, building pads, roads and airport paving. 16 m atlas samples and 4 m local samples produce stair steps up close. Terrain is flat. Only closed ways are used for most surfaces. Multipart features, incomplete coastlines and underground connections may be absent. |
| Display | A browser worker triangulates roofs and builds indexed facades, decks, roads and viaducts. The full database yields 8,730,414 triangles in the offline mesh test. At runtime 3, 7, 15 or 24 tiles can be active according to detail. Only nearby tiles include complete roads. The sky, facade lighting, animated water and procedural shadows are calculated on the viewer device. |

## Attribution and rebuilding

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), supplied through [Geofabrik's GCC extract](https://download.geofabrik.de/asia/gcc-states.html), replication time 2026-12-14T21:21:21Z. The derived map database is included under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) in frontend/public/dubai and copied into frontend/dist/dubai. Its LICENSE.txt contains the dated source link and checksum. The user interface and exported movie show attribution. Third-party library licenses include earcut. Original landmark designs, including the museum lettering, are illustrative. No manufacturer signage, satellite imagery or extracted game assets are required.

The runtime works without the source PBF, geographic Python packages or internet. For a reproducible refresh, use an isolated Python 3.12 environment on the workstation, install tools/dubai/requirements.txt, verify the pinned GCC file and run the two build stages from the project directory. Use a fresh private scratch folder for a local, trusted extractor output. The intermediate Python pickle is executable input and must never come from someone else.

~~~powershell
python tools/dubai/extract.py C:/scratch/kitt/gcc.osm.pbf
python tools/dubai/build.py C:/scratch/kitt
npm.cmd ci
npm.cmd run build
node tools/dubai/check.mjs
.venv/Scripts/python -m pytest -q
~~~

index.json lists the grid bounds and per-tile counts. A tX_Z.bin file holds gzip JSON with buildings as height, seed and alternating local quarter-metre coordinates. Road records contain width in decimetres, flags and a polyline in the same coordinates. Flags use the low three bits for category, 8 for elevated and 16 for one-way. The m variant retains buildings at least 24 m high. PNG values select material classes. Do not mix revisions. Update the source metadata, geographic checks and counts explicitly when using a different snapshot.

## Verification

Run the following on an isolated local simulation with Playwright, Chromium and FFmpeg installed. Render one browser suite at a time. The movie exporter changes only its own page's render timing. It draws directly from WebGL at 1920 × 1080 with a credit and scene title, encoding a silent H.264 movie at 24 fps.

~~~powershell
.venv/Scripts/python -m tools.city_test
.venv/Scripts/python -m tools.visual
.venv/Scripts/python -m tools.chambers
.venv/Scripts/python -m tools.floors
.venv/Scripts/python -m tools.dubai.reel C:/scratch/kitt/Dubai.mp4
wsl.exe -d Ubuntu -- python3 -B -m tools.dubai.load
~~~

Browser counters are samples, not frame-time percentiles. The Linux benchmark uses an isolated accelerated synthetic database and a standard-library loopback HTTP server. No test establishes broker latency or production capacity. See PROGRESS.md for open gates.
