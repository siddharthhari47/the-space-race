# Model numbers to review (Phase 49, 7 December 2026)

Nothing here has been changed in the code. Each row is a proposal for Sid to approve. "Seen" is the phrase found at the source. Secondary means Wikipedia or a third-party copy of it, which is not a citation for the site.

Checks: tools/rocketry-check.mjs flies the Falcon 9 preset (411000 / 107500 kg, Merlin 1D, Merlin Vacuum) and asserts orbit outcomes, so any change to those engines or masses needs that check re-run. No check asserts the Saturn V or Atlas preset values, the RD-180, J-2, RL10B-2 or F-1 rows, or any LAUNCH_SITES latitude (groundtrack-check.mjs uses inclinations 0, 28.5, 51.6, 90 and 98.2 only; vehicles-check.mjs asserts a Hubble inclination of 28.5, which is an orbit value, not a site latitude).

## 1. LAUNCH_SITES (public/assets/js/systems/groundtrack.js, lines 100-104)

Latitude feeds minInclinationFrom() (the absolute latitude) and the map markers only.

| File:line | Current | Proposed | Source URL | Seen | Effect if changed |
|---|---|---|---|---|---|
| groundtrack.js:103 Baikonur | 45.6 | 45.965 (Cosmodrome centre) or 46.0 if rounded to one decimal; pad 1 "Gagarin's Start" is about 45.92 | https://en.wikipedia.org/wiki/Baikonur_Cosmodrome (secondary) | Wikipedia coordinates 45.965 N, 63.305 E. No primary source reached. | None asserted. Changes the "lowest inclination" readout for Baikonur from 45.6 to about 46.0 and the marker by about 0.4 degrees. The longitude 63.3 agrees. |
| groundtrack.js:100 Kourou | 5.2 | 5.2 stands if the 5.169 figure is used; ESA gives "5 degrees 3 minutes" (about 5.05) for the spaceport | https://www.esa.int/Enabling_Support/Space_Transportation/Europe_s_Spaceport/Europe_s_Spaceport_location (page text not re-read in this pass) and Wikipedia Guiana Space Centre (secondary, 5.169) | ESA "5°3'" (from the earlier Part A read); Wikipedia 5.169 | None asserted. The two sources differ by about 0.1 degree; decide which pad. Lowest-inclination readout would show 5.1 or 5.2. |
| groundtrack.js:101 Sriharikota | 13.7 | no source found | none | not reached | none |
| groundtrack.js:102 Cape Canaveral | 28.5 | no source found for the site latitude in this pass (28.5 is the widely quoted launch inclination floor) | none | not reached | None asserted. Keep. |
| groundtrack.js:104 Plesetsk | 62.9 | no source found | none | not reached | none |

## 2. ENGINES (public/assets/js/systems/rocketry.js, lines 54-120)

| File:line | Current | Proposed | Source URL | Seen | Effect if changed |
|---|---|---|---|---|---|
| rocketry.js:82-85 RD-180 thrustSl, thrustVac, ispSl, ispVac | 3830e3 N, 4152e3 N, 311 s, 338 s | no change. 860,200 lbf is 3,826 kN and 933,400 lbf is 4,152 kN, so the values hold | Pratt & Whitney fact sheet, Spaceflight Now copy via archive: https://web.archive.org/web/2025/https://spaceflightnow.com/atlas/ac202/040308rd180.html (live page returns 403) | "RD-180 facts Nominal thrust (sea level) 860,200 lb (vacuum) 933,400 lb Specific impulse (sea level) 311.3 s"; vacuum 337.8 s was in the same sheet per the search result, not re-read in the archive text | Confirmed, no edit. |
| rocketry.js:105-107 J-2 thrustVac, ispVac | 1033e3 N, 421 s | Isp 425 s and thrust "up to 230,000 lbf" (1,023 kN) are what NASA-hosted Rocketdyne history gives. 421 s and 1,033.1 kN are Wikipedia only. Needs a decision: keep 421 and mark secondary, or use 425 and 1023e3 | https://ntrs.nasa.gov/api/citations/20100027318/downloads/20100027318.pdf (NASA NTRS, Rocketdyne J-2 talk) | "It was an open-cycle gas generator engine delivering up to 230,000 pounds of thrust." and "The specific impulse of 425 seconds did represent a small compromise." | No check asserts it. Saturn V preset second-stage delta-v rises by about 1 percent for 425 s (dv2 = ispVac x g0 x ln of mass ratio), thrust change is under 1 percent. |
| rocketry.js:116-118 RL10B-2 thrustVac, ispVac | 110e3 N, 465.5 s | no change. 24,750 lbf is 110.1 kN | L3Harris RL10 spec sheet, archive copy: https://web.archive.org/web/2025id_/https://www.l3harris.com/sites/default/files/2024-07/l3harris-ar-rl10-spec-sheet.pdf (live URL returned a block page). ULA: https://www.ulalaunch.com/rockets/delta-iv | L3Harris "RL10B-2 ... Thrust 24,750 lbf ... Specific Impulse 465.5 sec"; ULA "Nominal Thrust: 24,750 lbs Specifc Impulse: 465.5 seconds" | Confirmed, no edit. Note the table lists it as Delta IV; the Atlas preset flies it as Centaur upper stage, whose engines are RL10A-4-2 (22,890 lbf, 449.7 s per the same L3Harris sheet). Proposal: either relabel the Atlas second-stage engine or add an RL10A-4-2 row. That would alter the Atlas preset result. |
| rocketry.js:70-74 F-1 thrustSl, ispSl, thrustVac, ispVac | 6770e3 N, 263 s, 7770e3 N, 304 s | thrustSl and ispSl are consistent with 1,522,000 lbf (6,770 kN) and 263 s. Vacuum values 7770 kN and 304 s: no source found | Sea level only: https://www.enginehistory.org/Rockets/RPE08.11/RPE08.11.shtml (page not read, search hit) and Wikipedia (secondary) | search snippet "calibrated to develop a sea-level-rated thrust of 1,522,000 lb" (secondary snippet, page not opened); one search hit lists 265 s | none asserted |
| rocketry.js:60-63 Merlin 1D, 94-96 Merlin Vacuum | 845e3/981e3 N, 282/311 s; 981e3 N, 348 s | not checked this pass | none | none | rocketry-check.mjs flies this configuration, so any change shifts its outcomes |

## 3. Stage propellant masses (public/assets/js/pages/rocket-lab.js, lines 23-26 and 256-266; comment in rocketry.js:127-134)

| File:line | Current | Proposed | Source URL | Seen | Effect if changed |
|---|---|---|---|---|---|
| rocket-lab.js:256 Falcon 9 stage 1 prop1 | 411000 kg | no source found | SpaceX users guide 2021-09 (https://www.spacex.com/media/falcon-users-guide-2021-09.pdf) returned a blocked page and the archive copy was not retrieved as a PDF; SpaceX vehicle page lists gross mass only | SpaceX page: 549,054 kg liftoff mass. No propellant figure. | rocketry-check.mjs:31 uses 411000 and 107500; the structure comment in rocketry.js says "about 22 t dry on 411 t of propellant" and also needs a source or a model label |
| rocket-lab.js:256 Falcon 9 stage 2 prop2 | 107500 kg | no source found | as above | none | as above |
| rocket-lab.js:257 Saturn V S-IC prop1 | 2077000 kg | Telemetry-based figures burned: LOX 1,481,439 kg plus RP-1 632,635 kg = 2,114,074 kg (Orloff 2000, via secondary arXiv problem set https://arxiv.org/pdf/1912.05973). Not primary. NASA SP-4029 propellant-use tables (https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_18-23a_Launch_Vehicle_Propellant_Use.htm) are the primary place to read it, not parsed in this pass | see left | "1 481 439 kg LOX und 632 635 kg RP-1" (secondary) | No check asserts it. About 2 percent more propellant raises the preset's delta-v slightly. |
| rocket-lab.js:257 Saturn V S-II prop2 | 444000 kg | no source found | none | none | none |
| rocket-lab.js:266 Atlas V core prop1 | 284000 kg | 284,089 kg (spaceflight101, secondary) or 284,450 kg (user guide, not opened). Differences under 0.2 percent; leave unless a primary page is read | https://spaceflight101.com/spacerockets/?p=1800 (secondary) | "up to 284,089 Kilograms of Rocket Propellant-1 and Liquid Oxygen" | None asserted. Rounding level only. |
| rocket-lab.js:266 Atlas V Centaur prop2 | 20800 kg | 20,830 kg | https://aiaa.org/vehicle-guide/vehicles/atlas/vehicle-design (AIAA, page not opened; search snippet) | "Propellant Mass 20,830 kg (45,920 lbm)" | None asserted. A 30 kg change. |

## 4. Part A model constants that disagree with a source

None found. The mars-window propellant and speed sentence was cut from the page text in Part A rather than a constant changed. The solar-scale, transit, reentry, iss-day and webb-l2 REAL blocks agreed with their sources, except the one unverifiable figure (about 1.4 degrees "read by eye" from TN D-6725 fig. 2), which stays labelled as read from a figure.
