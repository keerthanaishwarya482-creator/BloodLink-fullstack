# Nearby Blood Beacon

BloodLink – Emergency Blood Donor Finder Mobile App

"The live app in Lovable — create the BloodLink project in the Earthy Sandal & Ruby style, with a frontend only and no backend."

"not yasotha iam Ishwarya V i didn twant white only i want sandal with red"
"3 · Earthy Sandal & Ruby"
"without backend"

Locked:
- Product & Scope: Pure frontend application for BloodLink – Emergency Blood Donor Finder. Mobile-first responsive web app / installable PWA. Absolutely NO backend: do not configure a database, Lovable Cloud backend, Node.js/Express server, or custom backend. All data and services connect strictly via client-side service layer files (src/services/) using environment variables for external APIs.
- Visual Direction: Earthy Sandal & Ruby (Option 3). Light theme only, no dark mode, no black backgrounds.
  - Palette tokens:
    --bg: #F7EDE1 (Honey-sandal ground)
    --card: #FFFDF8 (Warm cream surface)
    --line: #E4D5BF (Subtle sand border)
    --ruby: #C51D24 (Deep ruby-red emergency action)
    --ink: #0F1B2B (Midnight navy text)
    --mute: #6B6458 (Muted sand-navy text)
    --success: #2E8B57 (Forest green for available/verified)
    --warning: #F4A261 (Warm amber for urgent notes)
  - Typography: Fraunces (serif display headings) and Inter (sans-serif body).
  - Radii: 20px on cards and panels, 14px on buttons, pills for status chips and voice bar.
  - Greeting: Personalized as "Hello, Ishwarya V".
- Strict No-Demo-Data Rule:
  - Absolutely NO hardcoded fake donors, fake patient locations, sample blood requests, fake communities, or dummy donation certificates.
  - When API data is not connected or empty, present clean, thoughtful empty states (e.g., "No donors available nearby yet. When an emergency is raised, real-time donor escalation will track here.").
  - Provide proper loading states, permission-request states (GPS, microphone, notifications), and clear error states.
- Reusable Client API Architecture:
  Create clean modular frontend services in src/services/:
  - authService.ts (login, register, logout, role switching for Patient, Donor, Organizer)
  - donorService.ts (fetch nearby compatible donors, availability updates)
  - requestService.ts (emergency request creation, status, countdown escalation flow)
  - locationService.ts (GPS browser geolocation, OpenStreetMap reverse geocoding, privacy-preserving approximate donor coordinates)
  - notificationService.ts (Web Push / browser notifications)
  - communityService.ts (community groups, blood group distribution, member counts)
  - availabilityService.ts (donor calendar, available/unavailable dates, preferred times)
  - certificateService.ts (verified donation certificates generation and download)
- Core App Flows & Screens:
  1. Bottom Navigation: Home, Find Donors, Communities, Requests, Profile.
  2. Home Screen: Brand header with blood drop logo and "Location active" pill, "Hello, Ishwarya V" heading, Urgent Patient Need ruby emergency card with "Start Emergency Request" primary button, Voice Assistant pill (Tamil & English), active request and donor counters (showing 0 when no data), empty state card, and quick navigation grid.
  3. Emergency Blood Request Form & Escalation: Form fields for Blood Group (A+, A-, B+, B-, AB+, AB-, O+, O-), Component (Whole blood, Platelets, Plasma, RBC), Units required, Hospital Name, Location, Urgency level, Contact details. Upon submission, initiates the sequential countdown escalation tracker (request status, donor response countdown, escalation to next donor, cancel search option).
  4. Live Map Screen: OpenStreetMap / Leaflet interactive map with user location button, hospital pin, approximate donor proximity rings (protecting donor privacy until acceptance), and map/list view toggle.
  5. Voice Assistant: Web Speech API integration with microphone toggle, speech synthesis response in English and Tamil, explicit confirmation prompt before triggering emergency actions.
  6. Donor Availability Calendar: Interactive monthly calendar with available (green), unavailable (grey), and emergency alert dates.
  7. Communities & Verified Certificates: Community groups and dynamic SVG/canvas verified certificates downloadable with donor name, achievement, and unique certificate ID.

Open:
- Browser storage persistence (localStorage) for user session and role preferences in the absence of a backend.
- Accessibility, mobile touch gestures, responsive layout scaling up smoothly to tablet and desktop.
- Sound effects or visual pulses for the emergency countdown timer.

build a real working app, not a clickable prototype; the screen and kit files show layout, content and look (a wireframe's, structure only) and are never code to copy. The screens are the moments the user designed, not the whole product. Before building, walk through each flow as its user would and design what the pictures leave out, as a product designer would for this product: the steps a flow needs to finish and how the app responds to what the user does, including the moments its users will actually run into, like waiting on something or finding nothing yet. Add nothing a user of this product would never meet, and keep an app the user wants simple, simple. Never leave a step the product's core flows need as "coming soon", unless the brief says the user chose to. Where such a step needs an outside service, build every part up to it and say in your reply what's left to connect. Fill product gaps only, never a look the design set: an added step reuses the UI kit's tokens, chrome and parts and the nearest designed screen's layout, with no new visual direction. Look at every screen's picture before writing code; design.md says which picture or sheet holds each screen. Open the UI kit's shells and parts HTML for the header, tab bar, composer and components, not only its tokens. Use each finished screen's copy exactly as design.md lists it; never invent copy for one. A wireframe under design.md's Wireframes gives structure only: build it in the design's look, as design.md says. The screens' photos are placeholders for the mockups only: replace every photo design.md lists with the user's own upload for it, else as design.md says (a photo without people re-composed with imagegen--edit_image from it as a reference, a photo of people generated from its brief and never from the photo), and ship no set photo or its URL. For a design that came with no design.md, every photo on assets.lovable.dev or images.unsplash.com is a set photo: replace it with the user's own upload for it, else a new image generated for its slot, any person in it one who doesn't exist, never from the photo or a picture showing it. Build and check each screen at the canvas it was drawn at: phone 393×764, tablet landscape 1133×744, tablet portrait 744×1133, desktop 1280×832. After building, screenshot the app at those sizes and states, compare each finished screen with its picture, and fix every visual difference you didn't choose; check a wireframe's screen against its structure, never its grey look. End your reply with "Changed from the mockups": each deliberate change and why, and "Added beyond the mockups": each step, state or interaction you built that no screen shows.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/5179ea1d-d551-44b8-9e94-cbd51cb3aed6).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
