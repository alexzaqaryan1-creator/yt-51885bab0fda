
## Road surface (streets track)

- `assets/textures/asphalt_color.jpg`, `assets/textures/asphalt_normal.jpg`, `assets/textures/asphalt_rough.jpg`: "Asphalt 01" by Charlotte Baglioni (photography) and Dario Barresi (processing), Poly Haven, https://polyhaven.com/a/asphalt_01. License: CC0 1.0. Downscaled from 2k to 1024 px; colour map partly desaturated.
- Road wear decals (potholes, patches, manholes, drains, crack sealing), worn-asphalt shader, billboard artwork and the fictional brands on it: procedural, made for this project. No third-party content.

## Traffic vehicles (vehicles track)

- `assets/car_traffic.glb` (17 models: sedans, hatch, coupe, SUV, crossover, old 4x4, taxi kit, box van, box truck, dump truck, 12 m and midi city buses, marshrutka, delivery scooter and motorcycle with courier riders): original procedural models built in Blender for this project, including the 1024 px colour/ORM atlas, liveries, fictional Armenian plates and route signs. No third-party models or textures. No real brand names or logos.

## People (people track)

- `assets/people/*.glb` (17 avatars: f02, f03, f05, f07, f08, f11, f14, fb02, m01, m02, m03, m05, m08, m09, m10, m11, m14), `assets/people/clips.bin` (walk, slow and fast walk, phone walk, idle variants, look, talk, listen, phone talk and text, sit, sit look, sit talk, sit phone, sit angry, sit down, stand up, wave, hold, angry, touch face) and the skeletons in `assets/people/people.json`: Microsoft Rocketbox Avatar Library by Microsoft Corporation, https://github.com/microsoft/Microsoft-Rocketbox. License: MIT (full text in `assets/people/LICENSE-Rocketbox.txt`). Converted in Blender to plain glTF (near mesh with 1024 px WebP textures, decimated far mesh), bones baked to a GPU texture at load; rail-hold, pole-hold and fanning clips are derived at load with IK.
- Bus driver body IK, cabin passenger behaviour, walking groups, rear-camera guide lines: code made for this project. No third-party content.

## Traffic vehicles v2 (vehicles track)

- `assets/car_traffic.glb` v2: see-through tinted glass, cabin interiors (seats, dashboard, steering wheel, pillars), rebaked vertex AO: original work for this project. Seated drivers and bus/marshrutka passengers: Microsoft Rocketbox avatar `Male_Adult_07` by Microsoft Corporation, https://github.com/microsoft/Microsoft-Rocketbox. License: MIT (Copyright (c) 2020 Microsoft Corporation; full text in `assets/people/LICENSE-Rocketbox.txt`). Posed in Blender, decimated and re-mapped into the vehicle atlas.
- `assets/car_courier.glb` (delivery scooter and motorcycle with courier riders): vehicles, helmet, delivery box and textures are original work for this project. Riders: Microsoft Rocketbox avatar `Male_Adult_17` by Microsoft Corporation, https://github.com/microsoft/Microsoft-Rocketbox. License: MIT (Copyright (c) 2020 Microsoft Corporation; full text in `assets/people/LICENSE-Rocketbox.txt`). Posed, jacket re-coloured with generic courier colours (no logos) and helmet added.

## Fleet (fleet track)

- `assets/fleet/minibus.glb`, `assets/fleet/midibus.glb`, `assets/fleet/artic18.glb` and their `_lod1` versions: original work for this project, rebuilt in Blender from the project's own `assets/minibus.glb` and `assets/bus.glb` (new bodies, cab, interiors, doors, turntable and bellows, named nodes, LODs). No third-party models or textures. Fictional brands only.
- Overhead trolleybus wires and poles, depot garage (procedural tuff walls, floor, sign), liveries, interiors, decorations and all vehicle sounds (synthesised with Web Audio): code made for this project. No third-party content.
